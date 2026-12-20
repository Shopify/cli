import {fetchNotifications, filterNotifications} from './notifications-system.js'
import {isDevelopment} from './context/local.js'
import {
  currentProcessIsGlobal,
  inferPackageManagerForGlobalCLI,
  getProjectDir,
  getHomebrewCLIFormula,
} from './is-global.js'
import {
  checkForCachedNewVersion,
  findUpAndReadPackageJson,
  PackageJson,
  checkForNewVersion,
  DependencyType,
  usesWorkspaces,
  addNPMDependencies,
  getPackageManager,
  packageManagerFromUserAgent,
} from './node-package-manager.js'
import {outputContent, outputDebug, outputInfo, outputToken, outputWarn} from './output.js'
import {presentUpgradeResult} from './upgrade/result.js'
import {execUpgradeCommand, upgradeOutputStreams} from './upgrade/output.js'
import {cwd, moduleDirectory, sniffForPath} from './path.js'
import {globalCLIVersion, isPreReleaseVersion, isMajorVersionChange, availableHomebrewCLIVersion} from './version.js'
import {AbortError} from './error.js'
import {jsonOutputEnabled} from './environment.js'
import {runsUnattended} from '../../private/node/context/unattended.js'
import {getAutoUpgradeEnabled, setAutoUpgradeEnabled, runAtMinimumInterval} from '../../private/node/conf-store.js'
import {
  checkForCLIVersions,
  getCachedCurrentMajorCLIVersion,
  getCachedLatestCLINodeRange,
  hasCachedLatestCLINodeRange,
} from '../../private/node/cli-version-check.js'
import {supportsRunningNode} from '../../private/node/cli-version-cache.js'
import {getCachedInstalledVersionDeprecated} from '../../private/node/installed-version-status.js'
import {dependencyProjectDirectory, nearestDirectoryDeclaring} from '../../private/node/cli-install.js'
import {packageManagerCLIVersion} from '../../private/node/launch-context.js'
import {CLI_KIT_VERSION} from '../common/version.js'
import {lt as semverLt, SemVer} from 'semver'
import type {UpgradeResult} from './upgrade/types.js'
import type {PackageManager} from './node-package-manager.js'

export {getAutoUpgradeEnabled, setAutoUpgradeEnabled}

/**
 * Utility function for generating an install command for the user to run
 * to install an updated version of Shopify CLI.
 *
 * @param version - The version or dist-tag to install. Homebrew can't
 * install a specific version, so it always upgrades to the formula's current version.
 * @returns A string with the command to run, or undefined if the package manager cannot be determined.
 */
export function cliInstallCommand(version: string): string | undefined {
  const packageManager = inferPackageManagerForGlobalCLI()
  if (!packageManager || packageManager === 'unknown') return undefined

  if (packageManager === 'homebrew') {
    return `brew upgrade ${getHomebrewCLIFormula()}`
  } else if (packageManager === 'yarn') {
    return `${packageManager} global add @shopify/cli@${version}`
  } else {
    const verb = packageManager === 'pnpm' ? 'add' : 'install'
    return `${packageManager} ${verb} -g @shopify/cli@${version}`
  }
}

/**
 * Options for {@link runCLIUpgrade}.
 */
export interface RunCLIUpgradeOptions {
  /**
   * `true` when the upgrade is being triggered by the automatic postrun hook.
   * In that case we skip project-local upgrades — those should only happen when the
   * user explicitly runs `shopify upgrade` so we don't surprise them by mutating
   * their `package.json` / lockfile in the background.
   */
  autoupgrade?: boolean

  /**
   * The exact version to install. The auto-upgrade hook passes the version it already
   * vetted, such as one that isn't a major version change, so the install can't drift to
   * whatever `latest` points at by the time the package manager runs. When omitted, the
   * CLI installs `latest`.
   */
  version?: string
}

