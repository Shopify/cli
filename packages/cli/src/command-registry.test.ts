import {parseManifestCommands} from './command-registry.js'
import {describe, expect, test} from 'vitest'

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
