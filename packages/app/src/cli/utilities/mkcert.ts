import {environmentVariableNames} from '../constants.js'
import {generateCertificatePrompt} from '../prompts/dev.js'
import {exec, isWsl} from '@shopify/cli-kit/node/system'
import {downloadGitHubRelease} from '@shopify/cli-kit/node/github'
import {fetch, Response} from '@shopify/cli-kit/node/http'
import {isSubpath, joinPath, relativePath} from '@shopify/cli-kit/node/path'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import {randomUUID} from '@shopify/cli-kit/node/crypto'
import {getOrCreateHiddenShopifyFolder} from '@shopify/cli-kit/node/hidden-folder'
import {
  chmod,
  createFileReadStream,
  fileExists,
  fileHasExecutablePermissions,
  fileRealPath,
  mkdir,
  readFile,
  removeFile,
  renameFile,
  writeFile,
} from '@shopify/cli-kit/node/fs'
import {outputContent, outputDebug, outputInfo, outputToken} from '@shopify/cli-kit/node/output'
import {AbortError, BugError} from '@shopify/cli-kit/node/error'
import which from 'which'
import {RenderAlertOptions, keypress, renderInfo, renderTasks, renderWarning} from '@shopify/cli-kit/node/ui'
import {createHash} from 'node:crypto'
import {lstat} from 'node:fs/promises'
// eslint-disable-next-line no-restricted-imports -- Security containment checks must preserve native OS path semantics (including literal POSIX backslashes).
import {
  basename as nativeBasename,
  dirname as nativeDirname,
  isAbsolute as nativeIsAbsolute,
  join as nativeJoin,
  resolve as nativeResolve,
} from 'node:path'
import {pipeline} from 'node:stream/promises'

const MKCERT_VERSION = 'v1.4.4'
const MKCERT_REPO = 'FiloSottile/mkcert'
const mkcertSnippet = outputToken.genericShellCommand('mkcert')

// SHA-256 digests of the mkcert release assets that the CLI downloads, so that the CLI never saves or runs a
// changed or replaced binary. Update them together with MKCERT_VERSION.
const MKCERT_SHA256_DIGESTS = {
  'darwin-amd64': 'a32dfab51f1845d51e810db8e47dcf0e6b51ae3422426514bf5a2b8302e97d4e',
  'darwin-arm64': 'c8af0df44bce04359794dad8ea28d750437411d632748049d08644ffb66a60c6',
  'linux-amd64': '6d31c65b03972c6dc4a14ab429f2928300518b26503f58723e532d1b0a3bbb52',
  'linux-arm64': 'b98f2cc69fd9147fe4d405d859c57504571adec0d3611c3eefd04107c7ac00d0',
  'windows-amd64.exe': 'd2660b50a9ed59eada480750561c96abc2ed4c9a38c6a24d93e30e0977631398',
} as const

type MkcertAssetSuffix = keyof typeof MKCERT_SHA256_DIGESTS

interface MkcertResolution {
  path: string
  downloadedByCli: boolean
}

function getMkcertAsset(platform: NodeJS.Platform, arch: NodeJS.Architecture): {assetName: string; sha256: string} {
  let assetSuffix: MkcertAssetSuffix

  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- default throws for unsupported platforms
  switch (platform) {
    case 'darwin':
      assetSuffix = arch === 'arm64' ? 'darwin-arm64' : 'darwin-amd64'
      break
    case 'linux':
      assetSuffix = arch === 'arm64' ? 'linux-arm64' : 'linux-amd64'
      break
    case 'win32':
      assetSuffix = 'windows-amd64.exe'
      break
    default:
      throw new BugError(`Unsupported platform: ${platform}`)
  }

  return {
    assetName: `mkcert-${MKCERT_VERSION}-${assetSuffix}`,
    sha256: MKCERT_SHA256_DIGESTS[assetSuffix],
  }
}

function getEnvValue(env: NodeJS.ProcessEnv, name: string): string | undefined {
  if (env[name] !== undefined) return env[name]
  const upper = name.toUpperCase()
  const matchingKey = Object.keys(env).find((key) => key.toUpperCase() === upper)
  return matchingKey ? env[matchingKey] : undefined
}

