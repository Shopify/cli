import {cliPackageDirectory, pointerPath, privateRealPath, versionDirectory} from '../installs.js'
import {inTemporaryDirectory, mkdir, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {lstatSync, mkdtempSync, realpathSync, rmSync} from 'node:fs'
import {homedir, tmpdir} from 'node:os'

/**
 * Creates a folder in `/tmp`, where anyone can create files, and removes it afterwards. Launchers trust nothing in it,
 * whatever its own permissions.
 *
 * @param callback - Receives the real path of the folder, which only the user can open at first.
 * @returns What `callback` returns.
 */
export async function inSharedTemporaryDirectory<T>(callback: (directory: string) => Promise<T>): Promise<T> {
  const directory = realpathSync(mkdtempSync('/tmp/shopify-cli-'))
  try {
    return await callback(directory)
  } finally {
    rmSync(directory, {recursive: true, force: true})
  }
}

/**
 * Whether the folders down to the home folder suit {@link inOpenTemporaryDirectory}: each belongs to the user or to root,
 * no other user can write to it, and none of them is one that only the user can open.
 */
export const homeFolderIsOpen = process.platform !== 'win32' && foldersAreOpen(homedir())

/** Whether launchers trust a new folder that only the user can open, in the home folder. */
export const homeFolderTakesPrivateFolders = newFoldersAreTrusted(homedir())

const temporaryFolderTakesPrivateFolders = newFoldersAreTrusted(systemTemporaryFolder())

/**
 * Whether {@link inPrivateTemporaryDirectory} can create a folder that launchers trust. Tests that need one skip without
 * it, as where the system's temporary folder is open to everyone and the home folder to the user's group.
 */
export const privateTemporaryDirectoriesAvailable = temporaryFolderTakesPrivateFolders || homeFolderTakesPrivateFolders

/**
 * Creates a folder that launchers trust, and removes it afterwards. The system's temporary folder holds it, where only
 * the user can open that folder, as on macOS and Windows. Where everyone can write to it, as to `/tmp` on Linux, the
 * home folder holds it instead. Use it in tests that skip unless {@link privateTemporaryDirectoriesAvailable}.
 *
 * @param callback - Receives the folder.
 * @returns What `callback` returns.
 */
export async function inPrivateTemporaryDirectory<T>(callback: (directory: string) => Promise<T>): Promise<T> {
  if (temporaryFolderTakesPrivateFolders) return inTemporaryDirectory(callback)
  if (!homeFolderTakesPrivateFolders) throw new Error("Launchers wouldn't trust a temporary folder here.")
  const directory = realpathSync(mkdtempSync(joinPath(homedir(), '.shopify-cli-test-')))
  try {
    return await callback(directory)
  } finally {
    rmSync(directory, {recursive: true, force: true})
  }
}

/**
 * Creates a folder in the home folder, and removes it afterwards, for tests of which folders launchers trust. No folder
 * above it is one that only the user can open, so the permissions of the folder and of what it holds decide. Use it in
 * tests that skip unless {@link homeFolderIsOpen}, or unless {@link homeFolderTakesPrivateFolders} for tests that only
 * need the folder trusted.
 *
 * @param callback - Receives the real path of the folder, which only the user can open at first.
 * @returns What `callback` returns.
 */
export async function inOpenTemporaryDirectory<T>(callback: (directory: string) => Promise<T>): Promise<T> {
  const directory = realpathSync(mkdtempSync(joinPath(homedir(), '.shopify-cli-test-')))
  try {
    return await callback(directory)
  } finally {
    rmSync(directory, {recursive: true, force: true})
  }
}

function systemTemporaryFolder(): string {
  try {
    return realpathSync(tmpdir())
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return tmpdir()
  }
}

// A new folder that only the user can open is trusted in a folder that launchers trust, or in one that no other user
// can change, where the new folder is the one that only the user can open.
function newFoldersAreTrusted(parent: string): boolean {
  if (privateRealPath(parent)) return true
  return process.platform !== 'win32' && foldersAreOpen(parent)
}

// Each folder down to this one belongs to the user or to root, no other user can write to it, and none of them is one
// that only the user can open.
function foldersAreOpen(folder: string): boolean {
  const userId = process.getuid?.()
  try {
    const realFolder = realpathSync(folder)
    const folders = [realFolder]
    for (let parent = dirname(realFolder); parent !== folders[0]; parent = dirname(parent)) folders.unshift(parent)
    return folders.every((path) => {
      const stats = lstatSync(path)
      if (stats.uid !== userId && stats.uid !== 0) return false
      if (stats.uid === userId && (stats.mode & 0o077) === 0) return false
      return (stats.mode & 0o022) === 0
    })
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

/**
 * A `dist/launcher.js` for an installed copy whose `prepareCLI` records the context it gets in
 * `globalThis.launchedContexts`, and whose command records the version it ran in `globalThis.ranVersions`.
 */
const recordingLauncherSource = `
export async function prepareCLI(context) {
  globalThis.launchedContexts = [...(globalThis.launchedContexts ?? []), context]
  return async () => {
    globalThis.ranVersions = [...(globalThis.ranVersions ?? []), context.selected.version]
  }
}
`

interface InstalledCopyOptions {
  /** The contents of `install.json`. Defaults to a valid record without a Node range. */
  record?: unknown
  /** The source of the copy's `dist/launcher.js`, or null to leave it out. */
  launcherSource?: string | null
}

/**
 * Writes an installed copy of a CLI version, as the installer leaves it.
 *
 * @param platformDirectory - The folder of installed versions for this platform.
 * @param version - The version.
 * @param options - The record and launcher to write.
 * @returns The folder of the installed version.
 */
export async function writeInstalledCopy(
  platformDirectory: string,
  version: string,
  options: InstalledCopyOptions = {},
): Promise<string> {
  const directory = versionDirectory(platformDirectory, version)
  const distDirectory = joinPath(cliPackageDirectory(directory), 'dist')
  await mkdir(distDirectory)
  await writeFile(joinPath(directory, 'install.json'), JSON.stringify(options.record ?? {schema: 1, version}))
  const launcherSource = options.launcherSource === undefined ? recordingLauncherSource : options.launcherSource
  if (launcherSource !== null) await writeFile(joinPath(distDirectory, 'launcher.js'), launcherSource)
  await writeFile(joinPath(cliPackageDirectory(directory), 'package.json'), JSON.stringify({type: 'module'}))
  return directory
}

/**
 * Writes the pointer of a major version.
 *
 * @param platformDirectory - The folder of installed versions for this platform.
 * @param major - The major version.
 * @param content - The pointer's contents.
 */
export async function writePointer(platformDirectory: string, major: number, content: unknown): Promise<void> {
  const path = pointerPath(platformDirectory, major)
  await mkdir(dirname(path))
  await writeFile(path, JSON.stringify(content))
}
