import {
  javyBinary,
  functionRunnerBinary,
  downloadBinary,
  javyPluginBinary,
  wasmOptBinary,
  trampolineBinary,
  PREFERRED_JAVY_VERSION,
  PREFERRED_FUNCTION_RUNNER_VERSION,
  V1_TRAMPOLINE_VERSION,
  V2_TRAMPOLINE_VERSION,
} from './binaries.js'
import {packageBinDirectory} from './package-bin-directory.js'
import {fetch, Response} from '@shopify/cli-kit/node/http'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import {prepareDownloadedBinariesDirectory, temporaryDownloadPath} from '@shopify/cli-kit/node/downloaded-binaries'
import {
  fileExists,
  inTemporaryDirectory,
  readdir,
  readFile,
  removeFile,
  renameFile,
  writeFile,
} from '@shopify/cli-kit/node/fs'
import {basename, dirname, isAbsolutePath, isSubpath, joinPath, normalizePath} from '@shopify/cli-kit/node/path'
import {mockAndCaptureOutput} from '@shopify/cli-kit/node/testing/output'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import {PassThrough} from 'stream'
import {pipeline} from 'stream/promises'
import {gzipSync} from 'zlib'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'

const javy = javyBinary()
const javyPlugin = javyPluginBinary()
const functionRunner = functionRunnerBinary()

const oldJavy = javyBinary('6.0.0')

vi.mock('@shopify/cli-kit/node/http', async () => {
  const actualImports = await vi.importActual('@shopify/cli-kit/node/http')
  return {
    ...actualImports,
    fetch: vi.fn(),
  }
})

// The tests download fake binaries, so they must never write to the user's real cache.
vi.mock('@shopify/cli-kit/node/context/local', async (importActual) => {
  const actual: any = await importActual()
  const {mkdtempSync, realpathSync} = await import('node:fs')
  const {tmpdir} = await import('node:os')
  const {joinPath, normalizePath} = await import('@shopify/cli-kit/node/path')
  const binariesDirectory = normalizePath(realpathSync.native(mkdtempSync(joinPath(tmpdir(), 'cli-binaries-'))))
  return {...actual, cacheVendorBinariesDirectory: () => binariesDirectory}
})

vi.mock('@shopify/cli-kit/node/fs', async (importActual) => {
  const actual: any = await importActual()
  return {...actual, renameFile: vi.fn(actual.renameFile)}
})

// A download that can't use the binary cache goes to the package's own bin folder, which for the tests is a folder in
// their own temporary folder, never one of the repository's.
vi.mock('./package-bin-directory.js', async () => {
  const {mkdirSync} = await import('node:fs')
  const {tmpdir} = await import('node:os')
  const {joinPath} = await import('@shopify/cli-kit/node/path')
  return {
    packageBinDirectory: vi.fn(() => {
      const directory = joinPath(tmpdir(), 'package-bin')
      mkdirSync(directory, {recursive: true})
      return directory
    }),
  }
})

/**
 * The package's own bin folder, which the mock above names.
 *
 * @returns The folder.
 */
function packageBin(): string {
  const directory = packageBinDirectory()
  if (directory === undefined) throw new Error("The mock doesn't name the package's bin folder.")
  return directory
}

// The system's temporary folder, before the tests point it elsewhere.
const systemTemporaryFolders = [tmpdir(), realpathSync.native(tmpdir())]
// A download that can't use its folder goes to the user's own folder for downloaded binaries in the system's temporary
// folder, so the tests point the system's temporary folder at a folder of their own.
const temporaryFolderOfTests = joinPath(cacheVendorBinariesDirectory(), 'tmp')

beforeEach(() => {
  mkdirSync(temporaryFolderOfTests, {recursive: true, mode: 0o700})
  vi.stubEnv('TMPDIR', temporaryFolderOfTests)
  vi.stubEnv('TEMP', temporaryFolderOfTests)
  vi.stubEnv('TMP', temporaryFolderOfTests)
  return () => vi.unstubAllEnvs()
})

async function temporaryDownloads(bin: {path: string}) {
  const files = await readdir(dirname(bin.path))
  return files.filter((file) => file.startsWith(`${basename(bin.path)}.`))
}

function nativeBinaryFileName(name: string, version: string) {
  const fileName = `${name}-${version}-${process.platform}-${process.arch}`
  return process.platform === 'win32' ? `${fileName}.exe` : fileName
}

/**
 * A fake program for the platform that runs the tests: the start of a real one, followed by some text.
 *
 * @param text - The text after the start.
 * @returns The program.
 */
function program(text: string): Buffer {
  const start: {[platform: string]: number[]} = {
    darwin: [0xcf, 0xfa, 0xed, 0xfe],
    win32: [0x4d, 0x5a],
  }
  return Buffer.concat([Buffer.from(start[process.platform] ?? [0x7f, 0x45, 0x4c, 0x46]), Buffer.from(text)])
}

function wasmModule(text: string): Buffer {
  return Buffer.concat([Buffer.from([0x00, 0x61, 0x73, 0x6d]), Buffer.from(text)])
}

const webPage = '<!DOCTYPE html><html><body>Sign in to continue</body></html>'

