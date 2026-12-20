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
import {isSubpath, joinPath} from '@shopify/cli-kit/node/path'
import {existsSync, lstatSync, readFileSync, realpathSync, writeFileSync} from 'node:fs'
// eslint-disable-next-line no-restricted-imports -- The trust checks need the system's own path rules, under which a backslash is part of a POSIX folder name.
import {posix, win32} from 'node:path'
import {homedir} from 'node:os'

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
 * - Other users can't replace any of them: neither the group nor others can write to a folder on the way, unless it
 *   has the sticky bit, as `/tmp` does, which stops them from renaming or removing what isn't theirs.
 * - One of them belongs to the user and only the user can open it, such as `~/Library` on macOS, or the folder that
 *   the CLI installs into. Other users can't reach anything inside such a folder, whatever the permissions inside it.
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
    return onlyUserCanReach(realDirectory) ? realDirectory : undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

function onlyUserCanReach(realDirectory: string): boolean {
  const userId = process.getuid?.()
  if (userId === undefined) return false
  for (const folder of foldersFromRoot(realDirectory)) {
    const stats = lstatSync(folder)
    if (!stats.isDirectory() || (stats.uid !== userId && stats.uid !== 0)) return false
    if (stats.uid === userId && (stats.mode & 0o077) === 0) return true
    if ((stats.mode & 0o022) !== 0 && (stats.mode & 0o1000) === 0) return false
  }
  return false
}

function foldersFromRoot(path: string): string[] {
  const folders = [path]
  for (let parent = posix.dirname(path); parent !== folders[0]; parent = posix.dirname(parent)) folders.unshift(parent)
  return folders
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
 * Whether Homebrew installed the CLI: the wrapper of its formula sets `SHOPIFY_HOMEBREW_FORMULA`, and it installs into
 * its Cellar.
 *
 * @param installedDirectory - The folder of the `@shopify/cli` package that the package manager installed.
 * @param env - The environment variables.
 * @returns True for a Homebrew installation.
 */
export function isHomebrewInstallation(installedDirectory: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.SHOPIFY_HOMEBREW_FORMULA) return true
  try {
    return realpathSync.native(installedDirectory).toLowerCase().includes('/cellar/')
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

/**
 * Whether pnpm installed the CLI: the real path of a package that it installs runs through its `.pnpm` folder, or its
 * home folder, such as `~/Library/pnpm`. cli-kit recognizes pnpm by the same word.
 *
 * @param installedDirectory - The folder of the `@shopify/cli` package that the package manager installed.
 * @returns True for a pnpm installation.
 */
export function isPnpmInstallation(installedDirectory: string): boolean {
  try {
    return realpathSync.native(installedDirectory).toLowerCase().includes('pnpm')
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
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
