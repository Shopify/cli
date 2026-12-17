import {getOrCreateHiddenShopifyFolder} from './hidden-folder.js'
import {AbortError} from './error.js'
import {joinPath} from './path.js'
import * as fs from './fs.js'
import {describe, expect, test, vi} from 'vitest'

describe('getOrCreateHiddenShopifyFolder', () => {
  test('creates hidden .shopify folder and returns its path', async () => {
    await fs.inTemporaryDirectory(async (tmpDir) => {
      // When
      const result = await getOrCreateHiddenShopifyFolder(tmpDir)
      const expectedFolder = joinPath(tmpDir, '.shopify')

      // Then
      expect(result).toBe(expectedFolder)
      await expect(fs.fileExists(expectedFolder)).resolves.toBe(true)
    })
  })

  test('creates .gitignore file in the hidden folder', async () => {
    await fs.inTemporaryDirectory(async (tmpDir) => {
      // When
      await getOrCreateHiddenShopifyFolder(tmpDir)
      const hiddenFolder = joinPath(tmpDir, '.shopify')
      const gitignorePath = joinPath(hiddenFolder, '.gitignore')

      // Then
      await expect(fs.fileExists(gitignorePath)).resolves.toBe(true)
      const gitignoreContent = await fs.readFile(gitignorePath)
      expect(gitignoreContent).toContain('# Ignore the entire .shopify directory')
      expect(gitignoreContent).toContain('*')
    })
  })

  test('does not recreate the folder or .gitignore if they already exist', async () => {
    await fs.inTemporaryDirectory(async (tmpDir) => {
      // Given
      await fs.mkdir(joinPath(tmpDir, '.shopify'))
      await fs.writeFile(joinPath(tmpDir, '.shopify', '.gitignore'), 'test')
      const mkdirSpy = vi.spyOn(fs, 'mkdir')
      const writeFileSpy = vi.spyOn(fs, 'writeFile')

      // When
      await getOrCreateHiddenShopifyFolder(tmpDir)

      // Then
      expect(mkdirSpy).not.toHaveBeenCalled()
      expect(writeFileSpy).not.toHaveBeenCalled()
    })
  })

  test('refuses a .shopify folder that is a symbolic link and writes nothing through it', async () => {
    await fs.inTemporaryDirectory(async (projectDirectory) => {
      await fs.inTemporaryDirectory(async (externalDirectory) => {
        // Given
        await fs.symlink(externalDirectory, joinPath(projectDirectory, '.shopify'))

        // When
        const result = getOrCreateHiddenShopifyFolder(projectDirectory)

        // Then
        await expect(result).rejects.toBeInstanceOf(AbortError)
        await expect(fs.readdir(externalDirectory)).resolves.toEqual([])
      })
    })
  })

  test('refuses a .gitignore that is a symbolic link and leaves its target alone', async () => {
    await fs.inTemporaryDirectory(async (projectDirectory) => {
      await fs.inTemporaryDirectory(async (externalDirectory) => {
        // Given
        const targetPath = joinPath(externalDirectory, 'target')
        await fs.mkdir(joinPath(projectDirectory, '.shopify'))
        await fs.symlink(targetPath, joinPath(projectDirectory, '.shopify', '.gitignore'))

        // When
        const result = getOrCreateHiddenShopifyFolder(projectDirectory)

        // Then
        await expect(result).rejects.toBeInstanceOf(AbortError)
        await expect(fs.fileExists(targetPath)).resolves.toBe(false)
      })
    })
  })

  test('creates the folder when the project directory is reached through a symbolic link', async () => {
    await fs.inTemporaryDirectory(async (tmpDir) => {
      // Given
      const projectDirectory = joinPath(tmpDir, 'project')
      const linkedProjectDirectory = joinPath(tmpDir, 'linked-project')
      await fs.mkdir(projectDirectory)
      await fs.symlink(projectDirectory, linkedProjectDirectory)

      // When
      const result = await getOrCreateHiddenShopifyFolder(linkedProjectDirectory)

      // Then
      expect(result).toBe(joinPath(linkedProjectDirectory, '.shopify'))
      await expect(fs.fileExists(joinPath(projectDirectory, '.shopify', '.gitignore'))).resolves.toBe(true)
    })
  })
})
