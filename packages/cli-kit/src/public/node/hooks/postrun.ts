/**
 * Postrun hook — uses dynamic imports to avoid loading heavy modules (base-command, analytics)
 * at module evaluation time. These are only needed after the command has already finished.
 */
import {treeKill} from '../tree-kill.js'
import {Command, Hook} from '@oclif/core'

let postRunHookCompleted = false

/**
 * Check if post run hook has completed.
 *
 * @returns Whether post run hook has completed.
 */
export function postRunHookHasCompleted(): boolean {
  return postRunHookCompleted
}

/**
 * Wait for the postrun hook to finish (so auto-upgrade has a chance to run) and then
 * tree-kill the current process tree before exiting.
 *
 * Long-running interactive commands like `app dev` need this when the user terminates
 * the command via `q` or Ctrl+C. The dev sub-processes such as servers and watchers keep
 * the event loop alive, so even after oclif's postrun hook completes the node process
 * won't exit on its own and we have to `treeKill` the process tree. We must not do that
 * before the postrun hook has actually finished running auto-upgrade, otherwise we would
 * kill the upgrade mid-way while `npm install` is still running.
 *
 * The flag `postRunHookCompleted` is flipped when the hook finishes, after the auto-upgrade
 * resolves or the hook fails, so polling it here is safe.
 */
export function waitForPostRunHookAndExit(): void {
  const pollIntervalMs = 100
  // Auto-upgrade can take a while (npm/pnpm/yarn install). Cap the wait generously so
  // a stuck upgrade still terminates the process eventually.
  const maxWaitMs = 120000

  let elapsed = 0
  let terminating = false
  const handle = setInterval(() => {
    if (terminating) return
    if (postRunHookHasCompleted() || elapsed >= maxWaitMs) {
      terminating = true
      clearInterval(handle)
      treeKill(process.pid, 'SIGINT', false, () => {
        process.exit(0)
      })
      return
    }
    elapsed += pollIntervalMs
  }, pollIntervalMs)
}

// This hook is called after each successful command run. More info: https://oclif.io/docs/hooks
export const hook: Hook.Postrun = async ({config, Command}) => {
  try {
    await detectStopCommand(Command as unknown as typeof Command)

    const metadata = await import('../metadata.js')
    const {commandStartOptions} = metadata.getAllSensitiveMetadata()
    if (commandStartOptions) {
      await metadata.addSensitiveMetadata(() => ({
        commandStartOptions: {
          ...commandStartOptions,
          endTime: new Date().getTime(),
        },
      }))
    }

    const {postrun: deprecationsHook} = await import('./deprecations.js')
    deprecationsHook(Command)

    const {outputDebug} = await import('../output.js')
    const command = Command.id.replace(/:/g, ' ')
    outputDebug(`Completed command ${command}`)

    const versionToInstall =
      !command.includes('notifications') && !command.includes('upgrade') && !command.includes('send-analytics')
        ? await prepareAutoUpgrade()
        : undefined

    // The upgrade replaces the files of the running CLI, and every release renames its bundle
    // chunks, so a module that loads after the upgrade may no longer exist. Report the command
    // before the upgrade starts, as reporting loads modules of its own.
    const {reportAnalyticsEvent} = await import('../analytics.js')
    await reportAnalyticsEvent({config, exitMode: 'ok'})

    if (versionToInstall) await installAutoUpgrade(versionToInstall)
  } finally {
    postRunHookCompleted = true
  }
}

/**
 * Checks release notices and auto-upgrades the CLI after a command completes.
 * Each kind of notice has its own limit. Upgrade attempts run once per day unless forced
 * via SHOPIFY_CLI_FORCE_AUTO_UPGRADE.
 *
 * @returns Resolves when the upgrade attempt (or fallback warning) is complete.
 */
export async function autoUpgradeIfNeeded(): Promise<void> {
  const versionToInstall = await prepareAutoUpgrade()
  if (versionToInstall) await installAutoUpgrade(versionToInstall)
}

