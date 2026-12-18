import {cliPackageDirectory, pointerPath, versionDirectory} from '../installs.js'
import {mkdir, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {mkdtempSync, realpathSync, rmSync} from 'node:fs'

/**
 * Creates a folder in `/tmp`, where anyone can create files, and removes it afterwards. Unlike the user's temporary
 * folder on macOS, no folder on its path is one that only the user can open, so its permissions decide whether other
 * users can change what's inside.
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
