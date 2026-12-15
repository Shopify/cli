import {joinPath} from './path.js'
import {mkdir, writeFile} from './fs.js'
import {AbortError} from './error.js'
import {outputDebug, outputContent, outputToken} from './output.js'
import {lstat} from 'fs/promises'
import type {Stats} from 'fs'

const HIDDEN_FOLDER_NAME = '.shopify'

/**
 * Gets the path to the hidden .shopify folder for a given project directory.
 * Creates the folder if it doesn't exist.
 *
 * @param directory - The directory of the project.
 * @returns The path to the created hidden folder.
 */
export async function getOrCreateHiddenShopifyFolder(directory: string): Promise<string> {
  const hiddenFolder = joinPath(directory, HIDDEN_FOLDER_NAME)
  const gitignorePath = joinPath(hiddenFolder, '.gitignore')

  // lstat doesn't follow symbolic links, so the CLI writes only to a real .shopify directory and .gitignore file.
  const hiddenFolderStats = await lstatIfExists(hiddenFolder)
  if (!hiddenFolderStats) {
    outputDebug(outputContent`Creating hidden .shopify folder at ${outputToken.path(hiddenFolder)}...`)
    await mkdir(hiddenFolder)
  } else if (!hiddenFolderStats.isDirectory()) {
    refuseUnsafePath(hiddenFolder, 'a directory')
  }

  const gitignoreStats = await lstatIfExists(gitignorePath)
  if (!gitignoreStats) {
    outputDebug(outputContent`Creating .gitignore in ${outputToken.path(hiddenFolder)}...`)
    await writeFile(gitignorePath, `# Ignore the entire ${HIDDEN_FOLDER_NAME} directory\n*`)
  } else if (!gitignoreStats.isFile()) {
    refuseUnsafePath(gitignorePath, 'a regular file')
  }

  return hiddenFolder
}

async function lstatIfExists(path: string): Promise<Stats | undefined> {
  try {
    return await lstat(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

function refuseUnsafePath(path: string, expectedType: string): never {
  throw new AbortError(
    outputContent`Refusing to write to ${outputToken.path(path)} because it isn't ${expectedType}. It might be a symbolic link.`,
    'Remove it, then run the command again.',
  )
}
