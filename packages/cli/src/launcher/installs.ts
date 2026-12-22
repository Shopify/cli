/**
 * The folder where the CLI keeps installed copies of newer versions of itself, and the files in it.
 *
 * Every version of the CLI reads these files, including the launchers of package-manager installations that never
 * update, so their format is a contract. Later versions must keep writing files that schema 1 readers understand.
 *
 * ```
 * <installs>/<platform>-<arch>/   only the user can open it (mode 0700), so other users can't reach the copies
 *   current-<major>.json          {"schema": 1, "version": "5.4.1", "previous": "5.4.0"}
 *   versions/<version>/           an npm prefix, with node_modules/@shopify/cli
 *     install.json                {"schema": 1, "version": "5.4.1", "node": [[[">=", "22.20.0"]]]}
 *     quarantined                 written when the version fails to start
 * ```
 */
import {isReleaseVersion, VersionComparator} from './versions.js'
import {isSubpath, joinPath, normalizePath} from '@shopify/cli-kit/node/path'
// eslint-disable-next-line no-restricted-imports -- The trust checks run synchronously, and cli-kit's exec helpers are asynchronous and load more code before every command.
import {spawnSync} from 'node:child_process'
import {existsSync, lstatSync, readFileSync, realpathSync, writeFileSync} from 'node:fs'
// eslint-disable-next-line no-restricted-imports -- The trust checks need the system's own path rules, under which a backslash is part of a POSIX folder name.
import {posix, win32} from 'node:path'
import {homedir, userInfo} from 'node:os'

/** Overrides the folder of installed versions, for example in tests. */
const installsDirectoryEnvironmentVariable = 'SHOPIFY_CLI_INSTALLS_DIRECTORY'

const schema = 1

/** A pointer to the version that runs for one major version, and the one that ran before it. */
export interface InstallPointer {
  version: string
  previous?: string
}

/** What the installer records about an installed version. */
interface InstallRecord {
  version: string
  /** The release's `engines.node` range as comparator sets, or undefined when the release declares none. */
  node?: VersionComparator[][]
}

/**
 * The folder of installed versions: the operating system's cache folder for the CLI, which backups skip and the CLI
 * can download again.
 *
 * @param env - The environment variables.
 * @param platform - The operating system.
 * @param home - The user's home folder.
 * @returns The absolute path of the folder.
 */
export function installsDirectory(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  home: string = homedir(),
): string {
  const override = absolute(env[installsDirectoryEnvironmentVariable], platform)
  if (override) return override
  // The same cache folders as the env-paths package uses for `shopify-cli`.
  if (platform === 'darwin') return joinPath(home, 'Library', 'Caches', 'shopify-cli-nodejs', 'installs')
  if (platform === 'win32') {
    const localAppData = absolute(env.LOCALAPPDATA, platform) ?? joinPath(home, 'AppData', 'Local')
    return joinPath(localAppData, 'shopify-cli-nodejs', 'Cache', 'installs')
  }
  const cacheHome = absolute(env.XDG_CACHE_HOME, platform) ?? joinPath(home, '.cache')
  return joinPath(cacheHome, 'shopify-cli-nodejs', 'installs')
}

/**
 * The file that `shopify config autoupgrade off` writes in the folder of installed versions. While it exists, the
 * launcher runs exactly the version that the package manager installed, as with `SHOPIFY_CLI_NO_AUTO_UPGRADE`.
 *
 * @param root - The folder of installed versions.
 * @returns The path of the file.
 */
export function autoUpgradeOffFile(root: string): string {
  return joinPath(root, 'auto-upgrade-off')
}

/**
 * The real path of a folder whose contents no other user can change. The launcher runs code from the folder of
 * installed versions, so it ignores one that another user could change. It loads the code through the real path, so
 * that a symbolic link that changes after the check can't point it elsewhere.
 *
 * On Windows, the folder must be in the user's `AppData\Local` folder, for application data that stays on the machine.
 * Only the user, SYSTEM and administrators can open it, and unlike other folders of the profile, it isn't meant to be
 * shared or redirected to a network folder. Reading Windows permissions would take another process at every launch.
 *
 * On other systems, the folders from the root down to the real folder are checked:
 * - Each belongs to the user or to root.
 * - Neither the group nor others can write to any of them, so no other user can change what's on the way. A folder
 *   with the sticky bit, such as `/tmp`, doesn't count as closed: others can't remove what isn't theirs there, but
 *   they can still add files and folders.
 * - One of them belongs to the user and only the user can open it, such as `~/Library` on macOS, or the folder that
 *   the CLI installs into. Other users can't reach anything inside such a folder, whatever the permissions inside it.
 * - On macOS, no folder on the path has an access control list that lets another account change it: such a list can
 *   give rights that the folder's mode doesn't show. Entries for the user, and entries that only deny rights, such as
 *   the one that macOS puts on the home folder and its standard folders, don't count. A folder whose list lets another
 *   account search it doesn't count as one that only the user can open: that account can reach what's inside it. When
 *   the lists can't be read, the folder isn't trusted. Access control lists on other systems aren't read.
 *
 * @param directory - The folder.
 * @param platform - The operating system.
 * @param home - The user's home folder.
 * @returns The real path of the folder, or undefined when another user could change it or it doesn't exist.
 */