function getNativeWorkingDirectories(env: NodeJS.ProcessEnv): string[] {
  const directories = [nativeResolve('.')]
  for (const initCwd of [getEnvValue(env, 'INIT_CWD'), getEnvValue(process.env, 'INIT_CWD')]) {
    if (initCwd) {
      directories.push(nativeResolve(initCwd))
    }
  }
  return Array.from(new Set(directories))
}

async function resolveDirectoryRealPath(targetPath: string): Promise<string> {
  const resolved = nativeResolve(targetPath)
  try {
    return await fileRealPath(resolved)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error
    const parent = nativeDirname(resolved)
    if (parent === resolved) return resolved
    return nativeJoin(await resolveDirectoryRealPath(parent), nativeBasename(resolved))
  }
}

function isSameDirectory(firstDirectory: string, secondDirectory: string): boolean {
  return (
    isSubpath(firstDirectory, secondDirectory, {native: true}) &&
    isSubpath(secondDirectory, firstDirectory, {native: true})
  )
}

// A project checkout or current working directory may be untrusted. Skip relative PATH results, anything inside
// the app directory, and executables sitting directly in the working directory (which Windows searches before PATH).
// Returns the canonical native path that passed every check, or undefined if the candidate should be skipped.
async function resolveTrustedMkcertCandidate(
  candidatePath: string,
  resolvedAppDirectory: string,
  realAppDirectory: string,
  workingDirectories: string[],
  realWorkingDirectories: string[],
): Promise<string | undefined> {
  if (!nativeIsAbsolute(candidatePath)) return undefined

  const resolvedCandidate = nativeResolve(candidatePath)
  const resolvedCandidateDir = nativeDirname(resolvedCandidate)

  if (
    isSubpath(resolvedAppDirectory, resolvedCandidate, {native: true}) ||
    workingDirectories.some((directory) => isSameDirectory(resolvedCandidateDir, directory))
  ) {
    return undefined
  }

  let realCandidate: string
  try {
    realCandidate = await fileRealPath(resolvedCandidate)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'ELOOP' || code === 'EACCES' || code === 'EPERM') {
      return undefined
    }
    throw error
  }

  const realCandidateDir = nativeDirname(realCandidate)

  if (
    isSubpath(realAppDirectory, realCandidate, {native: true}) ||
    realWorkingDirectories.some((directory) => isSameDirectory(realCandidateDir, directory))
  ) {
    return undefined
  }

  return realCandidate
}

async function findSystemMkcert(appDirectory: string, env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const pathOption = getEnvValue(env, 'PATH')
  if (pathOption !== undefined && pathOption.trim() === '') return undefined

  const pathExtOption = getEnvValue(env, 'PATHEXT')
  const candidates = await which('mkcert', {
    all: true,
    nothrow: true,
    ...(pathOption === undefined ? {} : {path: pathOption}),
    ...(pathExtOption === undefined ? {} : {pathExt: pathExtOption}),
  })

  if (!candidates || candidates.length === 0) return undefined

  const workingDirectories = getNativeWorkingDirectories(env)
  const resolvedAppDirectory = nativeResolve(appDirectory)
  const [realAppDirectory, ...realWorkingDirectories] = await Promise.all([
    resolveDirectoryRealPath(resolvedAppDirectory),
    ...workingDirectories.map((directory) => resolveDirectoryRealPath(directory)),
  ])

  const evaluations = await Promise.all(
    candidates.map(async (candidate) => ({
      candidate,
      trustedPath: await resolveTrustedMkcertCandidate(
        candidate,
        resolvedAppDirectory,
        realAppDirectory,
        workingDirectories,
        realWorkingDirectories,
      ),
    })),
  )

  for (const {candidate, trustedPath} of evaluations) {
    if (!trustedPath) {
      outputDebug(outputContent`Skipping ${mkcertSnippet} candidate from PATH: ${outputToken.path(candidate)}`)
      continue
    }
    outputDebug(outputContent`Found ${mkcertSnippet} at ${outputToken.path(trustedPath)}`)
    return trustedPath
  }

  return undefined
}

async function fileMatchesSha256(filePath: string, expectedSha256: string): Promise<boolean> {
  const hash = createHash('sha256')
  await pipeline(createFileReadStream(filePath), hash)
  return hash.digest('hex') === expectedSha256
}

