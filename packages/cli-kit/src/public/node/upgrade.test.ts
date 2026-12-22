import {isDevelopment, isUnitTest} from './context/local.js'
import BaseCommand from './base-command.js'
import {jsonFlag} from './cli.js'
import {
  currentProcessIsGlobal,
  inferPackageManagerForGlobalCLI,
  getProjectDir,
  getHomebrewCLIFormula,
} from './is-global.js'
import {
  checkForCachedNewVersion,
  checkForNewVersion,
  addNPMDependencies,
  getPackageManager,
  usesWorkspaces,
  packageManagerFromUserAgent,
  PackageManager,
} from './node-package-manager.js'
import {captureOutput, exec} from './system.js'
import {
  cliInstallCommand,
  getOutputUpdateCLIReminder,
  hasBlockingAutoUpgradeNotification,
  runCLIUpgrade,
  upgradeCLI,
  versionToAutoUpgrade,
  warnIfUpgradeAvailable,
} from './upgrade.js'
import {Notification, fetchNotifications} from './notifications-system.js'
import {globalCLIVersion, isPreReleaseVersion, availableHomebrewCLIVersion} from './version.js'
import {mockAndCaptureOutput} from './testing/output.js'
import {unstyled} from './output.js'
import {AbortError} from './error.js'
import {inTemporaryDirectory, mkdir, writeFile} from './fs.js'
import {cwd, dirname, joinPath} from './path.js'
import {LocalStorage} from './local-storage.js'
import {runsUnattended} from '../../private/node/context/unattended.js'
import {getAutoUpgradeEnabled, runAtMinimumInterval, type ConfSchema} from '../../private/node/conf-store.js'
import {upgradeNoticeInterval, upgradeNoticeKey} from '../../private/node/constants.js'
import {
  cachedLatestCLIExcludesRunningNode,
  checkForCLIVersions,
  getCachedCurrentMajorCLIVersion,
  getCachedLatestCLINodeRange,
  hasCachedLatestCLINodeRange,
} from '../../private/node/cli-version-check.js'
import {getCLIVersionCachedSince} from '../../private/node/cli-version-cache.js'
import {getCachedInstalledVersionDeprecated} from '../../private/node/installed-version-status.js'
import {CLI_KIT_VERSION} from '../common/version.js'
import {Config, Flags} from '@oclif/core'
import {SemVer} from 'semver'
import {vi, describe, test, expect, beforeEach, afterEach, onTestFinished} from 'vitest'

vi.mock('./notifications-system.js', async (importOriginal) => {
  const actual: any = await importOriginal()
  return {
    ...actual,
    fetchNotifications: vi.fn(),
  }
})
vi.mock('./context/local.js')
vi.mock('./is-global.js')
vi.mock('./node-package-manager.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./node-package-manager.js')>()),
  checkForCachedNewVersion: vi.fn(),
  checkForNewVersion: vi.fn(),
  addNPMDependencies: vi.fn(),
  getPackageManager: vi.fn(),
  usesWorkspaces: vi.fn(),
  packageManagerFromUserAgent: vi.fn(),
}))
vi.mock('./system.js')
vi.mock('../../private/node/conf-store.js')
vi.mock('../../private/node/cli-version-check.js')
vi.mock('../../private/node/cli-version-cache.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../private/node/cli-version-cache.js')>()),
  getCLIVersionCachedSince: vi.fn(),
}))
vi.mock('../../private/node/installed-version-status.js')
vi.mock('../../private/node/context/unattended.js')
vi.mock('./version.js', async (importOriginal) => {
  const actual: any = await importOriginal()
  return {
    ...actual,
    isPreReleaseVersion: vi.fn(() => false),
    globalCLIVersion: vi.fn(),
    availableHomebrewCLIVersion: vi.fn(),
  }
})

beforeEach(() => vi.mocked(getHomebrewCLIFormula).mockReturnValue('shopify-cli'))

/**
 * Records the version that the package manager installed, as a launcher does, until the test finishes.
 *
 * @param version - The version that the package manager installed.
 */
function launchFromPackageManagerVersion(version: string): void {
  const launchContextKey = Symbol.for('shopify.cli.launch-context')
  ;(globalThis as {[key: symbol]: unknown})[launchContextKey] = {
    schema: 1,
    installed: {version, directory: '/usr/local/lib/node_modules/@shopify/cli'},
    selected: {version: CLI_KIT_VERSION, directory: '/home/user/.cache/copy', source: 'copy'},
  }
  onTestFinished(() => {
    delete (globalThis as {[key: symbol]: unknown})[launchContextKey]
  })
}

/**
 * What `npm config get` prints for npm's minimum release age and the packages exempt from it.
 *
 * @param minimumReleaseAge - The value of `min-release-age`.
 * @param exclusions - The entries of `min-release-age-exclude`, joined by commas.
 * @returns The output.
 */
function npmReleaseAgeConfig(minimumReleaseAge: string, exclusions = ''): string {
  return `min-release-age=${minimumReleaseAge}\nmin-release-age-exclude=${exclusions}`
}

/**
 * Runs a callback with the CLI's script, folder and INIT_CWD as a package manager gives them.
 *
 * @param launch - The path of the CLI's script, the process's folder, and the folder that the package manager started
 * from, or undefined when it names none.
 * @param callback - The callback.
 * @returns What the callback returns.
 */
async function launchedFrom<T>(
  launch: {scriptPath: string; workingDirectory: string; initialDirectory?: string},
  callback: () => Promise<T>,
): Promise<T> {
  const argv = process.argv
  process.argv = ['node', launch.scriptPath]
  const processCwd = vi.spyOn(process, 'cwd').mockReturnValue(launch.workingDirectory)
  vi.stubEnv('INIT_CWD', launch.initialDirectory)
  try {
    return await callback()
  } finally {
    process.argv = argv
    processCwd.mockRestore()
  }
}

describe('cliInstallCommand', () => {
  beforeEach(() => {
    // Mock isDevelopment to return false by default (not in CLI development mode)
    vi.mocked(isDevelopment).mockReturnValue(false)
  })

  test('says to install globally via npm if the current process is globally installed and no package manager is provided', () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')

    // When
    const got = cliInstallCommand('latest')

    // Then
    expect(got).toMatchInlineSnapshot(`
      "npm install -g @shopify/cli@latest"
    `)
  })

  test('says to install globally via yarn if the current process is globally installed and yarn is the global package manager', () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(packageManagerFromUserAgent).mockReturnValue('unknown')
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('yarn')

    // When
    const got = cliInstallCommand('latest')

    // Then
    expect(got).toMatchInlineSnapshot(`
      "yarn global add @shopify/cli@latest"
    `)
  })

  test('says to install globally via npm if the current process is globally installed and npm is the global package manager', () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(packageManagerFromUserAgent).mockReturnValue('unknown')
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')

    // When
    const got = cliInstallCommand('latest')

    // Then
    expect(got).toMatchInlineSnapshot(`
      "npm install -g @shopify/cli@latest"
    `)
  })

  test('says to install globally via pnpm if the current process is globally installed and pnpm is the global package manager', () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(packageManagerFromUserAgent).mockReturnValue('unknown')
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')

    // When
    const got = cliInstallCommand('latest')

    // Then
    expect(got).toMatchInlineSnapshot(`
      "pnpm add -g @shopify/cli@latest"
    `)
  })

  test('installs the requested version instead of latest when one is given', () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')

    // When
    const got = cliInstallCommand('4.8.5')

    // Then
    expect(got).toBe('pnpm add -g @shopify/cli@4.8.5')
  })

  test('keeps the versioned Homebrew formula in the install command', () => {
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
    vi.mocked(getHomebrewCLIFormula).mockReturnValue('shopify-cli@4')

    expect(cliInstallCommand('4.10.1')).toBe('brew upgrade shopify-cli@4')
  })

  test('returns undefined if the current process is locally installed', () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)

    // When
    const got = cliInstallCommand('latest')

    // Then
    expect(got).toBeUndefined()
  })
})
describe('getOutputUpdateCLIReminder', () => {
  test('offers a separate formula and command for a new Homebrew major', () => {
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
    vi.mocked(getHomebrewCLIFormula).mockReturnValue('shopify-cli@4')

    const message = getOutputUpdateCLIReminder('6.0.0', true)

    expect(message).toContain('brew install shopify-cli@6')
    expect(message).toContain('Use shopify6 to run this major.')
    expect(message).not.toContain('brew upgrade shopify-cli@4')
  })

  test('pins the upgrade command to the version shown in the reminder', () => {
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')

    const message = getOutputUpdateCLIReminder('4.8.5')

    expect(message).toContain('Version 4.8.5 available!')
    expect(message).toContain('npm install -g @shopify/cli@4.8.5')
    expect(message).not.toContain('@latest')
  })

  test('returns a basic upgrade message for a minor version bump', () => {
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')

    const message = getOutputUpdateCLIReminder('3.91.0')

    expect(message).toContain('3.91.0')
    expect(message).toContain('brew upgrade shopify-cli')
    expect(message).not.toContain('major version')
  })

  test('appends the GitHub release URL for a major version bump', () => {
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')

    const message = getOutputUpdateCLIReminder('4.0.0', true)

    expect(message).toContain('4.0.0')
    expect(message).toContain('brew upgrade shopify-cli')
    expect(message).toContain('major version')
    expect(message).toContain('https://github.com/Shopify/cli/releases/tag/4.0.0')
  })

  test('does not append the release URL for a minor version bump even when isMajor is false', () => {
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')

    const message = getOutputUpdateCLIReminder('3.91.0', false)

    expect(message).not.toContain('major version')
    expect(message).not.toContain('releases/tag')
  })
})