export function privateRealPath(
  directory: string,
  platform: NodeJS.Platform = process.platform,
  home: string = homedir(),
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
    if (!onlyUserCanReach(realDirectory)) return undefined
    if (platform !== 'darwin') return realDirectory
    const searchableByOthers = foldersOthersCanSearch(foldersFromRoot(realDirectory))
    return searchableByOthers && onlyUserCanReach(realDirectory, searchableByOthers) ? realDirectory : undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

function onlyUserCanReach(realDirectory: string, searchableByOthers = new Set<string>()): boolean {
  const userId = process.getuid?.()
  if (userId === undefined) return false
  for (const folder of foldersFromRoot(realDirectory)) {
    const stats = lstatSync(folder)
    if (!stats.isDirectory() || (stats.uid !== userId && stats.uid !== 0)) return false
    if (stats.uid === userId && (stats.mode & 0o077) === 0 && !searchableByOthers.has(folder)) return true
    if ((stats.mode & 0o022) !== 0) return false
  }
  return false
}

function foldersFromRoot(path: string): string[] {
  const folders = [path]
  for (let parent = posix.dirname(path); parent !== folders[0]; parent = posix.dirname(parent)) folders.unshift(parent)
  return folders
}

// The rights of an access control list entry that let an account change a folder: add, remove or rename what's in it,
// remove the folder, or change its attributes, permissions or owner. For folders, `ls` names the rights to write and
// to append `add_file` and `add_subdirectory`.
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

/**
 * The folders whose access control lists let another account than the user search them, as macOS's `ls -lde` lists
 * them.
 *
 * @param folders - The real paths of the folders.
 * @returns Those folders, or undefined when an entry lets another account change one of the folders, or when `ls` fails,
 * times out or gives output that {@link aclAccounts} can't read.
 */
function foldersOthersCanSearch(folders: string[]): Set<string> | undefined {
  // `ls` usually lists a few folders in milliseconds, but it names accounts through the directory service, which can
  // wait on a network server. The check waits a second at most: enough for a busy machine, without hanging when the
  // service doesn't answer. `ls` gets no environment variables, so none of them changes what it prints.
  const listing = spawnSync('/bin/ls', ['-lde', ...folders], {encoding: 'utf8', env: {}, timeout: 1000})
  const accounts = listing.status === 0 ? aclAccounts(listing.stdout, folders.length) : undefined
  const isAnotherAccount = (account: string) => account !== `user:${userInfo().username}`
  if (!accounts || accounts.some(({change}) => change.some(isAnotherAccount))) return undefined
  return new Set(folders.filter((_folder, index) => accounts[index]?.search.some(isAnotherAccount)))
}

/**
 * Reads the accounts that access control lists allow to change folders, and to search them, from the output of macOS's
 * `ls -lde` for the folders: a line for each folder, followed by a line for each entry of its access control list, such
 * as ` 0: group:everyone deny delete`. An entry names an account as `user:<name>` or `group:<name>`, or by its UUID when
 * the account has no name, then says `inherited` when the folder inherited the entry, and whether it allows or denies
 * the rights that follow, such as ` 1: group:staff inherited allow list,add_file,file_inherit`. Entries that deny
 * rights only take them away.
 *
 * @param listing - The output of `ls -lde`.
 * @param folderCount - The number of folders that `ls` listed.
 * @returns For each folder, in order, the accounts that an entry allows a right to change it, and those that an entry
 * allows to search it, as `ls` names them, or undefined when the output isn't a listing of that number of folders.
 */
export function aclAccounts(listing: string, folderCount: number): {change: string[]; search: string[]}[] | undefined {
  const folders: {change: string[]; search: string[]}[] = []
  for (const line of listing.split('\n')) {
    if (/^d[-rwxsStT]{9}[ @+]/.test(line)) {
      folders.push({change: [], search: []})
    } else if (line !== '') {
      const entry = /^ \d+: (.+?)(?: inherited)? (allow|deny) ([\w,]*)$/.exec(line)
      const accounts = folders[folders.length - 1]
      if (!entry || !accounts) return undefined
      const [, account = '', type, rights = ''] = entry
      const allowed = type === 'allow' ? rights.split(',') : []
      if (allowed.some((right) => aclWriteRights.has(right))) accounts.change.push(account)
      if (allowed.includes('search')) accounts.search.push(account)
    }
  }
  return folders.length === folderCount ? folders : undefined
}

// A relative folder would depend on the current folder, which may be a project that someone else wrote, so it's
// ignored, as the XDG base directory specification asks.
function absolute(value: string | undefined, platform: NodeJS.Platform): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed || !(platform === 'win32' ? win32 : posix).isAbsolute(trimmed)) return undefined
  return trimmed
}

