import {extractFileFromPackageTarball} from './npm-package-tarball.js'
import {packageBinDirectory} from './package-bin-directory.js'
import {basename, joinPath, dirname} from '@shopify/cli-kit/node/path'
import {chmod, createFileWriteStream, removeFile, renameFile} from '@shopify/cli-kit/node/fs'
import {outputDebug} from '@shopify/cli-kit/node/output'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import {
  DownloadedBinaryKind,
  isUsableDownloadedBinary,
  prepareDownloadedBinariesDirectory,
  removeInterruptedDownloads,
  temporaryDownloadPath,
} from '@shopify/cli-kit/node/downloaded-binaries'
import {performActionWithRetryAfterRecovery} from '@shopify/cli-kit/common/retry'
import {fetch} from '@shopify/cli-kit/node/http'
import {versionSatisfies} from '@shopify/cli-kit/node/node-package-manager'
import registryUrl from 'registry-url'
import {PipelineSource} from 'stream'
import {pipeline} from 'stream/promises'
import stream from 'node:stream/promises'
import fs from 'node:fs'
import * as gzip from 'node:zlib'

export const PREFERRED_FUNCTION_RUNNER_VERSION = '9.2.4'

// Javy dependencies.
export const PREFERRED_JAVY_VERSION = '9.1.0'
// The Javy plugin version should match the plugin version used in the
// function-runner version specified above.
export const PREFERRED_JAVY_PLUGIN_VERSION = '4'

const BINARYEN_VERSION = '123.0.0'
// The `dist.integrity` that the npm registry publishes for binaryen@BINARYEN_VERSION. Update both together.
const BINARYEN_TARBALL_INTEGRITY =
  'sha512-/hls/a309aZCc0itqP6uhoR+5DsKSlJVfB8Opd2BY9Ndghs84IScTunlyidyF4r2Xe3lQttnfBNIDjaNpj6mTw=='
// Several times the size of the binaryen tarball, so that a bad registry mirror can't fill the disk.
const BINARYEN_TARBALL_MAX_BYTES = 100 * 1024 * 1024

const PUBLIC_NPM_REGISTRY = 'https://registry.npmjs.org/'

// A download attempt fails when the server sends no data for this long, so that a stalled server can't block it forever.
const DOWNLOAD_IDLE_TIMEOUT_MS = 30 * 1000

export const V1_TRAMPOLINE_VERSION = '1.0.2'
export const V2_TRAMPOLINE_VERSION = '2.0.1'

interface DownloadableBinary {
  // Where the binary is downloaded to and runs from. `downloadBinary` can move it to another folder, so read it after.
  path: string
  name: string
  version: string
  kind: DownloadedBinaryKind

  downloadUrl(processPlatform: string, processArch: string): string
  // Where to download the binary from when `downloadUrl` fails.
  fallbackDownloadUrl?(): string
  processResponse(responseStream: PipelineSource<unknown>, outputStream: fs.WriteStream): Promise<void>
}

export interface BinaryDependencies {
  functionRunner: string
  javy: string
  javyPlugin: string
}

// Derives the binary dependencies to be used with a particular
// `@shopify/shopify_function` package version.
export function deriveJavaScriptBinaryDependencies(version: string): BinaryDependencies | null {
  if (version === '0' || version === '1') {
    return {
      functionRunner: '7.0.1',
      javy: '4.0.0',
      javyPlugin: '1',
    }
  } else if (version === '2') {
    return {
      functionRunner: PREFERRED_FUNCTION_RUNNER_VERSION,
      javy: PREFERRED_JAVY_VERSION,
      javyPlugin: PREFERRED_JAVY_PLUGIN_VERSION,
    }
  } else {
    return null
  }
}

// The logic for determining the download URL and what to do with the response stream is _coincidentally_ the same for
// Javy and function-runner for now. Those methods may not continue to have the same logic in the future. If they
// diverge, create different classes to handle the different logic polymorphically.
class Executable implements DownloadableBinary {
  readonly name: string
  readonly version: string
  readonly kind = 'executable'
  path: string
  readonly release: string
  private readonly gitHubRepo: string
  private readonly supportsWindowsOnArm: boolean

