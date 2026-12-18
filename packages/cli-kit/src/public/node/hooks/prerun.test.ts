import {checkForNewVersionInBackground, parseCommandContent} from './prerun.js'
import {isPreReleaseVersion} from '../version.js'
import {runsUnattended} from '../../../private/node/context/unattended.js'
import {getAutoUpgradeEnabled} from '../../../private/node/conf-store.js'
import {checkForCLIVersions} from '../../../private/node/cli-version-check.js'
import {checkInstalledVersionStatus} from '../../../private/node/installed-version-status.js'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

vi.mock('../version.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../version.js')>()),
  isPreReleaseVersion: vi.fn(() => false),
}))
vi.mock('../../../private/node/context/unattended.js', () => ({runsUnattended: vi.fn(() => false)}))
vi.mock('../../../private/node/conf-store.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../private/node/conf-store.js')>()),
  getAutoUpgradeEnabled: vi.fn(() => false),
}))
vi.mock('../../../private/node/cli-version-check.js', () => ({checkForCLIVersions: vi.fn(async () => ({}))}))
vi.mock('../../../private/node/installed-version-status.js', () => ({checkInstalledVersionStatus: vi.fn()}))

describe('parseCommandContent', () => {
  test('when a create command is used should return the correct command content', async () => {
    // Given
    const cmdInfo = {
      id: 'init',
      aliases: [],
      pluginAlias: '@shopify/create-app',
    }

    // When
    const got = parseCommandContent(cmdInfo)

    // Then
    expect(got).not.toBeUndefined()
    expect(got.command).toBe('create-app')
    expect(got.topic).toBeUndefined()
    expect(got.alias).toBeUndefined()
  })

  test('when a normal command is used without topic should return the correct command content', async () => {
    // Given
    const cmdInfo = {
      id: 'upgrade',
      aliases: [],
      pluginAlias: '@shopify/cli',
    }

    // When
    const got = parseCommandContent(cmdInfo)

    // Then
    expect(got).not.toBeUndefined()
    expect(got.command).toBe('upgrade')
    expect(got.topic).toBeUndefined()
    expect(got.alias).toBeUndefined()
  })

  test('when a normal command is with topic should return the correct command content', async () => {
    // Given
    const cmdInfo = {
      id: 'app:dev',
      aliases: [],
      pluginAlias: '@shopify/cli',
    }

    // When
    const got = parseCommandContent(cmdInfo)

    // Then
    expect(got).not.toBeUndefined()
    expect(got.command).toBe('app dev')
    expect(got.topic).toBe('app')
    expect(got.alias).toBeUndefined()
  })

  test('when a normal command is with alias should return the correct command content', async () => {
    // Given
    const cmdInfo = {
      id: 'upgrade',
      aliases: ['upgradeAlias'],
      pluginAlias: '@shopify/cli',
    }
    process.argv = ['upgradeAlias']

    // When
    const got = parseCommandContent(cmdInfo)

    // Then
    expect(got).not.toBeUndefined()
    expect(got.command).toBe('upgrade')
    expect(got.topic).toBeUndefined()
    expect(got.alias).toBe('upgradeAlias')
  })
})

describe('checkForNewVersionInBackground', () => {
  beforeEach(() => {
    vi.stubEnv('SHOPIFY_CLI_FORCE_AUTO_UPGRADE', undefined)
    vi.mocked(checkInstalledVersionStatus).mockReturnValue(new Promise(() => {}))
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test('starts the installed version status lookup without waiting for it when auto-upgrade is disabled', async () => {
    await checkForNewVersionInBackground()

    expect(checkInstalledVersionStatus).toHaveBeenCalledOnce()
    expect(checkForCLIVersions).toHaveBeenCalledWith({includeCurrentMajor: false})
  })

  test.each(['auto-upgrade enabled', 'forced', 'unattended', 'prerelease'])(
    "doesn't look up the installed version status when %s",
    async (condition) => {
      vi.mocked(getAutoUpgradeEnabled).mockReturnValue(condition === 'auto-upgrade enabled')
      if (condition === 'forced') vi.stubEnv('SHOPIFY_CLI_FORCE_AUTO_UPGRADE', '1')
      vi.mocked(runsUnattended).mockReturnValue(condition === 'unattended')
      vi.mocked(isPreReleaseVersion).mockReturnValue(condition === 'prerelease')

      await checkForNewVersionInBackground()

      expect(checkInstalledVersionStatus).not.toHaveBeenCalled()
    },
  )
})
