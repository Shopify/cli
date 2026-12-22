// Install script for cloudflared, derived from https://github.com/JacobLinCool/node-cloudflared
import {packageBinDirectory} from './package-bin-directory.js'
import {basename, dirname, joinPath} from '@shopify/cli-kit/node/path'
import {outputDebug} from '@shopify/cli-kit/node/output'
import {fetch} from '@shopify/cli-kit/node/http'
import {exec, sleep} from '@shopify/cli-kit/node/system'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import {
  isUsableDownloadedBinary,
  prepareDownloadedBinariesDirectory,
  removeInterruptedDownloads,
  temporaryDownloadPath,
} from '@shopify/cli-kit/node/downloaded-binaries'
import {chmod, fileExistsSync, removeFile, renameFile, createFileWriteStream} from '@shopify/cli-kit/node/fs'
import util from 'util'
import {pipeline} from 'stream'
import {mkdir} from 'fs/promises'
// eslint-disable-next-line no-restricted-imports
import {execFileSync} from 'child_process'

export const CURRENT_CLOUDFLARE_VERSION = '2026.10.3'
const CLOUDFLARE_REPO = `https://github.com/cloudflare/cloudflared/releases/download/${CURRENT_CLOUDFLARE_VERSION}/`

const LINUX_URL: Record<string, string> = {
  arm64: 'cloudflared-linux-arm64',
  arm: 'cloudflared-linux-arm',
  x64: 'cloudflared-linux-amd64',
  ia32: 'cloudflared-linux-386',
}

const MACOS_URL: Record<string, string> = {
  arm64: 'cloudflared-darwin-arm64.tgz',
  x64: 'cloudflared-darwin-amd64.tgz',
}

const WINDOWS_URL: Record<string, string> = {
  x64: 'cloudflared-windows-amd64.exe',
  ia32: 'cloudflared-windows-386.exe',
  arm64: 'cloudflared-windows-amd64.exe',
}

const URL: Record<string, Record<string, string>> = {
  linux: LINUX_URL,
  darwin: MACOS_URL,
  win32: WINDOWS_URL,
}

function getURL(platform = process.platform, arch = process.arch) {
  const keys = Object.keys(URL)
  if (!keys.includes(platform)) throw new Error(`Unsupported system platform: ${platform}`)

  const fileName = URL[platform]![arch]
  if (fileName === undefined) {
    throw new Error(`Unsupported system arch: ${arch}`)
  }
  return CLOUDFLARE_REPO + fileName
}

/**
 * Get the path where the binary is installed.
 * If the environment variable SHOPIFY_CLI_CLOUDFLARED_PATH is set, use that.
 * Otherwise it's in the CLI's binary cache, which every installed CLI version and every Node architecture on the
 * machine shares, so the file name carries the version and the target: a CLI never runs or replaces a cloudflared
 * that another CLI version or architecture downloaded.
 *
 * @param env - The environment variables of the current process.
 * @param platform - The platform of the current process.
 * @param arch - The architecture of the current process.
 * @returns The path of the cloudflared binary.
 */
export function cloudflaredBinaryPath(env = process.env, platform = process.platform, arch = process.arch) {
  if (env.SHOPIFY_CLI_CLOUDFLARED_PATH) {
    return env.SHOPIFY_CLI_CLOUDFLARED_PATH
  }
  const fileName = `cloudflared-${CURRENT_CLOUDFLARE_VERSION}-${platform}-${arch}`
  return joinPath(cacheVendorBinariesDirectory(), platform === 'win32' ? `${fileName}.exe` : fileName)
}

/**
 * Installs the cloudflared that this CLI needs, unless SHOPIFY_CLI_IGNORE_CLOUDFLARED is set or it's installed.
 *
 * @param env - The environment variables of the current process.
 * @param platform - The platform of the current process.
 * @param arch - The architecture of the current process.
 * @returns The path to run cloudflared from, or undefined when SHOPIFY_CLI_IGNORE_CLOUDFLARED is set.
 */
