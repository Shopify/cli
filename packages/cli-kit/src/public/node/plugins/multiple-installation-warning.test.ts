import {mkTmpDir, rmdir} from '../fs.js'
import {currentProcessIsGlobal} from '../is-global.js'
import {LocalStorage} from '../local-storage.js'
import {showMultipleCLIWarningIfNeeded} from '../multiple-installation-warning.js'
import {mockAndCaptureOutput, withCapturedStandardStreams} from '../testing/output.js'
import {runWithCommandEventsForCommand} from '../command-events.js'
import {globalCLIVersion, localCLIVersion} from '../version.js'
import {CLI_KIT_VERSION} from '../../common/version.js'
import * as confStore from '../../../private/node/conf-store.js'
import {describe, beforeEach, test, vi, expect} from 'vitest'

vi.mock('../version.js')
vi.mock('../is-global.js')

async function isolateWarningCache() {
  const directory = await mkTmpDir()
  const storage = new LocalStorage<confStore.ConfSchema>({cwd: directory})
  const {runAtMinimumInterval} = confStore

  // Keep the real once-a-day behavior without sharing its on-disk store with other test workers.
  const runAtMinimumIntervalSpy = vi
    .spyOn(confStore, 'runAtMinimumInterval')
    .mockImplementation((key, timeout, task) => runAtMinimumInterval(key, timeout, task, storage))

  return async () => {
    runAtMinimumIntervalSpy.mockRestore()
    await rmdir(directory)
  }
}

describe('showMultipleCLIWarningIfNeeded', () => {
  beforeEach(isolateWarningCache)

  test('shows warning if using global CLI but app has local dependency', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    vi.mocked(localCLIVersion).mockResolvedValue('3.70.0')
    const mockOutput = mockAndCaptureOutput()

    // When
    await showMultipleCLIWarningIfNeeded('path', {'@shopify/cli': '3.70.0'})

    // Then
    expect(mockOutput.info()).toMatchInlineSnapshot(`
      "╭─ info ───────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  Two Shopify CLI installations found – using global installation             │
      │                                                                              │
      │  A global installation (v${CLI_KIT_VERSION}) and a local dependency (v3.70.0) were        │
      │  detected.                                                                   │
      │  We recommend removing the @shopify/cli and @shopify/app dependencies from   │
      │  your package.json, unless you want to use different versions across         │
      │  multiple apps.                                                              │
      │                                                                              │
      │  See Shopify CLI documentation. [1]                                          │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      [1] https://shopify.dev/docs/apps/build/cli-for-apps#switch-to-a-global-executable-or-local-dependency
      "
    `)
    mockOutput.clear()
  })

  test('emits the installation warning as a JSON diagnostic on stderr', async () => {
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(localCLIVersion).mockResolvedValue('3.70.0')

    await withCapturedStandardStreams(async ({stdout, stderr}) => {
      await runWithCommandEventsForCommand(['--json'], () =>
        showMultipleCLIWarningIfNeeded('path', {'@shopify/cli': '3.70.0'}),
      )

      expect(stdout()).toBe('')
      expect(JSON.parse(stderr())).toMatchObject({
        type: 'diagnostic',
        level: 'info',
        message: expect.stringContaining('Two Shopify CLI installations found'),
      })
      expect(JSON.parse(stderr()).message).toContain('https://shopify.dev/docs/apps/build/cli-for-apps')
    })
  })

  test('shows warning if using local CLI but app has global dependency', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(globalCLIVersion).mockResolvedValue('3.70.0')
    vi.mocked(localCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    const mockOutput = mockAndCaptureOutput()

    // When
    await showMultipleCLIWarningIfNeeded('path', {'@shopify/cli': CLI_KIT_VERSION})

    // Then
    expect(mockOutput.info()).toMatchInlineSnapshot(`
      "╭─ info ───────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  Two Shopify CLI installations found – using local dependency                │
      │                                                                              │
      │  A global installation (v3.70.0) and a local dependency (v${CLI_KIT_VERSION}) were        │
      │  detected.                                                                   │
      │  We recommend removing the @shopify/cli and @shopify/app dependencies from   │
      │  your package.json, unless you want to use different versions across         │
      │  multiple apps.                                                              │
      │                                                                              │
      │  See Shopify CLI documentation. [1]                                          │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      [1] https://shopify.dev/docs/apps/build/cli-for-apps#switch-to-a-global-executable-or-local-dependency
      "
    `)
    mockOutput.clear()
  })

  test('does not show two consecutive warnings', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    vi.mocked(localCLIVersion).mockResolvedValue('3.70.0')
    const mockOutput = mockAndCaptureOutput()

    // When
    await showMultipleCLIWarningIfNeeded('path', {'@shopify/cli': '3.70.0'})
    await showMultipleCLIWarningIfNeeded('path', {'@shopify/cli': '3.70.0'})

    // Then
    expect(mockOutput.info()).toMatchInlineSnapshot(`
      "╭─ info ───────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  Two Shopify CLI installations found – using global installation             │
      │                                                                              │
      │  A global installation (v${CLI_KIT_VERSION}) and a local dependency (v3.70.0) were        │
      │  detected.                                                                   │
      │  We recommend removing the @shopify/cli and @shopify/app dependencies from   │
      │  your package.json, unless you want to use different versions across         │
      │  multiple apps.                                                              │
      │                                                                              │
      │  See Shopify CLI documentation. [1]                                          │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      [1] https://shopify.dev/docs/apps/build/cli-for-apps#switch-to-a-global-executable-or-local-dependency
      "
    `)
  })

  test('does not show a warning if there is no local dependency', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    vi.mocked(localCLIVersion).mockResolvedValue(undefined)
    const mockOutput = mockAndCaptureOutput()

    // When
    await showMultipleCLIWarningIfNeeded('path', {})

    // Then
    expect(mockOutput.warn()).toBe('')
    mockOutput.clear()
  })

  test('does not show a warning if there is no global dependency', async () => {
    // Given
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(globalCLIVersion).mockResolvedValue(undefined)
    vi.mocked(localCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    const mockOutput = mockAndCaptureOutput()

    // When
    await showMultipleCLIWarningIfNeeded('path', {'@shopify/cli': CLI_KIT_VERSION})

    // Then
    expect(mockOutput.warn()).toBe('')
    mockOutput.clear()
  })
})
