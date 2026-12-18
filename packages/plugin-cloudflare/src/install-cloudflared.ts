// Install script for cloudflared, derived from https://github.com/JacobLinCool/node-cloudflared
import {basename, joinPath} from '@shopify/cli-kit/node/path'
import {outputDebug} from '@shopify/cli-kit/node/output'
import {fetch} from '@shopify/cli-kit/node/http'
import {exec} from '@shopify/cli-kit/node/system'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import {randomUUID} from '@shopify/cli-kit/node/crypto'
import {chmod, fileExistsSync, mkdir, renameFile, rmdir, createFileWriteStream} from '@shopify/cli-kit/node/fs'
import util from 'util'
import {pipeline} from 'stream'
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

export default async function install(env = process.env, platform = process.platform, arch = process.arch) {
  if (env.SHOPIFY_CLI_IGNORE_CLOUDFLARED) {
    outputDebug('Skipping cloudflared installation because SHOPIFY_CLI_IGNORE_CLOUDFLARED is set')
    return
  }

  const fileUrlPath = getURL(platform, arch)
  const binTarget = cloudflaredBinaryPath(env, platform, arch)

  if (installedBinaryIsCurrent(binTarget)) {
    outputDebug('cloudflared already installed, skipping')
    return
  }

  await installBinary(fileUrlPath, binTarget, platform)
}

/**
 * Whether the cloudflared at `binTarget` runs and is at least the version that this CLI needs.
 *
 * @param binTarget - The path of the cloudflared binary.
 * @returns True when the binary is current.
 */
function installedBinaryIsCurrent(binTarget: string): boolean {
  if (!fileExistsSync(binTarget)) return false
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
async function installBinary(file: string, binTarget: string, platform: string) {
  const downloadDirectory = `${binTarget}.${randomUUID()}.download`
  await mkdir(downloadDirectory)
  try {
    const downloadedFile = await downloadFile(file, joinPath(downloadDirectory, basename(file)))
    let binary = downloadedFile
    if (platform === 'darwin') {
      await exec('tar', ['-xzf', basename(downloadedFile)], {cwd: downloadDirectory})
      binary = joinPath(downloadDirectory, 'cloudflared')
    }
    if (platform !== 'win32') {
      await chmod(binary, '755')
    }
    await moveIntoPlace(binary, binTarget)
  } finally {
    await rmdir(downloadDirectory)
  }
}

async function moveIntoPlace(binary: string, binTarget: string) {
  try {
    await renameFile(binary, binTarget)
  } catch (error) {
    // Windows refuses to replace a binary that another CLI process is running. When that process installed a
    // current binary there, use it; an older one still needs the upgrade, so report the failure.
    if (installedBinaryIsCurrent(binTarget)) {
      outputDebug(`Using the cloudflared binary that another process installed at ${binTarget}`)
      return
    }
    throw error
  }
}

async function downloadFile(url: string, to: string) {
  const streamPipeline = util.promisify(pipeline)
  const response = await fetch(url, {redirect: 'follow'}, 'slow-request')
  if (!response.ok || !response.body)
    throw new Error(`Couldn't download file ${url} (${response.status} ${response.statusText})`)
  const fileObject = createFileWriteStream(to)
  await streamPipeline(response.body, fileObject)
  return to
}