describe('runCLIUpgrade', () => {
  beforeEach(() => {
    // Mock isDevelopment to return false by default (not in CLI development mode)
    vi.mocked(isDevelopment).mockReturnValue(false)
    // context/local.js is auto-mocked; restore isUnitTest so rendered banners are collected
    // by mockAndCaptureOutput instead of printed to the real console.
    vi.mocked(isUnitTest).mockReturnValue(true)
    // By default the post-install verification finds the current version installed,
    // which counts as success when no newer version was cached.
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
  })

  test('runs the install command via exec for a global npm install', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(exec).mockResolvedValue()

    // When
    await runCLIUpgrade()

    // Then
    expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', '@shopify/cli@latest'], {stdio: 'inherit'})
  })

  test('runs the install command via exec for a global yarn install', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('yarn')
    vi.mocked(exec).mockResolvedValue()

    // When
    await runCLIUpgrade()

    // Then
    expect(exec).toHaveBeenCalledWith('yarn', ['global', 'add', '@shopify/cli@latest'], {stdio: 'inherit'})
  })

  test('runs the install command via exec for a global homebrew install', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
    vi.mocked(exec).mockResolvedValue()

    // When
    await runCLIUpgrade()

    // Then
    expect(exec).toHaveBeenCalledWith('brew', ['upgrade', 'shopify-cli'], {stdio: 'inherit'})
  })

  test('keeps the checked Homebrew metadata during an automatic upgrade', async () => {
    const version = new SemVer(CLI_KIT_VERSION).inc('patch').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
    vi.mocked(globalCLIVersion).mockResolvedValue(version)

    await runCLIUpgrade({autoupgrade: true, version})

    expect(exec).toHaveBeenCalledWith('brew', ['upgrade', 'shopify-cli'], {
      stdio: 'inherit',
      env: {HOMEBREW_NO_AUTO_UPDATE: '1'},
    })
  })

  test('upgrades and verifies the selected Homebrew major', async () => {
    const major = new SemVer(CLI_KIT_VERSION).major
    const version = new SemVer(CLI_KIT_VERSION).inc('patch').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
    vi.mocked(getHomebrewCLIFormula).mockReturnValue(`shopify-cli@${major}`)
    vi.mocked(globalCLIVersion).mockResolvedValue(version)

    await runCLIUpgrade({autoupgrade: true, version})

    expect(exec).toHaveBeenCalledWith('brew', ['upgrade', `shopify-cli@${major}`], {
      stdio: 'inherit',
      env: {HOMEBREW_NO_AUTO_UPDATE: '1'},
    })
    expect(globalCLIVersion).toHaveBeenCalledWith(`shopify${major}`)
  })

  test('verifies a manual versioned Homebrew upgrade against its formula instead of latest', async () => {
    const major = new SemVer(CLI_KIT_VERSION).major
    const version = new SemVer(CLI_KIT_VERSION).inc('patch').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
    vi.mocked(getHomebrewCLIFormula).mockReturnValue(`shopify-cli@${major}`)
    vi.mocked(checkForNewVersion).mockResolvedValue(new SemVer(CLI_KIT_VERSION).inc('major').version)
    vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(version)
    vi.mocked(globalCLIVersion).mockResolvedValue(version)

    await expect(runCLIUpgrade()).resolves.toBeUndefined()
    expect(globalCLIVersion).toHaveBeenCalledWith(`shopify${major}`)
  })

  test('does not announce a version change when the Homebrew formula is at the running version', async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
    vi.mocked(getHomebrewCLIFormula).mockReturnValue('shopify-cli')
    vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    await expect(runCLIUpgrade()).resolves.toBeUndefined()
    expect(outputMock.info()).not.toContain('New version of Shopify CLI available!')
    expect(outputMock.info()).toContain('Upgrading Shopify CLI by running: `brew upgrade shopify-cli`...')
    expect(outputMock.info()).toContain('Shopify CLI is up to date.')
  })

  test("says that the CLI is up to date instead of announcing a new version when there's none", async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    await runCLIUpgrade()

    expect(outputMock.info()).not.toContain('New version of Shopify CLI available!')
    expect(outputMock.info()).not.toContain('Shopify CLI upgraded.')
    expect(outputMock.info()).toContain('Shopify CLI is up to date.')
    expect(outputMock.info()).toContain(`You're on version ${CLI_KIT_VERSION}.`)
  })

  test.each<[PackageManager, string[]]>([
    ['npm', ['install', '-g']],
    ['yarn', ['global', 'add']],
    ['bun', ['install', '-g']],
  ])(
    'installs exactly the requested version with %s, not latest, when the auto-upgrade hook passes one',
    async (packageManager, installArgs) => {
      // Given: the cache already knows about a newer major, but the hook vetted a minor.
      // Derived from CLI_KIT_VERSION so the test keeps working after release bumps.
      const vettedVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
      const nextMajorVersion = new SemVer(CLI_KIT_VERSION).inc('major').version
      // The launcher recorded the installed version, where pnpm would get a range.
      launchFromPackageManagerVersion('3.59.0')
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue(packageManager)
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(checkForNewVersion).mockResolvedValue(nextMajorVersion)
      vi.mocked(globalCLIVersion).mockResolvedValue(vettedVersion)
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()

      // When
      await runCLIUpgrade({autoupgrade: true, version: vettedVersion})

      // Then
      expect(exec).toHaveBeenCalledWith(packageManager, [...installArgs, `@shopify/cli@${vettedVersion}`], {
        stdio: 'inherit',
      })
      expect(outputMock.info()).toContain(`(${CLI_KIT_VERSION} → ${vettedVersion})`)
      expect(outputMock.info()).not.toContain(nextMajorVersion)
      expect(checkForNewVersion).not.toHaveBeenCalled()
      expect(outputMock.info()).toContain(`You're now on version ${vettedVersion}`)
    },
  )

  test.each([
    {newestRelease: 'supports the running Node', nodeRange: `>=${process.versions.node}`},
    {newestRelease: 'needs a newer Node', nodeRange: `>${process.versions.node}`},
    {newestRelease: "doesn't say which Node it needs", nodeRange: undefined},
  ])(
    'asks pnpm for a release from the installed version to the requested one when the newest release $newestRelease',
    async ({nodeRange}) => {
      // Given: the launcher runs a newer copy than the version that pnpm installed.
      const packageManagerVersion = '3.59.0'
      const vettedVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
      const range = `>=${packageManagerVersion} <=${vettedVersion}`
      launchFromPackageManagerVersion(packageManagerVersion)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
      vi.mocked(hasCachedLatestCLINodeRange).mockReturnValue(nodeRange !== undefined)
      vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(nodeRange)
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(vettedVersion)
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()

      // When
      await runCLIUpgrade({autoupgrade: true, version: vettedVersion})

      // Then: pnpm gets the range as one argument, and the command shown quotes it, so that it works when pasted.
      expect(exec).toHaveBeenCalledWith('pnpm', ['add', '-g', `@shopify/cli@${range}`], {stdio: 'inherit'})
      expect(outputMock.info()).toContain(`(${CLI_KIT_VERSION} → ${vettedVersion})`)
      expect(outputMock.info()).toContain(`Now upgrading by running: \`pnpm add -g "@shopify/cli@${range}"\``)
      expect(outputMock.info()).toContain(`You're now on version ${vettedVersion}`)
    },
  )

  test.each([
    {
      target: 'latest',
      latestNodeRange: `>=${process.versions.node}`,
      latestExcludesRunningNode: false,
      targetVersion: new SemVer(CLI_KIT_VERSION).inc('minor').version,
    },
    {
      target: 'the newest release that supports the running Node',
      latestNodeRange: `>${process.versions.node}`,
      latestExcludesRunningNode: true,
      targetVersion: new SemVer(CLI_KIT_VERSION).inc('patch').version,
    },
  ])(
    'asks pnpm for a release from the installed version to $target when the upgrade runs by hand',
    async ({latestNodeRange, latestExcludesRunningNode, targetVersion}) => {
      // Given
      const packageManagerVersion = '3.59.0'
      const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
      const range = `>=${packageManagerVersion} <=${targetVersion}`
      launchFromPackageManagerVersion(packageManagerVersion)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
      vi.mocked(checkForCLIVersions).mockResolvedValue({
        latest,
        currentMajor: targetVersion,
        latestNodeRange,
        latestExcludesRunningNode,
      })
      vi.mocked(checkForNewVersion).mockResolvedValue(latest)
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(targetVersion)

      // When
      await runCLIUpgrade()

      // Then
      expect(exec).toHaveBeenCalledWith('pnpm', ['add', '-g', `@shopify/cli@${range}`], {stdio: 'inherit'})
    },
  )

  test("asks pnpm for exactly the requested version when the launcher didn't record the version that pnpm installed", async () => {
    // Given: the newest release supports the running Node, which doesn't change the request.
    const vettedVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
    vi.mocked(hasCachedLatestCLINodeRange).mockReturnValue(true)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(`>=${process.versions.node}`)
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(globalCLIVersion).mockResolvedValue(vettedVersion)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await runCLIUpgrade({autoupgrade: true, version: vettedVersion})

    // Then
    expect(exec).toHaveBeenCalledWith('pnpm', ['add', '-g', `@shopify/cli@${vettedVersion}`], {stdio: 'inherit'})
    expect(outputMock.info()).toContain(`Now upgrading by running: \`pnpm add -g @shopify/cli@${vettedVersion}\``)
    expect(outputMock.info()).toContain(`You're now on version ${vettedVersion}`)
  })

  test.each([
    {
      installs: 'a release older than the requested one',
      installedVersion: new SemVer(CLI_KIT_VERSION).inc('patch').version,
      changed: true,
    },
    {installs: 'the version it replaced', installedVersion: CLI_KIT_VERSION, changed: false},
  ])(
    'counts it as a success when pnpm installs $installs from the range it was asked for, and says that its minimum release age may have held the requested one back',
    async ({installedVersion, changed}) => {
      // Given
      const vettedVersion = new SemVer(CLI_KIT_VERSION).inc('patch').inc('patch').version
      launchFromPackageManagerVersion(CLI_KIT_VERSION)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(installedVersion)
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()

      // When
      const result = await upgradeCLI({autoupgrade: true, version: vettedVersion})

      // Then
      expect(exec).toHaveBeenCalledWith('pnpm', ['add', '-g', `@shopify/cli@>=${CLI_KIT_VERSION} <=${vettedVersion}`], {
        stdio: 'inherit',
      })
      expect(result).toEqual({
        status: 'success',
        changed,
        scope: 'global',
        previousVersion: CLI_KIT_VERSION,
        version: installedVersion,
        packageManager: 'pnpm',
      })
      expect(outputMock.info()).toContain(
        `${vettedVersion} is newer, but pnpm's minimum release age (a day by default) may have held it back. Run \`shopify upgrade\` again later.`,
      )
    },
  )

  test.each<[PackageManager, string[]]>([
    ['pnpm', ['add', '-g']],
    ['npm', ['install', '-g']],
  ])(
    "fails when %s with a minimum release age doesn't install the exact version it was asked for",
    async (packageManager, installArgs) => {
      // Given: the launcher didn't record the version that the package manager installed, so it gets the exact
      // version, which a minimum release age can't swap for an older release.
      const vettedVersion = new SemVer(CLI_KIT_VERSION).inc('patch').version
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue(packageManager)
      vi.mocked(captureOutput).mockResolvedValue(npmReleaseAgeConfig('3'))
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()

      // When/Then
      await expect(upgradeCLI({autoupgrade: true, version: vettedVersion})).rejects.toThrow(
        `Expected to be on version ${vettedVersion}, but version ${CLI_KIT_VERSION} is now installed`,
      )
      expect(exec).toHaveBeenCalledWith(packageManager, [...installArgs, `@shopify/cli@${vettedVersion}`], {
        stdio: 'inherit',
      })
      expect(outputMock.info()).not.toContain('may have held it back')
    },
  )

  test('fails when pnpm installs an older version than the one it replaced', async () => {
    // Given
    const vettedVersion = new SemVer(CLI_KIT_VERSION).inc('patch').version
    launchFromPackageManagerVersion(CLI_KIT_VERSION)
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(globalCLIVersion).mockResolvedValue('3.94.3')

    // When/Then
    await expect(upgradeCLI({autoupgrade: true, version: vettedVersion})).rejects.toThrow(
      `Expected to be on version ${CLI_KIT_VERSION}, but version 3.94.3 is now installed`,
    )
  })

  test.each([
    {upgrade: 'the automatic upgrade', automatic: true},
    {upgrade: '`shopify upgrade`', automatic: false},
  ])(
    'asks npm for a release from the installed version to the target in $upgrade when its minimum release age is set',
    async ({automatic}) => {
      // Given
      const packageManagerVersion = '3.59.0'
      const targetVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
      const range = `>=${packageManagerVersion} <=${targetVersion}`
      launchFromPackageManagerVersion(packageManagerVersion)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
      vi.mocked(captureOutput).mockResolvedValue(npmReleaseAgeConfig('3'))
      vi.mocked(checkForNewVersion).mockResolvedValue(targetVersion)
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(targetVersion)

      // When
      await upgradeCLI(automatic ? {autoupgrade: true, version: targetVersion} : {})

      // Then: npm reads its settings as its global install does, and gets the range as one argument.
      expect(captureOutput).toHaveBeenCalledWith('npm', [
        'config',
        'get',
        'min-release-age',
        'min-release-age-exclude',
        '--global',
      ])
      expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', `@shopify/cli@${range}`], {stdio: 'inherit'})
    },
  )

  test.each([
    {setting: '3', releaseAge: '3 days'},
    {setting: '1', releaseAge: '1 day'},
  ])(
    'counts it as a success when npm installs an older release than the target, and says that a minimum release age of $releaseAge may have held the target back',
    async ({setting, releaseAge}) => {
      // Given
      const packageManagerVersion = '3.59.0'
      const installedVersion = new SemVer(CLI_KIT_VERSION).inc('patch').version
      const targetVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
      launchFromPackageManagerVersion(packageManagerVersion)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
      vi.mocked(captureOutput).mockResolvedValue(npmReleaseAgeConfig(setting))
      vi.mocked(checkForNewVersion).mockResolvedValue(targetVersion)
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(installedVersion)
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()

      // When
      const result = await upgradeCLI()

      // Then
      expect(result).toEqual({
        status: 'success',
        changed: true,
        scope: 'global',
        previousVersion: packageManagerVersion,
        version: installedVersion,
        packageManager: 'npm',
      })
      expect(outputMock.info()).toContain(
        `${targetVersion} is newer, but npm's minimum release age (\`min-release-age\`, ${releaseAge}) may have held it back. Run \`shopify upgrade\` again later.`,
      )
    },
  )

  test('fails when npm with a minimum release age installs an older version than the one it replaced', async () => {
    // Given
    const packageManagerVersion = new SemVer(CLI_KIT_VERSION).inc('patch').version
    const targetVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
    launchFromPackageManagerVersion(packageManagerVersion)
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(captureOutput).mockResolvedValue(npmReleaseAgeConfig('3'))
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)

    // When/Then
    await expect(upgradeCLI({autoupgrade: true, version: targetVersion})).rejects.toThrow(
      `Expected to be on version ${packageManagerVersion}, but version ${CLI_KIT_VERSION} is now installed`,
    )
  })

  test.each([
    {setting: "isn't set", npmConfig: npmReleaseAgeConfig('null')},
    {setting: 'is 0', npmConfig: npmReleaseAgeConfig('0')},
    {setting: "isn't readable", npmConfig: 'unexpected output'},
    {setting: "can't be read", npmConfig: new Error('npm failed')},
    {setting: 'exempts @shopify/cli', npmConfig: npmReleaseAgeConfig('3', 'other-package,@shopify/cli')},
    {setting: 'exempts @shopify/cli with a pattern', npmConfig: npmReleaseAgeConfig('3', '@shopify/*')},
  ])(
    'asks npm for exactly the requested version, and expects it, when its minimum release age $setting',
    async ({npmConfig}) => {
      // Given
      const targetVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
      launchFromPackageManagerVersion('3.59.0')
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
      if (npmConfig instanceof Error) vi.mocked(captureOutput).mockRejectedValue(npmConfig)
      else vi.mocked(captureOutput).mockResolvedValue(npmConfig)
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)

      // When/Then
      await expect(upgradeCLI({autoupgrade: true, version: targetVersion})).rejects.toThrow(
        `Expected to be on version ${targetVersion}, but version ${CLI_KIT_VERSION} is now installed`,
      )
      expect(captureOutput).toHaveBeenCalledOnce()
      expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', `@shopify/cli@${targetVersion}`], {stdio: 'inherit'})
    },
  )

  test.each<PackageManager>(['pnpm', 'yarn', 'bun', 'homebrew'])(
    "doesn't read npm's settings when the CLI was installed with %s",
    async (packageManager) => {
      // Given
      const vettedVersion = new SemVer(CLI_KIT_VERSION).inc('patch').version
      launchFromPackageManagerVersion('3.59.0')
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue(packageManager)
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(vettedVersion)

      // When
      await upgradeCLI({autoupgrade: true, version: vettedVersion})

      // Then
      expect(captureOutput).not.toHaveBeenCalled()
    },
  )

  test.each<{
    packageManager: PackageManager
    installArgs: string[]
    lookup: string
    request: string
    newerVersion?: string
    versionRange: string
  }>([
    {
      packageManager: 'pnpm',
      installArgs: ['add', '-g'],
      lookup: 'fails',
      request: 'a range with no end',
      versionRange: `>=${CLI_KIT_VERSION}`,
    },
    {
      packageManager: 'npm',
      installArgs: ['install', '-g'],
      lookup: 'fails',
      request: 'a range with no end',
      versionRange: `>=${CLI_KIT_VERSION}`,
    },
    {
      packageManager: 'pnpm',
      installArgs: ['add', '-g'],
      lookup: 'finds the target',
      request: 'a range that ends at the target',
      newerVersion: new SemVer(CLI_KIT_VERSION).inc('minor').version,
      versionRange: `>=${CLI_KIT_VERSION} <=${new SemVer(CLI_KIT_VERSION).inc('minor').version}`,
    },
    {
      packageManager: 'npm',
      installArgs: ['install', '-g'],
      lookup: 'finds the target',
      request: 'a range that ends at the target',
      newerVersion: new SemVer(CLI_KIT_VERSION).inc('minor').version,
      versionRange: `>=${CLI_KIT_VERSION} <=${new SemVer(CLI_KIT_VERSION).inc('minor').version}`,
    },
  ])(
    'asks $packageManager with a minimum release age for $request when the release lookup of `shopify upgrade` $lookup',
    async ({packageManager, installArgs, newerVersion, versionRange}) => {
      // Given: the package manager finds a newer release than the installed one. A failed lookup finds no newer
      // version, and caches no latest release, so none was cached since the lookup started.
      const installedVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
      launchFromPackageManagerVersion(CLI_KIT_VERSION)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue(packageManager)
      vi.mocked(captureOutput).mockResolvedValue(npmReleaseAgeConfig('3'))
      vi.mocked(checkForNewVersion).mockResolvedValue(newerVersion)
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(installedVersion)
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()

      // When
      const result = await upgradeCLI()

      // Then: the range is one argument, and the command shown quotes it.
      expect(exec).toHaveBeenCalledWith(packageManager, [...installArgs, `@shopify/cli@${versionRange}`], {
        stdio: 'inherit',
      })
      expect(outputMock.info()).toContain(
        `\`${[packageManager, ...installArgs].join(' ')} "@shopify/cli@${versionRange}"\``,
      )
      expect(result).toMatchObject({status: 'success', changed: true, version: installedVersion})
      expect(outputMock.info()).not.toContain('may have held it back')
    },
  )

  test.each<{
    packageManager: PackageManager
    installArgs: string[]
    latest: string
    requests: string
    packageManagerVersion: string
    latestVersion: string
    request: string
    changed: boolean
  }>([
    {
      packageManager: 'npm',
      installArgs: ['install', '-g'],
      latest: 'is the installed version',
      requests: 'exactly the installed version',
      packageManagerVersion: CLI_KIT_VERSION,
      latestVersion: CLI_KIT_VERSION,
      request: CLI_KIT_VERSION,
      changed: false,
    },
    {
      packageManager: 'pnpm',
      installArgs: ['add', '-g'],
      latest: 'is the installed version',
      requests: 'exactly the installed version',
      packageManagerVersion: CLI_KIT_VERSION,
      latestVersion: CLI_KIT_VERSION,
      request: CLI_KIT_VERSION,
      changed: false,
    },
    {
      packageManager: 'npm',
      installArgs: ['install', '-g'],
      latest: 'is older than the installed version',
      requests: 'exactly the installed version',
      packageManagerVersion: CLI_KIT_VERSION,
      latestVersion: '3.59.0',
      request: CLI_KIT_VERSION,
      changed: false,
    },
    {
      packageManager: 'npm',
      installArgs: ['install', '-g'],
      latest: 'is newer than the installed version, and the launcher runs it',
      requests: 'a range that ends at the latest release',
      packageManagerVersion: '3.59.0',
      latestVersion: CLI_KIT_VERSION,
      request: `>=3.59.0 <=${CLI_KIT_VERSION}`,
      changed: true,
    },
  ])(
    'asks $packageManager with a minimum release age for $requests when the registry says that the latest release $latest',
    async ({packageManager, installArgs, packageManagerVersion, latestVersion, request, changed}) => {
      // Given: the registry answered, so the release lookup of `shopify upgrade` found no version newer than the running
      // one, and cached the latest release while it ran.
      let lookedUpAt = 0
      launchFromPackageManagerVersion(packageManagerVersion)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue(packageManager)
      vi.mocked(captureOutput).mockResolvedValue(npmReleaseAgeConfig('3'))
      vi.mocked(checkForNewVersion).mockImplementation(async () => {
        lookedUpAt = Date.now()
        return undefined
      })
      vi.mocked(getCLIVersionCachedSince).mockImplementation((since) =>
        since <= lookedUpAt ? latestVersion : undefined,
      )
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()

      // When
      const result = await upgradeCLI()

      // Then: the lookup asked the registry instead of reading a cached answer, and only what it cached ends the range.
      expect(checkForNewVersion).toHaveBeenCalledWith('@shopify/cli', CLI_KIT_VERSION, {cacheExpiryInHours: 0})
      expect(exec).toHaveBeenCalledWith(packageManager, [...installArgs, `@shopify/cli@${request}`], {stdio: 'inherit'})
      expect(result).toMatchObject({status: 'success', changed, version: CLI_KIT_VERSION})
      expect(outputMock.info()).not.toContain('may have held it back')
    },
  )

  test.each<[PackageManager, string[]]>([
    ['npm', ['install', '-g']],
    ['yarn', ['global', 'add']],
    ['bun', ['install', '-g']],
  ])(
    'asks %s without a minimum release age for latest when the release lookup finds no newer version',
    async (packageManager, installArgs) => {
      // Given
      launchFromPackageManagerVersion(CLI_KIT_VERSION)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue(packageManager)
      vi.mocked(captureOutput).mockResolvedValue(npmReleaseAgeConfig('null'))
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(exec).mockResolvedValue()

      // When
      await upgradeCLI()

      // Then
      expect(exec).toHaveBeenCalledWith(packageManager, [...installArgs, '@shopify/cli@latest'], {stdio: 'inherit'})
    },
  )

  test('throws an error when cliInstallCommand returns undefined', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    // 'unknown' is returned by inferPackageManagerForGlobalCLI for local installs
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('unknown' as PackageManager)

    // When/Then
    await expect(runCLIUpgrade()).rejects.toThrow('Could not determine the package manager')
  })

  test('does nothing when running in development mode for local install (SHOPIFY_ENV=development)', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(isDevelopment).mockReturnValue(true)

    // When
    await runCLIUpgrade()

    // Then
    expect(exec).not.toHaveBeenCalled()
  })

  test('skips project-local upgrade when called from the auto-upgrade postrun hook', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)

    // When
    await runCLIUpgrade({autoupgrade: true})

    // Then
    expect(exec).not.toHaveBeenCalled()
  })

  test('reports the verified installed version on success', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(checkForNewVersion).mockResolvedValue('4.7.1')
    vi.mocked(globalCLIVersion).mockResolvedValue('4.7.1')
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await runCLIUpgrade()

    // Then
    expect(outputMock.info()).toContain("You're now on version 4.7.1")
  })

  test('throws when the install lands an older version than expected (e.g. a stale private registry)', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(checkForNewVersion).mockResolvedValue('4.7.1')
    vi.mocked(globalCLIVersion).mockResolvedValue('3.94.3')
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When/Then
    await expect(runCLIUpgrade()).rejects.toThrow(
      'Expected to be on version 4.7.1, but version 3.94.3 is now installed',
    )
    expect(checkForNewVersion).toHaveBeenCalledWith('@shopify/cli', CLI_KIT_VERSION, {cacheExpiryInHours: 24})
    expect(outputMock.info()).not.toContain('Shopify CLI upgraded')
  })

  test.each([
    ['pnpm', "pnpm doesn't install releases newer than its minimum-release-age setting"],
    ['npm', 'Your package manager may be holding back new releases with a minimum release age setting'],
  ] as const)(
    'says that %s can hold back a new release instead of blaming only the registry',
    async (packageManager, hint) => {
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue(packageManager)
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(checkForNewVersion).mockResolvedValue('4.7.1')
      vi.mocked(globalCLIVersion).mockResolvedValue('3.94.3')

      await expect(runCLIUpgrade()).rejects.toMatchObject({tryMessage: expect.stringContaining(hint)})
    },
  )

  test('throws when the install leaves the CLI on the current version instead of the expected one', async () => {
    // Given
    // Derived from CLI_KIT_VERSION rather than hardcoded, so this keeps exercising the
    // "the install was a no-op" branch after a release bumps the current version.
    const expectedVersion = new SemVer(CLI_KIT_VERSION).inc('patch').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(checkForNewVersion).mockResolvedValue(expectedVersion)
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)

    // When/Then
    await expect(runCLIUpgrade()).rejects.toThrow(
      `Expected to be on version ${expectedVersion}, but version ${CLI_KIT_VERSION} is now installed`,
    )
  })

  test('installs the newest release that supports the running Node when latest needs a newer one', async () => {
    // Given
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    const supportedVersion = new SemVer(CLI_KIT_VERSION).inc('patch').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(checkForCLIVersions).mockResolvedValue({
      latest,
      currentMajor: supportedVersion,
      latestNodeRange: `>${process.versions.node}`,
      latestExcludesRunningNode: true,
    })
    vi.mocked(globalCLIVersion).mockResolvedValue(supportedVersion)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await runCLIUpgrade()

    // Then
    expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', `@shopify/cli@${supportedVersion}`], {stdio: 'inherit'})
    expect(outputMock.info()).toContain(
      `Version ${latest} needs Node >${process.versions.node}, and this is Node ${process.versions.node}.`,
    )
    expect(checkForNewVersion).not.toHaveBeenCalled()
  })

  test("installs the newest release that supports the running Node when only the package manager's version is older", async () => {
    // Given
    const launchContextKey = Symbol.for('shopify.cli.launch-context')
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    ;(globalThis as {[key: symbol]: unknown})[launchContextKey] = {
      schema: 1,
      installed: {version: '3.59.0', directory: '/usr/local/lib/node_modules/@shopify/cli'},
      selected: {version: CLI_KIT_VERSION, directory: '/home/user/.cache/copy', source: 'copy'},
    }
    try {
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
      vi.mocked(exec).mockResolvedValue()
      vi.mocked(checkForCLIVersions).mockResolvedValue({
        latest,
        currentMajor: CLI_KIT_VERSION,
        latestNodeRange: `>${process.versions.node}`,
        latestExcludesRunningNode: true,
      })
      vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)

      // When
      await runCLIUpgrade()

      // Then
      expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', `@shopify/cli@${CLI_KIT_VERSION}`], {
        stdio: 'inherit',
      })
    } finally {
      delete (globalThis as {[key: symbol]: unknown})[launchContextKey]
    }
  })

  test('says which Node latest needs instead of upgrading when no newer release supports the running Node', async () => {
    // Given
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(checkForCLIVersions).mockResolvedValue({
      latest,
      currentMajor: CLI_KIT_VERSION,
      latestNodeRange: `>${process.versions.node}`,
      latestExcludesRunningNode: true,
    })

    // When/Then
    await expect(runCLIUpgrade()).rejects.toThrow(
      `Version ${latest} needs Node >${process.versions.node}, and this is Node ${process.versions.node}.`,
    )
    expect(exec).not.toHaveBeenCalled()
  })

  test('installs latest when it supports the running Node', async () => {
    // Given
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(checkForCLIVersions).mockResolvedValue({
      latest,
      currentMajor: latest,
      latestNodeRange: `>=${process.versions.node}`,
      latestExcludesRunningNode: false,
    })
    vi.mocked(checkForNewVersion).mockResolvedValue(latest)
    vi.mocked(globalCLIVersion).mockResolvedValue(latest)

    // When
    await runCLIUpgrade()

    // Then
    expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', '@shopify/cli@latest'], {stdio: 'inherit'})
  })

  test('looks the versions up again before a manual upgrade, since a release can ship after the cached lookup', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)

    // When
    await runCLIUpgrade()

    // Then
    expect(checkForCLIVersions).toHaveBeenCalledWith({refresh: true})
  })

  test('falls back to the cached lookup when the registry gives the refresh no answer', async () => {
    // Given
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    const supportedVersion = new SemVer(CLI_KIT_VERSION).inc('patch').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(checkForCLIVersions)
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        latest,
        currentMajor: supportedVersion,
        latestNodeRange: `>${process.versions.node}`,
        latestExcludesRunningNode: true,
      })
    vi.mocked(globalCLIVersion).mockResolvedValue(supportedVersion)

    // When
    await runCLIUpgrade()

    // Then
    expect(checkForCLIVersions).toHaveBeenNthCalledWith(1, {refresh: true})
    expect(checkForCLIVersions).toHaveBeenNthCalledWith(2, {includeCurrentMajor: false})
    expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', `@shopify/cli@${supportedVersion}`], {stdio: 'inherit'})
  })

  test('stops when the registry gives the refresh no answer and the cached lookup has no release for this Node', async () => {
    // Given
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(checkForCLIVersions)
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({latest, latestNodeRange: `>${process.versions.node}`, latestExcludesRunningNode: true})

    // When/Then
    await expect(runCLIUpgrade()).rejects.toThrow(
      `Version ${latest} needs Node >${process.versions.node}, and this is Node ${process.versions.node}.`,
    )
    expect(exec).not.toHaveBeenCalled()
  })

  test('throws when the installed version cannot be verified', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(globalCLIVersion).mockResolvedValue(undefined)

    // When/Then
    await expect(runCLIUpgrade()).rejects.toThrow("Couldn't verify the Shopify CLI version after upgrading")
  })
})