/**
 * Runs the CLI upgrade using the appropriate package manager.
 * Determines the install command and executes it.
 *
 * @param options - See {@link RunCLIUpgradeOptions}.
 * @throws AbortError if the package manager or command cannot be determined.
 */
export async function runCLIUpgrade(options: RunCLIUpgradeOptions = {}): Promise<void> {
  presentUpgradeResult(await upgradeCLI(options), 'text')
}

/**
 * Upgrades the CLI and returns the outcome independently of final presentation.
 *
 * @param options - Whether the upgrade was triggered automatically.
 * @returns The verified global version, local dependency update, or skip reason.
 */
export async function upgradeCLI(options: RunCLIUpgradeOptions = {}): Promise<UpgradeResult> {
  // Path where the current project is (app, theme, Hydrogen or any other project)
  const path = sniffForPath() ?? cwd()

  // Check if we are running in a global context if not, return
  const isGlobal = currentProcessIsGlobal()

  // Don't auto-upgrade for development mode
  if (isDevelopment()) {
    outputInfo('Skipping upgrade in development mode.')
    return {status: 'skipped', reason: 'development', scope: isGlobal ? 'global' : 'local'}
  }

  // When triggered by the automatic postrun hook, skip project-local upgrades.
  // Bumping `package.json` / lockfile silently in the background would surprise users
  // and produce noisy diffs; explicit `shopify upgrade` invocations still upgrade the
  // local project.
  if (options.autoupgrade && !isGlobal) {
    return {status: 'skipped', reason: 'local-autoupgrade', scope: 'local'}
  }

  // Generate the install command for the global CLI and execute it
  if (isGlobal) {
    const packageManager = inferPackageManagerForGlobalCLI()
    // Homebrew installs its formula, which brings the Node it runs on.
    const version = options.version ?? (packageManager === 'homebrew' ? undefined : await versionForRunningNode())
    const installCommand = cliInstallCommand(version ?? 'latest')
    if (!installCommand || packageManager === 'unknown') {
      throw new Error('Could not determine the package manager')
    }
    const [command, ...args] = installCommand.split(' ')
    if (!command) {
      throw new Error('Could not determine the command to run')
    }
    // Verify against the caller's target. Manual Homebrew upgrades follow the installed
    // formula, which can differ from npm's latest release. Other manual upgrades wait for
    // the registry, because the post-install verification below needs an expected version
    // even when no fresh cached one exists.
    const newerVersion =
      version ??
      (packageManager === 'homebrew'
        ? await availableHomebrewCLIVersion()
        : await checkForNewVersion('@shopify/cli', CLI_KIT_VERSION, {cacheExpiryInHours: 24}))
    // Announce a new version only when there is one: a Homebrew formula can be at the running
    // version, and the registry lookup finds no newer version when the CLI is up to date.
    if (newerVersion && semverLt(CLI_KIT_VERSION, newerVersion)) {
      outputInfo(
        outputContent`✨ New version of Shopify CLI available! (${CLI_KIT_VERSION} → ${newerVersion})
   Now upgrading by running: ${outputToken.genericShellCommand(installCommand)}...`,
      )
    } else {
      outputInfo(outputContent`Upgrading Shopify CLI by running: ${outputToken.genericShellCommand(installCommand)}...`)
    }
    // Use the same Homebrew formula metadata that the automatic upgrade hook checked.
    const execOptions =
      options.autoupgrade && packageManager === 'homebrew' ? {env: {HOMEBREW_NO_AUTO_UPDATE: '1'}} : {}
    await execUpgradeCommand(command, args, execOptions)

    // A zero exit code doesn't guarantee the right version landed: the package manager resolves
    // the version with its own configuration. A registry with a stale `latest` tag (or one that
    // serves stale metadata on auth errors), or a minimum release age that holds back new
    // releases, can "successfully" install an older version. Verify what's actually installed
    // before claiming success.
    // Versioned Homebrew formulas expose separate commands such as shopify4.
    const cliBinary =
      packageManager === 'homebrew' ? getHomebrewCLIFormula().replace(/^shopify-cli@?/, 'shopify') : 'shopify'
    const installedVersion = await globalCLIVersion(cliBinary)
    if (!installedVersion) {
      throw new AbortError(
        "Couldn't verify the Shopify CLI version after upgrading.",
        outputContent`Check the installed version by running ${outputToken.genericShellCommand('shopify version')}.`,
      )
    }
    const expectedVersion = newerVersion ?? CLI_KIT_VERSION
    if (semverLt(installedVersion, expectedVersion)) {
      throw new AbortError(
        `Failed to upgrade Shopify CLI. Expected to be on version ${expectedVersion}, but version ${installedVersion} is now installed.`,
        heldBackVersionHint(packageManager, expectedVersion),
      )
    }
    // This upgraded the package manager's installation, which can be older than a copy that the launcher runs.
    const previousVersion = packageManagerCLIVersion() ?? CLI_KIT_VERSION
    return {
      status: 'success',
      changed: installedVersion !== previousVersion,
      scope: 'global',
      previousVersion,
      version: installedVersion,
      packageManager,
    }
  }
  const projectDir = await localProjectDirectory(path)
  if (!projectDir) throw new Error('Could not determine the local project directory')
  return upgradeLocalShopify(projectDir, CLI_KIT_VERSION)
}