export default async function install(
  env = process.env,
  platform = process.platform,
  arch = process.arch,
): Promise<string | undefined> {
  if (env.SHOPIFY_CLI_IGNORE_CLOUDFLARED) {
    outputDebug('Skipping cloudflared installation because SHOPIFY_CLI_IGNORE_CLOUDFLARED is set')
    return undefined
  }

  const fileUrlPath = getURL(platform, arch)
  // A cloudflared that the user names can be a wrapper script, so only the CLI's own copy must be a complete program.
  const ownCopy = !env.SHOPIFY_CLI_CLOUDFLARED_PATH
  const binTarget = await cloudflaredPathToRun(env, platform, arch)

  if (await installedBinaryIsCurrent(binTarget, platform, ownCopy)) {
    outputDebug('cloudflared already installed, skipping')
    return binTarget
  }

  await installBinary(fileUrlPath, binTarget, platform, ownCopy)
  return binTarget
}

/**
 * The path to install cloudflared at and run it from: SHOPIFY_CLI_CLOUDFLARED_PATH when it's set, otherwise its path in
 * the binary cache. The CLI runs cloudflared, so when other users could change the binary cache, it installs it in the
 * package's own `bin` folder instead, or when it can't write there, in the user's own folder for downloaded binaries in
 * the system's temporary folder.
 *
 * @param env - The environment variables of the current process.
 * @param platform - The platform of the current process.
 * @param arch - The architecture of the current process.
 * @returns The path.
 */
export async function cloudflaredPathToRun(
  env = process.env,
  platform = process.platform,
  arch = process.arch,
): Promise<string> {
  const binPath = cloudflaredBinaryPath(env, platform, arch)
  if (env.SHOPIFY_CLI_CLOUDFLARED_PATH) return binPath
  const directory = await prepareDownloadedBinariesDirectory(dirname(binPath), {
    packageDirectory: packageBinDirectory(),
  })
  return joinPath(directory, basename(binPath))
}

/**
 * The path to run cloudflared from without installing it, as with SHOPIFY_CLI_IGNORE_CLOUDFLARED: the cloudflared that
 * SHOPIFY_CLI_CLOUDFLARED_PATH names, as it is, or otherwise the CLI's own copy, but only when it's a complete program
 * for the platform and only the user can change it, as `install` requires before it runs one.
 *
 * @param env - The environment variables of the current process.
 * @param platform - The platform of the current process.
 * @param arch - The architecture of the current process.
 * @returns The path, or undefined when the CLI's own copy can't be run.
 */
export async function installedCloudflaredPath(
  env = process.env,
  platform = process.platform,
  arch = process.arch,
): Promise<string | undefined> {
  const binTarget = await cloudflaredPathToRun(env, platform, arch)
  if (env.SHOPIFY_CLI_CLOUDFLARED_PATH) return binTarget
  return (await isUsableDownloadedBinary(binTarget, 'executable', platform)) ? binTarget : undefined
}

/**
 * Whether the cloudflared at `binTarget` runs and is at least the version that this CLI needs. The CLI's own copy must
 * also be a complete program for the platform, and only the user can change it: one that isn't, such as an empty file
 * or a file that other users could change, isn't current, and isn't run.
 *
 * @param binTarget - The path of the cloudflared binary.
 * @param platform - The platform of the current process.
 * @param ownCopy - Whether the binary is the CLI's own copy, rather than one at the path that the user names.
 * @returns True when the binary is current.
 */
async function installedBinaryIsCurrent(
  binTarget: string,
  platform: NodeJS.Platform,
  ownCopy: boolean,
): Promise<boolean> {
  const installed = ownCopy
    ? await isUsableDownloadedBinary(binTarget, 'executable', platform)
    : fileExistsSync(binTarget)
  if (!installed) return false
  // --version returns an string like "cloudflared version 2023.3.1 (built 2023-03-13-1444 UTC)"
  try {
    const versionArray = execFileSync(binTarget, ['--version'], {encoding: 'utf8'}).split(' ')
    const versionNumber = versionArray.length > 2 ? versionArray[2] : '0.0.0'
    return !versionIsGreaterThan(CURRENT_CLOUDFLARE_VERSION, versionNumber!)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    outputDebug('cloudflared version check failed')
    return false
  }
}

export function versionIsGreaterThan(versionA: string, versionB: string) {
  const [majorA, minorA, patchA] = versionA.split('.').map(Number)
  const [majorB, minorB, patchB] = versionB.split('.').map(Number)

  // Compare major versions
  if (majorA !== majorB) return (majorA ?? 0) > (majorB ?? 0)

  // If major versions are equal, compare minor versions
  if (minorA !== minorB) return (minorA ?? 0) > (minorB ?? 0)

  // If minor versions are also equal, compare patch versions
  return (patchA ?? 0) > (patchB ?? 0)
}