/**
 * Shows release notices and decides whether the CLI upgrades itself, recording the decision in
 * the command's analytics metadata.
 *
 * @returns The version to install, or undefined when the CLI doesn't upgrade now.
 */
async function prepareAutoUpgrade(): Promise<string | undefined> {
  const [{versionToAutoUpgrade, warnIfUpgradeAvailable}, {currentProcessIsGlobal}, metadata, {runsFromPackageRunner}] =
    await Promise.all([
      import('../upgrade.js'),
      import('../is-global.js'),
      import('../metadata.js'),
      import('../../../private/node/cli-install.js'),
    ])
  await warnIfUpgradeAvailable()
  const newerVersion = versionToAutoUpgrade()
  if (!newerVersion) return undefined

  // A project's own dependency is upgraded only by an explicit `shopify upgrade`, which changes
  // the project's files, and a package runner's temporary install has no global CLI to upgrade.
  // Neither uses up the daily upgrade attempt of a global installation.
  if (!currentProcessIsGlobal()) {
    await metadata.addPublicMetadata(() => ({env_auto_upgrade_skipped_reason: 'local_dependency'}))
    return undefined
  }
  if (runsFromPackageRunner(process.argv[1] ?? '')) {
    await metadata.addPublicMetadata(() => ({env_auto_upgrade_skipped_reason: 'package_runner'}))
    return undefined
  }

  // SHOPIFY_CLI_FORCE_AUTO_UPGRADE bypasses the daily rate limit so tests and intentional upgrades always run.
  if (process.env.SHOPIFY_CLI_FORCE_AUTO_UPGRADE === '1') return checkAutoUpgrade(newerVersion)

  const {runAtMinimumInterval} = await import('../../../private/node/conf-store.js')
  let versionToInstall: string | undefined
  // Rate-limit upgrade attempts independently of release notices.
  await runAtMinimumInterval('auto-upgrade', {days: 1}, async () => {
    versionToInstall = await checkAutoUpgrade(newerVersion)
  })
  return versionToInstall
}

async function checkAutoUpgrade(newerVersion: string): Promise<string | undefined> {
  const [
    {CLI_KIT_VERSION},
    {isMajorVersionChange, availableHomebrewCLIVersion},
    {outputWarn, outputDebug, outputContent, outputToken},
    {getOutputUpdateCLIReminder, hasBlockingAutoUpgradeNotification},
    metadata,
    {inferPackageManagerForGlobalCLI, getHomebrewCLIFormula},
    {lt: semverLt, SemVer},
    {jsonOutputEnabled},
    {runAtMinimumInterval},
  ] = await Promise.all([
    import('../../common/version.js'),
    import('../version.js'),
    import('../output.js'),
    import('../upgrade.js'),
    import('../metadata.js'),
    import('../is-global.js'),
    import('semver'),
    import('../environment.js'),
    import('../../../private/node/conf-store.js'),
  ])
  // A notice about a new major shows at most once a week, and never with JSON output.
  const warnAboutMajor = async (key: string, message: () => string) => {
    if (jsonOutputEnabled()) return
    await runAtMinimumInterval(key, {days: 7}, async () => {
      outputWarn(message())
    })
  }

  if (isMajorVersionChange(CLI_KIT_VERSION, newerVersion)) {
    await warnAboutMajor('major-upgrade-reminder', () => getOutputUpdateCLIReminder(newerVersion, true))
    await metadata.addPublicMetadata(() => ({
      env_auto_upgrade_skipped_reason: 'major_version',
    }))
    return undefined
  }

  let versionToInstall = newerVersion
  if (inferPackageManagerForGlobalCLI() === 'homebrew') {
    const availableVersion = await availableHomebrewCLIVersion()
    if (!availableVersion) {
      outputDebug('Auto-upgrade: Could not read the available Homebrew version.')
      await metadata.addPublicMetadata(() => ({env_auto_upgrade_skipped_reason: 'homebrew_version_unavailable'}))
      return undefined
    }
    if (isMajorVersionChange(CLI_KIT_VERSION, availableVersion)) {
      await warnAboutMajor('homebrew-major-reminder', () => {
        if (getHomebrewCLIFormula() !== 'shopify-cli') return getOutputUpdateCLIReminder(availableVersion, true)
        const major = new SemVer(CLI_KIT_VERSION).major
        return outputContent`To keep receiving Shopify CLI ${String(major)}.x updates with Homebrew, run ${outputToken.genericShellCommand(
          `brew install shopify-cli@${major}`,
        )} and use ${outputToken.genericShellCommand(`shopify${major}`)}.`.value
      })
      await metadata.addPublicMetadata(() => ({env_auto_upgrade_skipped_reason: 'major_version'}))
      return undefined
    }
    if (!semverLt(CLI_KIT_VERSION, availableVersion)) {
      outputDebug('Auto-upgrade: No newer Homebrew version available.')
      await metadata.addPublicMetadata(() => ({env_auto_upgrade_skipped_reason: 'homebrew_already_up_to_date'}))
      return undefined
    }
    versionToInstall = availableVersion
  }

  // Notification kill switch: an `error`-type notification on the `autoupgrade` surface
  // silently disables auto-upgrade. Checked last — after every other gate, including the
  // daily rate limit and the major-version check — so the network fetch only happens when
  // we're about to actually run the upgrade.
  if (await hasBlockingAutoUpgradeNotification()) {
    await metadata.addPublicMetadata(() => ({
      env_auto_upgrade_skipped_reason: 'blocked_by_notification',
    }))
    return undefined
  }

  await metadata.addPublicMetadata(() => ({env_auto_upgrade_accepted: true}))
  return versionToInstall
}

