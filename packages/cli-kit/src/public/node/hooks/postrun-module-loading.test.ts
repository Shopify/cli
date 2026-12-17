import {describe, expect, test, vi} from 'vitest'

// The auto-upgrade replaces the files of the running CLI, and every release renames its bundle
// chunks, so a module that first loads after the upgrade starts may no longer exist. These tests
// load the hook in a fresh module registry to see when its modules load and what state it keeps.

const moduleLoads = vi.hoisted(() => [] as string[])

vi.mock('../analytics.js', () => {
  moduleLoads.push('analytics')
  return {reportAnalyticsEvent: vi.fn().mockResolvedValue(undefined)}
})
vi.mock('../error-handler.js', () => {
  moduleLoads.push('error-handler')
  return {sendErrorToBugsnag: vi.fn().mockResolvedValue({reported: true})}
})
vi.mock('./deprecations.js', () => ({postrun: vi.fn()}))
vi.mock('../metadata.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../metadata.js')>()),
  addPublicMetadata: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../upgrade.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../upgrade.js')>()),
  runCLIUpgrade: vi.fn(),
  getOutputUpdateCLIReminder: vi.fn(() => 'Upgrade reminder'),
  versionToAutoUpgrade: vi.fn(),
  warnIfUpgradeAvailable: vi.fn().mockResolvedValue(undefined),
  hasBlockingAutoUpgradeNotification: vi.fn().mockResolvedValue(false),
}))
vi.mock('../version.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../version.js')>()),
  isMajorVersionChange: vi.fn(() => false),
}))
vi.mock('../is-global.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../is-global.js')>()),
  currentProcessIsGlobal: vi.fn(() => true),
  inferPackageManagerForGlobalCLI: vi.fn(() => 'npm'),
}))
vi.mock('../../../private/node/cli-install.js', () => ({runsFromPackageRunner: vi.fn(() => false)}))
vi.mock('../../../private/node/conf-store.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../private/node/conf-store.js')>()),
  runAtMinimumInterval: vi.fn(async (_key: string, _interval: object, task: () => Promise<void>) => {
    await task()
    return true
  }),
}))

const hookOptions = {config: {plugins: new Map()}, Command: {id: 'app dev'}} as any

describe('postrun hook', () => {
  test('loads the modules that run after the upgrade before the upgrade starts', async () => {
    // Given
    vi.resetModules()
    moduleLoads.length = 0
    const {hook} = await import('./postrun.js')
    const upgrade = await import('../upgrade.js')
    vi.mocked(upgrade.versionToAutoUpgrade).mockReturnValue('3.100.0')
    vi.mocked(upgrade.runCLIUpgrade).mockImplementation(async () => {
      moduleLoads.push('upgrade')
      throw new Error('upgrade failed')
    })

    // When
    await hook.call({} as any, hookOptions)

    // Then
    expect(moduleLoads).toEqual(['analytics', 'error-handler', 'upgrade'])
  })

  test('completes even when reporting the command fails', async () => {
    // Given
    vi.resetModules()
    const postrun = await import('./postrun.js')
    const analytics = await import('../analytics.js')
    vi.mocked(analytics.reportAnalyticsEvent).mockRejectedValue(new Error('report failed'))

    // When
    await expect(postrun.hook.call({} as any, hookOptions)).rejects.toThrow('report failed')

    // Then
    expect(postrun.postRunHookHasCompleted()).toBe(true)
  })
})