/**
 * Creates a folder in /tmp that everyone can write to, and removes it afterwards.
 *
 * @param callback - Receives the real path of the folder.
 * @returns What `callback` returns.
 */
async function inSharedDirectory<T>(callback: (directory: string) => Promise<T>): Promise<T> {
  const directory = realpathSync(mkdtempSync('/tmp/cli-binaries-shared-'))
  try {
    chmodSync(directory, 0o777)
    return await callback(directory)
  } finally {
    rmSync(directory, {recursive: true, force: true})
  }
}

/**
 * Whether a folder is one that downloads use instead of the binary cache in the tests: the package's own bin folder or
 * the user's own folder for downloaded binaries, both in the tests' temporary folder.
 *
 * @param directory - The folder.
 * @returns True for such a folder.
 */
function isFallbackDirectory(directory: string): boolean {
  if (!isAbsolutePath(directory)) return false
  const folder = normalizePath(directory)
  const name = basename(folder)
  return (
    dirname(folder) === normalizePath(temporaryFolderOfTests) &&
    (name === 'package-bin' || name.startsWith('shopify-cli-binaries'))
  )
}

/**
 * Removes the folder that a binary ended up in when it's one that downloads use instead of the binary cache, so that the
 * next test starts without the binary. Any other folder, such as one that a test created and removes itself, is left
 * alone, whatever path the binary has.
 *
 * @param bin - The binary.
 */
function removeFallbackDirectoryOf(bin: {path: string}) {
  const directory = dirname(normalizePath(bin.path))
  if (isFallbackDirectory(directory)) rmSync(directory, {recursive: true, force: true})
}

/**
 * Checks that a path that the code under test chose is in the system's temporary folder, before a test writes to it.
 *
 * @param path - The path.
 */
function expectInTemporaryFolder(path: string) {
  expect(isAbsolutePath(path) && systemTemporaryFolders.some((folder) => isSubpath(folder, path, {native: true}))).toBe(
    true,
  )
}

/**
 * Removes a downloaded binary, but only from the binary cache of the tests or from a temporary folder that a download
 * created, whatever path the binary has.
 *
 * @param bin - The binary.
 */
async function removeDownloadedBinary(bin: {path: string}) {
  if (!isAbsolutePath(bin.path)) return
  const directory = dirname(normalizePath(bin.path))
  if (directory === normalizePath(cacheVendorBinariesDirectory()) || isFallbackDirectory(directory)) {
    await removeFile(bin.path)
  }
}

/**
 * A binary that downloads into a folder as it is, without unpacking.
 *
 * @param directory - The folder of the binary.
 * @param kind - What the binary is.
 * @returns The binary.
 */
function binaryIn(
  directory: string,
  kind: Parameters<typeof downloadBinary>[0]['kind'] = 'executable',
): Parameters<typeof downloadBinary>[0] {
  return {
    name: 'tool',
    version: '1.0.0',
    kind,
    path: joinPath(directory, 'tool'),
    downloadUrl: () => 'https://registry.example.com/tool',
    processResponse: async (responseStream, outputStream) => {
      await pipeline(responseStream, outputStream)
    },
  }
}

/**
 * Runs a test with a binary in a new temporary folder, and removes the temporary folder that the download chose for
 * the binary instead, if any.
 *
 * @param kind - What the binary is.
 * @param callback - The test, which gets the binary.
 */
async function withBinary(
  kind: Parameters<typeof downloadBinary>[0]['kind'],
  callback: (bin: Parameters<typeof downloadBinary>[0]) => Promise<void>,
) {
  await inTemporaryDirectory(async (tmpDir) => {
    const bin = binaryIn(tmpDir, kind)
    try {
      await callback(bin)
    } finally {
      removeFallbackDirectoryOf(bin)
    }
  })
}

/**
 * Downloads a binary with a fake response, so that a test can start with the binary in place, and forgets the
 * request.
 *
 * @param bin - The binary.
 * @param content - What the fake download sends.
 */
async function downloadBinaryOnce(bin: Parameters<typeof downloadBinary>[0], content: Buffer) {
  vi.mocked(fetch).mockResolvedValueOnce(new Response(content))
  await downloadBinary(bin)
  vi.mocked(fetch).mockClear()
}