  constructor(
    name: string,
    version: string,
    gitHubRepo: string,
    supportsWindowsOnArm: boolean,
    release = `v${version}`,
  ) {
    this.name = name
    this.version = version
    this.release = release
    this.supportsWindowsOnArm = supportsWindowsOnArm

    // Every installed CLI version, and every Node architecture on the machine, shares the cache directory, so the
    // file name carries the version and the target that the download is for.
    const filename = `${name}-${version}-${process.platform}-${process.arch}`

    this.path = joinPath(cacheVendorBinariesDirectory(), process.platform === 'win32' ? `${filename}.exe` : filename)
    this.gitHubRepo = gitHubRepo
  }

  downloadUrl(processPlatform: string, processArch: string) {
    let platform
    let arch
    switch (processPlatform.toLowerCase()) {
      case 'darwin':
        platform = 'macos'
        break
      case 'linux':
        platform = 'linux'
        break
      case 'win32':
        platform = 'windows'
        break
      default:
        throw Error(`Unsupported platform ${processPlatform}`)
    }
    switch (processArch.toLowerCase()) {
      case 'arm':
      case 'arm64':
        arch = 'arm'
        break
      // A 32 bit arch likely needs that someone has 32bit Node installed on a
      // 64 bit system, and wasmtime doesn't support 32bit anyway.
      case 'ia32':
      case 'x64':
        arch = 'x86_64'
        break
      default:
        throw Error(`Unsupported architecture ${processArch}`)
    }

    const archPlatform = `${arch}-${platform}`
    const supportedTargets = ['arm-linux', 'arm-macos', 'x86_64-macos', 'x86_64-windows', 'x86_64-linux']
    if (this.supportsWindowsOnArm) {
      supportedTargets.push('arm-windows')
    }
    if (!supportedTargets.includes(archPlatform)) {
      throw Error(`Unsupported platform/architecture combination ${processPlatform}/${processArch}`)
    }

    return `https://github.com/${this.gitHubRepo}/releases/download/${this.release}/${this.name}-${archPlatform}-v${this.version}.gz`
  }

  async processResponse(responseStream: PipelineSource<unknown>, outputStream: fs.WriteStream): Promise<void> {
    return gunzipResponse(responseStream, outputStream)
  }
}

class JavyPlugin implements DownloadableBinary {
  readonly name: string
  readonly version: string
  readonly kind = 'wasm'
  path: string

  constructor(version: string) {
    this.name = `shopify_functions_javy_v${version}`
    this.version = version
    this.path = joinPath(cacheVendorBinariesDirectory(), `shopify_functions_javy_v${version}.wasm`)
  }

  downloadUrl(_processPlatform: string, _processArch: string) {
    return `https://cdn.shopify.com/shopifycloud/shopify-functions-javy-plugin/shopify_functions_javy_v${this.version}.wasm`
  }

  async processResponse(responseStream: PipelineSource<unknown>, outputStream: fs.WriteStream): Promise<void> {
    return pipeline(responseStream, outputStream)
  }
}

// wasm-opt comes from the binaryen npm package, so it downloads from the same registry as the CLI's own packages.
class WasmOptExecutable implements DownloadableBinary {
  readonly name: string
  readonly version: string
  readonly kind = 'script'
  path: string
  private readonly tarballIntegrity: string

  constructor(name: string, version: string, tarballIntegrity: string) {
    this.name = name
    this.version = version
    this.tarballIntegrity = tarballIntegrity
    this.path = joinPath(cacheVendorBinariesDirectory(), name)
  }

  downloadUrl(_processPlatform: string, _processArch: string) {
    return binaryenTarballUrl(configuredNpmRegistry(), this.version)
  }

  fallbackDownloadUrl() {
    return binaryenTarballUrl(PUBLIC_NPM_REGISTRY, this.version)
  }

  async processResponse(responseStream: PipelineSource<unknown>, outputStream: fs.WriteStream): Promise<void> {
    await extractFileFromPackageTarball(responseStream, outputStream, {
      filePath: 'package/bin/wasm-opt',
      integrity: this.tarballIntegrity,
      maxBytes: BINARYEN_TARBALL_MAX_BYTES,
    })
  }
}