describe('versionToAutoUpgrade', () => {
  beforeEach(() => {
    vi.stubEnv('SHOPIFY_CLI_FORCE_AUTO_UPGRADE', undefined)
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(true)
    vi.mocked(runsUnattended).mockReturnValue(false)
  })

  afterEach(() => vi.unstubAllEnvs())

  test('reads a cached newer stable release in the current major', () => {
    const version = new SemVer(CLI_KIT_VERSION).inc('patch').version
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(version)

    expect(versionToAutoUpgrade()).toBe(version)

    expect(getCachedCurrentMajorCLIVersion).toHaveBeenCalledWith()
    expect(checkForCLIVersions).not.toHaveBeenCalled()
  })

  test('still selects a same-major update when latest points to a newer major', () => {
    const sameMajorVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
    vi.mocked(checkForCachedNewVersion).mockReturnValue(new SemVer(CLI_KIT_VERSION).inc('major').version)
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(sameMajorVersion)

    expect(versionToAutoUpgrade()).toBe(sameMajorVersion)
    expect(checkForCachedNewVersion).not.toHaveBeenCalled()
  })

  test('returns undefined when the current major has no newer release', () => {
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(CLI_KIT_VERSION)

    expect(versionToAutoUpgrade()).toBeUndefined()
  })

  test('does not read updates in CI or without an interactive terminal', () => {
    vi.mocked(runsUnattended).mockReturnValue(true)
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(new SemVer(CLI_KIT_VERSION).inc('patch').version)

    expect(versionToAutoUpgrade()).toBeUndefined()
    expect(getCachedCurrentMajorCLIVersion).not.toHaveBeenCalled()
  })

  test('does not read updates when auto-upgrade is disabled', () => {
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)

    expect(versionToAutoUpgrade()).toBeUndefined()
    expect(getCachedCurrentMajorCLIVersion).not.toHaveBeenCalled()
  })

  test('does not read updates for a pre-release CLI', () => {
    vi.mocked(isPreReleaseVersion).mockReturnValue(true)

    expect(versionToAutoUpgrade()).toBeUndefined()
    expect(getCachedCurrentMajorCLIVersion).not.toHaveBeenCalled()
  })

  test('a forced upgrade still reads the current-major cache', () => {
    vi.stubEnv('SHOPIFY_CLI_FORCE_AUTO_UPGRADE', '1')
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    vi.mocked(runsUnattended).mockReturnValue(true)
    const version = new SemVer(CLI_KIT_VERSION).inc('patch').version
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(version)

    expect(versionToAutoUpgrade()).toBe(version)
    expect(getCachedCurrentMajorCLIVersion).toHaveBeenCalledWith()
  })

  test('skips without starting a lookup when no fresh cached version is available', () => {
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(undefined)

    expect(versionToAutoUpgrade()).toBeUndefined()
    expect(checkForCLIVersions).not.toHaveBeenCalled()
  })
})

