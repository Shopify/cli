import AutoupgradeStatus from './status.js'
import {getAutoUpgradeEnabled} from '@shopify/cli-kit/node/upgrade'
import {CLI_KIT_VERSION} from '@shopify/cli-kit/common/version'
import {describe, expect, vi, test} from 'vitest'
import {mockAndCaptureOutput} from '@shopify/cli-kit/node/testing/output'

vi.mock('@shopify/cli-kit/node/upgrade')

describe('AutoupgradeStatus', () => {
  test('displays auto-upgrade on message when enabled', async () => {
    // Given
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(true)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await AutoupgradeStatus.run([], import.meta.url)

    // Then
    expect(outputMock.info()).toMatchInlineSnapshot(`
    "╭─ info ───────────────────────────────────────────────────────────────────────╮
    │                                                                              │
    │  Auto-upgrade on. Shopify CLI will update automatically once per day.        │
    │                                                                              │
    ╰──────────────────────────────────────────────────────────────────────────────╯
    "
    `)
  })

  test('displays auto-upgrade off message when disabled', async () => {
    // Given
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await AutoupgradeStatus.run([], import.meta.url)

    // Then
    expect(outputMock.info()).toContain(`Auto-upgrade off. Shopify CLI runs ${CLI_KIT_VERSION}, the version that`)
  })

  test('displays auto-upgrade on message when never explicitly set (default enabled)', async () => {
    // Given
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(true)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await AutoupgradeStatus.run([], import.meta.url)

    // Then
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