describe('the binary cache', () => {
  test.skipIf(process.platform === 'win32')(
    'creates the missing folders of the binary cache so that only the user can open them',
    async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        // Given
        const cache = joinPath(tmpDir, 'cache')
        const bin = binaryIn(joinPath(cache, 'vendor', 'binaries'))
        vi.mocked(fetch).mockResolvedValue(new Response(program('tool binary')))

        try {
          // When
          await downloadBinary(bin)

          // Then
          for (const folder of [cache, joinPath(cache, 'vendor'), joinPath(cache, 'vendor', 'binaries')]) {
            expect((statSync(folder).mode & 0o777).toString(8)).toBe('700')
          }
        } finally {
          removeFallbackDirectoryOf(bin)
        }
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "downloads into the package's own bin folder, and uses the binary there again, when other users could change the binary cache",
    async () => {
      await inSharedDirectory(async (shared) => {
        // Given
        const bin = binaryIn(shared)
        const again = binaryIn(shared)
        vi.mocked(fetch).mockResolvedValue(new Response(program('tool binary')))

        try {
          // When
          await downloadBinary(bin)
          await downloadBinary(again)

          // Then
          expect(readdirSync(shared)).toEqual([])
          expect(dirname(bin.path)).toBe(realpathSync.native(packageBin()))
          expect(readFileSync(bin.path)).toEqual(program('tool binary'))
          expect(again.path).toBe(bin.path)
          expect(fetch).toHaveBeenCalledOnce()
        } finally {
          removeFallbackDirectoryOf(bin)
        }
      })
    },
  )

  test.skipIf(process.platform === 'win32').each([
    ['its group', 0o775],
    ['others', 0o757],
  ])(
    "downloads a binary in the package's own bin folder again, and replaces it, when %s can change it",
    async (_who, mode) => {
      await inSharedDirectory(async (shared) => {
        const bin = binaryIn(shared)
        const packageBinary = joinPath(realpathSync.native(packageBin()), 'tool')
        try {
          // Given
          expectInTemporaryFolder(packageBinary)
          writeFileSync(packageBinary, program('tool binary downloaded earlier'))
          chmodSync(packageBinary, mode)
          const earlierInode = statSync(packageBinary).ino
          vi.mocked(fetch).mockResolvedValue(new Response(program('tool binary')))

          // When
          await downloadBinary(bin)

          // Then
          expect(bin.path).toBe(packageBinary)
          expect(fetch).toHaveBeenCalledOnce()
          expect(readFileSync(bin.path)).toEqual(program('tool binary'))
          expect((statSync(bin.path).mode & 0o777).toString(8)).toBe('755')
          expect(statSync(bin.path).ino).not.toBe(earlierInode)
        } finally {
          removeFallbackDirectoryOf(bin)
          removeFallbackDirectoryOf({path: packageBinary})
        }
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "uses a binary in the package's own bin folder again when only the user can change it",
    async () => {
      await inSharedDirectory(async (shared) => {
        const bin = binaryIn(shared)
        const packageBinary = joinPath(realpathSync.native(packageBin()), 'tool')
        try {
          // Given
          expectInTemporaryFolder(packageBinary)
          writeFileSync(packageBinary, program('tool binary downloaded earlier'))
          chmodSync(packageBinary, 0o755)

          // When
          await downloadBinary(bin)

          // Then
          expect(bin.path).toBe(packageBinary)
          expect(fetch).not.toHaveBeenCalled()
          expect(readFileSync(bin.path)).toEqual(program('tool binary downloaded earlier'))
        } finally {
          removeFallbackDirectoryOf(bin)
          removeFallbackDirectoryOf({path: packageBinary})
        }
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "writes a download in the package's own bin folder so that only the user can open it until it's complete",
    async () => {
      await inSharedDirectory(async (shared) => {
        const bin = binaryIn(shared)
        const packageBinary = joinPath(realpathSync.native(packageBin()), 'tool')
        try {
          // Given
          const responseBody = new PassThrough()
          responseBody.write(program('tool '))
          vi.mocked(fetch).mockResolvedValue(new Response(responseBody))

          // When
          const download = downloadBinary(bin)
          const modeWhileDownloading = await vi.waitFor(async () => {
            const [inProgress] = await temporaryDownloads({path: packageBinary})
            expect(inProgress).toBeDefined()
            return statSync(joinPath(dirname(packageBinary), inProgress!)).mode
          })
          responseBody.end('binary')
          await download

          // Then
          expect(modeWhileDownloading & 0o077).toBe(0)
          expect(readFileSync(packageBinary)).toEqual(program('tool binary'))
          expect((statSync(packageBinary).mode & 0o777).toString(8)).toBe('755')
        } finally {
          removeFallbackDirectoryOf(bin)
          removeFallbackDirectoryOf({path: packageBinary})
        }
      })
    },
  )

  test.skipIf(process.platform === 'win32')('writes binaries that only the user can change', async () => {
    await withBinary('executable', async (bin) => {
      // Given
      vi.mocked(fetch).mockResolvedValue(new Response(program('tool binary')))

      // When
      await downloadBinary(bin)

      // Then
      expect(statSync(bin.path).mode & 0o022).toBe(0)
    })
  })

  test('downloads a binary again when the cached file is empty', async () => {
    await withBinary('executable', async (bin) => {
      // Given
      await downloadBinaryOnce(bin, program('tool binary'))
      expectInTemporaryFolder(bin.path)
      await writeFile(bin.path, '')
      vi.mocked(fetch).mockResolvedValue(new Response(program('tool binary')))

      // When
      await downloadBinary(bin)

      // Then
      expect(fetch).toHaveBeenCalledOnce()
      expect(readFileSync(bin.path)).toEqual(program('tool binary'))
    })
  })

  test('downloads a binary again when the cached file is a web page', async () => {
    await withBinary('wasm', async (bin) => {
      // Given
      await downloadBinaryOnce(bin, wasmModule('tool module'))
      expectInTemporaryFolder(bin.path)
      await writeFile(bin.path, webPage)
      vi.mocked(fetch).mockResolvedValue(new Response(wasmModule('tool module')))

      // When
      await downloadBinary(bin)

      // Then
      expect(fetch).toHaveBeenCalledOnce()
      expect(readFileSync(bin.path)).toEqual(wasmModule('tool module'))
    })
  })

  test.skipIf(process.platform === 'win32')(
    "downloads a program again when the user can't run the cached file",
    async () => {
      await withBinary('executable', async (bin) => {
        // Given
        await downloadBinaryOnce(bin, program('tool binary'))
        expectInTemporaryFolder(bin.path)
        chmodSync(bin.path, 0o644)
        vi.mocked(fetch).mockResolvedValue(new Response(program('tool binary')))

        // When
        await downloadBinary(bin)

        // Then
        expect(fetch).toHaveBeenCalledOnce()
        expect((statSync(bin.path).mode & 0o777).toString(8)).toBe('755')
      })
    },
  )

  test('removes what interrupted downloads left in the binary folder, but not a download that still runs', async () => {
    await withBinary('executable', async (bin) => {
      // Given
      const folder = await prepareDownloadedBinariesDirectory(dirname(bin.path), {
        packageDirectory: packageBinDirectory(),
      })
      expectInTemporaryFolder(folder)
      const interrupted = temporaryDownloadPath(joinPath(folder, 'other-tool'))
      const running = temporaryDownloadPath(joinPath(folder, 'another-tool'))
      await writeFile(interrupted, 'partial binary')
      await writeFile(running, 'binary so far')
      const dayAndHourAgo = new Date(Date.now() - 25 * 60 * 60 * 1000)
      utimesSync(interrupted, dayAndHourAgo, dayAndHourAgo)
      vi.mocked(fetch).mockResolvedValue(new Response(program('tool binary')))

      // When
      await downloadBinary(bin)

      // Then
      await expect(fileExists(interrupted)).resolves.toBe(false)
      await expect(fileExists(running)).resolves.toBe(true)
      expect(readFileSync(bin.path)).toEqual(program('tool binary'))
    })
  })

  test('keeps nothing when the server sends a web page instead of the binary', async () => {
    await withBinary('wasm', async (bin) => {
      // Given
      vi.mocked(fetch).mockImplementation(async () => new Response(webPage))

      // When
      const download = downloadBinary(bin)

      // Then
      await expect(download).rejects.toThrow()
      await expect(fileExists(bin.path)).resolves.toBe(false)
      await expect(temporaryDownloads(bin)).resolves.toEqual([])
    })
  })
})

describe('javy', () => {
  test('properties are set correctly', () => {
    expect(javy.name).toBe('javy')
    expect(javy.version).match(/^\d\.\d\.\d$/)
    expect(basename(javy.path)).toBe(nativeBinaryFileName('javy', PREFERRED_JAVY_VERSION))
  })

  test('is kept in the binary cache, so it survives CLI upgrades', () => {
    expect(dirname(javy.path)).toBe(cacheVendorBinariesDirectory())
  })

  test('keeps a separate binary for each architecture that shares the binary cache', () => {
    const arch = Object.getOwnPropertyDescriptor(process, 'arch')!
    try {
      Object.defineProperty(process, 'arch', {...arch, value: 'x64'})
      const x64Path = javyBinary().path
      Object.defineProperty(process, 'arch', {...arch, value: 'arm64'})
      const arm64Path = javyBinary().path

      expect(x64Path).not.toBe(arm64Path)
    } finally {
      Object.defineProperty(process, 'arch', arch)
    }
  })

  describe('downloadUrl returns the correct URL', () => {
    test('for Apple Silicon MacOS', () => {
      // When
      const url = javy.downloadUrl('darwin', 'arm64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/bytecodealliance\/javy\/releases\/download\/v\d\.\d\.\d\/javy-arm-macos-v\d\.\d\.\d\.gz/,
      )
    })

    test('for Intel MacOS', () => {
      // When
      const url = javy.downloadUrl('darwin', 'x64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/bytecodealliance\/javy\/releases\/download\/v\d\.\d\.\d\/javy-x86_64-macos-v\d\.\d\.\d\.gz/,
      )
    })

    test('for Arm Linux', () => {
      // When
      const url = javy.downloadUrl('linux', 'arm64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/bytecodealliance\/javy\/releases\/download\/v\d\.\d\.\d\/javy-arm-linux-v\d\.\d\.\d\.gz/,
      )
    })

    test('for x86 Linux', () => {
      // When
      const url = javy.downloadUrl('linux', 'x64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/bytecodealliance\/javy\/releases\/download\/v\d\.\d\.\d\/javy-x86_64-linux-v\d\.\d\.\d\.gz/,
      )
    })

    test('for a 32-bit installation of NodeJS on Windows', () => {
      // When
      const url = javy.downloadUrl('win32', 'ia32')

      // Uses the 64-bit version since we assume the operating system actually uses 64-bits and its just a 32-bit
      // installation of NodeJS.
      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/bytecodealliance\/javy\/releases\/download\/v\d\.\d\.\d\/javy-x86_64-windows-v\d\.\d\.\d\.gz/,
      )
    })

    test('for a 64-bit installation of NodeJS on Windows', () => {
      // When
      const url = javy.downloadUrl('win32', 'x64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/bytecodealliance\/javy\/releases\/download\/v\d\.\d\.\d\/javy-x86_64-windows-v\d\.\d\.\d\.gz/,
      )
    })

    test('aix (or any other unsupported platform) throws an error', () => {
      // When
      const platform = 'aix'

      // Then
      expect(() => javy.downloadUrl(platform, 'x64')).toThrowError('Unsupported platform aix')
    })

    test('ppc architecture (or any other unsupported architecture) throws an error', () => {
      // When
      const arch = 'ppc'

      // Then
      expect(() => javy.downloadUrl('darwin', arch)).toThrowError('Unsupported architecture ppc')
    })

    test('Supported combination on preferred Javy succeeds', () => {
      // When
      const url = javy.downloadUrl('win32', 'arm')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/bytecodealliance\/javy\/releases\/download\/v\d\.\d\.\d\/javy-arm-windows-v\d\.\d\.\d\.gz/,
      )
    })

    test('Unsupported combination on old Javy throws an error', () => {
      // When
      const arch = 'arm'
      const platform = 'win32'

      // Then
      expect(() => oldJavy.downloadUrl(platform, arch)).toThrowError(
        'Unsupported platform/architecture combination win32/arm',
      )
    })
  })

  test('downloads Javy', async () => {
    // Given
    await removeDownloadedBinary(javy)
    await expect(fileExists(javy.path)).resolves.toBeFalsy()
    vi.mocked(fetch).mockResolvedValue(new Response(gzipSync(program('javy binary'))))

    // When
    await downloadBinary(javy)

    // Then
    expect(fetch).toHaveBeenCalledOnce()
    await expect(fileExists(javy.path)).resolves.toBeTruthy()
  })

  test('handles concurrent downloads of Javy', async () => {
    // Given
    await removeDownloadedBinary(javy)
    await expect(fileExists(javy.path)).resolves.toBeFalsy()
    vi.mocked(fetch).mockResolvedValue(new Response(gzipSync(program('javy binary'))))

    // When
    await Promise.all([
      downloadBinary(javy),
      downloadBinary(javy),
      downloadBinary(javy),
      downloadBinary(javy),
      downloadBinary(javy),
    ])

    // Then
    expect(fetch).toHaveBeenCalledOnce()
    await expect(fileExists(javy.path)).resolves.toBeTruthy()
  })

  test('does not return early when file exists but rename is in progress', async () => {
    // Given
    await removeDownloadedBinary(javy)
    await expect(fileExists(javy.path)).resolves.toBeFalsy()

    let resolveDownload!: () => void
    const blockDownload = new Promise<void>((resolve) => {
      resolveDownload = resolve
    })
    let resolveFetchStarted!: () => void
    const fetchStarted = new Promise<void>((resolve) => {
      resolveFetchStarted = resolve
    })

    vi.mocked(fetch).mockImplementation(async () => {
      resolveFetchStarted()
      await blockDownload
      return new Response(gzipSync(program('javy binary')))
    })

    // When
    // Start first download — will block at fetch
    const firstDownload = downloadBinary(javy)

    // Wait for first download to reach fetch and register in downloadsInProgress
    await fetchStarted

    // Simulate file appearing on disk (e.g., another process renaming its download into place
    // while the download is still tracked as in-progress)
    expectInTemporaryFolder(javy.path)
    await writeFile(javy.path, 'incomplete binary')

    // Start second download — should wait for first, not return early
    let secondResolved = false
    const secondDownload = downloadBinary(javy).then(() => {
      secondResolved = true
    })
    await Promise.resolve()

    // Then — second download should be blocked waiting for first
    expect(secondResolved).toBe(false)

    // Complete the first download
    resolveDownload()
    await Promise.all([firstDownload, secondDownload])

    // Only one fetch should have been made
    expect(fetch).toHaveBeenCalledOnce()
    expect(secondResolved).toBe(true)
    await expect(fileExists(javy.path)).resolves.toBeTruthy()
  })
})

describe('javy-plugin', () => {
  test('properties are set correctly', () => {
    expect(javyPlugin.name).toBe('shopify_functions_javy_v4')
    expect(javyPlugin.version).match(/^\d+$/)
    expect(javyPlugin.path).toMatch(/(\/|\\)shopify_functions_javy_v4.wasm$/)
  })

  test('is kept in the binary cache, so it survives CLI upgrades', () => {
    expect(dirname(javyPlugin.path)).toBe(cacheVendorBinariesDirectory())
  })

  test('downloadUrl returns the correct URL', () => {
    // When
    const url = javyPlugin.downloadUrl('', '')

    // Then
    expect(url).toMatch(
      /^https:\/\/cdn\.shopify\.com\/shopifycloud\/shopify-functions-javy-plugin\/shopify_functions_javy_v\d+\.wasm$/,
    )
  })

  test('downloads javy-plugin', async () => {
    // Given
    await removeDownloadedBinary(javyPlugin)
    await expect(fileExists(javyPlugin.path)).resolves.toBeFalsy()
    vi.mocked(fetch).mockResolvedValue(new Response(wasmModule('javy-plugin binary')))

    // When
    await downloadBinary(javyPlugin)

    // Then
    expect(fetch).toHaveBeenCalledOnce()
    await expect(fileExists(javyPlugin.path)).resolves.toBeTruthy()
  })
})

describe('functionRunner', () => {
  test('properties are set correctly', () => {
    expect(functionRunner.name).toBe('function-runner')
    expect(functionRunner.version).match(/^\d\.\d\.\d$/)
    expect(basename(functionRunner.path)).toBe(
      nativeBinaryFileName('function-runner', PREFERRED_FUNCTION_RUNNER_VERSION),
    )
  })

  test('is kept in the binary cache, so it survives CLI upgrades', () => {
    expect(dirname(functionRunner.path)).toBe(cacheVendorBinariesDirectory())
  })

  describe('downloadUrl returns the correct URL', () => {
    test('for Apple Silicon MacOS', () => {
      // When
      const url = functionRunner.downloadUrl('darwin', 'arm64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/Shopify\/function-runner\/releases\/download\/v\d\.\d\.\d\/function-runner-arm-macos-v\d\.\d\.\d\.gz/,
      )
    })

    test('for Intel MacOS', () => {
      // When
      const url = functionRunner.downloadUrl('darwin', 'x64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/Shopify\/function-runner\/releases\/download\/v\d\.\d\.\d\/function-runner-x86_64-macos-v\d\.\d\.\d\.gz/,
      )
    })

    test('for Arm Linux', () => {
      // When
      const url = functionRunner.downloadUrl('linux', 'arm64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/Shopify\/function-runner\/releases\/download\/v\d\.\d\.\d\/function-runner-arm-linux-v\d\.\d\.\d\.gz/,
      )
    })

    test('for x86 Linux', () => {
      // When
      const url = functionRunner.downloadUrl('linux', 'x64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/Shopify\/function-runner\/releases\/download\/v\d\.\d\.\d\/function-runner-x86_64-linux-v\d\.\d\.\d\.gz/,
      )
    })

    test('for a 32-bit installation of NodeJS on Windows', () => {
      // When
      const url = functionRunner.downloadUrl('win32', 'ia32')

      // Uses the 64-bit version since we assume the operating system actually uses 64-bits and its just a 32-bit
      // installation of NodeJS.
      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/Shopify\/function-runner\/releases\/download\/v\d\.\d\.\d\/function-runner-x86_64-windows-v\d\.\d\.\d\.gz/,
      )
    })

    test('for a 64-bit installation of NodeJS on Windows', () => {
      // When
      const url = functionRunner.downloadUrl('win32', 'x64')

      // Then
      expect(url).toMatch(
        /https:\/\/github.com\/Shopify\/function-runner\/releases\/download\/v\d\.\d\.\d\/function-runner-x86_64-windows-v\d\.\d\.\d\.gz/,
      )
    })

    test('aix (or any other unsupported platform) throws an error', () => {
      // When
      const platform = 'aix'

      // Then
      expect(() => functionRunner.downloadUrl(platform, 'x64')).toThrowError('Unsupported platform aix')
    })

    test('ppc architecture (or any other unsupported architecture) throws an error', () => {
      // When
      const arch = 'ppc'

      // Then
      expect(() => functionRunner.downloadUrl('darwin', arch)).toThrowError('Unsupported architecture ppc')
    })
  })

  test('downloads function-runner', async () => {
    // Given
    await removeDownloadedBinary(functionRunner)
    await expect(fileExists(functionRunner.path)).resolves.toBeFalsy()
    vi.mocked(fetch).mockResolvedValue(new Response(gzipSync(program('function-runner binary'))))

    // When
    await downloadBinary(functionRunner)

    // Then
    expect(fetch).toHaveBeenCalledOnce()
    await expect(fileExists(functionRunner.path)).resolves.toBeTruthy()
  })

  test('writes function-runner next to its final path and renames it into place when complete', async () => {
    // Given
    await removeDownloadedBinary(functionRunner)
    const gzippedBinary = gzipSync(program('function-runner binary'))
    const responseBody = new PassThrough()
    responseBody.write(gzippedBinary.subarray(0, 10))
    vi.mocked(fetch).mockResolvedValue(new Response(responseBody))

    // When
    const download = downloadBinary(functionRunner)

    // Then
    // The partial download is in the same directory, so the rename can't fall back to a copy into the final
    // path, and the final path doesn't exist while the binary is written.
    await vi.waitFor(() => expect(temporaryDownloads(functionRunner)).resolves.toHaveLength(1))
    await expect(fileExists(functionRunner.path)).resolves.toBeFalsy()

    responseBody.end(gzippedBinary.subarray(10))
    await download
    expect(readFileSync(functionRunner.path)).toEqual(program('function-runner binary'))
    await expect(temporaryDownloads(functionRunner)).resolves.toEqual([])
  })

  test('removes the partial download when the download fails', async () => {
    // Given
    await removeDownloadedBinary(functionRunner)
    vi.mocked(fetch).mockImplementation(async () => new Response('not a gzipped binary'))

    // When
    const download = downloadBinary(functionRunner)

    // Then
    await expect(download).rejects.toThrow()
    await expect(fileExists(functionRunner.path)).resolves.toBeFalsy()
    await expect(temporaryDownloads(functionRunner)).resolves.toEqual([])
  })

  test('uses the function-runner that another process put in place when the rename fails', async () => {
    // Given
    await removeDownloadedBinary(functionRunner)
    vi.mocked(fetch).mockResolvedValue(new Response(gzipSync(program('function-runner binary'))))
    vi.mocked(renameFile).mockImplementationOnce(async () => {
      expectInTemporaryFolder(functionRunner.path)
      await writeFile(functionRunner.path, program('function-runner from another process'))
      // The mode that downloads give binaries, whatever the umask.
      chmodSync(functionRunner.path, 0o755)
      throw new Error('EPERM: operation not permitted, rename')
    })

    // When
    await downloadBinary(functionRunner)

    // Then
    expect(fetch).toHaveBeenCalledOnce()
    expect(readFileSync(functionRunner.path)).toEqual(program('function-runner from another process'))
    await expect(temporaryDownloads(functionRunner)).resolves.toEqual([])
  })

  test('fails when the rename fails and no function-runner is in place', async () => {
    // Given
    await removeDownloadedBinary(functionRunner)
    vi.mocked(fetch).mockImplementation(async () => new Response(gzipSync(program('function-runner binary'))))
    vi.mocked(renameFile).mockRejectedValue(new Error('EACCES: permission denied, rename'))

    // When
    const download = downloadBinary(functionRunner)

    // Then
    await expect(download).rejects.toThrow('EACCES: permission denied, rename')
    await expect(fileExists(functionRunner.path)).resolves.toBeFalsy()
    await expect(temporaryDownloads(functionRunner)).resolves.toEqual([])
  })
})

describe('wasm-opt', () => {
  const wasmOpt = wasmOptBinary()

  afterEach(() => vi.unstubAllEnvs())

  test('properties are set correctly', () => {
    expect(wasmOpt.version).match(/\d.\d.\d$/)
    expect(wasmOpt.name).toBe(`wasm-opt-${wasmOpt.version}.cjs`)
    expect(basename(wasmOpt.path)).toBe(wasmOpt.name)
  })

  test('is kept in the binary cache, so it survives CLI upgrades', () => {
    expect(dirname(wasmOpt.path)).toBe(cacheVendorBinariesDirectory())
  })

  test('downloadUrl returns the binaryen tarball from the configured npm registry, without credentials', () => {
    // Given
    vi.stubEnv('npm_config_registry', 'https://user:password@registry.example.com/npm?token=secret')

    // When
    const url = wasmOpt.downloadUrl('', '')

    // Then
    expect(url).toBe(`https://registry.example.com/npm/binaryen/-/binaryen-${wasmOpt.version}.tgz`)
  })

  test('fallbackDownloadUrl returns the binaryen tarball from the public npm registry', () => {
    // When
    const url = wasmOpt.fallbackDownloadUrl?.()

    // Then
    expect(url).toBe(`https://registry.npmjs.org/binaryen/-/binaryen-${wasmOpt.version}.tgz`)
  })

  test('tries the public npm registry and keeps nothing when the tarball does not match its integrity', async () => {
    // Given
    vi.stubEnv('npm_config_registry', 'https://registry.example.com/npm/')
    await removeDownloadedBinary(wasmOpt)
    vi.mocked(fetch).mockImplementation(async () => new Response(gzipSync('not the binaryen package')))

    // When
    const download = downloadBinary(wasmOpt)

    // Then
    await expect(download).rejects.toThrow("The downloaded package doesn't match its expected integrity")
    const requestedUrls = vi.mocked(fetch).mock.calls.map(([url]) => url)
    expect(new Set(requestedUrls)).toEqual(
      new Set([
        `https://registry.example.com/npm/binaryen/-/binaryen-${wasmOpt.version}.tgz`,
        `https://registry.npmjs.org/binaryen/-/binaryen-${wasmOpt.version}.tgz`,
      ]),
    )
    await expect(fileExists(wasmOpt.path)).resolves.toBeFalsy()
    await expect(temporaryDownloads(wasmOpt)).resolves.toEqual([])
  })

  test('shows only the origin of the npm registry in debug output, because its path can hold a token', async () => {
    // Given
    vi.stubEnv('npm_config_registry', 'https://registry.example.com/secret-token/npm/')
    await removeFile(wasmOpt.path)
    vi.mocked(fetch).mockImplementation(async () => new Response('', {status: 503}))
    const output = mockAndCaptureOutput()
    output.clear()

    // When
    const download = downloadBinary(wasmOpt)

    // Then
    await expect(download).rejects.toThrow()
    expect(output.debug()).toContain(
      `Downloading ${wasmOpt.name} ${wasmOpt.version} from https://registry.example.com to ${wasmOpt.path}`,
    )
    expect(output.debug()).toContain(
      `Downloading ${wasmOpt.name} from https://registry.example.com failed, so trying https://registry.npmjs.org`,
    )
    expect(output.debug()).not.toContain('secret-token')
    expect(fetch).toHaveBeenCalledWith(
      `https://registry.example.com/secret-token/npm/binaryen/-/binaryen-${wasmOpt.version}.tgz`,
      expect.anything(),
      'slow-request',
      {hideUrlPathInDebugOutput: true},
    )
  })
})

describe('downloadBinary with a fallback URL', () => {
  const fallbackUrl = 'https://fallback.example.com/tool'

  function binaryWithFallbackIn(directory: string): Parameters<typeof downloadBinary>[0] {
    return {
      name: 'tool',
      version: '1.0.0',
      kind: 'script',
      path: joinPath(directory, 'bin', 'tool'),
      downloadUrl: () => 'https://registry.example.com/tool',
      fallbackDownloadUrl: () => fallbackUrl,
      processResponse: async (responseStream, outputStream) => {
        await pipeline(responseStream, outputStream)
      },
    }
  }

  afterEach(() => vi.useRealTimers())

  test('installs the binary from the fallback URL when the download URL fails', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const bin = binaryWithFallbackIn(tmpDir)
      vi.mocked(fetch).mockImplementation(async (url) =>
        url === fallbackUrl ? new Response('binary from the fallback URL') : new Response('', {status: 503}),
      )

      // When
      await downloadBinary(bin)

      // Then
      await expect(readFile(bin.path)).resolves.toBe('binary from the fallback URL')
      await expect(temporaryDownloads(bin)).resolves.toEqual([])
      removeFallbackDirectoryOf(bin)
    })
  })

  test('installs the binary from the fallback URL when the download URL sends no data for 30 seconds', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      vi.useFakeTimers()
      const bin = binaryWithFallbackIn(tmpDir)
      vi.mocked(fetch).mockImplementation(async (url, init) => {
        if (url === fallbackUrl) return new Response('binary from the fallback URL')
        // A server that sends headers and then nothing. As with node-fetch, aborting the request fails the body.
        const body = new PassThrough()
        init?.signal?.addEventListener('abort', () => body.destroy(new Error('The operation was aborted.')))
        return new Response(body)
      })

      // When
      const download = downloadBinary(bin)

      // Then
      await vi.waitFor(async () => {
        await vi.advanceTimersByTimeAsync(30 * 1000)
        expect(fetch).toHaveBeenLastCalledWith(fallbackUrl, expect.anything(), 'slow-request', {
          hideUrlPathInDebugOutput: true,
        })
      })
      await download
      await expect(readFile(bin.path)).resolves.toBe('binary from the fallback URL')
      await expect(temporaryDownloads(bin)).resolves.toEqual([])
      removeFallbackDirectoryOf(bin)
    })
  })

  test('keeps downloading from the download URL while data arrives at least every 30 seconds', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      vi.useFakeTimers()
      const bin = binaryWithFallbackIn(tmpDir)
      const body = new PassThrough()
      vi.mocked(fetch).mockImplementation(async (_url, init) => {
        init?.signal?.addEventListener('abort', () => body.destroy(new Error('The operation was aborted.')))
        return new Response(body)
      })

      // When
      const download = downloadBinary(bin)
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce())
      body.write('slow ')
      await vi.waitFor(() => expect(body.readableLength).toBe(0))
      await vi.advanceTimersByTimeAsync(20 * 1000)
      body.write('binary')
      await vi.waitFor(() => expect(body.readableLength).toBe(0))
      await vi.advanceTimersByTimeAsync(20 * 1000)
      body.end()
      await download

      // Then
      expect(fetch).toHaveBeenCalledOnce()
      await expect(readFile(bin.path)).resolves.toBe('slow binary')
      removeFallbackDirectoryOf(bin)
    })
  })
})