async function verifyCachedBinary(filePath: string, expectedSha256: string): Promise<'valid' | 'invalid' | 'missing'> {
  try {
    const stats = await lstat(filePath)
    if (!stats.isFile()) return 'invalid'
    return (await fileMatchesSha256(filePath, expectedSha256)) ? 'valid' : 'invalid'
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'missing'
    throw error
  }
}

async function ensureExecutablePermissions(filePath: string, platform: NodeJS.Platform): Promise<void> {
  if (process.platform !== 'win32' && platform !== 'win32' && !(await fileHasExecutablePermissions(filePath))) {
    await chmod(filePath, 0o755)
  }
}

/**
 * Resolves the path to the mkcert binary.
 *
 * 1. If the path is set in the environment variables, returns that path.
 * 2. Checks for a system-installed mkcert on PATH, skipping executables in the app or working directory.
 * 3. Reuses a verified cached binary from the CLI's per-user binary cache, or downloads and verifies it there.
 */
async function resolveMkcertPath(
  appDirectory: string,
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
  arch: NodeJS.Architecture,
): Promise<MkcertResolution> {
  const envPath = env[environmentVariableNames.mkcertBinaryPath]

  if (envPath) return {path: envPath, downloadedByCli: false}

  const mkcertLocation = await findSystemMkcert(appDirectory, env)
  if (mkcertLocation) {
    return {path: mkcertLocation, downloadedByCli: false}
  }

  const {assetName, sha256} = getMkcertAsset(platform, arch)
  const cacheDirectory = cacheVendorBinariesDirectory()
  const cachedMkcertPath = joinPath(cacheDirectory, assetName)
  const cachedState = await verifyCachedBinary(cachedMkcertPath, sha256)

  if (cachedState === 'valid') {
    await ensureExecutablePermissions(cachedMkcertPath, platform)
    outputDebug(outputContent`Using cached ${mkcertSnippet} at ${outputToken.path(cachedMkcertPath)}`)
    return {path: cachedMkcertPath, downloadedByCli: true}
  }

  if (cachedState === 'invalid') {
    outputDebug(
      outputContent`Cached ${mkcertSnippet} at ${outputToken.path(cachedMkcertPath)} did not match expected SHA-256 digest; re-downloading`,
    )
  }

  await downloadMkcert(cacheDirectory, cachedMkcertPath, assetName, sha256, platform)

  return {path: cachedMkcertPath, downloadedByCli: true}
}

/**
 * Downloads the mkcert binary for the specified platform and architecture to a unique staging path inside the cache
 * directory, verifies its SHA-256 digest, and atomically renames it into place.
 */
async function downloadMkcert(
  cacheDirectory: string,
  targetPath: string,
  assetName: string,
  sha256: string,
  platform: NodeJS.Platform,
): Promise<void> {
  await mkdir(cacheDirectory)
  const stagingPath = joinPath(cacheDirectory, `${assetName}.${randomUUID()}.tmp`)

  try {
    await downloadGitHubRelease(MKCERT_REPO, MKCERT_VERSION, assetName, stagingPath, {sha256})
    await ensureExecutablePermissions(stagingPath, platform)
    await publishStagedMkcert(stagingPath, targetPath, sha256, platform)
  } finally {
    await removeFile(stagingPath)
  }
}

async function publishStagedMkcert(
  stagingPath: string,
  targetPath: string,
  sha256: string,
  platform: NodeJS.Platform,
): Promise<void> {
  try {
    await renameFile(stagingPath, targetPath)
  } catch (error) {
    // Another CLI process may have already published and started running the verified binary (which blocks
    // replacement on Windows). Reuse it only if it is a regular file with the expected SHA-256 digest.
    if ((await verifyCachedBinary(targetPath, sha256)) === 'valid') {
      await ensureExecutablePermissions(targetPath, platform)
      outputDebug(outputContent`Using ${mkcertSnippet} installed concurrently at ${outputToken.path(targetPath)}`)
      return
    }
    throw error
  }

  outputDebug(outputContent`${mkcertSnippet} saved to ${outputToken.path(targetPath)}`)
}

/**
 * Downloads the mkcert LICENSE file to the CLI's binary cache directory.
 * If the file already exists, it won't be downloaded again.
 * If the download fails, it will return alert options without throwing.
 *
 * @param cacheDirectory - The CLI's vendor binary cache directory.
 */
