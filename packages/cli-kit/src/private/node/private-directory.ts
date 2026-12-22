import {isSubpath, joinPath, resolvePath} from '../../public/node/path.js'
// eslint-disable-next-line no-restricted-imports -- The trust checks run synchronously, as the launcher's do, and cli-kit's exec helpers are asynchronous.
import {spawnSync} from 'node:child_process'
import {chmodSync, lstatSync, readdirSync, realpathSync, rmdirSync, unlinkSync} from 'node:fs'
import {homedir, userInfo} from 'node:os'

interface PrivateRealPathOptions {
  /** The operating system. */
  platform?: NodeJS.Platform
  /** The user's home folder. */
  home?: string
  /** The real path of the folder to start checking from, instead of the root folder. Only tests set it. */
  root?: string
}

/**
 * The real path of a folder whose contents no other user can change. The CLI runs programs that it keeps in such a
 * folder, so it ignores one that another user could change. Use the real path afterwards: a symbolic link on the way
 * could change after the check.
 *
 * On Windows, the folder must be in the user's `AppData\Local` folder, for application data that stays on the
 * machine. Only the user, SYSTEM and administrators can open it, and unlike other folders of the profile, it isn't
 * meant to be shared or redirected to a network folder.
 *
 * On other systems, the folders from the root down to the real folder are checked:
 * - Each belongs to the user or to root.
 * - Neither the group nor others can write to any of them, so no other user can replace a folder on the way.
 * - One of them belongs to the user and only the user can open it, such as `~/Library` on macOS, or a folder that the
 *   CLI creates for itself. No other user can reach anything inside such a folder, whatever the permissions inside it.
 * - On macOS, no folder on the path has an access control list that lets another account change it: such a list can
 *   give rights that the folder's mode doesn't show. Entries for the user, and entries that only deny rights, such as
 *   the one that macOS puts on the home folder and its standard folders, don't count. A folder whose list lets another
 *   account search it doesn't count as one that only the user can open: that account can reach what's inside it. When
 *   the lists can't be read, the folder isn't trusted. Access control lists on other systems aren't read.
 *
 * The launcher of the CLI applies the same rule to its own folders, with its own copy of it.
 *
 * @param directory - The folder.
 * @param options - The operating system and the user's home folder, which default to those of this process.
 * @returns The real path of the folder, or undefined when another user could change it or it doesn't exist.
 */