describe('warnIfUpgradeAvailable', () => {
  const nextPatch = new SemVer(CLI_KIT_VERSION).inc('patch').version
  const nextMinor = new SemVer(CLI_KIT_VERSION).inc('minor').version
  const nextMajor = new SemVer(CLI_KIT_VERSION).inc('major').version
  const runningNode = process.versions.node
  const newerNodeRange = `>${runningNode}`

  beforeEach(() => {
    mockAndCaptureOutput().clear()
    vi.stubEnv('SHOPIFY_FLAG_JSON', undefined)
    // The package manager started from the current folder. The local reminder names the project when that folder is
    // outside the project or unknown.
    vi.stubEnv('INIT_CWD', cwd())
    vi.stubEnv('SHOPIFY_FLAG_PATH', undefined)
    vi.mocked(isUnitTest).mockReturnValue(true)
    vi.mocked(runsUnattended).mockReturnValue(false)
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(packageManagerFromUserAgent).mockReturnValue('unknown')
    vi.mocked(hasCachedLatestCLINodeRange).mockReturnValue(true)
    vi.mocked(runAtMinimumInterval).mockImplementation(async (_key, _timeout, task) => {
      await task()
      return true
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    mockAndCaptureOutput().clear()
  })

  test.each([true, false])('shows a major notice with auto-upgrade enabled: %s', async (enabled) => {
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(enabled)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    const warning = mockAndCaptureOutput().warn()
    expect(warning).toBe(unstyled(getOutputUpdateCLIReminder(nextMajor, true)))
    expect(warning).toContain(`npm install -g @shopify/cli@${nextMajor}`)
    expect(warning).toContain(`https://github.com/Shopify/cli/releases/tag/${nextMajor}`)
    expect(checkForNewVersion).not.toHaveBeenCalled()
  })

  test('shows nothing for a same-major release when auto-upgrade is enabled', async () => {
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)

    await warnIfUpgradeAvailable()

    expect(mockAndCaptureOutput().warn()).toBe('')
    expect(runAtMinimumInterval).not.toHaveBeenCalled()
  })

  test.each([
    ['unknown', undefined],
    ['not deprecated', false],
  ])(
    'reminds about a same-major release when auto-upgrade is disabled and the installed version is %s',
    async (_status, deprecated) => {
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
      vi.mocked(getCachedInstalledVersionDeprecated).mockReturnValue(deprecated)

      await warnIfUpgradeAvailable()

      expect(runAtMinimumInterval).toHaveBeenCalledOnce()
      expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
      expect(mockAndCaptureOutput().warn()).toBe(
        `You're on Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available. Run \`shopify upgrade\` to upgrade.`,
      )
    },
  )

  test('reminds about a same-major release when the installed version is deprecated', async () => {
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
    vi.mocked(getCachedInstalledVersionDeprecated).mockReturnValue(true)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Shopify CLI ${CLI_KIT_VERSION} is deprecated, and ${nextPatch} is available. Run \`shopify upgrade\` to upgrade.`,
    )
  })

  test.each([
    ['reminder', false, `You're on Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available.`],
    [
      'reminder for a deprecated version',
      true,
      `Shopify CLI ${CLI_KIT_VERSION} is deprecated, and ${nextPatch} is available.`,
    ],
  ])(
    "names the Homebrew formula in the %s, because a versioned formula's CLI isn't called `shopify`",
    async (_reminder, deprecated, text) => {
      const formula = `shopify-cli@${new SemVer(CLI_KIT_VERSION).major}`
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
      vi.mocked(getHomebrewCLIFormula).mockReturnValue(formula)
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
      vi.mocked(getCachedInstalledVersionDeprecated).mockReturnValue(deprecated)

      await warnIfUpgradeAvailable()

      expect(mockAndCaptureOutput().warn()).toBe(`${text} Run \`brew upgrade ${formula}\` to upgrade.`)
    },
  )

  test('says that auto-upgrade waits for a newer Node when auto-upgrade is enabled', async () => {
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMinor)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(nextPatch)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Shopify CLI ${nextMinor} needs Node ${newerNodeRange}, and this is Node ${runningNode}. Upgrade Node to keep getting automatic upgrades.`,
    )
  })

  test('says which Node a new major needs, without offering what auto-upgrade installs anyway', async () => {
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(nextPatch)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Shopify CLI ${nextMajor} needs Node ${newerNodeRange}, and this is Node ${runningNode}. Upgrade Node to use it.`,
    )
  })

  test('offers the newest release that supports the running Node when auto-upgrade is disabled', async () => {
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMinor)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(nextPatch)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `${unstyled(getOutputUpdateCLIReminder(nextPatch))}\nShopify CLI ${nextMinor} needs Node ${newerNodeRange}, and this is Node ${runningNode}. Upgrade Node to use it.`,
    )
  })

  test('says which Node the latest release needs when auto-upgrade is disabled and nothing newer supports this Node', async () => {
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMinor)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(CLI_KIT_VERSION)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Shopify CLI ${nextMinor} needs Node ${newerNodeRange}, and this is Node ${runningNode}. Upgrade Node to use it.`,
    )
  })

  test("reminds a project's local CLI about a same-major release, and only with the local reminder", async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
    vi.mocked(getCachedInstalledVersionDeprecated).mockReturnValue(true)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available. Run \`npx shopify upgrade\` to upgrade it.`,
    )
  })

  test.each([true, false])(
    "warns a project's local CLI about a new major and its breaking changes, auto-upgrade enabled: %s",
    async (enabled) => {
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(enabled)
      vi.mocked(packageManagerFromUserAgent).mockReturnValue('pnpm')
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)

      await warnIfUpgradeAvailable()

      expect(runAtMinimumInterval).toHaveBeenCalledOnce()
      expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
      expect(mockAndCaptureOutput().warn()).toBe(
        [
          `Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${nextMajor} is available. Run \`pnpm shopify upgrade\` to upgrade it.`,
          '',
          '⚠️  This is a major version — review breaking changes before upgrading:',
          `   https://github.com/Shopify/cli/releases/tag/${nextMajor}`,
        ].join('\n'),
      )
    },
  )

  test("warns a project's local CLI about a new major's breaking changes when it also needs a newer Node", async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)
    vi.mocked(cachedLatestCLIExcludesRunningNode).mockReturnValue(true)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      [
        `Your project uses Shopify CLI ${CLI_KIT_VERSION}. Shopify CLI ${nextMajor} needs Node ${newerNodeRange}, and this is Node ${runningNode}. Upgrade Node, then run \`npx shopify upgrade\` to upgrade it.`,
        '',
        '⚠️  This is a major version — review breaking changes before upgrading:',
        `   https://github.com/Shopify/cli/releases/tag/${nextMajor}`,
      ].join('\n'),
    )
  })

  test.each<[PackageManager, string]>([
    ['npm', 'npx shopify upgrade'],
    ['pnpm', 'pnpm shopify upgrade'],
    ['yarn', 'yarn shopify upgrade'],
    ['bun', 'bunx shopify upgrade'],
    ['unknown', 'npx shopify upgrade'],
  ])(
    "tells a project's local CLI run by %s to upgrade the project's dependency with %s",
    async (packageManager, command) => {
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(packageManagerFromUserAgent).mockReturnValue(packageManager)
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)

      await warnIfUpgradeAvailable()

      expect(mockAndCaptureOutput().warn()).toBe(
        `Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available. Run \`${command}\` to upgrade it.`,
      )
    },
  )

  test("names the workspace member to upgrade in when the package manager ran the member's CLI from the workspace root", async () => {
    await inTemporaryDirectory(async (workspace) => {
      const member = joinPath(workspace, 'packages', 'theme')
      await mkdir(member)
      // In the unbundled source, the upgrade service belongs to cli-kit.
      await writeFile(
        joinPath(member, 'package.json'),
        JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}}),
      )
      const scriptPath = joinPath(member, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(packageManagerFromUserAgent).mockReturnValue('pnpm')
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
      const reminder = (where: string) =>
        `Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available. Run \`pnpm shopify upgrade\`${where} to upgrade it.`

      // pnpm --filter theme runs the member's script in the member's folder, and names the root in INIT_CWD.
      await launchedFrom({scriptPath, workingDirectory: member, initialDirectory: workspace}, warnIfUpgradeAvailable)
      expect(mockAndCaptureOutput().warn()).toBe(reminder(' in packages/theme'))

      // pnpm --filter theme exec runs the member's CLI in the member's folder too, but sets no INIT_CWD.
      mockAndCaptureOutput().clear()
      await launchedFrom({scriptPath, workingDirectory: member}, warnIfUpgradeAvailable)
      expect(mockAndCaptureOutput().warn()).toBe(reminder(` in ${member}`))

      mockAndCaptureOutput().clear()
      await launchedFrom({scriptPath, workingDirectory: member, initialDirectory: member}, warnIfUpgradeAvailable)
      expect(mockAndCaptureOutput().warn()).toBe(reminder(''))
    })
  })

  test("reminds without the member's folder when its package.json doesn't parse, as while the user edits it", async () => {
    await inTemporaryDirectory(async (workspace) => {
      const member = joinPath(workspace, 'packages', 'theme')
      await mkdir(member)
      await writeFile(joinPath(member, 'package.json'), '{"devDependencies": {"@shopify/cli-kit": ')
      const scriptPath = joinPath(member, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(packageManagerFromUserAgent).mockReturnValue('pnpm')
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)

      await launchedFrom({scriptPath, workingDirectory: member, initialDirectory: workspace}, warnIfUpgradeAvailable)

      expect(mockAndCaptureOutput().warn()).toBe(
        `Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available. Run \`pnpm shopify upgrade\` to upgrade it.`,
      )
    })
  })

  test('reminds to upgrade in the workspace member that the user works in, not in one that SHOPIFY_FLAG_PATH names', async () => {
    await inTemporaryDirectory(async (workspace) => {
      const themeA = joinPath(workspace, 'packages', 'theme-a')
      const themeB = joinPath(workspace, 'packages', 'theme-b')
      const declaresCLI = JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}})
      await mkdir(themeA)
      await mkdir(themeB)
      await writeFile(joinPath(themeA, 'package.json'), declaresCLI)
      await writeFile(joinPath(themeB, 'package.json'), declaresCLI)
      const scriptPath = joinPath(workspace, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
      vi.stubEnv('SHOPIFY_FLAG_PATH', themeB)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(packageManagerFromUserAgent).mockReturnValue('npm')
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)

      await launchedFrom({scriptPath, workingDirectory: themeA, initialDirectory: themeA}, warnIfUpgradeAvailable)

      // `npx shopify upgrade` in theme-a upgrades theme-a.
      expect(mockAndCaptureOutput().warn()).toBe(
        `Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available. Run \`npx shopify upgrade\` to upgrade it.`,
      )
    })
  })

  test("tells a project's local CLI to upgrade Node first when the latest release needs a newer one", async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMinor)
    vi.mocked(cachedLatestCLIExcludesRunningNode).mockReturnValue(true)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Your project uses Shopify CLI ${CLI_KIT_VERSION}. Shopify CLI ${nextMinor} needs Node ${newerNodeRange}, and this is Node ${runningNode}. Upgrade Node, then run \`npx shopify upgrade\` to upgrade it.`,
    )
  })

  test("tells a project's local CLI to upgrade Node first when the latest release excludes it with a range that can't be printed", async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMinor)
    vi.mocked(cachedLatestCLIExcludesRunningNode).mockReturnValue(true)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(undefined)

    await warnIfUpgradeAvailable()

    expect(mockAndCaptureOutput().warn()).toBe(
      `Your project uses Shopify CLI ${CLI_KIT_VERSION}. Shopify CLI ${nextMinor} doesn't support Node ${runningNode}. Upgrade Node, then run \`npx shopify upgrade\` to upgrade it.`,
    )
  })

  test("waits for the Node range of a latest release that another lookup cached before reminding a project's local CLI", async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
    vi.mocked(hasCachedLatestCLINodeRange).mockReturnValue(false)

    await warnIfUpgradeAvailable()

    expect(mockAndCaptureOutput().warn()).toBe('')
    expect(runAtMinimumInterval).not.toHaveBeenCalled()
  })

  test.each([true, false])("reminds a project's local CLI with auto-upgrade enabled: %s", async (enabled) => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(enabled)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
  })

  test.each([true, false])(
    'waits for the Node range of a latest release that another lookup cached, auto-upgrade enabled: %s',
    async (enabled) => {
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(enabled)
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)
      vi.mocked(hasCachedLatestCLINodeRange).mockReturnValue(false)

      await warnIfUpgradeAvailable()

      expect(mockAndCaptureOutput().warn()).toBe('')
      expect(runAtMinimumInterval).not.toHaveBeenCalled()
    },
  )

  test('keeps the Homebrew notice when the latest release needs a newer Node', async () => {
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledWith(upgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    const warning = mockAndCaptureOutput().warn()
    expect(warning).toContain(`Version ${nextMajor} available!`)
    expect(warning).not.toContain('needs Node')
  })

  test.each([
    ['--json', nextMajor, true],
    ['--json', nextPatch, false],
    ['--json', newerNodeRange, true],
    ['unattended runs', nextMajor, false],
    ['prerelease', nextMajor, false],
  ])('skips notices with %s, latest or range %s, global %s', async (environment, latestOrRange, global) => {
    const needsNode = latestOrRange === newerNodeRange
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    vi.mocked(currentProcessIsGlobal).mockReturnValue(global)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(needsNode ? nextMinor : latestOrRange)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(needsNode ? newerNodeRange : undefined)
    if (environment === '--json') vi.stubEnv('SHOPIFY_FLAG_JSON', '1')
    vi.mocked(runsUnattended).mockReturnValue(environment === 'unattended runs')
    vi.mocked(isPreReleaseVersion).mockReturnValue(environment === 'prerelease')

    await warnIfUpgradeAvailable()

    expect(mockAndCaptureOutput().warn()).toBe('')
    expect(runAtMinimumInterval).not.toHaveBeenCalled()
  })

  test('does not consume a notice interval while the cache is empty', async () => {
    vi.mocked(checkForCachedNewVersion).mockReturnValue(undefined)

    await warnIfUpgradeAvailable()

    expect(mockAndCaptureOutput().warn()).toBe('')
    expect(runAtMinimumInterval).not.toHaveBeenCalled()

    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)
    await warnIfUpgradeAvailable()
    expect(mockAndCaptureOutput().warn()).toContain(nextMajor)
  })

  test('shows at most one notice of any kind per interval', async () => {
    await inTemporaryDirectory(async (directory) => {
      const storage = new LocalStorage<ConfSchema>({cwd: directory})
      const {runAtMinimumInterval: actualRunAtMinimumInterval, timeIntervalToMilliseconds} = await vi.importActual<
        typeof import('../../private/node/conf-store.js')
      >('../../private/node/conf-store.js')
      vi.mocked(runAtMinimumInterval).mockImplementation((key, timeout, task) =>
        actualRunAtMinimumInterval(key, timeout, task, storage),
      )
      const interval = timeIntervalToMilliseconds(upgradeNoticeInterval)
      const start = new Date('2026-01-01T00:00:00Z').getTime()
      vi.useFakeTimers({toFake: ['Date']})
      vi.setSystemTime(start)
      // The automatic upgrade attempt has a slot of its own, which doesn't hold back notices.
      await actualRunAtMinimumInterval('auto-upgrade', {days: 1}, async () => {}, storage)
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
      const warningAt = async (time: number, latest: string, options: {local?: boolean; nodeRange?: string} = {}) => {
        vi.setSystemTime(time)
        vi.mocked(currentProcessIsGlobal).mockReturnValue(!options.local)
        vi.mocked(checkForCachedNewVersion).mockReturnValue(latest)
        vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(options.nodeRange)
        mockAndCaptureOutput().clear()
        await warnIfUpgradeAvailable()
        return mockAndCaptureOutput().warn()
      }

      await expect(warningAt(start, nextPatch)).resolves.toContain(`${nextPatch} is available`)
      await expect(warningAt(start, nextMajor)).resolves.toBe('')
      await expect(warningAt(start + interval - 1, nextMinor, {nodeRange: newerNodeRange})).resolves.toBe('')
      await expect(warningAt(start + interval - 1, nextPatch, {local: true})).resolves.toBe('')
      await expect(warningAt(start + interval, nextMajor)).resolves.toContain(`Version ${nextMajor} available!`)
      await expect(warningAt(start + 2 * interval - 1, nextPatch)).resolves.toBe('')
      await expect(warningAt(start + 2 * interval, nextPatch, {local: true})).resolves.toContain(
        `Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available.`,
      )
    })
  })

  test('waits a whole interval after a reminder that was shown before, such as by the version that the upgrade replaced', async () => {
    await inTemporaryDirectory(async (directory) => {
      const storage = new LocalStorage<ConfSchema>({cwd: directory})
      const {runAtMinimumInterval: actualRunAtMinimumInterval, timeIntervalToMilliseconds} = await vi.importActual<
        typeof import('../../private/node/conf-store.js')
      >('../../private/node/conf-store.js')
      vi.mocked(runAtMinimumInterval).mockImplementation((key, timeout, task) =>
        actualRunAtMinimumInterval(key, timeout, task, storage),
      )
      const interval = timeIntervalToMilliseconds(upgradeNoticeInterval)
      const shownAt = new Date('2026-01-01T00:00:00Z').getTime()
      vi.useFakeTimers({toFake: ['Date']})
      vi.setSystemTime(shownAt)
      // A reminder shown earlier under the key that the reminders share.
      await actualRunAtMinimumInterval(upgradeNoticeKey, upgradeNoticeInterval, async () => {}, storage)
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)

      vi.setSystemTime(shownAt + interval - 1)
      await warnIfUpgradeAvailable()
      expect(mockAndCaptureOutput().warn()).toBe('')

      vi.setSystemTime(shownAt + interval)
      await warnIfUpgradeAvailable()
      expect(mockAndCaptureOutput().warn()).toContain(`${nextPatch} is available`)
    })
  })

  describe('after a command', () => {
    beforeEach(() => {
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
    })

    // A command's choice of JSON output holds for the rest of the process.
    afterEach(() => {
      delete (globalThis as {[key: symbol]: unknown})[Symbol.for('shopify.cli.json-output')]
    })

    class ReportCommand extends BaseCommand {
      static flags = {
        ...jsonFlag,
        output: Flags.string({
          char: 'o',
          description: 'The output format.',
          env: 'SHOPIFY_FLAG_OUTPUT',
          options: ['text', 'json'],
          default: 'text',
        }),
        path: Flags.string({description: 'The project directory.', env: 'SHOPIFY_FLAG_PATH'}),
        environment: Flags.string({
          description: 'The environment to apply.',
          env: 'SHOPIFY_FLAG_ENVIRONMENT',
          multiple: true,
        }),
      }

      environmentsFilename(): string {
        return 'shopify.environments.toml'
      }

      async run(): Promise<void> {
        await this.parse(ReportCommand)
      }
    }

    // Parses the command's flags as the CLI does, then shows the notices that its postrun hook shows.
    async function noticesAfterCommand(argv: string[], environmentsFile?: string): Promise<string> {
      await inTemporaryDirectory(async (directory) => {
        if (environmentsFile) await writeFile(joinPath(directory, 'shopify.environments.toml'), environmentsFile)
        const config = new Config({root: __dirname})
        await config.load()
        await new ReportCommand(['--path', directory, ...argv], config).run()
      })
      mockAndCaptureOutput().clear()
      await warnIfUpgradeAvailable()
      return mockAndCaptureOutput().warn()
    }

    test.each([
      {way: '-o json', argv: ['-o', 'json']},
      {way: '--output json', argv: ['--output', 'json']},
      {way: 'SHOPIFY_FLAG_OUTPUT=json', argv: [], outputVariable: 'json'},
      {way: 'json = true in an environment file', argv: [], environmentsFile: '[environments.default]\njson = true\n'},
      {
        way: 'output = "json" in an environment file',
        argv: [],
        environmentsFile: '[environments.default]\noutput = "json"\n',
      },
    ])(
      'skips notices after a command chose JSON output with $way',
      async ({argv, outputVariable, environmentsFile}) => {
        if (outputVariable) vi.stubEnv('SHOPIFY_FLAG_OUTPUT', outputVariable)

        await expect(noticesAfterCommand(argv, environmentsFile)).resolves.toBe('')
      },
    )

    test('shows notices after a command chose text output', async () => {
      await expect(noticesAfterCommand(['-o', 'text'])).resolves.toBe(
        `You're on Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available. Run \`shopify upgrade\` to upgrade.`,
      )
    })
  })
})