function binaryenTarballUrl(registry: string, version: string) {
  return `${registry}binaryen/-/binaryen-${version}.tgz`
}

// The registry from the user's npm configuration, without credentials: the tarball's integrity is checked instead.
function configuredNpmRegistry(): string {
  try {
    const registry = new URL(registryUrl())
    registry.username = ''
    registry.password = ''
    registry.search = ''
    registry.hash = ''
    if (!registry.pathname.endsWith('/')) {
      registry.pathname += '/'
    }
    return registry.href
    // An unreadable npm configuration must not prevent the download from the public registry.
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return PUBLIC_NPM_REGISTRY
  }
}

let _wasmOpt: DownloadableBinary

export function javyBinary(version: string = PREFERRED_JAVY_VERSION) {
  return new Executable(
    'javy',
    version,
    'bytecodealliance/javy',
    versionSatisfies(version, '>=7.0.0'),
  ) as DownloadableBinary
}

export function javyPluginBinary(version: string = PREFERRED_JAVY_PLUGIN_VERSION) {
  return new JavyPlugin(version) as DownloadableBinary
}

export function functionRunnerBinary(version: string = PREFERRED_FUNCTION_RUNNER_VERSION) {
  return new Executable(
    'function-runner',
    version,
    'Shopify/function-runner',
    versionSatisfies(version, '>=9.1.1'),
  ) as DownloadableBinary
}

export function wasmOptBinary() {
  if (!_wasmOpt) {
    // The file name carries the version because every installed CLI version shares the cache directory.
    _wasmOpt = new WasmOptExecutable(`wasm-opt-${BINARYEN_VERSION}.cjs`, BINARYEN_VERSION, BINARYEN_TARBALL_INTEGRITY)
  }

  return _wasmOpt
}

export function trampolineBinary(version: string) {
  return new Executable(
    'shopify-function-trampoline',
    version,
    'Shopify/shopify-function-wasm-api',
    versionSatisfies(version, '>=2.0.1'),
    `shopify_function_trampoline/v${version}`,
  )
}

const downloadsInProgress = new Map<string, Promise<void>>()

export async function downloadBinary(bin: DownloadableBinary) {
  // The CLI runs the binary, so it keeps it only in a folder that no other user can change, or in its own package.
  const directory = await prepareDownloadedBinariesDirectory(dirname(bin.path), {
    packageDirectory: packageBinDirectory(),
  })
  bin.path = joinPath(directory, basename(bin.path))

  // If the file exists but its download is still in progress, the file cannot be used yet and we
  // must wait for the download process to finish first. A file that isn't a complete binary, such as
  // an empty file, or that other users could change, is downloaded again, and the download replaces it.
  // The `downloadsInProgress` check must happen after the async operation so the next `get` check
  // runs in the same microtask.
  const isDownloaded = (await isUsableDownloadedBinary(bin.path, bin.kind)) && !downloadsInProgress.has(bin.path)
  if (isDownloaded) {
    return
  }

  // Only one download happens for an executable in this process. If we get
  // here, we check if a download is in progress, wait for it to finish, and
  // return without downloading again. If it's not in progress, then we start
  // the download.
  const downloadPromise = downloadsInProgress.get(bin.path)
  if (downloadPromise) {
    await downloadPromise
    // Return now since we can assume it's downloaded. If it's not, an exception should've
    // been thrown before which will cause the user-level operation to fail anyway.
    return
  }

  // Do not perform any `await`s until we've called `downloadsInProgress.set`.
  // Calling `await` before that can cause a different JS task to become active
  // and start a concurrent download for this binary.

  // My mental model is `performDownload` without the `await` will run
  // synchronously until the first `await` in the function and then
  // immediately return the promise which we then immediately store. Since JS
  // doesn't have preemptive concurrency, we should be able to safely assume a
  // different task in the task queue will not run in between starting
  // `downloadFn` and the `set` operation on the following line.
  const downloadOp = performDownload(bin)
  downloadsInProgress.set(bin.path, downloadOp)
  // Ensure we clean the entry if there's a failure.
  try {
    // Wait for the download to finish
    await downloadOp
  } finally {
    downloadsInProgress.delete(bin.path)
  }
}