/**
 * Returns the project whose dependencies include the running local CLI: the nearest folder whose package.json declares
 * the CLI, from the current folder up to the folder that holds the `node_modules` the CLI runs from, as a workspace can
 * install a member's dependency in its root. Otherwise, as with Yarn Plug'n'Play, the app or Hydrogen project.
 *
 * @param path - The current project folder.
 * @returns The project folder, or undefined when the CLI doesn't run from a project's dependencies.
 */
async function localProjectDirectory(path: string): Promise<string | undefined> {
  const dependencyProject = dependencyProjectDirectory(process.argv[1] ?? '')
  const declaringProject = dependencyProject
    ? await nearestDirectoryDeclaring(await cliDependency(), path, dependencyProject)
    : undefined
  return declaringProject ?? getProjectDir(path) ?? dependencyProject
}

/**
 * Reads a fresh cached stable release in the current major, or skips automatic upgrades.
 * Auto-upgrade is enabled by default and can be disabled via `setAutoUpgradeEnabled(false)`.
 * Also skips in CI, without an interactive terminal, for pre-release versions, or when no newer version is available.
 *
 * @returns The version string to upgrade to, or undefined if no upgrade should happen.
 */
export function versionToAutoUpgrade(): string | undefined {
  const currentVersion = CLI_KIT_VERSION
  const forced = process.env.SHOPIFY_CLI_FORCE_AUTO_UPGRADE === '1'
  if (!forced && !getAutoUpgradeEnabled()) {
    outputDebug('Auto-upgrade: Skipping because auto-upgrade is not enabled.')
    return undefined
  }
  if (!forced && runsUnattended()) {
    outputDebug('Auto-upgrade: Skipping auto-upgrade in CI or without an interactive terminal.')
    return undefined
  }
  if (!forced && isPreReleaseVersion(currentVersion)) {
    outputDebug('Auto-upgrade: Skipping auto-upgrade for pre-release version.')
    return undefined
  }
  const currentMajor = getCachedCurrentMajorCLIVersion()
  const newerVersion = currentMajor && semverLt(currentVersion, currentMajor) ? currentMajor : undefined
  if (!newerVersion) outputDebug('Auto-upgrade: No newer version available in the current major.')
  return newerVersion
}

/**
 * Checks the freshly fetched notifications feed for a kill-switch notification that
 * disables auto-upgrade. A blocking notification is one with `surface: "autoupgrade"`,
 * `type: "error"`, and matching version/date ranges for the current CLI.
 *
 * Fails open: any error fetching or parsing the feed results in `false`, so a broken
 * notifications endpoint never prevents users from auto-upgrading. Intentionally silent
 * (no logs) — this is invoked on the auto-upgrade hot path.
 *
 * @returns `true` when an active blocking notification is found, `false` otherwise.
 */