describe('hasBlockingAutoUpgradeNotification', () => {
  function notification(overrides: Partial<Notification> = {}): Notification {
    return {
      id: 'block-autoupgrade',
      message: 'Auto-upgrade temporarily disabled',
      type: 'error',
      frequency: 'always',
      ownerChannel: '#cli',
      surface: 'autoupgrade',
      ...overrides,
    }
  }

  test('returns true when an error notification on the autoupgrade surface is active', async () => {
    vi.mocked(fetchNotifications).mockResolvedValue({notifications: [notification()]})
    await expect(hasBlockingAutoUpgradeNotification()).resolves.toBe(true)
  })

  test('returns false for non-error notifications on the autoupgrade surface', async () => {
    vi.mocked(fetchNotifications).mockResolvedValue({
      notifications: [notification({type: 'warning'}), notification({type: 'info'})],
    })
    await expect(hasBlockingAutoUpgradeNotification()).resolves.toBe(false)
  })

  test('returns false for error notifications on other surfaces', async () => {
    vi.mocked(fetchNotifications).mockResolvedValue({notifications: [notification({surface: 'app'})]})
    await expect(hasBlockingAutoUpgradeNotification()).resolves.toBe(false)
  })

  test('returns false when the current CLI version is below minVersion', async () => {
    vi.mocked(fetchNotifications).mockResolvedValue({notifications: [notification({minVersion: '999.0.0'})]})
    await expect(hasBlockingAutoUpgradeNotification()).resolves.toBe(false)
  })

  test('returns false when the current CLI version is above maxVersion', async () => {
    vi.mocked(fetchNotifications).mockResolvedValue({notifications: [notification({maxVersion: '0.0.1'})]})
    await expect(hasBlockingAutoUpgradeNotification()).resolves.toBe(false)
  })

  test('returns false when the notification window is in the past', async () => {
    vi.mocked(fetchNotifications).mockResolvedValue({
      notifications: [notification({minDate: '2000-01-01', maxDate: '2000-01-02'})],
    })
    await expect(hasBlockingAutoUpgradeNotification()).resolves.toBe(false)
  })

  test('fails open and returns false when fetching notifications throws', async () => {
    vi.mocked(fetchNotifications).mockRejectedValue(new Error('network down'))
    await expect(hasBlockingAutoUpgradeNotification()).resolves.toBe(false)
  })
})

