import {environmentVariableNames} from '../constants.js'
import {generateCertificatePrompt} from '../prompts/dev.js'
import {exec, isWsl} from '@shopify/cli-kit/node/system'
import {downloadGitHubRelease} from '@shopify/cli-kit/node/github'
import {fetch, Response} from '@shopify/cli-kit/node/http'
import {joinPath, relativePath} from '@shopify/cli-kit/node/path'
import {fileExists, readFile, writeFile} from '@shopify/cli-kit/node/fs'
import {outputContent, outputDebug, outputInfo, outputToken} from '@shopify/cli-kit/node/output'
import {AbortError, BugError} from '@shopify/cli-kit/node/error'
import which from 'which'
import {RenderAlertOptions, keypress, renderInfo, renderTasks, renderWarning} from '@shopify/cli-kit/node/ui'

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

/**
 * Gets the path to the mkcert binary.
 *
 * 1. If the path is set in the environment variables, it return that path.  Otherwise it will be appDirectory/.shopify/mkcert
 * 2. Downloads the mkcert binary to appDirectory/.shopify/mkcert if it doesn't exist
 * 3. Downloads the mkcert LICENSE to appDirectory/.shopify/mkcert-LICENSE if it doesn't exist
 *
 */
async function getMkcertPath(
  dotShopifyPath: string,
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
  arch: NodeJS.Architecture,
): Promise<string> {
  const envPath = env[environmentVariableNames.mkcertBinaryPath]

  if (envPath) return envPath

  const binaryName = platform === 'win32' ? 'mkcert.exe' : 'mkcert'
  const defaultMkcertPath = joinPath(dotShopifyPath, binaryName)

  if (await fileExists(defaultMkcertPath)) {
    return defaultMkcertPath
  }

  const mkcertLocation = await which('mkcert', {nothrow: true})
  if (mkcertLocation) {
    outputDebug(outputContent`Found ${mkcertSnippet} at ${outputToken.path(mkcertLocation)}`)
    return mkcertLocation
  }

  await downloadMkcert(defaultMkcertPath, platform, arch)

  return defaultMkcertPath
}

/**
 * Downloads the mkcert binary for the specified platform and architecture
 * File is downloaded to the target path
 * If the file already exists, it won't be downloaded again
 * The file is saved only if its SHA-256 digest matches the pinned digest of the release asset
 */
async function downloadMkcert(targetPath: string, platform: NodeJS.Platform, arch: NodeJS.Architecture): Promise<void> {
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

  const assetName = `mkcert-${MKCERT_VERSION}-${assetSuffix}`
  await downloadGitHubRelease(MKCERT_REPO, MKCERT_VERSION, assetName, targetPath, {
    sha256: MKCERT_SHA256_DIGESTS[assetSuffix],
  })

  outputDebug(outputContent`${mkcertSnippet} saved to ${outputToken.path(targetPath)}`)
}

/**
 * Downloads the mkcert LICENSE file to the specified directory
 * If the file already exists, it won't be downloaded again
 * If the download fails, it will log the error but not throw
 *
 * @param dotShopifyPath - The .shopify directory path
 */
async function downloadMkcertLicense(dotShopifyPath: string): Promise<undefined | RenderAlertOptions> {
  const licensePath = joinPath(dotShopifyPath, 'mkcert-LICENSE')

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
 * The `mkcert` binary may be hard-coded via {@link environmentVariableNames.mkcertBinaryPath}; found in
 * the app directory under `.shopify/mkcert`; or present on the system PATH.
 *
 * If the binary can't be found, it's downloaded from Github and stored in the app directory.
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
        const dotShopifyPath = joinPath(appDirectory, '.shopify')

        mkcertPath = await getMkcertPath(dotShopifyPath, env, platform, arch)
        licenseError = await downloadMkcertLicense(dotShopifyPath)

        outputDebug(outputContent`${mkcertSnippet} found at: ${outputToken.path(mkcertPath)}`)
      },
    },
  ])

  if (licenseError) {
    renderInfo(licenseError)
  }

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