export async function hasBlockingAutoUpgradeNotification(): Promise<boolean> {
  try {
    const {notifications} = await fetchNotifications()
    // Reuse the standard notifications filtering for version/date/surface. The empty
    // commandId disables the command filter; ['autoupgrade'] scopes to our surface.
    // The frequency filter is a no-op here because we never render, so nothing gets
    // written to the lastShown cache for these notifications.
    const matching = filterNotifications(notifications, '', ['autoupgrade'])
    return matching.some((notification) => notification.type === 'error')
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

/**
 * Shows weekly notices about newer releases, each kind with its own timer so one never silences another: a notice for
 * a new major or for a latest release that needs a newer Node, and, when auto-upgrade is disabled, a reminder about a
 * newer release in the current major, which says when the running version is deprecated. A project's local CLI gets
 * only its own reminder, which links to a new major's breaking changes. Skipped in CI, without an interactive
 * terminal, with JSON output, and for pre-release versions.
 */
export async function warnIfUpgradeAvailable(): Promise<void> {
  if (runsUnattended() || jsonOutputEnabled() || isPreReleaseVersion(CLI_KIT_VERSION)) return

  const newerVersion = checkForCachedNewVersion('@shopify/cli', CLI_KIT_VERSION)
  if (!newerVersion) return
  if (!currentProcessIsGlobal()) {
    await remindToUpgradeLocalCLI(newerVersion)
    return
  }
  // Homebrew upgrades install the formula, which brings the Node it runs on.
  const homebrew = inferPackageManagerForGlobalCLI() === 'homebrew'
  // A versioned formula, such as shopify-cli@4, installs the CLI as `shopify4`, which `shopify upgrade` doesn't reach.
  const upgradeCommand = outputToken.genericShellCommand(
    homebrew ? `brew upgrade ${getHomebrewCLIFormula()}` : 'shopify upgrade',
  )
  // A latest version that another lookup cached waits until prerun's lookup caches its Node range.
  if (!homebrew && !hasCachedLatestCLINodeRange()) return
  const nodeRange = homebrew ? undefined : getCachedLatestCLINodeRange()
  if (nodeRange && !supportsRunningNode(nodeRange)) {
    await warnThatLatestNeedsNewerNode(newerVersion, nodeRange)
    return
  }
  if (isMajorVersionChange(CLI_KIT_VERSION, newerVersion)) {
    await runAtMinimumInterval('major-upgrade-reminder', {days: 7}, async () => {
      outputWarn(getOutputUpdateCLIReminder(newerVersion, true))
    })
    return
  }
  if (getAutoUpgradeEnabled()) return

  if (getCachedInstalledVersionDeprecated()) {
    await runAtMinimumInterval('upgrade-reminder-deprecated', {days: 7}, async () => {
      outputWarn(
        outputContent`Shopify CLI ${CLI_KIT_VERSION} is deprecated, and ${newerVersion} is available. Run ${upgradeCommand} to upgrade.`
          .value,
      )
    })
    return
  }
  await runAtMinimumInterval('upgrade-reminder', {days: 7}, async () => {
    outputWarn(
      outputContent`You're on Shopify CLI ${CLI_KIT_VERSION}, and ${newerVersion} is available. Run ${upgradeCommand} to upgrade.`
        .value,
    )
  })
}

/**
 * Reminds weekly that a project's local CLI is behind. The command runs the project's CLI through the package manager
 * that ran this one, because a plain `shopify` runs a global CLI when there is one. When the latest release needs a
 * newer Node, which a local upgrade doesn't check, the reminder asks to upgrade Node first. The local upgrade installs
 * the latest release whatever its major, so a new major comes with a link to its breaking changes, on its own timer.
 *
 * @param latest - The latest release, newer than the running version.
 */
async function remindToUpgradeLocalCLI(latest: string): Promise<void> {
  // A latest version that another lookup cached waits until prerun's lookup caches its Node range.
  if (!hasCachedLatestCLINodeRange()) return
  const nodeRange = getCachedLatestCLINodeRange()
  const upgradeCommand = outputToken.genericShellCommand(localUpgradeCommand(packageManagerFromUserAgent()))
  const isMajor = isMajorVersionChange(CLI_KIT_VERSION, latest)
  const reminderKey = isMajor ? 'local-major-upgrade-reminder' : 'local-upgrade-reminder'
  await runAtMinimumInterval(reminderKey, {days: 7}, async () => {
    const reminder =
      nodeRange && !supportsRunningNode(nodeRange)
        ? outputContent`Your project uses Shopify CLI ${CLI_KIT_VERSION}. Shopify CLI ${latest} needs Node ${nodeRange}, and this is Node ${process.versions.node}. Upgrade Node, then run ${upgradeCommand} to upgrade it.`
            .value
        : outputContent`Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${latest} is available. Run ${upgradeCommand} to upgrade it.`
            .value
    outputWarn(isMajor ? `${reminder}\n\n${majorVersionNotice(latest)}` : reminder)
  })
}

/**
 * The command that runs `shopify upgrade` from the project's dependencies with the package manager that ran the CLI.
 *
 * @param packageManager - The package manager that ran the CLI, from its user agent.
 * @returns The command.
 */
function localUpgradeCommand(packageManager: PackageManager): string {
  switch (packageManager) {
    case 'pnpm':
    case 'yarn':
      return `${packageManager} shopify upgrade`
    case 'bun':
      return 'bunx shopify upgrade'
    case 'npm':
    case 'homebrew':
    case 'unknown':
      return 'npx shopify upgrade'
  }
}

/**
 * Says which Node the latest release needs. With auto-upgrade disabled, also offers the newest release that supports
 * the running Node.
 *
 * @param latest - The latest release, newer than the running version.
 * @param nodeRange - The Node range in the latest release's `engines`, which excludes the running Node.
 */
async function warnThatLatestNeedsNewerNode(latest: string, nodeRange: string): Promise<void> {
  const needs = `Shopify CLI ${latest} needs Node ${nodeRange}, and this is Node ${process.versions.node}.`
  // Auto-upgrade stops at the newest release in the current major that supports the running Node.
  if (getAutoUpgradeEnabled() && !isMajorVersionChange(CLI_KIT_VERSION, latest)) {
    await runAtMinimumInterval('node-upgrade-reminder', {days: 7}, async () => {
      outputWarn(`${needs} Upgrade Node to keep getting automatic upgrades.`)
    })
    return
  }
  const supported = getCachedCurrentMajorCLIVersion()
  const offer = !getAutoUpgradeEnabled() && supported && semverLt(CLI_KIT_VERSION, supported) ? supported : undefined
  await runAtMinimumInterval('node-upgrade-reminder', {days: 7}, async () => {
    const upgradeNode = `${needs} Upgrade Node to use it.`
    outputWarn(offer ? `${getOutputUpdateCLIReminder(offer)}\n${upgradeNode}` : upgradeNode)
  })
}

/**
 * Picks the release a manual upgrade installs when the latest release's `engines` exclude the running Node: the
 * newest release in the current major that supports it, when it's newer than the package manager's version.
 *
 * @returns The version to install, or undefined to install `latest` because it supports the running Node or the
 * lookup can't tell.
 * @throws AbortError when no newer release supports the running Node.
 */
async function versionForRunningNode(): Promise<string | undefined> {
  // A release can ship after the cached lookup, and the install takes whatever `latest` is then, so look again. When
  // the registry doesn't answer, a fresh cached lookup still knows which Node the latest release it saw needs, even
  // without a target for this Node, as after a switch to another Node.
  const refreshed = (await checkForCLIVersions({refresh: true})) ?? {}
  const cached = refreshed.latest ? undefined : await checkForCLIVersions({includeCurrentMajor: false})
  const {latest, currentMajor, latestNodeRange} = cached ?? refreshed
  // The package manager upgrades its own installation, which can be older than a copy that the launcher runs.
  const installedVersion = packageManagerCLIVersion() ?? CLI_KIT_VERSION
  if (!latest || !latestNodeRange || !semverLt(installedVersion, latest) || supportsRunningNode(latestNodeRange)) {
    return undefined
  }
  const needs = latestNeedsNewerNode(latest, latestNodeRange)
  if (currentMajor && semverLt(installedVersion, currentMajor)) {
    outputInfo(`${needs} Upgrading to ${currentMajor}, the newest version that supports it.`)
    return currentMajor
  }
  throw new AbortError(
    needs,
    outputContent`Upgrade Node, then run ${outputToken.genericShellCommand('shopify upgrade')} again.`,
  )
}

/**
 * Says why a package manager can install an older version than the one asked for.
 *
 * @param packageManager - The package manager that installed the CLI.
 * @param expectedVersion - The version that it should have installed.
 * @returns The hint for the user.
 */
function heldBackVersionHint(packageManager: PackageManager, expectedVersion: string): string {
  const registryHint = 'resolving @shopify/cli from a registry with outdated versions'
  if (packageManager === 'pnpm') {
    return `pnpm doesn't install releases newer than its minimum-release-age setting, which is one day by default since pnpm 11, so it may be holding back ${expectedVersion} until it's old enough. It may also be ${registryHint}. Check your pnpm configuration and try again later.`
  }
  return `Your package manager may be holding back new releases with a minimum release age setting, or ${registryHint}. Check its configuration and try again.`
}

function latestNeedsNewerNode(latest: string, nodeRange: string): string {
  return `Version ${latest} needs Node ${nodeRange}, and this is Node ${process.versions.node}.`
}

/**
 * Generates a message to remind the user to update the CLI.
 * For major version bumps, appends a link to the GitHub release notes so users
 * can review breaking changes before deciding to upgrade.
 *
 * @param version - The version to update to.
 * @param isMajor - Whether the version bump is a major version change.
 * @returns The message to remind the user to update the CLI.
 */
export function getOutputUpdateCLIReminder(version: string, isMajor = false): string {
  let installCommand = cliInstallCommand(version)
  let versionedCommand: string | undefined
  if (inferPackageManagerForGlobalCLI() === 'homebrew') {
    const formulaMajor = /^shopify-cli@(\d+)$/.exec(getHomebrewCLIFormula())?.[1]
    const targetMajor = new SemVer(version).major
    if (formulaMajor && Number(formulaMajor) !== targetMajor) {
      installCommand = `brew install shopify-cli@${targetMajor}`
      versionedCommand = `shopify${targetMajor}`
    }
  }
  const base = installCommand
    ? outputContent`💡 Version ${version} available! Run ${outputToken.genericShellCommand(installCommand)}`.value
    : outputContent`💡 Version ${version} available!`.value
  const reminder = versionedCommand ? `${base}\nUse ${versionedCommand} to run this major.` : base

  return isMajor ? `${reminder}\n\n${majorVersionNotice(version)}` : reminder
}

/**
 * Asks to review the breaking changes of a new major before upgrading to it.
 *
 * @param version - The new major's release.
 * @returns The notice, with a link to the release notes.
 */
function majorVersionNotice(version: string): string {
  const releaseUrl = `https://github.com/Shopify/cli/releases/tag/${version}`
  return outputContent`⚠️  This is a major version — review breaking changes before upgrading:\n   ${outputToken.link(releaseUrl, releaseUrl)}`
    .value
}

async function upgradeLocalShopify(projectDir: string, currentVersion: string): Promise<UpgradeResult> {
  const packageJson = (await findUpAndReadPackageJson(projectDir)).content
  const packageJsonDependencies = packageJson.dependencies ?? {}
  const packageJsonDevDependencies = packageJson.devDependencies ?? {}
  const allDependencies = {...packageJsonDependencies, ...packageJsonDevDependencies}

  let resolvedCLIVersion = allDependencies[await cliDependency()]
  if (!resolvedCLIVersion) {
    outputDebug('Auto-upgrade: CLI dependency not found in project dependencies, skipping local upgrade.')
    return {status: 'skipped', reason: 'dependency-not-found', scope: 'local'}
  }

  if (resolvedCLIVersion.slice(0, 1).match(/[\^~]/)) resolvedCLIVersion = currentVersion
  const newestCLIVersion = await checkForNewVersion(await cliDependency(), resolvedCLIVersion)

  if (newestCLIVersion) {
    outputUpgradeMessage(resolvedCLIVersion, newestCLIVersion)
  } else {
    outputWontInstallMessage(resolvedCLIVersion)
  }

  const dependencies = await installJsonDependencies('prod', packageJsonDependencies, projectDir)
  const devDependencies = await installJsonDependencies('dev', packageJsonDevDependencies, projectDir)
  // Local installs are not verified, so the registry version is not an installed-version claim.
  return {
    status: 'success',
    changed: null,
    scope: 'local',
    directory: projectDir,
    previousVersion: resolvedCLIVersion,
    availableVersion: newestCLIVersion ?? null,
    packages: [...new Set([...dependencies, ...devDependencies])],
  }
}

async function installJsonDependencies(
  depsEnv: DependencyType,
  deps: {[key: string]: string},
  directory: string,
): Promise<string[]> {
  const packagesToUpdate = [await cliDependency(), ...(await oclifPlugins())]
    .filter((pkg: string): boolean => {
      const pkgRequirement: string | undefined = deps[pkg]
      return Boolean(pkgRequirement)
    })
    .map((pkg) => {
      return {name: pkg, version: 'latest'}
    })

  const appUsesWorkspaces = await usesWorkspaces(directory)

  if (packagesToUpdate.length > 0) {
    const packageManager = await getPackageManager(directory)
    const streams = upgradeOutputStreams()
    try {
      await addNPMDependencies(packagesToUpdate, {
        packageManager,
        type: depsEnv,
        directory,
        ...streams,
        addToRootDirectory: appUsesWorkspaces,
      })
    } finally {
      if (streams.stdout !== process.stdout) streams.stdout.end()
      if (streams.stderr !== process.stderr) streams.stderr.end()
    }
  }
  return packagesToUpdate.map(({name}) => name)
}

async function cliDependency(): Promise<string> {
  return (await packageJsonContents()).name
}

async function oclifPlugins(): Promise<string[]> {
  return (await packageJsonContents())?.oclif?.plugins ?? []
}

type PackageJsonWithName = Omit<PackageJson, 'name'> & {name: string}
let _packageJsonContents: PackageJsonWithName | undefined

async function packageJsonContents(): Promise<PackageJsonWithName> {
  if (!_packageJsonContents) {
    const packageJson = await findUpAndReadPackageJson(moduleDirectory(import.meta.url))
    _packageJsonContents = _packageJsonContents ?? (packageJson.content as PackageJsonWithName)
  }
  return _packageJsonContents
}

function outputWontInstallMessage(currentVersion: string): void {
  outputInfo(outputContent`You're on the latest version, ${outputToken.yellow(currentVersion)}, no need to upgrade!`)
}

function outputUpgradeMessage(currentVersion: string, newestVersion: string): void {
  outputInfo(
    outputContent`Upgrading CLI from ${outputToken.yellow(currentVersion)} to ${outputToken.yellow(newestVersion)}...`,
  )
}