// Downloads into a directory next to the binary and renames the binary into place only once it's complete. The rename
// is atomic because both paths are on the same file system, so concurrent CLI processes never see a partial binary.
async function installBinary(file: string, binTarget: string, platform: NodeJS.Platform, ownCopy: boolean) {
  // The folder of the CLI's own copy is one that prepareDownloadedBinariesDirectory returned, unlike a path that the
  // user names.
  if (ownCopy) await removeInterruptedDownloads(dirname(binTarget))
  const downloadDirectory = temporaryDownloadPath(binTarget)
  // Only the user can open the folders that this creates, whatever the umask, so no other user can change the download,
  // or what's extracted from it, before it's in place.
  await mkdir(downloadDirectory, {recursive: true, mode: 0o700})
  try {
    const downloadedFile = await downloadFile(file, joinPath(downloadDirectory, basename(file)))
    let binary = downloadedFile
    if (platform === 'darwin') {
      await exec('tar', ['-xzf', basename(downloadedFile)], {cwd: downloadDirectory})
      binary = joinPath(downloadDirectory, 'cloudflared')
    }
    // Other users can run cloudflared, but only the user can change it, as isUsableDownloadedBinary requires.
    if (platform !== 'win32') {
      await chmod(binary, '755')
    }
    if (!(await isUsableDownloadedBinary(binary, 'executable', platform))) {
      throw new Error(`Couldn't install cloudflared, because ${file} didn't download a complete program`)
    }
    await moveIntoPlace(binary, binTarget, platform, {ownCopy})
  } finally {
    await removeDownloadDirectory(downloadDirectory)
  }
}

// How long to wait before each retry of a rename that Windows refused for a moment, about a second and a half in all.
const renameRetryDelaysInSeconds = [0.1, 0.2, 0.4, 0.8]

interface MoveIntoPlaceOptions {
  /** Whether the binary is the CLI's own copy, rather than one at the path that the user names. Defaults to true. */
  ownCopy?: boolean
  /** Renames a file. */
  rename?: (from: string, to: string) => Promise<void>
}

/**
 * Renames the downloaded cloudflared into place. Windows can refuse the rename for a moment while another program,
 * such as an antivirus, has the new file open, so there the rename is retried for a short while before it fails.
 *
 * @param binary - The downloaded binary.
 * @param binTarget - The path to install it at.
 * @param platform - The platform of the current process.
 * @param options - Whether it's the CLI's own copy, and the function that renames.
 */
export async function moveIntoPlace(
  binary: string,
  binTarget: string,
  platform: NodeJS.Platform,
  {ownCopy = true, rename = renameFile}: MoveIntoPlaceOptions = {},
): Promise<void> {
  const tryRename = async ([delay, ...laterDelays]: number[]): Promise<void> => {
    try {
      await rename(binary, binTarget)
    } catch (error) {
      // Windows refuses to replace a binary that another CLI process is running. When that process installed a
      // current binary there, use it; an older one still needs the upgrade, so report the failure.
      if (await installedBinaryIsCurrent(binTarget, platform, ownCopy)) {
        outputDebug(`Using the cloudflared binary that another process installed at ${binTarget}`)
        return
      }
      if (platform !== 'win32' || delay === undefined || !isTemporaryWindowsLock(error)) throw error
      await sleep(delay)
      await tryRename(laterDelays)
    }
  }
  await tryRename(renameRetryDelaysInSeconds)
}

function isTemporaryWindowsLock(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code
  return code === 'EPERM' || code === 'EBUSY' || code === 'EACCES'
}

// The binary is in place either way, so a folder that can't be removed now, for example while another program still
// has a file in it open on Windows, is left for later.
async function removeDownloadDirectory(directory: string) {
  try {
    await removeFile(directory, {maxRetries: 3})
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    outputDebug(`Couldn't remove ${directory}: ${error}`)
  }
}

async function downloadFile(url: string, to: string) {
  const streamPipeline = util.promisify(pipeline)
  const response = await fetch(url, {redirect: 'follow'}, 'slow-request')
  if (!response.ok || !response.body)
    throw new Error(`Couldn't download file ${url} (${response.status} ${response.statusText})`)
  // Only the user can open the download until it's complete, whatever the umask.
  const fileObject = createFileWriteStream(to, {mode: 0o600})
  await streamPipeline(response.body, fileObject)
  return to
}
