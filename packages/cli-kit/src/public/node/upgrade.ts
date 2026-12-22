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
import {cwd, isSubpath, moduleDirectory, sniffForPath} from './path.js'
import {captureOutput} from './system.js'
import {matchGlob} from './fs.js'
import {globalCLIVersion, isPreReleaseVersion, isMajorVersionChange, availableHomebrewCLIVersion} from './version.js'
import {AbortError} from './error.js'
import {runsUnattended} from '../../private/node/context/unattended.js'
import {getAutoUpgradeEnabled, setAutoUpgradeEnabled, runAtMinimumInterval} from '../../private/node/conf-store.js'
import {upgradeNoticeInterval, upgradeNoticeKey} from '../../private/node/constants.js'
import {
  cachedLatestCLIExcludesRunningNode,
  checkForCLIVersions,
  getCachedCurrentMajorCLIVersion,
  getCachedLatestCLINodeRange,
  hasCachedLatestCLINodeRange,
} from '../../private/node/cli-version-check.js'
import {getCLIVersionCachedSince, supportsRunningNode} from '../../private/node/cli-version-cache.js'
import {getCachedInstalledVersionDeprecated} from '../../private/node/installed-version-status.js'
import {
  currentLaunch,
  dependencyProjects,
  nearestDirectoryDeclaring,
  runsAsProjectDependency,
  runsFromDirectory,
} from '../../private/node/cli-install.js'
import {packageManagerCLIVersion} from '../../private/node/launch-context.js'
import {commandChoseJsonOutput} from '../../private/node/json-output-choice.js'
import {CLI_KIT_VERSION} from '../common/version.js'
import {safeParseURL} from '../common/url.js'
import {lt as semverLt, SemVer, valid as semverValid} from 'semver'
import type {UpgradeResult} from './upgrade/types.js'
import type {PackageManager} from './node-package-manager.js'

export {getAutoUpgradeEnabled, setAutoUpgradeEnabled}

/**
 * Utility function for generating an install command for the user to run
 * to install an updated version of Shopify CLI.
 *
 * @param version - The version, version range or dist-tag to install. Homebrew can't
 * install a specific version, so it always upgrades to the formula's current version.
 * @returns A string with the command to run, or undefined if the package manager cannot be determined.
 */
export function cliInstallCommand(version: string): string | undefined {
  const installArguments = cliInstallArguments(version)
  return installArguments && commandToShow(installArguments)
}

/**
 * A command to show to the user, with each argument that a shell would split or read, such as a version range like
 * `>=5.2.1 <=5.2.2`, in double quotes, so that the command still works when it's pasted.
 *
 * @param commandArguments - The command followed by its arguments.
 * @returns The command as one line.
 */
function commandToShow(commandArguments: string[]): string {
  return commandArguments.map((argument) => (/^[\w@%+=:,./-]+$/.test(argument) ? argument : `"${argument}"`)).join(' ')
}

/**
 * The command of {@link cliInstallCommand} as a list of arguments, so that a version range with spaces stays one
 * argument when the command runs.
 *
 * @param version - The version, version range or dist-tag to install.
 * @returns The command followed by its arguments, or undefined if the package manager cannot be determined.
 */
