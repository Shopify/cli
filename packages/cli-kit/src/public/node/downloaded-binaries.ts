/**
 * The binaries that the CLI downloads and then runs, such as the tools that build and run functions, and the folder it
 * keeps them in.
 */
import {randomUUID} from './crypto.js'
import {AbortError} from './error.js'
import {fileHasExecutablePermissions} from './fs.js'
import {outputDebug} from './output.js'
import {joinPath} from './path.js'
import {warnAboutTemporaryFolder} from '../../private/node/downloaded-binaries-warning.js'
import {
  aclsLetOnlyUserWrite,
  closeToOtherUsers,
  othersACLAccess,
  privateRealPath,
  protectsEntriesOfUser,
} from '../../private/node/private-directory.js'
import {constants, lstatSync, realpathSync, statSync} from 'node:fs'
import {access, lstat, mkdir, open, readdir, rm, unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'

/**
 * What a downloaded binary is: a program for the operating system, a WebAssembly module, or a script that Node runs.
 */
export type DownloadedBinaryKind = 'executable' | 'wasm' | 'script'

// Mach-O programs, 32- and 64-bit, in either byte order, and universal programs that hold several of them.
const machOMagicNumbers = ['feedface', 'feedfacf', 'cefaedfe', 'cffaedfe', 'cafebabe', 'cafebabf']
const elfMagicNumber = '7f454c46'
const wasmMagicNumber = '0061736d'

// The names that temporaryDownloadPath gives: the binary's name, a random UUID and `.download`.
const temporaryDownloadName = /\.[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\.download$/
// A download writes to its temporary file or folder as its data arrives, and stops when none comes for a while, so a
// temporary download that hasn't changed for a day belongs to a download that was interrupted.
const interruptedDownloadAgeMs = 24 * 60 * 60 * 1000

interface PrepareDownloadedBinariesDirectoryOptions {
  /**
   * The `bin` folder of the package that runs, such as the one that holds `run.js` in the installed CLI. Pass the
   * folder of the caller's own package, found from where its code runs.
   */
  packageDirectory?: string
}

/**
 * Prepares a folder for binaries that the CLI downloads and runs, such as the binary cache folder. It creates the
 * missing folders of the path so that only the user can open them, whatever the umask. The CLI runs these binaries, so
 * it uses the folder only when no other user can change what's in it. Otherwise it uses the package's own folder when
 * the user can write to it, and otherwise the user's own folder for downloaded binaries in the system's temporary
 * folder, which every process of the user shares until the system removes it, with a warning the first time.
 *
 * @param directory - The folder for downloaded binaries, or a folder that this function returned.
 * @param options - The package's own folder.
 * @returns The real path of the folder to download binaries into and run them from.
 * @throws AbortError when none of the folders can be used.
 */
export async function prepareDownloadedBinariesDirectory(
  directory: string,
  {packageDirectory}: PrepareDownloadedBinariesDirectoryOptions = {},
): Promise<string> {
  // The package's own folder holds the code that runs, so whoever can change what's in it could already change that
  // code: a check of who else can change the folder would add nothing, and it's never closed to other users as the
  // cache is. The files in it are another matter, as earlier versions of the CLI wrote binaries there that their group
  // can change, so isUsableDownloadedBinary checks each binary, in this folder as in the others.
  const isPackageDirectory = packageDirectory !== undefined && isSameFolder(directory, packageDirectory)
  if (!isPackageDirectory) {
    const cacheDirectory = await privateCacheDirectory(directory)
    if (cacheDirectory) return cacheDirectory
  }
  const packageFolder = packageDirectory === undefined ? undefined : await writableFolder(packageDirectory)
  if (packageFolder) return packageFolder
  const temporaryDirectory = await temporaryBinariesDirectory()
  if (temporaryDirectory !== directory && !isPackageDirectory) warnAboutTemporaryFolder(directory, temporaryDirectory)
  return temporaryDirectory
}

/**
 * A path next to a binary to download it to before it's moved into place. When a download is interrupted, what it
 * leaves there is removed later by {@link removeInterruptedDownloads}.
 *
 * @param binaryPath - The path of the binary.
 * @returns The path.
 */
export function temporaryDownloadPath(binaryPath: string): string {
  return `${binaryPath}.${randomUUID()}.download`
}

/**
 * Removes the temporary files and folders that interrupted downloads left in a folder for downloaded binaries, such as
 * when the process stopped during a download: the entries that {@link temporaryDownloadPath} names and that haven't
 * changed for a day. A download that still runs, in this process or another one, changes its entry more often than
 * that. It removes a link itself, never what it leads to, and it never fails: what it can't remove stays. Use it only
 * in a folder that {@link prepareDownloadedBinariesDirectory} returned, where only the CLI names entries this way.
 *
 * @param directory - The folder.
 */
export async function removeInterruptedDownloads(directory: string): Promise<void> {
  let entries: string[]
  try {
    entries = await readdir(directory)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return
  }
  const changedBefore = Date.now() - interruptedDownloadAgeMs
  await Promise.all(
    entries
      .filter((entry) => temporaryDownloadName.test(entry))
      .map(async (entry) => {
        // A name can hold a backslash, which joinPath would read as a separator.
        const path = `${directory}/${entry}`
        try {
          const stats = await lstat(path)
          if (stats.mtimeMs > changedBefore) return
          if (stats.isDirectory()) {
            await rm(path, {recursive: true, force: true})
          } else {
            await unlink(path)
          }
          // eslint-disable-next-line no-catch-all/no-catch-all
        } catch {
          // Another process removed it, or Windows keeps it open: it stays for a later download.
        }
      }),
  )
}

/**
 * Whether a downloaded binary can be used: a file that only the user can change, that isn't empty, that starts as its
 * kind of file does on the platform, and, for a program, that the user can run. A download that stopped early, a web
 * page that a proxy sent instead of the binary, a file that other users could change and a program that the user can't
 * run all fail this check, so the CLI downloads the binary again instead of running it, and the download replaces the
 * file.
 *
 * @param path - The path of the binary.
 * @param kind - What the binary is.
 * @param platform - The operating system that runs it.
 * @returns True when the binary looks usable.
 */
export async function isUsableDownloadedBinary(
  path: string,
  kind: DownloadedBinaryKind,
  platform: NodeJS.Platform = process.platform,
): Promise<boolean> {
  if (!(await onlyUserCanChangeFile(path, platform))) return false
  // Windows files have no mode that lets the user run them. WebAssembly modules and scripts are read, not run as
  // programs.
  if (kind === 'executable' && platform !== 'win32' && !(await fileHasExecutablePermissions(path))) return false
  let start: Buffer
  try {
    const file = await open(path, 'r')
    try {
      const {buffer, bytesRead} = await file.read(Buffer.alloc(512), 0, 512, 0)
      start = buffer.subarray(0, bytesRead)
    } finally {
      await file.close()
    }
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
  const magicNumber = start.subarray(0, 4).toString('hex')
  switch (kind) {
    case 'executable':
      if (platform === 'win32') return start.subarray(0, 2).toString('latin1') === 'MZ'
      if (platform === 'darwin') return machOMagicNumbers.includes(magicNumber)
      return magicNumber === elfMagicNumber
    case 'wasm':
      return magicNumber === wasmMagicNumber
    case 'script': {
      const text = start.toString('utf8').trimStart()
      return text !== '' && !text.startsWith('<')
    }
  }
}

/**
 * Whether only the user can change a file: it belongs to the user or to root, and neither its group nor others can
 * write to it. On macOS, no access control list of the file lets another account change it either. A symbolic link
 * isn't such a file, even when it leads to one. The folder that holds the file decides who can rename or replace it.
 * Windows files have no such owners and modes, so there every file passes.
 *
 * @param path - The path of the file.
 * @param platform - The operating system that runs the file.
 * @returns True for such a file.
 */
async function onlyUserCanChangeFile(path: string, platform: NodeJS.Platform): Promise<boolean> {
  const userId = process.getuid?.()
  if (platform === 'win32' || userId === undefined) return true
  try {
    const stats = await lstat(path)
    if (!stats.isFile() || (stats.uid !== userId && stats.uid !== 0) || (stats.mode & 0o022) !== 0) return false
    return process.platform !== 'darwin' || aclsLetOnlyUserWrite([path])
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

/**
 * The real path of a folder for downloaded binaries when no other user can change what's in it. It creates the missing
 * folders of the path so that only the user can open them, and closes a folder of the user that an earlier version of
 * the CLI created with the umask's mode, when no other user could change it.
 *
 * @param directory - The folder.
 * @returns The real path of the folder, or undefined when other users could change what's in it.
 */
async function privateCacheDirectory(directory: string): Promise<string | undefined> {
  try {
    await mkdir(directory, {recursive: true, mode: 0o700})
    const realDirectory = privateRealPath(directory)
    if (realDirectory) return realDirectory
    if (closeToOtherUsers(directory) !== undefined) return privateRealPath(directory)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    // A folder that the CLI can't create can't hold its binaries either.
  }
  return undefined
}

/**
 * The real path of a folder that the user can write to, which must already exist.
 *
 * @param directory - The folder.
 * @returns The real path, or undefined when the folder is missing or the user can't write to it.
 */
async function writableFolder(directory: string): Promise<string | undefined> {
  try {
    const realDirectory = realpathSync.native(directory)
    if (!statSync(realDirectory).isDirectory()) return undefined
    await access(realDirectory, constants.W_OK)
    return realDirectory
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

function isSameFolder(directory: string, otherDirectory: string): boolean {
  try {
    return realpathSync.native(directory) === realpathSync.native(otherDirectory)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

/**
 * The user's own folder for downloaded binaries in the system's temporary folder, created on first use. The CLI uses
 * it only when no other user can change what's in it: on Windows, when it's in the user's `AppData\Local` folder; on
 * other systems, when it belongs to the user, only the user can open it, and no other user can rename or remove it. On
 * macOS, no access control list of it or of a folder above it lets another account change it either, and its own list
 * lets no other account search it.
 *
 * @returns The real path of the folder.
 * @throws AbortError when other users could change the folder, or it can't be created.
 */
async function temporaryBinariesDirectory(): Promise<string> {
  try {
    const directory = await userFolderInTemporaryFolder()
    if (directory) return directory
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    outputDebug(`Downloaded binaries can't go in the system's temporary folder: ${String(error)}`)
  }
  throw new AbortError(
    "Shopify CLI can't find a folder that only you can change for the binaries it downloads.",
    'Set `XDG_CACHE_HOME` to a folder that only you can write to.',
  )
}

async function userFolderInTemporaryFolder(): Promise<string | undefined> {
  const temporaryRoot = realpathSync.native(tmpdir())
  const userId = process.getuid?.()
  if (userId === undefined) {
    const directory = joinPath(temporaryRoot, 'shopify-cli-binaries')
    await mkdir(directory, {recursive: true})
    return privateRealPath(directory)
  }
  if (!protectsEntriesOfUser(temporaryRoot)) return undefined
  // Each user has a folder of their own, as the system's temporary folder can be shared by every user.
  const directory = joinPath(temporaryRoot, `shopify-cli-binaries-${userId}`)
  await createFolderIfMissing(directory)
  return isPrivateFolderOfUser(directory, userId) ? directory : undefined
}

async function createFolderIfMissing(directory: string): Promise<void> {
  try {
    await mkdir(directory, {mode: 0o700})
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error
  }
}

/**
 * Whether a folder belongs to the user and only the user can open it, and on macOS, no access control list of it lets
 * another account change or search it. A symbolic link isn't such a folder, even when it leads to one.
 *
 * @param directory - The folder.
 * @param userId - The user's ID.
 * @returns True for such a folder.
 */
function isPrivateFolderOfUser(directory: string, userId: number): boolean {
  try {
    const stats = lstatSync(directory)
    if (!stats.isDirectory() || stats.uid !== userId || (stats.mode & 0o077) !== 0) return false
    if (process.platform !== 'darwin') return true
    return othersACLAccess([directory])?.every(({change, search}) => !change && !search) ?? false
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}
