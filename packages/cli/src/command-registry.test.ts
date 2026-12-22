import {loadCommand, parseManifestCommands} from './command-registry.js'
import {cliPackageDirectory, isQuarantined} from './launcher/installs.js'
import {publishLaunchContext} from './launcher/launch-context.js'
import {writeInstalledCopy} from './launcher/testing/installed-copies.js'
import {inTemporaryDirectory, mkdir, writeFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'

const launchContextKey = Symbol.for('shopify.cli.launch-context')

describe('loadCommand', () => {
  test('quarantines a copy that fails to load a store command, so that the next launch runs another version', async () => {
    await inTemporaryDirectory(async (platformDirectory) => {
      const versionFolder = await writeInstalledCopy(platformDirectory, '5.4.1')
      const cliDirectory = cliPackageDirectory(versionFolder)
      const storeCommandsDirectory = joinPath(cliDirectory, 'dist', 'cli', 'commands', 'store')
      await mkdir(storeCommandsDirectory)
      // The command's file is there, but a chunk of the bundle that it imports is missing.
      await writeFile(joinPath(storeCommandsDirectory, 'info.js'), "import '../../../chunk-missing.js'\n")
      publishLaunchContext({
        schema: 1,
        installed: {version: '5.2.0', directory: '/global/lib/node_modules/@shopify/cli'},
        selected: {version: '5.4.1', directory: cliDirectory, source: 'copy'},
      })

      try {
        await expect(loadCommand('store:info', cliDirectory)).rejects.toThrow(
          "Shopify CLI 5.4.1 couldn't load this command, because some of its files are missing or damaged.",
        )
        expect(isQuarantined(versionFolder)).toBe(true)
      } finally {
        delete (globalThis as {[key: symbol]: unknown})[launchContextKey]
      }
    })
  })

  test('names the package that owns a command loaded from its own file, as the command index does', async () => {
    await inTemporaryDirectory(async (cliDirectory) => {
      const storeCommandsDirectory = joinPath(cliDirectory, 'dist', 'cli', 'commands', 'store')
      await mkdir(storeCommandsDirectory)
      await writeFile(joinPath(storeCommandsDirectory, 'info.js'), 'export default class Info {}\n')

      const command = await loadCommand('store:info', cliDirectory)

      expect(command.customPluginName).toBe('@shopify/store')
    })
  })
})

describe('parseManifestCommands', () => {
  test('returns the commands by ID', () => {
    const commands = {version: {pluginName: '@shopify/cli'}}

    expect(parseManifestCommands(JSON.stringify({version: '5.2.0', commands}))).toStrictEqual(commands)
  })

  test.each([
    ['a truncated manifest', '{"commands": {'],
    ['a manifest without commands', '{"version": "5.2.0"}'],
    ['commands that are a list', '{"commands": []}'],
    ['null', 'null'],
  ])('rejects %s', (_name, manifest) => {
    expect(() => parseManifestCommands(manifest)).toThrow()
  })
})