export function privateRealPath(
  directory: string,
  {platform = process.platform, home = homedir(), root = '/'}: PrivateRealPathOptions = {},
): string | undefined {
  try {
    const realDirectory = realpathSync.native(directory)
    if (platform === 'win32') {
      const localAppData = realpathSync.native(joinPath(home, 'AppData', 'Local'))
      return isSubpath(localAppData, realDirectory, {native: true}) ? realDirectory : undefined
    }
    // A backslash is part of a folder's name here, but the paths of files inside the folder are joined as if it were
    // a separator, and would name files in another folder than the one checked.
    if (realDirectory.includes('\\')) return undefined
    // An entry that lets another account search a folder can only make the walk fail, so it's read only when the
    // modes pass.
    if (!walkFolders(realDirectory, root).onlyUserCanChange) return undefined
    if (platform !== 'darwin') return realDirectory
    const folders = foldersFrom(root, realDirectory)
    const searchableByOthers = foldersOthersCanSearch(folders)
    if (!searchableByOthers) return undefined
    return walkFolders(realDirectory, root, searchableByOthers).onlyUserCanChange ? realDirectory : undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

interface CheckOptions {
  /** The real path of the folder to start checking from, instead of the root folder. Only tests set it. */
  root?: string
}

/**
 * The real path of a folder that becomes one whose contents no other user can change once it's closed to other users:
 * the folder belongs to the user, no symbolic link is on its path, and each folder above it belongs to the user or to
 * root, and neither its group nor others can write to it. No other user can replace anything on that path. On macOS,
 * no access control list of the folder or of a folder above it lets another account change it either, as
 * {@link privateRealPath} requires: closing the folder leaves its list as it is.
 *
 * @param directory - The folder.
 * @param options - The folder to start checking from, which defaults to the root folder.
 * @returns The real path of the folder, or undefined when closing it wouldn't be enough, and on Windows.
 */
export function closablePrivateRealPath(directory: string, {root = '/'}: CheckOptions = {}): string | undefined {
  const userId = process.getuid?.()
  if (userId === undefined) return undefined
  try {
    const stats = lstatSync(directory)
    if (!stats.isDirectory() || stats.uid !== userId) return undefined
    const realDirectory = realpathSync.native(directory)
    // The folders checked must be those on the path itself. Through a link they'd be those of wherever the link led
    // when it was read, which another user could change before the folder changes.
    if (realDirectory.includes('\\') || realDirectory !== resolvePath(directory)) return undefined
    const foldersAbove = foldersFrom(root, parentFolder(realDirectory))
    if (foldersAbove.length === 0) return undefined
    const anotherUserCouldChangeOne = foldersAbove.some((folder) => {
      const folderStats = lstatSync(folder)
      if (!folderStats.isDirectory() || (folderStats.uid !== userId && folderStats.uid !== 0)) return true
      return (folderStats.mode & 0o022) !== 0
    })
    if (anotherUserCouldChangeOne) return undefined
    const onlyUserCanWrite = process.platform !== 'darwin' || aclsLetOnlyUserWrite([...foldersAbove, realDirectory])
    return onlyUserCanWrite ? realDirectory : undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

/**
 * Closes a folder of the user to other users (mode 0700) when that makes it one whose contents no other user can
 * change, as {@link closablePrivateRealPath} decides, after removing the entries in it that another user could have
 * changed: symbolic links, files that belong to another user or that the group or others can write to, and folders of
 * the user that the group or others can write to, with what's in them. No other user can replace anything on the
 * folder's path, so the folder that changes is the one that was checked. The folder is closed only once those entries
 * are gone. A folder of another user stays, unread, because what's in it can still change, and so does a cleanup that
 * fails or that another process still runs: each leaves a folder that the checks don't trust. Use it only for a folder
 * whose contents the CLI can create again, such as downloaded binaries.
 *
 * @param directory - The folder.
 * @param options - The folder to start checking from, which defaults to the root folder.
 * @returns The real path of the folder when it was closed, otherwise undefined.
 */
export function closeToOtherUsers(directory: string, options: CheckOptions = {}): string | undefined {
  const realDirectory = closablePrivateRealPath(directory, options)
  const userId = process.getuid?.()
  if (!realDirectory || userId === undefined) return undefined
  try {
    // While it's cleaned, other users can't change its entries or gain access to it, and the checks don't trust it
    // yet, even when their only permission was to write to it, which without search permission changes nothing.
    const {mode} = lstatSync(realDirectory)
    chmodSync(realDirectory, 0o700 | (mode & 0o077 & ~((mode & 0o011) << 1)))
    let cleaned = true
    for (const entry of readdirSync(realDirectory)) {
      // A name can hold a backslash, which joinPath would read as a separator.
      const path = `${realDirectory}/${entry}`
      const stats = lstatSync(path)
      if (!stats.isDirectory()) {
        if (stats.isSymbolicLink() || stats.uid !== userId || (stats.mode & 0o022) !== 0) unlinkSync(path)
      } else if (stats.uid !== userId) {
        cleaned = false
      } else if ((stats.mode & 0o022) !== 0) {
        cleaned = removeFolderOfUser(path, userId) && cleaned
      }
    }
    if (!cleaned) return undefined
    chmodSync(realDirectory, 0o700)
    return realDirectory
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

/**
 * Removes a folder of the user and what's in it, unless a folder of another user is inside it, which stays unread.
 * Before each folder is read, the group and others lose their read and search permissions on it and keep only the
 * write permissions they had, inside a folder whose entries they can't change: without search permission, no other
 * user can list or change its entries while they're removed, and a cleanup that fails leaves the folder marked as one
 * that others can write to, which the next cleanup removes. Links are removed, never followed. On macOS, a folder whose
 * access control list lets another account search or change it stays unread, as changing its mode leaves that list as
 * it is.
 *
 * @param folder - The folder, whose name no other user can change.
 * @param userId - The user's ID.
 * @returns Whether the folder is gone.
 */
function removeFolderOfUser(folder: string, userId: number): boolean {
  if (process.platform === 'darwin' && !onlyUserCanReachThroughACL(folder)) return false
  chmodSync(folder, 0o700 | (lstatSync(folder).mode & 0o022))
  let empty = true
  for (const entry of readdirSync(folder)) {
    const path = `${folder}/${entry}`
    const stats = lstatSync(path)
    if (!stats.isDirectory()) {
      unlinkSync(path)
    } else if (stats.uid === userId) {
      empty = removeFolderOfUser(path, userId) && empty
    } else {
      empty = false
    }
  }
  if (empty) rmdirSync(folder)
  return empty
}

/**
 * Whether no other user can rename or remove what the user creates in a folder: each folder from the root down to it
 * belongs to the user or to root, and neither its group nor others can write to it, unless it's sticky, as `/tmp` is.
 * In a sticky folder, only the owner of an entry, the owner of the folder and root can rename or remove the entry. The
 * folders inside a folder of the user that only the user can open aren't checked: no other user can reach them. On
 * macOS, no access control list of a folder on the path lets another account change it either, and a folder whose
 * list lets another account search it doesn't count as one that only the user can open, as {@link privateRealPath}
 * requires.
 *
 * @param realDirectory - The real path of the folder.
 * @param options - The folder to start checking from, which defaults to the root folder.
 * @returns True for such a folder, and false on Windows.
 */
export function protectsEntriesOfUser(realDirectory: string, {root = '/'}: CheckOptions = {}): boolean {
  const userId = process.getuid?.()
  if (userId === undefined || realDirectory.includes('\\')) return false
  try {
    const folders = foldersFrom(root, realDirectory)
    if (folders.length === 0 || !othersCannotChangeEntries(folders, userId, new Set())) return false
    if (process.platform !== 'darwin') return true
    const searchableByOthers = foldersOthersCanSearch(folders)
    return searchableByOthers !== undefined && othersCannotChangeEntries(folders, userId, searchableByOthers)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

function othersCannotChangeEntries(folders: string[], userId: number, searchableByOthers: Set<string>): boolean {
  for (const folder of folders) {
    const stats = lstatSync(folder)
    if (!stats.isDirectory() || (stats.uid !== userId && stats.uid !== 0)) return false
    if (stats.uid === userId && (stats.mode & 0o077) === 0 && !searchableByOthers.has(folder)) return true
    if ((stats.mode & 0o022) !== 0 && (stats.mode & 0o1000) === 0) return false
  }
  return true
}

/**
 * The first folder on a folder's real path that its group or others can write to, where {@link privateRealPath}'s
 * checks stop: the folder whose permissions keep other users able to change what's in the folder.
 *
 * @param directory - The folder.
 * @param options - The folder to start checking from, which defaults to the root folder.
 * @returns The real path of that folder, or undefined when there's none, such as when only the user can change what's in
 * the folder or another user owns a folder on its path, and on Windows.
 */
export function folderOthersCanWrite(directory: string, {root = '/'}: CheckOptions = {}): string | undefined {
  try {
    const realDirectory = realpathSync.native(directory)
    if (realDirectory.includes('\\')) return undefined
    const walk = walkFolders(realDirectory, root)
    return walk.onlyUserCanChange ? undefined : walk.writableByOthers
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

/**
 * The permissions to remove from a folder, as `chmod` names them, so that neither its group nor others can write to it.
 * There are none to suggest for a folder of root or of another user, or for a sticky one such as `/tmp`: those are the
 * system's.
 *
 * @param folder - The folder.
 * @returns `g-w`, `o-w` or `go-w`, or undefined when there's nothing for the user to remove.
 */
export function writePermissionsToRemove(folder: string): 'g-w' | 'o-w' | 'go-w' | undefined {
  try {
    const stats = lstatSync(folder)
    if (stats.uid === 0 || stats.uid !== process.getuid?.() || (stats.mode & 0o1000) !== 0) return undefined
    const groupCanWrite = (stats.mode & 0o020) !== 0
    const othersCanWrite = (stats.mode & 0o002) !== 0
    if (groupCanWrite && othersCanWrite) return 'go-w'
    if (groupCanWrite) return 'g-w'
    if (othersCanWrite) return 'o-w'
    return undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

type FolderWalk = {onlyUserCanChange: true} | {onlyUserCanChange: false; writableByOthers?: string}

/**
 * Checks the folders from the root down to a real path, until one decides whether other users can change what's in it.
 *
 * @param realDirectory - The real path of the folder.
 * @param root - The real path of the folder to start from.
 * @param searchableByOthers - The folders that an access control list lets another account search, which don't count
 * as folders that only the user can open.
 * @returns Whether only the user can change what's in the folder, and otherwise the folder that its group or others can
 * write to, when that's what decided.
 */
function walkFolders(realDirectory: string, root: string, searchableByOthers = new Set<string>()): FolderWalk {
  const userId = process.getuid?.()
  if (userId === undefined) return {onlyUserCanChange: false}
  for (const folder of foldersFrom(root, realDirectory)) {
    const stats = lstatSync(folder)
    if (!stats.isDirectory() || (stats.uid !== userId && stats.uid !== 0)) return {onlyUserCanChange: false}
    if (stats.uid === userId && (stats.mode & 0o077) === 0 && !searchableByOthers.has(folder)) {
      return {onlyUserCanChange: true}
    }
    if ((stats.mode & 0o022) !== 0) return {onlyUserCanChange: false, writableByOthers: folder}
  }
  return {onlyUserCanChange: false}
}

/**
 * The folders from `root` down to `path`, both included, or none when `path` isn't inside `root`.
 *
 * @param root - A real path.
 * @param path - A real path.
 * @returns The folders, outermost first.
 */
function foldersFrom(root: string, path: string): string[] {
  const folders = [path]
  while (folders[0] !== root) {
    const folder = folders[0]!
    const parent = parentFolder(folder)
    if (parent === folder) return []
    folders.unshift(parent)
  }
  return folders
}

function parentFolder(realPath: string): string {
  return realPath.slice(0, realPath.lastIndexOf('/')) || '/'
}

// The rights of an access control list entry that let an account change a file or a folder: write to the file, add,
// remove or rename what's in the folder, remove either, or change its attributes, permissions or owner. For folders,
// `ls` names the rights to write and to append `add_file` and `add_subdirectory`.
const aclWriteRights = new Set([
  'write',
  'add_file',
  'add_subdirectory',
  'delete_child',
  'append',
  'writeattr',
  'writeextattr',
  'writesecurity',
  'chown',
  'delete',
])

/** What the access control list entries of a file or a folder let other accounts than the user do. */
interface OthersACLAccess {
  /** Whether an entry lets another account change the file or folder. */
  change: boolean
  /** Whether an entry lets another account search the folder: open what's inside it, whatever the folder's mode. */
  search: boolean
}

/**
 * What the access control lists of files and folders let other accounts than the user do, as macOS's `ls -lde` lists
 * them.
 *
 * @param paths - The paths of the files and folders.
 * @returns What other accounts may do with each of them, in the same order, or undefined when `ls` fails, times out or
 * gives output that {@link aclAccounts} can't read.
 */
export function othersACLAccess(paths: string[]): OthersACLAccess[] | undefined {
  // `ls` usually lists a few folders in milliseconds, but it names accounts through the directory service, which can
  // wait on a network server. The check waits a second at most: enough for a busy machine, without hanging when the
  // service doesn't answer. `ls` gets no environment variables, so none of them changes what it prints.
  const listing = spawnSync('/bin/ls', ['-lde', ...paths], {encoding: 'utf8', env: {}, timeout: 1000})
  const accounts = listing.status === 0 ? aclAccounts(listing.stdout, paths.length) : undefined
  const user = `user:${userInfo().username}`
  return accounts?.map(({change, search}) => ({
    change: change.some((account) => account !== user),
    search: search.some((account) => account !== user),
  }))
}

/**
 * Whether the access control lists of files and folders let no other account than the user change them, as macOS's
 * `ls -lde` lists them.
 *
 * @param paths - The paths of the files and folders.
 * @returns False when an entry lets another account change one of them, or when the lists can't be read.
 */
export function aclsLetOnlyUserWrite(paths: string[]): boolean {
  return othersACLAccess(paths)?.every(({change}) => !change) ?? false
}

/**
 * Whether the access control list of a folder lets no other account than the user change or search it.
 *
 * @param folder - The folder.
 * @returns False when an entry lets another account change or search it, or when the list can't be read.
 */
function onlyUserCanReachThroughACL(folder: string): boolean {
  return othersACLAccess([folder])?.every(({change, search}) => !change && !search) ?? false
}

/**
 * The folders, among some, whose access control lists let another account than the user search them.
 *
 * @param folders - The folders.
 * @returns Those folders, or undefined when the lists can't be read or let another account change one of the folders.
 */
function foldersOthersCanSearch(folders: string[]): Set<string> | undefined {
  const access = othersACLAccess(folders)
  if (!access || access.some(({change}) => change)) return undefined
  return new Set(folders.filter((_folder, index) => access[index]?.search))
}

/** The accounts that the access control list of a file or a folder allows to change it, and to search it. */
interface ACLAccounts {
  change: string[]
  search: string[]
}

/**
 * Reads the accounts that access control lists allow to change files and folders, and to search folders, from the
 * output of macOS's `ls -lde` for them: a line for each file or folder, followed by a line for each entry of its access
 * control list, such as ` 0: group:everyone deny delete`. An entry names an account as `user:<name>` or
 * `group:<name>`, or by its UUID when the account has no name, then says `inherited` when the file or folder inherited
 * the entry, and whether it allows or denies the rights that follow, such as
 * ` 1: group:staff inherited allow list,add_file,file_inherit`. Entries that deny rights only take them away. A line
 * for anything other than a file or a folder, such as a symbolic link, makes the listing unreadable.
 *
 * @param listing - The output of `ls -lde`.
 * @param pathCount - The number of files and folders that `ls` listed.
 * @returns For each file or folder, in order, the accounts that an entry allows a right to change it, and those that an
 * entry allows to search it, as `ls` names them, or undefined when the output isn't a listing of that number of files
 * and folders.
 */
export function aclAccounts(listing: string, pathCount: number): ACLAccounts[] | undefined {
  const listed: ACLAccounts[] = []
  for (const line of listing.split('\n')) {
    if (/^[-d][-rwxsStT]{9}[ @+]/.test(line)) {
      listed.push({change: [], search: []})
    } else if (line !== '') {
      const entry = /^ \d+: (.+?)(?: inherited)? (allow|deny) ([\w,]*)$/.exec(line)
      const accounts = listed[listed.length - 1]
      if (!entry || !accounts) return undefined
      const [, account = '', type, rights = ''] = entry
      const allowed = type === 'allow' ? rights.split(',') : []
      if (allowed.some((right) => aclWriteRights.has(right))) accounts.change.push(account)
      if (allowed.includes('search')) accounts.search.push(account)
    }
  }
  return listed.length === pathCount ? listed : undefined
}
