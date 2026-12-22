import {packageBinDirectory} from './package-bin-directory.js'
import {inTemporaryDirectory, mkdir, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'
import {pathToFileURL} from 'node:url'

describe('packageBinDirectory', () => {
  test.each([
    ['a chunk of a bundle', ['dist', 'chunk-ABCD1234.js']],
    ['a module of the package that runs unbundled', ['dist', 'cli', 'services', 'package-bin-directory.js']],
  ])('is the bin folder next to the nearest package.json, for %s', async (_case, modulePath) => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const packageDirectory = joinPath(tmpDir, 'node_modules', '@shopify', 'cli')
      const module = joinPath(packageDirectory, ...modulePath)
      await mkdir(dirname(module))
      await writeFile(joinPath(packageDirectory, 'package.json'), '{}')
      await writeFile(module, '')

      // When
      const got = packageBinDirectory(pathToFileURL(module).href)

      // Then
      expect(got).toBe(joinPath(packageDirectory, 'bin'))
    })
  })
})