async function installAutoUpgrade(versionToInstall: string): Promise<void> {
  // Load everything that runs after the upgrade before it starts, because the upgrade replaces
  // the files of the running CLI.
  const [
    {CLI_KIT_VERSION},
    {outputWarn, outputDebug},
    {getOutputUpdateCLIReminder, runCLIUpgrade},
    {inferPackageManagerForGlobalCLI},
    {sendErrorToBugsnag},
  ] = await Promise.all([
    import('../../common/version.js'),
    import('../output.js'),
    import('../upgrade.js'),
    import('../is-global.js'),
    import('../error-handler.js'),
  ])

  try {
    // Install exactly the version that passed the gates above, not `latest`: the cached
    // version can lag the registry, so `latest` may already be a new major version.
    await runCLIUpgrade({autoupgrade: true, version: versionToInstall})
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    const errorMessage = `Auto-upgrade failed: ${error}`
    outputDebug(errorMessage)
    outputWarn(getOutputUpdateCLIReminder(versionToInstall))
    // Report the failure without showing anything extra to the user. An `expected_error` isn't sent.
    const enrichedError = Object.assign(new Error(errorMessage), {
      packageManager: inferPackageManagerForGlobalCLI(),
      platform: process.platform,
      cliVersion: CLI_KIT_VERSION,
    })
    await sendErrorToBugsnag(enrichedError, 'unexpected_error')
  }
}

/**
 * Override the command name with the stop one for analytics purposes.
 *
 * @param commandClass - Command.Class.
 */
async function detectStopCommand(commandClass: Command.Class): Promise<void> {
  const currentTime = new Date().getTime()
  // Check for analyticsStopCommand without importing BaseCommand
  if (
    commandClass &&
    'analyticsStopCommand' in commandClass &&
    typeof commandClass.analyticsStopCommand === 'function'
  ) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stopCommand = (commandClass as any).analyticsStopCommand()
    if (stopCommand) {
      const metadata = await import('../metadata.js')
      const {commandStartOptions} = metadata.getAllSensitiveMetadata()
      if (!commandStartOptions) return
      await metadata.addSensitiveMetadata(() => ({
        commandStartOptions: {
          ...commandStartOptions,
          startTime: currentTime,
          startCommand: stopCommand,
        },
      }))
    }
  }
}