function cliInstallArguments(version: string): string[] | undefined {
  const packageManager = inferPackageManagerForGlobalCLI()
  if (!packageManager || packageManager === 'unknown') return undefined

  if (packageManager === 'homebrew') {
    return ['brew', 'upgrade', getHomebrewCLIFormula()]
  } else if (packageManager === 'yarn') {
    return [packageManager, 'global', 'add', `@shopify/cli@${version}`]
  } else {
    const verb = packageManager === 'pnpm' ? 'add' : 'install'
    return [packageManager, verb, '-g', `@shopify/cli@${version}`]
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
   * The version to install. The auto-upgrade hook passes the version it already
   * vetted, such as one that isn't a major version change, so the install can't drift to
   * whatever `latest` points at by the time the package manager runs. When omitted, the
   * CLI installs `latest`. A package manager with a minimum release age, which pnpm has by
   * default and npm when it's set, gets a range instead, from its installed version to the
   * version to install, and installs the newest release there that the age allows.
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
    const releaseAge = await minimumReleaseAge(packageManager)
    // Verify against the caller's target. Manual Homebrew upgrades follow the installed
    // formula, which can differ from npm's latest release. Other manual upgrades wait for
    // the registry, because the post-install verification below needs an expected version
    // even when no fresh cached one exists. With a minimum release age, the lookup always
    // asks the registry, as the latest release that it answers ends the range to request.
    const lookupStartedAt = Date.now()
    const newerVersion =
      version ??
      (packageManager === 'homebrew'
        ? await availableHomebrewCLIVersion()
        : await checkForNewVersion('@shopify/cli', CLI_KIT_VERSION, {
            cacheExpiryInHours: releaseAge === undefined ? 24 : 0,
          }))
    const targetVersion = newerVersion ?? CLI_KIT_VERSION
    // This upgrades the package manager's installation, which can be older than a copy that the launcher runs.
    const replacedVersion = packageManagerCLIVersion()
    const requestedVersion = versionToRequest({
      holdsBackNewReleases: releaseAge !== undefined,
      version,
      replacedVersion,
      // The release lookup finds no newer version both when the registry says that the CLI is up to date and when it
      // fails. Only an answer caches the latest release again, so an entry cached before the lookup started, which a
      // failed lookup leaves in place, can be older than the registry's latest release.
      newestVersion: newerVersion ?? getCLIVersionCachedSince(lookupStartedAt),
    })
    const installArguments = cliInstallArguments(requestedVersion)
    if (!installArguments || packageManager === 'unknown') {
      throw new Error('Could not determine the package manager')
    }
    const [command, ...args] = installArguments
    if (!command) {
      throw new Error('Could not determine the command to run')
    }
    const installCommand = commandToShow(installArguments)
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
    const previousVersion = replacedVersion ?? CLI_KIT_VERSION
    // For a range or a dist-tag, a package manager with a minimum release age installs the newest release that the age
    // allows, so only a version older than the one it replaced is a failure. An exact version installs as asked or not
    // at all, so it's the version to expect.
    const mayInstallOlderRelease = releaseAge !== undefined && !semverValid(requestedVersion)
    const expectedVersion = mayInstallOlderRelease ? previousVersion : (semverValid(requestedVersion) ?? targetVersion)
    if (semverLt(installedVersion, expectedVersion)) {
      throw new AbortError(
        `Failed to upgrade Shopify CLI. Expected to be on version ${expectedVersion}, but version ${installedVersion} is now installed.`,
        heldBackVersionHint(packageManager, expectedVersion),
      )
    }
    if (mayInstallOlderRelease && semverLt(installedVersion, targetVersion)) {
      outputInfo(
        outputContent`${targetVersion} is newer, but ${packageManager}'s minimum release age (${releaseAge}) may have held it back. Run ${outputToken.genericShellCommand('shopify upgrade')} again later.`,
      )
    }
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
  if (!projectDir) {
    throw new AbortError(
      'Could not determine the local project directory',
      // A plain `shopify` can run a global CLI, so the command runs the project's CLI through its package manager.
      outputContent`Run ${outputToken.genericShellCommand(localUpgradeCommand(packageManagerFromUserAgent()))} in the folder of the project that uses this Shopify CLI.`,
    )
  }
  return upgradeLocalShopify(projectDir, CLI_KIT_VERSION)
}

/**
 * Returns the project whose dependencies include the running local CLI: the nearest folder whose package.json declares
 * the CLI, from the process's folder or INIT_CWD up to the folder whose dependencies the CLI runs from, as a workspace
 * can install a member's dependency in its root. A package manager that runs a workspace member's CLI from the workspace
 * root runs it in the member's folder. The folder of `SHOPIFY_FLAG_PATH` doesn't count, because `shopify upgrade` has
 * no `--path` flag. Otherwise, the app or Hydrogen project.
 *
 * @param path - The current project folder.
 * @returns The project folder, or undefined when the CLI doesn't run from a project's dependencies.
 */
async function localProjectDirectory(path: string): Promise<string | undefined> {
  const dependency = await cliDependency()
  const launch = currentLaunch()
  const projects = dependencyProjects(launch, {includePathFlag: false})
  const declaringProjects = await Promise.all(
    projects.map(({projectDirectory, dependenciesDirectory}) =>
      nearestDirectoryDeclaring(dependency, projectDirectory, dependenciesDirectory),
    ),
  )
  // The app or Hydrogen project counts only when it's what makes the CLI local: the CLI runs from inside it, and from no
  // project's dependencies, such as those of a project that --path or SHOPIFY_FLAG_PATH names, which can be inside the
  // app.
  const appOrHydrogenProject = getProjectDir(path)
  const ownAppOrHydrogenProject =
    appOrHydrogenProject && !runsAsProjectDependency(launch) && runsFromDirectory(launch, appOrHydrogenProject)
      ? appOrHydrogenProject
      : undefined
  return (
    declaringProjects.find((directory) => directory !== undefined) ??
    ownAppOrHydrogenProject ??
    projects[0]?.dependenciesDirectory
  )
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
 * Shows a notice about a newer release: a notice for a new major or for a latest release that needs a newer Node, and,
 * when auto-upgrade is disabled, a reminder about a newer release in the current major, which says when the running
 * version is deprecated. A project's local CLI gets only its own reminder, which links to a new major's breaking
 * changes. These notices share one slot, so a user sees at most one of them per `upgradeNoticeInterval`. Skipped in
 * CI, without an interactive terminal, with JSON output, and for pre-release versions.
 */
export async function warnIfUpgradeAvailable(): Promise<void> {
  if (runsUnattended() || commandChoseJsonOutput() || isPreReleaseVersion(CLI_KIT_VERSION)) return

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
    await runAtMinimumInterval(upgradeNoticeKey, upgradeNoticeInterval, async () => {
      outputWarn(getOutputUpdateCLIReminder(newerVersion, true))
    })
    return
  }
  if (getAutoUpgradeEnabled()) return

  if (getCachedInstalledVersionDeprecated()) {
    await runAtMinimumInterval(upgradeNoticeKey, upgradeNoticeInterval, async () => {
      outputWarn(
        outputContent`Shopify CLI ${CLI_KIT_VERSION} is deprecated, and ${newerVersion} is available. Run ${upgradeCommand} to upgrade.`
          .value,
      )
    })
    return
  }
  await runAtMinimumInterval(upgradeNoticeKey, upgradeNoticeInterval, async () => {
    outputWarn(
      outputContent`You're on Shopify CLI ${CLI_KIT_VERSION}, and ${newerVersion} is available. Run ${upgradeCommand} to upgrade.`
        .value,
    )
  })
}

/**
 * Reminds that a project's local CLI is behind. The command runs the project's CLI through the package manager that
 * ran this one, because a plain `shopify` runs a global CLI when there is one. When the latest release needs a newer
 * Node, which a local upgrade doesn't check, the reminder asks to upgrade Node first. The local upgrade installs the
 * latest release whatever its major, so a new major comes with a link to its breaking changes.
 *
 * @param latest - The latest release, newer than the running version.
 */
async function remindToUpgradeLocalCLI(latest: string): Promise<void> {
  // A latest version that another lookup cached waits until prerun's lookup caches its Node range.
  if (!hasCachedLatestCLINodeRange()) return
  // Decided on the range the release declares, as the upgrade target is, even when the range can't be printed: a
  // project's upgrade installs the latest release whatever Node it needs.
  const latestExcludesRunningNode = cachedLatestCLIExcludesRunningNode()
  const nodeRange = getCachedLatestCLINodeRange()
  const upgradeCommand = outputToken.genericShellCommand(localUpgradeCommand(packageManagerFromUserAgent()))
  const isMajor = isMajorVersionChange(CLI_KIT_VERSION, latest)
  await runAtMinimumInterval(upgradeNoticeKey, upgradeNoticeInterval, async () => {
    const where = await whereToUpgradeLocalCLI()
    const reminder = latestExcludesRunningNode
      ? outputContent`Your project uses Shopify CLI ${CLI_KIT_VERSION}. ${releaseNeedsOtherNode(`Shopify CLI ${latest}`, nodeRange)} Upgrade Node, then run ${upgradeCommand}${where} to upgrade it.`
          .value
      : outputContent`Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${latest} is available. Run ${upgradeCommand}${where} to upgrade it.`
          .value
    outputWarn(isMajor ? `${reminder}\n\n${majorVersionNotice(latest)}` : reminder)
  })
}

/**
 * Names the project to upgrade a local CLI in, when the user's folder is outside it or unknown, as when a package
 * manager ran a workspace member's CLI from the workspace root. The package manager runs the upgrade with the CLI of the
 * folder that it runs in, which can be another installation, or none. It finds the project as `shopify upgrade` does,
 * so the upgrade run where this says upgrades that project.
 *
 * @returns ` in <folder>`, or an empty string when the upgrade can run in the user's folder or the project can't be
 * found.
 */
async function whereToUpgradeLocalCLI(): Promise<string> {
  // The folder is only a hint, so a lookup that fails, as on a package.json that the user is editing, leaves it out.
  const projectDirectory = await localProjectDirectory(sniffForPath() ?? cwd()).catch(() => undefined)
  if (!projectDirectory) return ''
  // INIT_CWD names the folder that a package manager started from. `pnpm exec` sets none, and with `--filter` or `-C`
  // runs the CLI in the member's folder, so without it the user's folder is unknown and the hint names the project in
  // full: a path relative to the member's folder would be wrong from where the user is.
  if (!process.env.INIT_CWD) return ` in ${projectDirectory}`
  if (isSubpath(projectDirectory, cwd())) return ''
  return outputContent` in ${outputToken.path(projectDirectory)}`.value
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
    await runAtMinimumInterval(upgradeNoticeKey, upgradeNoticeInterval, async () => {
      outputWarn(`${needs} Upgrade Node to keep getting automatic upgrades.`)
    })
    return
  }
  const supported = getCachedCurrentMajorCLIVersion()
  const offer = !getAutoUpgradeEnabled() && supported && semverLt(CLI_KIT_VERSION, supported) ? supported : undefined
  await runAtMinimumInterval(upgradeNoticeKey, upgradeNoticeInterval, async () => {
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
  const {latest, currentMajor, latestNodeRange, latestExcludesRunningNode} = cached ?? refreshed
  // The package manager upgrades its own installation, which can be older than a copy that the launcher runs.
  const installedVersion = packageManagerCLIVersion() ?? CLI_KIT_VERSION
  if (!latest || !latestExcludesRunningNode || !semverLt(installedVersion, latest)) return undefined
  const needs = releaseNeedsOtherNode(`Version ${latest}`, latestNodeRange)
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
 * Says what a global upgrade asks the package manager for. When a minimum release age holds back the requested
 * release, pnpm installs an exact version anyway or fails, npm fails, and both swap a dist-tag for an older release,
 * which can be older than the installed one. So a package manager with a minimum release age gets a range that starts
 * at the version that the upgrade replaces: it installs the newest release there that the age allows, and otherwise the
 * replaced version or nothing. The range ends at the target, so it needs no check of which Node newer releases support,
 * or, when the release lookup found no newer version, at the latest release, so that a newer release published under
 * another dist-tag stays out of it. When that end isn't newer than the replaced version, the package manager gets
 * exactly the replaced version, which installs as asked or not at all. Only when the lookup failed does the range have
 * no end, so that the package manager can still install a newer release that it finds, as `latest` would.
 *
 * @param holdsBackNewReleases - Whether the package manager has a minimum release age.
 * @param version - The exact version to install, or undefined to install the latest release.
 * @param replacedVersion - The version of the package manager's installation, when the launcher recorded it.
 * @param newestVersion - The version that the upgrade aims for, or the latest release when the release lookup found no
 * newer version. Undefined when the lookup failed.
 * @returns The version, version range or dist-tag to install.
 */
function versionToRequest({
  holdsBackNewReleases,
  version,
  replacedVersion,
  newestVersion,
}: {
  holdsBackNewReleases: boolean
  version: string | undefined
  replacedVersion: string | undefined
  newestVersion: string | undefined
}): string {
  if (!holdsBackNewReleases || !replacedVersion) return version ?? 'latest'
  if (!newestVersion) return `>=${replacedVersion}`
  return semverLt(replacedVersion, newestVersion) ? `>=${replacedVersion} <=${newestVersion}` : replacedVersion
}

/**
 * Says which minimum release age can hold back the release that a global upgrade asks for: pnpm's, which is a day by
 * default, or npm's `min-release-age`, when it's set and `@shopify/cli` isn't exempt from it.
 *
 * @param packageManager - The package manager that installed the CLI.
 * @returns The minimum release age, as the notice about a held-back release words it, or undefined when the package
 * manager installs releases of any age.
 */
async function minimumReleaseAge(packageManager: PackageManager): Promise<string | undefined> {
  if (packageManager === 'pnpm') return 'a day by default'
  const days = packageManager === 'npm' ? await npmMinimumReleaseAgeDays() : undefined
  if (days === undefined) return undefined
  return outputContent`${outputToken.genericShellCommand('min-release-age')}, ${String(days)} ${days === 1 ? 'day' : 'days'}`
    .value
}

/**
 * Reads npm's `min-release-age` as `npm install --global` applies it: `--global` leaves out a project's `.npmrc`.
 *
 * @returns The number of days, or undefined when it isn't set, `@shopify/cli` matches an entry of
 * `min-release-age-exclude`, or npm doesn't say.
 */
async function npmMinimumReleaseAgeDays(): Promise<number | undefined> {
  try {
    const output = await captureOutput('npm', [
      'config',
      'get',
      'min-release-age',
      'min-release-age-exclude',
      '--global',
    ])
    const days = Number(/^min-release-age=(.*)$/m.exec(output)?.[1])
    // npm prints a list as its entries joined by commas, and reads commas in an entry as separators too.
    const exclusions = (/^min-release-age-exclude=(.*)$/m.exec(output)?.[1] ?? '').split(',')
    const exempt = exclusions.some((pattern) => matchGlob('@shopify/cli', pattern.trim()))
    return days > 0 && !exempt ? days : undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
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

/**
 * Says that a release doesn't support the running Node, with the Node range it needs when that range can be printed.
 *
 * @param release - The release, such as `Version 3.90.0`.
 * @param nodeRange - The printable Node range in the release's `engines`, if any.
 * @returns The sentence.
 */
function releaseNeedsOtherNode(release: string, nodeRange: string | undefined): string {
  return nodeRange
    ? `${release} needs Node ${nodeRange}, and this is Node ${process.versions.node}.`
    : `${release} doesn't support Node ${process.versions.node}.`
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

  const cliPackage = await cliDependency()
  const declaredCLIVersion = allDependencies[cliPackage]
  const {optionalDependencies} = packageJson as typeof packageJson & {optionalDependencies?: {[key: string]: string}}
  // An entry in optionalDependencies overrides the one in dependencies, and saving the latest release to dependencies
  // or devDependencies can drop it.
  if (!declaredCLIVersion || optionalDependencies?.[cliPackage] !== undefined) {
    const upgradeCommand = outputToken.genericShellCommand(localUpgradeCommand(packageManagerFromUserAgent()))
    // An empty spec names no version to upgrade from, and the upgrade updates only dependencies and devDependencies.
    const listsCLI = [allDependencies, optionalDependencies, packageJson.peerDependencies].some(
      (declarations) => declarations?.[cliPackage] !== undefined,
    )
    if (listsCLI) {
      outputWarn(
        outputContent`This folder's package.json lists @shopify/cli, but not in a way that ${upgradeCommand} can update, so nothing was upgraded. Update its version in this package.json.`
          .value,
      )
      return {status: 'skipped', reason: 'dependency-not-upgradable', scope: 'local'}
    }
    outputWarn(
      outputContent`This folder's package.json doesn't list @shopify/cli, so nothing was upgraded. Run ${upgradeCommand} in the folder of the package that does.`
        .value,
    )
    return {status: 'skipped', reason: 'dependency-not-found', scope: 'local'}
  }

  // Adding the latest release would overwrite the spec with a registry version.
  if (isProtocolSpec(declaredCLIVersion)) {
    outputInfo(
      `Your project gets Shopify CLI from \`${specWithoutCredentials(declaredCLIVersion)}\` in package.json, so upgrade it there.`,
    )
    return {status: 'skipped', reason: 'dependency-not-upgradable', scope: 'local'}
  }

  // A range or a tag names no version to compare with the latest release, so the running version stands in for it.
  const resolvedCLIVersion = semverValid(declaredCLIVersion) ?? currentVersion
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

/**
 * Whether a package.json dependency spec gets the package from a protocol (`catalog:`, `workspace:`, `npm:`, `file:`,
 * `link:`), a git repository (`git+https:`, `github:user/repo`, `user/repo#ref`), a URL or a path, rather than naming
 * a version, a range or a tag. Versions, ranges and tags never contain `:`, `/` or `\`. As npm does, it also reads a
 * spec that starts with `.` or ends with `.tgz`, `.tar.gz` or `.tar` as a path, such as `..` or `cli.tgz`.
 *
 * @param spec - The dependency's spec in package.json.
 * @returns True when the spec doesn't name a version, a range or a tag.
 */
function isProtocolSpec(spec: string): boolean {
  return /[:/\\]/.test(spec) || spec.startsWith('.') || /\.(?:tgz|tar\.gz|tar)$/i.test(spec)
}

/**
 * Returns a dependency spec without the parts of its URL that can hold credentials, such as a token or a signature: the
 * user, the password and the query. The protocol, the host, the path and the fragment, which names a git commit or tag,
 * stay. A spec that isn't a URL, such as `git@github.com:org/repo.git`, or whose URL has none of those parts, such as
 * `catalog:`, stays as it is.
 *
 * @param spec - The dependency's spec in package.json.
 * @returns The spec to show.
 */
function specWithoutCredentials(spec: string): string {
  // npm gives git the URL after the `git+` prefix, so it's parsed with the rules of its own protocol, such as `https:`.
  const gitPrefix = /^git\+/i.exec(spec)?.[0] ?? ''
  const url = safeParseURL(spec.slice(gitPrefix.length))
  if (!url || (!url.username && !url.password && !url.search)) return spec
  url.username = ''
  url.password = ''
  url.search = ''
  return `${gitPrefix}${url.href}`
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