/**
 * The folder of installed versions for one platform and architecture. Native dependencies differ between them, so,
 * for example, Node for x64 under Rosetta and Node for arm64 on the same Mac never share a version. A pnpm
 * installation keeps its versions apart too: pnpm can hold a new release back until it's old enough, and a version
 * that another installation installed would skip that wait.
 *
 * @param root - The folder of installed versions.
 * @param options - Whether pnpm installed the CLI, and the platform and processor architecture.
 * @returns The absolute path of the folder.
 */
export function platformInstallsDirectory(
  root: string,
  {
    pnpm = false,
    platform = process.platform,
    arch = process.arch,
  }: {pnpm?: boolean; platform?: NodeJS.Platform; arch?: string} = {},
): string {
  return joinPath(root, `${platform}-${arch}${pnpm ? '-pnpm' : ''}`)
}

/**
 * Says how the launcher treats an installation, from the real path of the package, which it resolves once:
 * - `homebrew`: Homebrew upgrades it, checking the checksum that its formula pins. Its formula's wrapper sets
 *   `SHOPIFY_HOMEBREW_FORMULA`, and it installs into its Cellar.
 * - `package-store`: a package store that pins what each package holds, such as Nix's or Guix's, upgrades it.
 * - `bun`: Bun applies its own settings to what it installs, such as a minimum release age. The package, or the link
 *   that ran its script, such as `~/.bun/bin/shopify`, is in one of Bun's folders (see {@link isBunPath}).
 * - `pnpm`: pnpm installed it, so the launcher keeps its copies apart, in their own folder.
 *
 * The launcher runs no copies for the first three.
 *
 * @param installedDirectory - The folder of the `@shopify/cli` package that the package manager installed.
 * @param env - The environment variables.
 * @param scriptPath - The path of the script that started the CLI, as it was run, `process.argv[1]`.
 * @returns The kind of installation, or undefined for any other, such as npm's.
 */
export function installationKind(
  installedDirectory: string,
  env: NodeJS.ProcessEnv = process.env,
  scriptPath?: string,
): 'homebrew' | 'package-store' | 'bun' | 'pnpm' | undefined {
  const realDirectory = realPathOf(installedDirectory)
  if (env.SHOPIFY_HOMEBREW_FORMULA || isInHomebrewCellar(realDirectory)) return 'homebrew'
  const normalizedDirectory = realDirectory === undefined ? undefined : normalizePath(realDirectory)
  if (normalizedDirectory && /\/(?:nix|gnu)\/store\//.test(normalizedDirectory)) return 'package-store'
  if ((scriptPath && isBunPath(scriptPath)) || (normalizedDirectory && isBunPath(normalizedDirectory))) return 'bun'
  if (normalizedDirectory && isPnpmPath(normalizedDirectory)) return 'pnpm'
  return undefined
}

/**
 * Whether Homebrew installed the CLI: the wrapper of its formula sets `SHOPIFY_HOMEBREW_FORMULA`, and it installs into
 * its Cellar.
 *
 * @param installedDirectory - The folder of the `@shopify/cli` package that the package manager installed.
 * @param env - The environment variables.
 * @returns True for a Homebrew installation.
 */
export function isHomebrewInstallation(installedDirectory: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.SHOPIFY_HOMEBREW_FORMULA) || isInHomebrewCellar(realPathOf(installedDirectory))
}

/**
 * Whether pnpm installed the CLI: the real path of a package that it installs runs through its store, or its home
 * folder, such as `~/Library/pnpm`.
 *
 * @param installedDirectory - The folder of the `@shopify/cli` package that the package manager installed.
 * @returns True for a pnpm installation.
 */
export function isPnpmInstallation(installedDirectory: string): boolean {
  const realDirectory = realPathOf(installedDirectory)
  return realDirectory !== undefined && isPnpmPath(realDirectory)
}

// Compared in the real path as the system gives it, with its own separators: Homebrew doesn't run on Windows, where a
// folder named Cellar would otherwise count.
function isInHomebrewCellar(realDirectory: string | undefined): boolean {
  return realDirectory?.toLowerCase().includes('/cellar/') ?? false
}

