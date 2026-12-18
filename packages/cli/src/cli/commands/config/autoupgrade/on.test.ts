import AutoupgradeOn from './on.js'
import {setAutoUpgradeEnabled} from '@shopify/cli-kit/node/upgrade'
import {fileExists, inTemporaryDirectory, writeFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {afterEach, describe, expect, vi, test} from 'vitest'
import {mockAndCaptureOutput} from '@shopify/cli-kit/node/testing/output'

vi.mock('@shopify/cli-kit/node/upgrade')

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('AutoupgradeOn', () => {
  test('enables auto-upgrade, and lets the launcher run installed copies again', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      // Given
      vi.stubEnv('SHOPIFY_CLI_INSTALLS_DIRECTORY', installsRoot)
      await writeFile(joinPath(installsRoot, 'auto-upgrade-off'), '')
      const outputMock = mockAndCaptureOutput()

      // When
      await AutoupgradeOn.run([], import.meta.url)

      // Then
      expect(setAutoUpgradeEnabled).toBeCalledWith(true)
      await expect(fileExists(joinPath(installsRoot, 'auto-upgrade-off'))).resolves.toBe(false)
      expect(outputMock.info()).toMatchInlineSnapshot(`
    "╭─ info ───────────────────────────────────────────────────────────────────────╮
    │                                                                              │
    │  Auto-upgrade on. Shopify CLI will update automatically once per day.        │
    │                                                                              │
    ╰──────────────────────────────────────────────────────────────────────────────╯
    "
    `)
    })
  })
})