async function downloadMkcertLicense(cacheDirectory: string): Promise<undefined | RenderAlertOptions> {
  const licensePath = joinPath(cacheDirectory, `mkcert-${MKCERT_VERSION}-LICENSE`)

  if (await fileExists(licensePath)) return

  const url = `https://raw.githubusercontent.com/${MKCERT_REPO}/refs/tags/${MKCERT_VERSION}/LICENSE`
  const errorAlertOptions: RenderAlertOptions = {
    headline: 'Failed to download mkcert license.',
    body: [
      `We tried to download the license for mkcert, but the request failed. You can `,
      {link: {url, label: 'view the license here'}},
    ],
  }

  let response: Response

  try {
    response = await fetch(url)

    if (!response.ok) {
      return errorAlertOptions
    }
    // We don't want to throw an error if we can't download the license
    // Instead we renderInfo explaining it failed
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    return errorAlertOptions
  }

  const fileContent = await response.text()
  await mkdir(cacheDirectory)
  await writeFile(licensePath, fileContent)
}

interface GenerateCertificateOptions {
  appDirectory: string
  resetFirst?: boolean
  forceInstall?: boolean
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
  arch?: NodeJS.Architecture
}

/**
 * Generates a self-signed certificate for https://localhost via `mkcert`
 *
 * The `mkcert` binary may be hard-coded via {@link environmentVariableNames.mkcertBinaryPath} or present on the
 * system PATH (outside the app and working directories).
 *
 * If the binary can't be found, it's downloaded from GitHub, verified against its pinned SHA-256 digest, and stored
 * in the CLI's per-user binary cache.
 *
 * @returns Contents of the key and certificate files
 */
export async function generateCertificate({
  appDirectory,
  forceInstall,
  env = process.env,
  platform = process.platform,
  arch = process.arch,
}: GenerateCertificateOptions): Promise<{keyContent: string; certContent: string; certPath: string}> {
  const relativeKeyPath = joinPath('.shopify', 'localhost-key.pem')
  const relativeCertPath = joinPath('.shopify', 'localhost.pem')
  const keyPath = joinPath(appDirectory, relativeKeyPath)
  const certPath = joinPath(appDirectory, relativeCertPath)

  if ((await fileExists(keyPath)) && (await fileExists(certPath))) {
    return {
      keyContent: await readFile(keyPath),
      certContent: await readFile(certPath),
      certPath: relativeCertPath,
    }
  }

  const shouldGenerate = forceInstall ?? (await generateCertificatePrompt())

  if (!shouldGenerate) {
    throw new AbortError(`Localhost certificate and key are required at ${relativeCertPath} and ${relativeKeyPath}`)
  }

  let mkcertPath = ''
  let licenseError: RenderAlertOptions | undefined

  await renderTasks([
    {
      title: 'Finding or downloading mkcert binary',
      task: async () => {
        const resolved = await resolveMkcertPath(appDirectory, env, platform, arch)
        mkcertPath = resolved.path

        if (resolved.downloadedByCli) {
          licenseError = await downloadMkcertLicense(cacheVendorBinariesDirectory())
        }

        outputDebug(outputContent`${mkcertSnippet} found at: ${outputToken.path(mkcertPath)}`)
      },
    },
  ])

  if (licenseError) {
    renderInfo(licenseError)
  }

  await getOrCreateHiddenShopifyFolder(appDirectory)

  outputInfo(outputContent`Generating self-signed certificate for localhost. You may be prompted for your password.`)
  await exec(mkcertPath, ['-install', '-key-file', keyPath, '-cert-file', certPath, 'localhost'])
  outputInfo(outputContent`${outputToken.successIcon()} Certificate generated at ${relativeCertPath}\n`)

  const wsl = await isWsl()
  if (wsl) {
    renderWarning({
      headline: "It looks like you're using WSL.",
      body: ['Additional steps are required to configure certificate trust in Windows.'],
      link: {
        label: 'See Shopify CLI documentation',
        url: 'https://shopify.dev/docs/apps/build/cli-for-apps/networking-options#localhost-based-development-with-windows-subsystem-for-linux-wsl',
      },
    })

    outputInfo('👉 Press any key to continue')

    await keypress()
    // Empty line so that the keypress feels more responsive.
    outputInfo('')
  }

  return {
    keyContent: await readFile(keyPath),
    certContent: await readFile(certPath),
    certPath: relativePath(appDirectory, certPath),
  }
}
