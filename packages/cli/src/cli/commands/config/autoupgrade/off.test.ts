import AutoupgradeOff from './off.js'
import {setAutoUpgradeEnabled} from '@shopify/cli-kit/node/upgrade'
import {CLI_KIT_VERSION} from '@shopify/cli-kit/common/version'
import {fileExists, inTemporaryDirectory} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {afterEach, describe, expect, vi, test} from 'vitest'
import {mockAndCaptureOutput} from '@shopify/cli-kit/node/testing/output'

vi.mock('@shopify/cli-kit/node/upgrade')

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('AutoupgradeOff', () => {
  test("disables auto-upgrade, and tells the launcher to run the package manager's version", async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      // Given
      vi.stubEnv('SHOPIFY_CLI_INSTALLS_DIRECTORY', installsRoot)
      const outputMock = mockAndCaptureOutput()

      // When
      await AutoupgradeOff.run([], import.meta.url)

      // Then
      expect(setAutoUpgradeEnabled).toBeCalledWith(false)
      await expect(fileExists(joinPath(installsRoot, 'auto-upgrade-off'))).resolves.toBe(true)
      expect(outputMock.info()).toContain(`Auto-upgrade off. Shopify CLI runs ${CLI_KIT_VERSION}, the version that`)
    })
  })
})