describe('upgradeCLI result', () => {
  afterEach(() => vi.unstubAllEnvs())

  test('returns the verified global version without presenting success', async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    mockAndCaptureOutput().clear()

    await expect(upgradeCLI()).resolves.toEqual({
      status: 'success',
      changed: false,
      scope: 'global',
      previousVersion: CLI_KIT_VERSION,
      version: CLI_KIT_VERSION,
      packageManager: 'pnpm',
    })
    expect(mockAndCaptureOutput().info()).not.toContain('Shopify CLI upgraded.')
  })

  test("compares a package-manager upgrade with the package manager's previous version, not a newer copy that runs", async () => {
    const launchContextKey = Symbol.for('shopify.cli.launch-context')
    const packageManagerVersion = '3.59.0'
    ;(globalThis as {[key: symbol]: unknown})[launchContextKey] = {
      schema: 1,
      installed: {version: packageManagerVersion, directory: '/usr/local/lib/node_modules/@shopify/cli'},
      selected: {version: CLI_KIT_VERSION, directory: '/home/user/.cache/copy', source: 'copy'},
    }
    try {
      vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
      vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)

      await expect(upgradeCLI()).resolves.toEqual({
        status: 'success',
        changed: true,
        scope: 'global',
        previousVersion: packageManagerVersion,
        version: CLI_KIT_VERSION,
        packageManager: 'npm',
      })
    } finally {
      delete (globalThis as {[key: symbol]: unknown})[launchContextKey]
    }
  })

  test('returns a development skip without installing', async () => {
    vi.mocked(isDevelopment).mockReturnValue(true)
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)

    await expect(upgradeCLI()).resolves.toEqual({status: 'skipped', reason: 'development', scope: 'global'})
    expect(exec).not.toHaveBeenCalled()
  })

  test('returns an automatic local upgrade skip', async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)

    await expect(upgradeCLI({autoupgrade: true})).resolves.toEqual({
      status: 'skipped',
      reason: 'local-autoupgrade',
      scope: 'local',
    })
    expect(addNPMDependencies).not.toHaveBeenCalled()
  })

  test.each([undefined, '999.0.0'])(
    'returns local dependency updates with available version %s',
    async (availableVersion) => {
      await inTemporaryDirectory(async (directory) => {
        // In the unbundled source, the upgrade service belongs to cli-kit.
        await writeFile(
          joinPath(directory, 'package.json'),
          JSON.stringify({
            dependencies: {'@shopify/cli-kit': '^4.0.0', unrelated: '1.0.0'},
          }),
        )
        vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
        vi.mocked(getProjectDir).mockReturnValue(directory)
        vi.mocked(checkForNewVersion).mockResolvedValue(availableVersion)
        vi.mocked(getPackageManager).mockResolvedValue('npm')
        vi.mocked(usesWorkspaces).mockResolvedValue(false)
        const launch = {scriptPath: joinPath(directory, 'node_modules', '.bin', 'shopify'), workingDirectory: directory}

        await expect(launchedFrom(launch, upgradeCLI)).resolves.toEqual({
          status: 'success',
          changed: null,
          scope: 'local',
          directory,
          previousVersion: CLI_KIT_VERSION,
          availableVersion: availableVersion ?? null,
          packages: ['@shopify/cli-kit'],
        })
        expect(addNPMDependencies).toHaveBeenCalledExactlyOnceWith([{name: '@shopify/cli-kit', version: 'latest'}], {
          directory,
          type: 'prod',
          packageManager: 'npm',
          addToRootDirectory: false,
          stdout: process.stdout,
          stderr: process.stderr,
        })
        expect(checkForNewVersion).toHaveBeenCalledWith('@shopify/cli-kit', CLI_KIT_VERSION)
      })
    },
  )

  test.each(['latest', 'next', '5.x', '^5.0.0', '>=5.0.0', '^4.0.0', '~4.0.0'])(
    'compares a CLI dependency declared as %s with the running version, and upgrades it',
    async (declared) => {
      await inTemporaryDirectory(async (directory) => {
        await writeFile(
          joinPath(directory, 'package.json'),
          JSON.stringify({dependencies: {'@shopify/cli-kit': declared}}),
        )
        vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
        vi.mocked(getProjectDir).mockReturnValue(directory)
        const launch = {scriptPath: joinPath(directory, 'node_modules', '.bin', 'shopify'), workingDirectory: directory}
        // Compares as the registry lookup does, which needs a version, not a range or a protocol.
        vi.mocked(checkForNewVersion).mockImplementation(async (_dependency, currentVersion) =>
          new SemVer(currentVersion).compare('999.0.0') < 0 ? '999.0.0' : undefined,
        )
        vi.mocked(getPackageManager).mockResolvedValue('pnpm')
        vi.mocked(usesWorkspaces).mockResolvedValue(false)

        await expect(launchedFrom(launch, upgradeCLI)).resolves.toMatchObject({
          status: 'success',
          scope: 'local',
          previousVersion: CLI_KIT_VERSION,
          availableVersion: '999.0.0',
        })
        expect(checkForNewVersion).toHaveBeenCalledWith('@shopify/cli-kit', CLI_KIT_VERSION)
        expect(addNPMDependencies).toHaveBeenCalledExactlyOnceWith(
          [{name: '@shopify/cli-kit', version: 'latest'}],
          expect.objectContaining({directory, type: 'prod'}),
        )
      })
    },
  )

  test.each([
    'catalog:',
    'workspace:*',
    'npm:@shopify/cli@5.0.0',
    'file:../shopify-cli',
    'link:../shopify-cli',
    'git+https://github.com/Shopify/cli.git',
    'git://github.com/Shopify/cli.git',
    'github:Shopify/cli',
    'Shopify/cli#main',
    'git@github.com:Shopify/cli.git',
    'https://example.com/shopify-cli.tgz',
    'http://example.com/shopify-cli.tgz',
    '..\\shopify-cli',
    '..',
    'shopify-cli.tgz',
    'cli.TAR.GZ',
    'cli.tar',
  ])('skips a CLI dependency that the project gets from %s, and says to upgrade it there', async (declared) => {
    await inTemporaryDirectory(async (directory) => {
      await writeFile(
        joinPath(directory, 'package.json'),
        JSON.stringify({dependencies: {'@shopify/cli-kit': declared}}),
      )
      vi.mocked(isUnitTest).mockReturnValue(true)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(directory)
      const launch = {scriptPath: joinPath(directory, 'node_modules', '.bin', 'shopify'), workingDirectory: directory}
      mockAndCaptureOutput().clear()

      await expect(launchedFrom(launch, upgradeCLI)).resolves.toEqual({
        status: 'skipped',
        reason: 'dependency-not-upgradable',
        scope: 'local',
      })
      expect(mockAndCaptureOutput().info()).toBe(
        `Your project gets Shopify CLI from \`${declared}\` in package.json, so upgrade it there.`,
      )
      expect(addNPMDependencies).not.toHaveBeenCalled()
    })
  })

  test.each([
    {
      declared: 'https://user:token@registry.example.com/cli.tgz?X-Amz-Signature=abc',
      shown: 'https://registry.example.com/cli.tgz',
    },
    {declared: 'git+https://token@github.com/org/cli.git#v5.0.0', shown: 'git+https://github.com/org/cli.git#v5.0.0'},
  ])(
    'skips a CLI dependency that the project gets from a URL with credentials, and shows it as $shown',
    async ({declared, shown}) => {
      await inTemporaryDirectory(async (directory) => {
        await writeFile(
          joinPath(directory, 'package.json'),
          JSON.stringify({dependencies: {'@shopify/cli-kit': declared}}),
        )
        vi.mocked(isUnitTest).mockReturnValue(true)
        vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
        vi.mocked(getProjectDir).mockReturnValue(directory)
        const launch = {scriptPath: joinPath(directory, 'node_modules', '.bin', 'shopify'), workingDirectory: directory}
        mockAndCaptureOutput().clear()

        await expect(launchedFrom(launch, upgradeCLI)).resolves.toEqual({
          status: 'skipped',
          reason: 'dependency-not-upgradable',
          scope: 'local',
        })
        expect(mockAndCaptureOutput().info()).toBe(
          `Your project gets Shopify CLI from \`${shown}\` in package.json, so upgrade it there.`,
        )
        expect(mockAndCaptureOutput().output()).not.toContain('token')
        expect(addNPMDependencies).not.toHaveBeenCalled()
      })
    },
  )

  test('compares a CLI dependency pinned to a version with the latest release', async () => {
    await inTemporaryDirectory(async (directory) => {
      await writeFile(
        joinPath(directory, 'package.json'),
        JSON.stringify({dependencies: {'@shopify/cli-kit': '4.1.0'}}),
      )
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(directory)
      const launch = {scriptPath: joinPath(directory, 'node_modules', '.bin', 'shopify'), workingDirectory: directory}
      vi.mocked(checkForNewVersion).mockResolvedValue('999.0.0')
      vi.mocked(getPackageManager).mockResolvedValue('npm')
      vi.mocked(usesWorkspaces).mockResolvedValue(false)

      await expect(launchedFrom(launch, upgradeCLI)).resolves.toMatchObject({
        status: 'success',
        scope: 'local',
        previousVersion: '4.1.0',
      })
      expect(checkForNewVersion).toHaveBeenCalledWith('@shopify/cli-kit', '4.1.0')
    })
  })

  test.each<[PackageManager, string]>([
    ['npm', 'npx shopify upgrade'],
    ['pnpm', 'pnpm shopify upgrade'],
  ])(
    'skips a local project without a CLI dependency, and says where to run the upgrade with %s',
    async (packageManager, command) => {
      await inTemporaryDirectory(async (directory) => {
        await writeFile(joinPath(directory, 'package.json'), '{}')
        vi.mocked(isUnitTest).mockReturnValue(true)
        vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
        vi.mocked(getProjectDir).mockReturnValue(directory)
        const launch = {scriptPath: joinPath(directory, 'node_modules', '.bin', 'shopify'), workingDirectory: directory}
        vi.mocked(packageManagerFromUserAgent).mockReturnValue(packageManager)
        mockAndCaptureOutput().clear()

        await expect(launchedFrom(launch, upgradeCLI)).resolves.toEqual({
          status: 'skipped',
          reason: 'dependency-not-found',
          scope: 'local',
        })
        expect(mockAndCaptureOutput().warn()).toBe(
          `This folder's package.json doesn't list @shopify/cli, so nothing was upgraded. Run \`${command}\` in the folder of the package that does.`,
        )
        expect(addNPMDependencies).not.toHaveBeenCalled()
      })
    },
  )

  test.each([
    ['in optionalDependencies', {optionalDependencies: {'@shopify/cli-kit': '^4.0.0'}}],
    ['in peerDependencies', {peerDependencies: {'@shopify/cli-kit': '^4.0.0'}}],
    ['with an empty spec', {dependencies: {'@shopify/cli-kit': ''}}],
    [
      'in dependencies as a range and in optionalDependencies as a path',
      {dependencies: {'@shopify/cli-kit': '^4.0.0'}, optionalDependencies: {'@shopify/cli-kit': 'file:../shopify-cli'}},
    ],
    [
      'in dependencies as a range and in optionalDependencies as a tarball',
      {dependencies: {'@shopify/cli-kit': '^4.0.0'}, optionalDependencies: {'@shopify/cli-kit': 'shopify-cli.tgz'}},
    ],
    [
      'in dependencies and in optionalDependencies as ranges',
      {dependencies: {'@shopify/cli-kit': '^4.0.0'}, optionalDependencies: {'@shopify/cli-kit': '^4.0.0'}},
    ],
    [
      'in devDependencies as a range and in optionalDependencies as a path',
      {
        devDependencies: {'@shopify/cli-kit': '^4.0.0'},
        optionalDependencies: {'@shopify/cli-kit': 'file:../shopify-cli'},
      },
    ],
  ])(
    'skips a local project that lists the CLI %s, and says to update it in that package.json',
    async (_declaration, packageJson) => {
      await inTemporaryDirectory(async (directory) => {
        await writeFile(joinPath(directory, 'package.json'), JSON.stringify(packageJson))
        vi.mocked(isUnitTest).mockReturnValue(true)
        vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
        vi.mocked(getProjectDir).mockReturnValue(directory)
        const launch = {scriptPath: joinPath(directory, 'node_modules', '.bin', 'shopify'), workingDirectory: directory}
        vi.mocked(packageManagerFromUserAgent).mockReturnValue('npm')
        mockAndCaptureOutput().clear()

        await expect(launchedFrom(launch, upgradeCLI)).resolves.toEqual({
          status: 'skipped',
          reason: 'dependency-not-upgradable',
          scope: 'local',
        })
        expect(mockAndCaptureOutput().warn()).toBe(
          "This folder's package.json lists @shopify/cli, but not in a way that `npx shopify upgrade` can update, so nothing was upgraded. Update its version in this package.json.",
        )
        expect(addNPMDependencies).not.toHaveBeenCalled()
      })
    },
  )

  test("fails for a missing local project, and says to run the project's CLI there", async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(getProjectDir).mockReturnValue(undefined)
    vi.mocked(packageManagerFromUserAgent).mockReturnValue('pnpm')
    const launch = {scriptPath: '/usr/local/bin/shopify', workingDirectory: '/Users/dev/projects/my-theme'}

    const failure = launchedFrom(launch, upgradeCLI)

    await expect(failure).rejects.toThrow(AbortError)
    await expect(failure).rejects.toThrow('Could not determine the local project directory')
    // A plain `shopify upgrade` there could run a global CLI.
    await expect(failure).rejects.toMatchObject({
      tryMessage: expect.stringContaining('pnpm shopify upgrade'),
    })
    await expect(failure).rejects.toMatchObject({
      tryMessage: expect.stringContaining('in the folder of the project that uses this Shopify CLI'),
    })
  })

  test("doesn't upgrade the app of the current folder when the CLI belongs to another project", async () => {
    await inTemporaryDirectory(async (directory) => {
      const app = joinPath(directory, 'app-a')
      const otherProject = joinPath(directory, 'project-b')
      await mkdir(app)
      await writeFile(joinPath(app, 'package.json'), JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}}))
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(app)
      const launch = {
        scriptPath: joinPath(otherProject, 'node_modules', '.bin', 'shopify'),
        workingDirectory: app,
        initialDirectory: app,
      }

      await expect(launchedFrom(launch, upgradeCLI)).rejects.toThrow('Could not determine the local project directory')
      expect(addNPMDependencies).not.toHaveBeenCalled()
    })
  })

  test("doesn't upgrade the app of the current folder for the CLI of a project inside the app that SHOPIFY_FLAG_PATH names", async () => {
    await inTemporaryDirectory(async (directory) => {
      const app = joinPath(directory, 'app')
      const theme = joinPath(app, 'examples', 'theme')
      const scriptPath = joinPath(theme, 'node_modules', '.bin', 'shopify')
      await mkdir(dirname(scriptPath))
      await writeFile(scriptPath, '')
      await writeFile(joinPath(app, 'package.json'), JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}}))
      await writeFile(
        joinPath(theme, 'package.json'),
        JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}}),
      )
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(app)
      vi.stubEnv('SHOPIFY_FLAG_PATH', theme)

      await expect(
        launchedFrom({scriptPath, workingDirectory: app, initialDirectory: app}, upgradeCLI),
      ).rejects.toThrow('Could not determine the local project directory')
      expect(addNPMDependencies).not.toHaveBeenCalled()
    })
  })

  test('upgrades the dependency of a project without app or Hydrogen configuration, such as a theme', async () => {
    await inTemporaryDirectory(async (directory) => {
      await writeFile(
        joinPath(directory, 'package.json'),
        JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}}),
      )
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(undefined)
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(getPackageManager).mockResolvedValue('npm')
      vi.mocked(usesWorkspaces).mockResolvedValue(false)
      const launch = {scriptPath: joinPath(directory, 'node_modules', '.bin', 'shopify'), workingDirectory: directory}

      await expect(launchedFrom(launch, upgradeCLI)).resolves.toMatchObject({
        status: 'success',
        scope: 'local',
        directory,
      })
      expect(addNPMDependencies).toHaveBeenCalledWith(
        [{name: '@shopify/cli-kit', version: 'latest'}],
        expect.objectContaining({directory, type: 'dev'}),
      )
    })
  })

  test("upgrades the workspace root that declares the CLI from an app member that doesn't", async () => {
    await inTemporaryDirectory(async (workspace) => {
      const app = joinPath(workspace, 'apps', 'my-app')
      await mkdir(app)
      await writeFile(
        joinPath(workspace, 'package.json'),
        JSON.stringify({workspaces: ['apps/*'], devDependencies: {'@shopify/cli-kit': '^4.0.0'}}),
      )
      await writeFile(joinPath(app, 'package.json'), JSON.stringify({dependencies: {react: '^18.0.0'}}))
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(app)
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(getPackageManager).mockResolvedValue('npm')
      vi.mocked(usesWorkspaces).mockResolvedValue(true)
      const scriptPath = joinPath(workspace, 'node_modules', '.bin', 'shopify')

      await expect(
        launchedFrom({scriptPath, workingDirectory: app, initialDirectory: app}, upgradeCLI),
      ).resolves.toMatchObject({status: 'success', scope: 'local', directory: workspace})
      expect(addNPMDependencies).toHaveBeenCalledWith(
        [{name: '@shopify/cli-kit', version: 'latest'}],
        expect.objectContaining({directory: workspace, type: 'dev'}),
      )
    })
  })

  test("upgrades the workspace member that declares the CLI when the workspace installs it in the root's node_modules", async () => {
    await inTemporaryDirectory(async (workspace) => {
      const member = joinPath(workspace, 'packages', 'my-theme')
      await mkdir(member)
      await writeFile(joinPath(workspace, 'package.json'), JSON.stringify({workspaces: ['packages/*']}))
      await writeFile(
        joinPath(member, 'package.json'),
        JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}}),
      )
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(undefined)
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(getPackageManager).mockResolvedValue('npm')
      vi.mocked(usesWorkspaces).mockResolvedValue(false)
      const scriptPath = joinPath(workspace, 'node_modules', '.bin', 'shopify')

      await expect(
        launchedFrom({scriptPath, workingDirectory: member, initialDirectory: member}, upgradeCLI),
      ).resolves.toMatchObject({status: 'success', scope: 'local', directory: member})
      expect(addNPMDependencies).toHaveBeenCalledWith(
        [{name: '@shopify/cli-kit', version: 'latest'}],
        expect.objectContaining({directory: member, type: 'dev'}),
      )
    })
  })

  test.each([
    ['npm -w or --prefix, from the hoisted node_modules', ['node_modules', '.bin', 'shopify']],
    [
      "Yarn, from the Plug'n'Play workspace's unplugged packages",
      ['.yarn', 'unplugged', '@shopify-cli-npm-5.3.0-4a5b6c7d8e', 'node_modules', '@shopify', 'cli', 'bin', 'run.js'],
    ],
  ])(
    'upgrades the workspace member that the package manager runs the CLI for from the workspace root: %s',
    async (_case, scriptSegments) => {
      await inTemporaryDirectory(async (workspace) => {
        const member = joinPath(workspace, 'packages', 'my-theme')
        await mkdir(member)
        await writeFile(joinPath(workspace, 'package.json'), JSON.stringify({workspaces: ['packages/*']}))
        await writeFile(
          joinPath(member, 'package.json'),
          JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}}),
        )
        vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
        vi.mocked(getProjectDir).mockReturnValue(undefined)
        vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
        vi.mocked(getPackageManager).mockResolvedValue('npm')
        vi.mocked(usesWorkspaces).mockResolvedValue(false)
        const scriptPath = joinPath(workspace, ...scriptSegments)

        // The package manager runs the CLI in the member's folder, and names the root, where it started, in INIT_CWD.
        await expect(
          launchedFrom({scriptPath, workingDirectory: member, initialDirectory: workspace}, upgradeCLI),
        ).resolves.toMatchObject({status: 'success', scope: 'local', directory: member})
        expect(addNPMDependencies).toHaveBeenCalledWith(
          [{name: '@shopify/cli-kit', version: 'latest'}],
          expect.objectContaining({directory: member, type: 'dev'}),
        )
      })
    },
  )

  test("fails with the parse error when the workspace member's package.json doesn't parse", async () => {
    await inTemporaryDirectory(async (workspace) => {
      const member = joinPath(workspace, 'packages', 'theme')
      const packageJsonPath = joinPath(member, 'package.json')
      await mkdir(member)
      await writeFile(packageJsonPath, '{"devDependencies": {"@shopify/cli-kit": ')
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(undefined)
      const scriptPath = joinPath(member, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')

      await expect(
        launchedFrom({scriptPath, workingDirectory: member, initialDirectory: workspace}, upgradeCLI),
      ).rejects.toThrow(`Failed to parse JSON from ${packageJsonPath}`)
      expect(addNPMDependencies).not.toHaveBeenCalled()
    })
  })

  test('upgrades the workspace member that it runs in, not another member that SHOPIFY_FLAG_PATH names', async () => {
    await inTemporaryDirectory(async (workspace) => {
      const themeA = joinPath(workspace, 'packages', 'theme-a')
      const themeB = joinPath(workspace, 'packages', 'theme-b')
      const declaresCLI = JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}})
      await writeFile(joinPath(workspace, 'package.json'), JSON.stringify({workspaces: ['packages/*']}))
      await mkdir(themeA)
      await mkdir(themeB)
      await writeFile(joinPath(themeA, 'package.json'), declaresCLI)
      await writeFile(joinPath(themeB, 'package.json'), declaresCLI)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(undefined)
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(getPackageManager).mockResolvedValue('npm')
      vi.mocked(usesWorkspaces).mockResolvedValue(false)
      // The user set SHOPIFY_FLAG_PATH for theme commands. `shopify upgrade` has no --path flag.
      vi.stubEnv('SHOPIFY_FLAG_PATH', themeB)
      const scriptPath = joinPath(workspace, 'node_modules', '.bin', 'shopify')

      await expect(
        launchedFrom({scriptPath, workingDirectory: themeA, initialDirectory: themeA}, upgradeCLI),
      ).resolves.toMatchObject({status: 'success', scope: 'local', directory: themeA})
      expect(addNPMDependencies).toHaveBeenCalledWith(
        [{name: '@shopify/cli-kit', version: 'latest'}],
        expect.objectContaining({directory: themeA, type: 'dev'}),
      )
    })
  })

  test("upgrades a Yarn Plug'n'Play app that unplugs the CLI into a folder of its own, which the app's configuration finds", async () => {
    await inTemporaryDirectory(async (app) => {
      await writeFile(joinPath(app, 'package.json'), JSON.stringify({dependencies: {'@shopify/cli-kit': '^4.0.0'}}))
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockImplementation((directory) => (directory === app ? app : undefined))
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(getPackageManager).mockResolvedValue('yarn')
      vi.mocked(usesWorkspaces).mockResolvedValue(false)
      const unplugged = joinPath(app, 'vendor', 'unplugged', '@shopify-cli-npm-5.3.0-4a5b6c7d8e')
      const scriptPath = joinPath(unplugged, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')

      await expect(
        launchedFrom({scriptPath, workingDirectory: app, initialDirectory: app}, upgradeCLI),
      ).resolves.toMatchObject({status: 'success', scope: 'local', directory: app})
    })
  })

  test("upgrades the app of a Yarn Plug'n'Play workspace that unplugs the CLI into a folder at its root, which the workspace's configuration names", async () => {
    await inTemporaryDirectory(async (workspace) => {
      const app = joinPath(workspace, 'apps', 'my-app')
      await mkdir(app)
      await writeFile(joinPath(workspace, 'package.json'), JSON.stringify({workspaces: ['apps/*']}))
      await writeFile(joinPath(workspace, '.yarnrc.yml'), 'pnpUnpluggedFolder: ./vendor/unplugged\n')
      await writeFile(joinPath(workspace, '.pnp.cjs'), '')
      await writeFile(joinPath(app, 'package.json'), JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}}))
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(app)
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(getPackageManager).mockResolvedValue('yarn')
      vi.mocked(usesWorkspaces).mockResolvedValue(false)
      const unplugged = joinPath(workspace, 'vendor', 'unplugged', '@shopify-cli-npm-5.3.0-4a5b6c7d8e')
      const scriptPath = joinPath(unplugged, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')

      // Yarn runs the app's CLI from the workspace's unplugged folder in the app's folder, which it names in INIT_CWD.
      await expect(
        launchedFrom({scriptPath, workingDirectory: app, initialDirectory: app}, upgradeCLI),
      ).resolves.toMatchObject({status: 'success', scope: 'local', directory: app})
      expect(addNPMDependencies).toHaveBeenCalledWith(
        [{name: '@shopify/cli-kit', version: 'latest'}],
        expect.objectContaining({directory: app, type: 'dev'}),
      )
    })
  })
})