describe('trampoline', () => {
  const v1Trampoline = trampolineBinary(V1_TRAMPOLINE_VERSION)
  const v2Trampoline = trampolineBinary(V2_TRAMPOLINE_VERSION)

  test('v1 properties are set correctly', () => {
    expect(v1Trampoline.name).toBe('shopify-function-trampoline')
    expect(v1Trampoline.version).match(/1.\d.\d$/)
    expect(basename(v1Trampoline.path)).toBe(nativeBinaryFileName('shopify-function-trampoline', V1_TRAMPOLINE_VERSION))
  })

  test('v2 properties are set correctly', () => {
    expect(v2Trampoline.name).toBe('shopify-function-trampoline')
    expect(v2Trampoline.version).match(/2.\d.\d$/)
    expect(basename(v2Trampoline.path)).toBe(nativeBinaryFileName('shopify-function-trampoline', V2_TRAMPOLINE_VERSION))
  })

  test('downloadUrl returns the correct URL', () => {
    // When
    const url = v2Trampoline.downloadUrl('darwin', 'x64')

    // Then
    const expectedUrlRegex = new RegExp(
      `https://github.com/Shopify/shopify-function-wasm-api/releases/download/shopify_function_trampoline/v${v2Trampoline.version}/shopify-function-trampoline-x86_64-macos-v${v2Trampoline.version}.gz`,
    )
    expect(url).toMatch(expectedUrlRegex)
  })

  test('downloads trampoline', async () => {
    // Given
    await removeDownloadedBinary(v2Trampoline)
    await expect(fileExists(v2Trampoline.path)).resolves.toBeFalsy()
    vi.mocked(fetch).mockResolvedValue(new Response(gzipSync(program('trampoline'))))

    // When
    await downloadBinary(v2Trampoline)

    // Then
    expect(fetch).toHaveBeenCalledOnce()
    await expect(fileExists(v2Trampoline.path)).resolves.toBeTruthy()
  })
})
