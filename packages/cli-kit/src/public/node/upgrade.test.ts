import {isDevelopment, isUnitTest} from './context/local.js'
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
import {exec} from './system.js'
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
import {inTemporaryDirectory, mkdir, writeFile} from './fs.js'
import {joinPath} from './path.js'
import {LocalStorage} from './local-storage.js'
import {runsUnattended} from '../../private/node/context/unattended.js'
import {getAutoUpgradeEnabled, runAtMinimumInterval, type ConfSchema} from '../../private/node/conf-store.js'
import {
  checkForCLIVersions,
  getCachedCurrentMajorCLIVersion,
  getCachedLatestCLINodeRange,
  hasCachedLatestCLINodeRange,
} from '../../private/node/cli-version-check.js'
import {dependencyProjectDirectory} from '../../private/node/cli-install.js'
import {getCachedInstalledVersionDeprecated} from '../../private/node/installed-version-status.js'
import {CLI_KIT_VERSION} from '../common/version.js'
import {SemVer} from 'semver'
import {vi, describe, test, expect, beforeEach, afterEach} from 'vitest'

vi.mock('../../private/node/cli-install.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../private/node/cli-install.js')>()),
  dependencyProjectDirectory: vi.fn(),
}))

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

  test('installs exactly the requested version, not latest, when the auto-upgrade hook passes one', async () => {
    // Given: the cache already knows about a newer major, but the hook vetted a minor.
    // Derived from CLI_KIT_VERSION so the test keeps working after release bumps.
    const vettedVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
    const nextMajorVersion = new SemVer(CLI_KIT_VERSION).inc('major').version
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
    vi.mocked(exec).mockResolvedValue()
    vi.mocked(checkForNewVersion).mockResolvedValue(nextMajorVersion)
    vi.mocked(globalCLIVersion).mockResolvedValue(vettedVersion)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await runCLIUpgrade({autoupgrade: true, version: vettedVersion})

    // Then
    expect(exec).toHaveBeenCalledWith('pnpm', ['add', '-g', `@shopify/cli@${vettedVersion}`], {stdio: 'inherit'})
    expect(outputMock.info()).toContain(`(${CLI_KIT_VERSION} → ${vettedVersion})`)
    expect(outputMock.info()).not.toContain(nextMajorVersion)
    expect(checkForNewVersion).not.toHaveBeenCalled()
    expect(outputMock.info()).toContain(`You're now on version ${vettedVersion}`)
  })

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
      .mockResolvedValueOnce({latest, currentMajor: supportedVersion, latestNodeRange: `>${process.versions.node}`})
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
      .mockResolvedValueOnce({latest, latestNodeRange: `>${process.versions.node}`})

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

  test.each([true, false])('shows a weekly major notice with auto-upgrade enabled: %s', async (enabled) => {
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(enabled)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith('major-upgrade-reminder', {days: 7}, expect.any(Function))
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
    'reminds weekly about a same-major release when auto-upgrade is disabled and the installed version is %s',
    async (_status, deprecated) => {
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
      vi.mocked(getCachedInstalledVersionDeprecated).mockReturnValue(deprecated)

      await warnIfUpgradeAvailable()

      expect(runAtMinimumInterval).toHaveBeenCalledOnce()
      expect(runAtMinimumInterval).toHaveBeenCalledWith('upgrade-reminder', {days: 7}, expect.any(Function))
      expect(mockAndCaptureOutput().warn()).toBe(
        `You're on Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available. Run \`shopify upgrade\` to upgrade.`,
      )
    },
  )

  test('reminds weekly about a same-major release when the installed version is deprecated', async () => {
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
    vi.mocked(getCachedInstalledVersionDeprecated).mockReturnValue(true)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith('upgrade-reminder-deprecated', {days: 7}, expect.any(Function))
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

  test('says weekly that auto-upgrade waits for a newer Node when auto-upgrade is enabled', async () => {
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMinor)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(nextPatch)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith('node-upgrade-reminder', {days: 7}, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Shopify CLI ${nextMinor} needs Node ${newerNodeRange}, and this is Node ${runningNode}. Upgrade Node to keep getting automatic upgrades.`,
    )
  })

  test('says weekly which Node a new major needs, without offering what auto-upgrade installs anyway', async () => {
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)
    vi.mocked(getCachedCurrentMajorCLIVersion).mockReturnValue(nextPatch)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith('node-upgrade-reminder', {days: 7}, expect.any(Function))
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
    expect(runAtMinimumInterval).toHaveBeenCalledWith('node-upgrade-reminder', {days: 7}, expect.any(Function))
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

    expect(runAtMinimumInterval).toHaveBeenCalledWith('node-upgrade-reminder', {days: 7}, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Shopify CLI ${nextMinor} needs Node ${newerNodeRange}, and this is Node ${runningNode}. Upgrade Node to use it.`,
    )
  })

  test("reminds a project's local CLI weekly about a same-major release, and only with the local reminder", async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextPatch)
    vi.mocked(getCachedInstalledVersionDeprecated).mockReturnValue(true)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith('local-upgrade-reminder', {days: 7}, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Your project uses Shopify CLI ${CLI_KIT_VERSION}, and ${nextPatch} is available. Run \`npx shopify upgrade\` to upgrade it.`,
    )
  })

  test.each([true, false])(
    "warns a project's local CLI weekly about a new major and its breaking changes, auto-upgrade enabled: %s",
    async (enabled) => {
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(enabled)
      vi.mocked(packageManagerFromUserAgent).mockReturnValue('pnpm')
      vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMajor)

      await warnIfUpgradeAvailable()

      expect(runAtMinimumInterval).toHaveBeenCalledOnce()
      expect(runAtMinimumInterval).toHaveBeenCalledWith('local-major-upgrade-reminder', {days: 7}, expect.any(Function))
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
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith('local-major-upgrade-reminder', {days: 7}, expect.any(Function))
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

  test("tells a project's local CLI to upgrade Node first when the latest release needs a newer one", async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(checkForCachedNewVersion).mockReturnValue(nextMinor)
    vi.mocked(getCachedLatestCLINodeRange).mockReturnValue(newerNodeRange)

    await warnIfUpgradeAvailable()

    expect(runAtMinimumInterval).toHaveBeenCalledOnce()
    expect(runAtMinimumInterval).toHaveBeenCalledWith('local-upgrade-reminder', {days: 7}, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe(
      `Your project uses Shopify CLI ${CLI_KIT_VERSION}. Shopify CLI ${nextMinor} needs Node ${newerNodeRange}, and this is Node ${runningNode}. Upgrade Node, then run \`npx shopify upgrade\` to upgrade it.`,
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

    expect(runAtMinimumInterval).toHaveBeenCalledWith('local-upgrade-reminder', {days: 7}, expect.any(Function))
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

    expect(runAtMinimumInterval).toHaveBeenCalledWith('major-upgrade-reminder', {days: 7}, expect.any(Function))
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

  test('shows each kind of notice on its own timer, so one never silences another', async () => {
    await inTemporaryDirectory(async (directory) => {
      const storage = new LocalStorage<ConfSchema>({cwd: directory})
      const {runAtMinimumInterval: actualRunAtMinimumInterval} = await vi.importActual<
        typeof import('../../private/node/conf-store.js')
      >('../../private/node/conf-store.js')
      vi.mocked(runAtMinimumInterval).mockImplementation((key, timeout, task) =>
        actualRunAtMinimumInterval(key, timeout, task, storage),
      )
      vi.useFakeTimers({toFake: ['Date']})
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
      await actualRunAtMinimumInterval('auto-upgrade', {days: 1}, async () => {}, storage)
      await actualRunAtMinimumInterval('warn-on-available-upgrade', {days: 1}, async () => {}, storage)
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
      const warningAt = async (time: string, latest: string) => {
        vi.setSystemTime(new Date(time))
        vi.mocked(checkForCachedNewVersion).mockReturnValue(latest)
        mockAndCaptureOutput().clear()
        await warnIfUpgradeAvailable()
        return mockAndCaptureOutput().warn()
      }

      await expect(warningAt('2026-01-01T00:00:00Z', nextPatch)).resolves.toContain(`${nextPatch} is available`)
      await expect(warningAt('2026-01-04T00:00:00Z', nextMajor)).resolves.toContain(`Version ${nextMajor} available!`)
      await expect(warningAt('2026-01-07T23:59:59.999Z', nextPatch)).resolves.toBe('')
      await expect(warningAt('2026-01-08T00:00:00Z', nextPatch)).resolves.toContain(`${nextPatch} is available`)
      await expect(warningAt('2026-01-10T23:59:59.999Z', nextMajor)).resolves.toBe('')
      await expect(warningAt('2026-01-11T00:00:00Z', nextMajor)).resolves.toContain(`Version ${nextMajor} available!`)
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

        await expect(upgradeCLI()).resolves.toEqual({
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

  test('skips a local project without a CLI dependency', async () => {
    await inTemporaryDirectory(async (directory) => {
      await writeFile(joinPath(directory, 'package.json'), '{}')
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(directory)

      await expect(upgradeCLI()).resolves.toEqual({status: 'skipped', reason: 'dependency-not-found', scope: 'local'})
      expect(addNPMDependencies).not.toHaveBeenCalled()
    })
  })

  test('preserves the failure for a missing local project', async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(getProjectDir).mockReturnValue(undefined)
    vi.mocked(dependencyProjectDirectory).mockReturnValue(undefined)

    await expect(upgradeCLI()).rejects.toThrow('Could not determine the local project directory')
  })

  test('upgrades the dependency of a project without app or Hydrogen configuration, such as a theme', async () => {
    await inTemporaryDirectory(async (directory) => {
      await writeFile(
        joinPath(directory, 'package.json'),
        JSON.stringify({devDependencies: {'@shopify/cli-kit': '^4.0.0'}}),
      )
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(undefined)
      vi.mocked(dependencyProjectDirectory).mockReturnValue(directory)
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(getPackageManager).mockResolvedValue('npm')
      vi.mocked(usesWorkspaces).mockResolvedValue(false)

      await expect(upgradeCLI()).resolves.toMatchObject({status: 'success', scope: 'local', directory})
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
      vi.stubEnv('INIT_CWD', app)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(app)
      vi.mocked(dependencyProjectDirectory).mockReturnValue(workspace)
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(getPackageManager).mockResolvedValue('npm')
      vi.mocked(usesWorkspaces).mockResolvedValue(true)

      await expect(upgradeCLI()).resolves.toMatchObject({status: 'success', scope: 'local', directory: workspace})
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
      vi.stubEnv('INIT_CWD', member)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(undefined)
      vi.mocked(dependencyProjectDirectory).mockReturnValue(workspace)
      vi.mocked(checkForNewVersion).mockResolvedValue(undefined)
      vi.mocked(getPackageManager).mockResolvedValue('npm')
      vi.mocked(usesWorkspaces).mockResolvedValue(false)

      await expect(upgradeCLI()).resolves.toMatchObject({status: 'success', scope: 'local', directory: member})
      expect(addNPMDependencies).toHaveBeenCalledWith(
        [{name: '@shopify/cli-kit', version: 'latest'}],
        expect.objectContaining({directory: member, type: 'dev'}),
      )
    })
  })
})