async function performDownload(bin: DownloadableBinary) {
  // The binary's folder is the one that downloadBinary prepared for downloaded binaries.
  await removeInterruptedDownloads(dirname(bin.path))
  const url = bin.downloadUrl(process.platform, process.arch)
  const fallbackUrl = bin.fallbackDownloadUrl?.()
  try {
    await downloadFromUrl(bin, url)
  } catch (error) {
    if (!fallbackUrl || fallbackUrl === url) throw error
    outputDebug(
      `Downloading ${bin.name} from ${originForDebugOutput(url)} failed, so trying ${originForDebugOutput(fallbackUrl)}`,
    )
    await downloadFromUrl(bin, fallbackUrl)
  }
}

// An npm registry from the user's configuration can hold a token in the path of its URL, so debug output shows only
// the origin of a download URL.
function originForDebugOutput(url: string) {
  return new URL(url).origin
}

async function downloadFromUrl(bin: DownloadableBinary, url: string) {
  outputDebug(`Downloading ${bin.name} ${bin.version} from ${originForDebugOutput(url)} to ${bin.path}`)
  await performActionWithRetryAfterRecovery(
    async () => {
      const idleTimeout = startIdleTimeout(DOWNLOAD_IDLE_TIMEOUT_MS)
      try {
        const resp = await fetch(url, {signal: idleTimeout.signal}, 'slow-request', {hideUrlPathInDebugOutput: true})
        if (resp.status !== 200) {
          throw new Error(`Downloading ${bin.name} failed with status code of ${resp.status}`)
        }

        const responseStream = resp.body
        if (responseStream === null) {
          throw new Error(`Downloading ${bin.name} failed with empty response body`)
        }

        // Download next to the binary and rename the file into place only after it's fully processed. The rename
        // is atomic because both paths are on the same file system, so no CLI process can see or execute a
        // binary that is still open for writing, which fails with ETXTBSY on Linux.
        const tmpFile = temporaryDownloadPath(bin.path)
        try {
          // Only the user can open the download until it's complete, whatever the umask.
          const outputStream = createFileWriteStream(tmpFile, {mode: 0o600})
          await bin.processResponse(restartOnEachChunk(responseStream, idleTimeout), outputStream)
          // Other users can run the binary, but only the user can change it, as isUsableDownloadedBinary requires.
          await chmod(tmpFile, 0o755)
          if (!(await isUsableDownloadedBinary(tmpFile, bin.kind))) {
            throw new Error(`Downloading ${bin.name} failed because the server didn't send a complete binary`)
          }
          await moveIntoPlace(bin, tmpFile)
        } finally {
          await removeFile(tmpFile)
        }
      } finally {
        idleTimeout.stop()
      }
    },
    async () => {},
    2,
  )
}

interface IdleTimeout {
  // Aborts the request, and with it the response stream, when the timeout passes.
  signal: AbortSignal
  restart(): void
  stop(): void
}

function startIdleTimeout(timeoutMs: number): IdleTimeout {
  const controller = new AbortController()
  let timer = setTimeout(() => controller.abort(), timeoutMs)
  return {
    signal: controller.signal,
    restart: () => {
      clearTimeout(timer)
      timer = setTimeout(() => controller.abort(), timeoutMs)
    },
    stop: () => clearTimeout(timer),
  }
}

async function* restartOnEachChunk(source: AsyncIterable<unknown>, idleTimeout: IdleTimeout) {
  for await (const chunk of source) {
    idleTimeout.restart()
    yield chunk
  }
}

async function moveIntoPlace(bin: DownloadableBinary, tmpFile: string) {
  try {
    await renameFile(tmpFile, bin.path)
  } catch (error) {
    // Windows refuses to replace a binary that another CLI process is running. Downloads rename only complete
    // binaries into place, so the existing one can be used.
    if (await isUsableDownloadedBinary(bin.path, bin.kind)) {
      outputDebug(`Using the ${bin.name} binary that another process downloaded to ${bin.path}`)
      return
    }
    throw error
  }
}

async function gunzipResponse(responseStream: PipelineSource<unknown>, outputStream: fs.WriteStream): Promise<void> {
  const gunzip = gzip.createGunzip()
  await stream.pipeline(responseStream, gunzip, outputStream)
}