function realPathOf(directory: string): string | undefined {
  try {
    return realpathSync.native(directory)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

// A folder named `.bun` or `bun`, or the layout of Bun's global folder, wherever Bun is installed.
export const bunPathPattern = /(?:^|\/)\.?bun(?:\/|$)|\/install\/global\/node_modules(?:\/|$)/

/**
 * Whether a path runs through one of Bun's folders: one named `.bun` or `bun`, compared by whole folder names, so that a
 * folder whose name only holds the word, such as `ubuntu`, doesn't count, or Bun's global folder,
 * `<folder>/install/global/node_modules`, wherever Bun is installed.
 *
 * @param path - The path.
 * @returns True when the path is in one of Bun's folders.
 */
export function isBunPath(path: string): boolean {
  return bunPathPattern.test(normalizePath(path).toLowerCase())
}

// pnpm's home folder and the `.pnpm` folder of pnpm 10 and earlier, or the layout of the store of later versions.
export const pnpmPathPattern =
  /(?:^|\/)\.?pnpm(?:\/|$)|\/v\d+\/links\/@[^/]*\/[^/]+\/\d[^/]*\/[\da-f]+\/node_modules(?:\/|$)/

/**
 * Whether a path runs through one of pnpm's folders: its home folder, named `pnpm`, or the `.pnpm` folder of pnpm 10 and
 * earlier, compared by whole folder names, so that a folder whose name only holds the word doesn't count. Or the layout
 * of the store of pnpm 11 and later, `<store>/v<n>/links/@<scope>/<name>/<version>/<hash>/node_modules`, whatever the
 * store's folder is called.
 *
 * @param path - The path.
 * @returns True when the path is in one of pnpm's folders.
 */
export function isPnpmPath(path: string): boolean {
  return pnpmPathPattern.test(normalizePath(path).toLowerCase())
}

export function pointerPath(platformDirectory: string, major: number): string {
  return joinPath(platformDirectory, `current-${major}.json`)
}

export function versionDirectory(platformDirectory: string, version: string): string {
  return joinPath(platformDirectory, 'versions', version)
}

/**
 * The folder of the `@shopify/cli` package in an installed version.
 *
 * @param versionFolder - The folder of the installed version.
 * @returns The package folder.
 */
export function cliPackageDirectory(versionFolder: string): string {
  return joinPath(versionFolder, 'node_modules', '@shopify', 'cli')
}

/**
 * Reads the pointer of a major version.
 *
 * @param platformDirectory - The folder of installed versions for this platform.
 * @param major - The major version.
 * @returns The pointer, or undefined when there's none or it's unreadable.
 */
export function readPointer(platformDirectory: string, major: number): InstallPointer | undefined {
  const content = readJSONFile(pointerPath(platformDirectory, major))
  if (!isRecord(content) || content.schema !== schema || !isReleaseVersion(content.version)) return undefined
  return {version: content.version, previous: isReleaseVersion(content.previous) ? content.previous : undefined}
}

/**
 * Reads what the installer recorded about an installed version. The installer writes the record last, before the
 * version's folder appears, so a version without a valid record is incomplete.
 *
 * @param versionFolder - The folder of the installed version.
 * @returns The record, or undefined when it's missing or invalid.
 */
export function readInstallRecord(versionFolder: string): InstallRecord | undefined {
  const content = readJSONFile(joinPath(versionFolder, 'install.json'))
  if (!isRecord(content) || content.schema !== schema || !isReleaseVersion(content.version)) return undefined
  if (content.node === undefined || content.node === null) return {version: content.version}
  if (!isComparatorSets(content.node)) return undefined
  return {version: content.version, node: content.node}
}

export function isQuarantined(versionFolder: string): boolean {
  return existsSync(quarantinePath(versionFolder))
}

/**
 * Marks an installed version that failed to start, so that launchers skip it from then on.
 *
 * @param versionFolder - The folder of the installed version.
 * @param error - The error that stopped it from starting.
 */
export function quarantine(versionFolder: string, error: unknown): void {
  const code = isRecord(error) && typeof error.code === 'string' ? error.code : undefined
  const message = error instanceof Error ? error.message.slice(0, 1000) : undefined
  try {
    writeFileSync(quarantinePath(versionFolder), JSON.stringify({at: new Date().toISOString(), code, message}))
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    // A launcher that can't write the marker still falls back for this run.
  }
}

function quarantinePath(versionFolder: string): string {
  return joinPath(versionFolder, 'quarantined')
}

function readJSONFile(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isComparatorSets(value: unknown): value is VersionComparator[][] {
  return (
    Array.isArray(value) &&
    value.every(
      (comparators) =>
        Array.isArray(comparators) &&
        comparators.every(
          (comparator) =>
            Array.isArray(comparator) &&
            comparator.length === 2 &&
            typeof comparator[0] === 'string' &&
            typeof comparator[1] === 'string',
        ),
    )
  )
}
