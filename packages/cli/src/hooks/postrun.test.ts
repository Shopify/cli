import hook from './postrun.js'
import {publishLaunchContext} from '../launcher/launch-context.js'
import {hook as cliKitPostrun} from '@shopify/cli-kit/node/hooks/postrun'
import {getAutoUpgradeEnabled} from '@shopify/cli-kit/node/upgrade'
import {fileExists, inTemporaryDirectory, writeFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {afterEach, expect, test, vi} from 'vitest'

vi.mock('@shopify/cli-kit/node/hooks/postrun')
vi.mock('@shopify/cli-kit/node/upgrade')

afterEach(() => {
  delete (globalThis as {[key: symbol]: unknown})[Symbol.for('shopify.cli.launch-context')]
})

test("restores the launcher's auto-upgrade-off file before cli-kit's hook, while auto-upgrade is off", async () => {
  await inTemporaryDirectory(async (installsRoot) => {
    const installed = {version: '5.2.0', directory: '/global/lib/node_modules/@shopify/cli'}
    publishLaunchContext({
      schema: 1,
      installed,
      selected: {...installed, source: 'installed'},
      installsDirectory: installsRoot,
    })
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(false)
    const offFile = joinPath(installsRoot, 'auto-upgrade-off')
    let offFileBeforeCLIKit: boolean | undefined
    vi.mocked(cliKitPostrun).mockImplementation(async () => {
      offFileBeforeCLIKit = await fileExists(offFile)
    })
    const options = {Command: {id: 'version'}, argv: [], config: {}} as unknown as Parameters<typeof hook>[0]

    await hook.call({} as ThisParameterType<typeof hook>, options)

    expect(offFileBeforeCLIKit).toBe(true)
    expect(cliKitPostrun).toHaveBeenCalledWith(options)
  })
})

test("removes the launcher's auto-upgrade-off file while the saved preference is on, when only the file kept copies from running", async () => {
  await inTemporaryDirectory(async (installsRoot) => {
    const installed = {version: '5.2.0', directory: '/global/lib/node_modules/@shopify/cli'}
    const offFile = joinPath(installsRoot, 'auto-upgrade-off')
    await writeFile(offFile, '')
    publishLaunchContext({
      schema: 1,
      installed,
      selected: {...installed, source: 'installed'},
      autoUpgradeOffFile: offFile,
    })
    vi.mocked(getAutoUpgradeEnabled).mockReturnValue(true)
    const options = {Command: {id: 'version'}, argv: [], config: {}} as unknown as Parameters<typeof hook>[0]

    await hook.call({} as ThisParameterType<typeof hook>, options)

    await expect(fileExists(offFile)).resolves.toBe(false)
    expect(cliKitPostrun).toHaveBeenCalledWith(options)
  })
})
