import install, {
  CURRENT_CLOUDFLARE_VERSION,
  cloudflaredBinaryPath,
  cloudflaredPathToRun,
  moveIntoPlace,
  versionIsGreaterThan,
} from './install-cloudflared.js'
import {packageBinDirectory} from './package-bin-directory.js'
import * as http from '@shopify/cli-kit/node/http'
import * as system from '@shopify/cli-kit/node/system'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import {prepareDownloadedBinariesDirectory, temporaryDownloadPath} from '@shopify/cli-kit/node/downloaded-binaries'
import {inTemporaryDirectory, readdir, renameFile, writeFile, fileExists} from '@shopify/cli-kit/node/fs'
import {basename, dirname, isAbsolutePath, isSubpath, joinPath} from '@shopify/cli-kit/node/path'
import {afterEach, describe, expect, test, vi} from 'vitest'
import {Response} from 'node-fetch'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'fs'
import {tmpdir} from 'os'
import {PassThrough} from 'stream'
// eslint-disable-next-line no-restricted-imports
import * as childProcess from 'child_process'

vi.mock('@shopify/cli-kit/node/http')

// cli-kit's checks of the binary cache folder run the real `ls` on macOS.
vi.mock('child_process', async (importOriginal) => {
  const original = await importOriginal<typeof import('child_process')>()
  return {...original, execSync: vi.fn(), execFileSync: vi.fn()}
})

vi.mock('@shopify/cli-kit/node/fs', async (importOriginal) => {
  const original = await importOriginal<typeof import('@shopify/cli-kit/node/fs')>()
  return {...original, renameFile: vi.fn(original.renameFile)}
})

vi.mock('@shopify/cli-kit/node/system', async (importOriginal) => {
  const original = await importOriginal<typeof import('@shopify/cli-kit/node/system')>()
  return {...original, exec: vi.fn()}
})

// When the binary cache can't be used, cloudflared goes in the package's own bin folder, which for the tests is a folder
// in their own temporary folder, never one of the repository's.
vi.mock('./package-bin-directory.js', async () => {
  const {mkdirSync} = await import('fs')
  const {tmpdir} = await import('os')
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

/**
 * A fake program for a platform: the start of a real one, followed by some text.
 *
 * @param platform - The platform that runs the program.
 * @param text - The text after the start.
 * @returns The program.
 */
function programFor(platform: string, text = 'cloudflared content'): Buffer {
  const start: {[platform: string]: number[]} = {
    darwin: [0xcf, 0xfa, 0xed, 0xfe],
    win32: [0x4d, 0x5a],
  }
  return Buffer.concat([Buffer.from(start[platform] ?? [0x7f, 0x45, 0x4c, 0x46]), Buffer.from(text)])
}

/**
 * Creates a folder in /tmp that everyone can write to, and removes it afterwards.
 *
 * @param callback - Receives the real path of the folder.
 * @returns What `callback` returns.
 */
async function inSharedDirectory<T>(callback: (directory: string) => Promise<T>): Promise<T> {
  const directory = realpathSync(mkdtempSync('/tmp/cloudflared-shared-'))
  try {
    chmodSync(directory, 0o777)
    return await callback(directory)
  } finally {
    rmSync(directory, {recursive: true, force: true})
  }
}

// The system's temporary folder, before the tests point it elsewhere.
const systemTemporaryFolders = [tmpdir(), realpathSync.native(tmpdir())]

/**
 * Whether a path is in the system's temporary folder, where the tests may write to a path that the code under test
 * chose.
 *
 * @param path - The path.
 * @returns True when the path is in the system's temporary folder.
 */
function isInTemporaryFolder(path: string): boolean {
  return isAbsolutePath(path) && systemTemporaryFolders.some((folder) => isSubpath(folder, path, {native: true}))
}

/**
 * Points the system's temporary folder at a new folder, so that the CLI's own folder for downloaded binaries in it
 * belongs to the caller, and removes the folder afterwards.
 *
 * @param callback - Receives the real path of the folder.
 * @returns What `callback` returns.
 */
async function inTemporaryFolderOfTest<T>(callback: (temporaryFolder: string) => Promise<T>): Promise<T> {
  const temporaryFolder = realpathSync.native(mkdtempSync(joinPath(tmpdir(), 'cloudflared-temporary-')))
  vi.stubEnv('TMPDIR', temporaryFolder)
  vi.stubEnv('TEMP', temporaryFolder)
  vi.stubEnv('TMP', temporaryFolder)
  try {
    return await callback(temporaryFolder)
  } finally {
    vi.unstubAllEnvs()
    rmSync(temporaryFolder, {recursive: true, force: true})
  }
}

// Where other users can write to the system's temporary folder, as to /tmp on Linux, the CLI keeps no binaries in a
// folder inside it.
const temporaryFoldersKeepBinaries = await inTemporaryFolderOfTest(async (temporaryFolder) => {
  const directory = joinPath(temporaryFolder, 'binaries')
  const packageDirectory = joinPath(temporaryFolder, 'package-bin')
  mkdirSync(packageDirectory)
  return (await prepareDownloadedBinariesDirectory(directory, {packageDirectory})) === directory
})

describe('install-cloudflare', () => {
  afterEach(() => vi.unstubAllEnvs())

  const mockFetch = (content: Buffer | string = programFor('linux')) => {
    vi.mocked(http.fetch).mockImplementation(async () => new Response(content, {status: 200, statusText: 'OK'}))
  }

  const mockTarExtraction = () => {
    vi.mocked(system.exec).mockImplementation(async (_command, _args, options) => {
      const cwd = options?.cwd as string
      // The download folder must be in the system's temporary folder, so that writing to it can't touch anything else.
      if (!isInTemporaryFolder(cwd)) throw new Error(`Unexpected download folder ${cwd}`)
      writeFileSync(joinPath(cwd, 'cloudflared'), programFor('darwin', 'extracted binary'))
    })
  }

  test('install is ignored if SHOPIFY_CLI_IGNORE_CLOUDFLARED is present', async () => {
    await inTemporaryDirectory(async (_tmpDir) => {
      // Given
      const env = {SHOPIFY_CLI_IGNORE_CLOUDFLARED: 'true'}
      mockFetch()

      // When
      await install(env)

      // Then
      expect(http.fetch).not.toHaveBeenCalled()
    })
  })

  test('downloads the correct binary for macOS x64', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      mockTarExtraction()

      // When
      await install(env, 'darwin', 'x64')

      // Then
      expect(http.fetch).toHaveBeenCalledWith(
        'https://github.com/cloudflare/cloudflared/releases/download/2026.10.3/cloudflared-darwin-amd64.tgz',
        expect.anything(),
        'slow-request',
      )
      await expect(fileExists(binPath)).resolves.toBe(true)
      expect(readFileSync(binPath)).toEqual(programFor('darwin', 'extracted binary'))
      expect(system.exec).toHaveBeenCalledWith('tar', ['-xzf', 'cloudflared-darwin-amd64.tgz'], {
        cwd: expect.stringContaining(tmpDir),
      })
      expect(childProcess.execSync).not.toHaveBeenCalled()
      await expect(readdir(tmpDir)).resolves.toEqual(['cloudflared'])
    })
  })

  test('installs at a custom macOS install path with a space', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'my cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      mockTarExtraction()

      // When
      await install(env, 'darwin', 'arm64')

      // Then
      expect(system.exec).toHaveBeenCalledWith('tar', ['-xzf', 'cloudflared-darwin-arm64.tgz'], expect.anything())
      expect(childProcess.execSync).not.toHaveBeenCalled()
      expect(readFileSync(binPath)).toEqual(programFor('darwin', 'extracted binary'))
    })
  })

  test('downloads the correct binary for macOS arm64', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      mockTarExtraction()

      // When
      await install(env, 'darwin', 'arm64')

      // Then
      expect(http.fetch).toHaveBeenCalledWith(
        'https://github.com/cloudflare/cloudflared/releases/download/2026.10.3/cloudflared-darwin-arm64.tgz',
        expect.anything(),
        'slow-request',
      )
      await expect(fileExists(binPath)).resolves.toBe(true)
    })
  })

  test('downloads the correct binary for linux', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()

      // When
      await install(env, 'linux', 'x64')

      // Then
      expect(http.fetch).toHaveBeenCalledWith(
        'https://github.com/cloudflare/cloudflared/releases/download/2026.10.3/cloudflared-linux-amd64',
        expect.anything(),
        'slow-request',
      )
      await expect(fileExists(binPath)).resolves.toBe(true)
      expect(readFileSync(binPath)).toEqual(programFor('linux'))
    })
  })

  test('downloads the correct binary for windows', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared.exe')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch(programFor('win32'))

      // When
      await install(env, 'win32', 'x64')

      // Then
      expect(http.fetch).toHaveBeenCalledWith(
        'https://github.com/cloudflare/cloudflared/releases/download/2026.10.3/cloudflared-windows-amd64.exe',
        expect.anything(),
        'slow-request',
      )
      await expect(fileExists(binPath)).resolves.toBe(true)
    })
  })

  test('keeps a cloudflared at SHOPIFY_CLI_CLOUDFLARED_PATH that runs as the current version, such as a wrapper script', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const wrapper = `#!/bin/sh\necho "cloudflared version ${CURRENT_CLOUDFLARE_VERSION} (built 2026-10-01-0000 UTC)"\n`
      await writeFile(binPath, wrapper)
      vi.mocked(childProcess.execFileSync).mockReturnValue(
        `cloudflared version ${CURRENT_CLOUDFLARE_VERSION} (built 2026-10-01-0000 UTC)`,
      )
      mockFetch()

      // When
      const installed = await install({SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}, 'linux', 'x64')

      // Then
      expect(http.fetch).not.toHaveBeenCalled()
      expect(installed).toBe(binPath)
      expect(readFileSync(binPath, 'utf8')).toBe(wrapper)
    })
  })

  test('names the binary in the binary cache with its version and target', () => {
    const binPath = cloudflaredBinaryPath({}, 'linux', 'x64')

    expect(dirname(binPath)).toBe(cacheVendorBinariesDirectory())
    expect(basename(binPath)).toBe(`cloudflared-${CURRENT_CLOUDFLARE_VERSION}-linux-x64`)
  })

  test.skipIf(!temporaryFoldersKeepBinaries)(
    'installs in the binary cache when only the user can change it, so it survives CLI upgrades',
    async () => {
      await inTemporaryFolderOfTest(async (tmpDir) => {
        // Given
        vi.stubEnv('XDG_CACHE_HOME', tmpDir)
        mockFetch()

        // When
        const installed = await install({}, 'linux', 'x64')

        // Then
        const binPath = cloudflaredBinaryPath({}, 'linux', 'x64')
        expect(installed).toBe(joinPath(realpathSync.native(dirname(binPath)), basename(binPath)))
        expect(readFileSync(binPath)).toEqual(programFor('linux'))
        await expect(readdir(dirname(binPath))).resolves.toEqual([basename(binPath)])
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    'creates the missing folders of the binary cache so that only the user can open them',
    async () => {
      await inTemporaryFolderOfTest(async (tmpDir) => {
        // Given
        const cacheHome = joinPath(tmpDir, 'cache')
        vi.stubEnv('XDG_CACHE_HOME', cacheHome)
        mockFetch()

        // When
        await install({}, 'linux', 'x64')

        // Then
        const folders = [cacheVendorBinariesDirectory()]
        while (folders[0] !== cacheHome && folders.length < 10) folders.unshift(dirname(folders[0]!))
        expect(folders[0]).toBe(cacheHome)
        for (const folder of folders) {
          expect((statSync(folder).mode & 0o777).toString(8)).toBe('700')
        }
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "installs in the package's own bin folder when other users could change the binary cache",
    async () => {
      await inTemporaryFolderOfTest(async () => {
        await inSharedDirectory(async (shared) => {
          // Given
          vi.stubEnv('XDG_CACHE_HOME', shared)
          mockFetch()

          // When
          const installed = (await install({}, 'linux', 'x64')) ?? ''

          // Then
          expect(readdirSync(cacheVendorBinariesDirectory())).toEqual([])
          expect(dirname(installed)).toBe(realpathSync.native(packageBin()))
          expect(readFileSync(installed)).toEqual(programFor('linux'))
        })
      })
    },
  )

  test('fails, keeping nothing, when the server sends a web page instead of cloudflared', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      mockFetch('<!DOCTYPE html><html><body>Sign in to continue</body></html>')

      // When
      const result = install({SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}, 'linux', 'x64')

      // Then
      await expect(result).rejects.toThrow()
      await expect(readdir(tmpDir)).resolves.toEqual([])
    })
  })

  test("installs the CLI's own cloudflared again, without running it, when its file is empty", async () => {
    await inTemporaryFolderOfTest(async (tmpDir) => {
      // Given
      vi.stubEnv('XDG_CACHE_HOME', tmpDir)
      mockFetch()
      const installed = (await install({}, 'linux', 'x64')) ?? ''
      expect(isInTemporaryFolder(installed)).toBe(true)
      await writeFile(installed, '')

      // When
      await install({}, 'linux', 'x64')

      // Then
      expect(childProcess.execFileSync).not.toHaveBeenCalled()
      expect(readFileSync(installed)).toEqual(programFor('linux'))
    })
  })

  test.skipIf(process.platform === 'win32').each([
    ['its group', 0o775],
    ['others', 0o757],
  ])(
    "installs the CLI's own cloudflared in the package's own bin folder again, without running it, when %s can change it",
    async (_who, mode) => {
      await inTemporaryFolderOfTest(async () => {
        await inSharedDirectory(async (shared) => {
          // Given
          vi.stubEnv('XDG_CACHE_HOME', shared)
          const installed = await cloudflaredPathToRun({}, 'linux', 'x64')
          expect(isInTemporaryFolder(installed)).toBe(true)
          writeFileSync(installed, programFor('linux', 'cloudflared installed earlier'))
          chmodSync(installed, mode)
          const earlierInode = statSync(installed).ino
          vi.mocked(childProcess.execFileSync).mockReturnValue(
            `cloudflared version ${CURRENT_CLOUDFLARE_VERSION} (built 2026-10-01-0000 UTC)`,
          )
          mockFetch()

          // When
          const got = await install({}, 'linux', 'x64')

          // Then
          expect(got).toBe(installed)
          expect(dirname(installed)).toBe(realpathSync.native(packageBin()))
          expect(childProcess.execFileSync).not.toHaveBeenCalled()
          expect(readFileSync(installed)).toEqual(programFor('linux'))
          expect((statSync(installed).mode & 0o777).toString(8)).toBe('755')
          expect(statSync(installed).ino).not.toBe(earlierInode)
        })
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "uses the CLI's own cloudflared in the package's own bin folder again when only the user can change it",
    async () => {
      await inTemporaryFolderOfTest(async () => {
        await inSharedDirectory(async (shared) => {
          // Given
          vi.stubEnv('XDG_CACHE_HOME', shared)
          const installed = await cloudflaredPathToRun({}, 'linux', 'x64')
          expect(isInTemporaryFolder(installed)).toBe(true)
          writeFileSync(installed, programFor('linux', 'cloudflared installed earlier'))
          chmodSync(installed, 0o755)
          vi.mocked(childProcess.execFileSync).mockReturnValue(
            `cloudflared version ${CURRENT_CLOUDFLARE_VERSION} (built 2026-10-01-0000 UTC)`,
          )
          mockFetch()

          // When
          const got = await install({}, 'linux', 'x64')

          // Then
          expect(got).toBe(installed)
          expect(http.fetch).not.toHaveBeenCalled()
          expect(readFileSync(installed)).toEqual(programFor('linux', 'cloudflared installed earlier'))
        })
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "downloads the CLI's own cloudflared so that only the user can open the download until it's in place",
    async () => {
      await inTemporaryFolderOfTest(async () => {
        await inSharedDirectory(async (shared) => {
          // Given
          vi.stubEnv('XDG_CACHE_HOME', shared)
          const installed = await cloudflaredPathToRun({}, 'linux', 'x64')
          const responseBody = new PassThrough()
          responseBody.write(programFor('linux', 'cloudflared '))
          vi.mocked(http.fetch).mockImplementation(
            async () => new Response(responseBody, {status: 200, statusText: 'OK'}),
          )

          // When
          const installation = install({}, 'linux', 'x64')
          const whileDownloading = await vi.waitFor(() => {
            const [folder] = readdirSync(dirname(installed)).filter((entry) => entry.endsWith('.download'))
            expect(folder).toBeDefined()
            const downloadFolder = joinPath(dirname(installed), folder!)
            const download = joinPath(downloadFolder, 'cloudflared-linux-amd64')
            return {folderMode: statSync(downloadFolder).mode, downloadMode: statSync(download).mode}
          })
          responseBody.end('content')
          await installation

          // Then
          expect(whileDownloading.folderMode & 0o077).toBe(0)
          expect(whileDownloading.downloadMode & 0o077).toBe(0)
          expect(readFileSync(installed)).toEqual(programFor('linux', 'cloudflared content'))
        })
      })
    },
  )

  test("removes what interrupted downloads left next to the CLI's own cloudflared, but not a download that still runs", async () => {
    await inTemporaryFolderOfTest(async (tmpDir) => {
      // Given
      vi.stubEnv('XDG_CACHE_HOME', tmpDir)
      mockFetch()
      const binPath = cloudflaredBinaryPath({}, 'linux', 'x64')
      const folder = await prepareDownloadedBinariesDirectory(dirname(binPath), {
        packageDirectory: packageBinDirectory(),
      })
      expect(isInTemporaryFolder(folder)).toBe(true)
      const interrupted = temporaryDownloadPath(joinPath(folder, basename(binPath)))
      const running = temporaryDownloadPath(joinPath(folder, basename(binPath)))
      mkdirSync(interrupted)
      writeFileSync(joinPath(interrupted, 'cloudflared-linux-amd64'), 'partial binary')
      mkdirSync(running)
      const dayAndHourAgo = new Date(Date.now() - 25 * 60 * 60 * 1000)
      utimesSync(interrupted, dayAndHourAgo, dayAndHourAgo)

      // When
      await install({}, 'linux', 'x64')

      // Then
      expect(existsSync(interrupted)).toBe(false)
      expect(existsSync(running)).toBe(true)
    })
  })

  test('leaves what interrupted downloads left next to a cloudflared that the user names', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const interrupted = temporaryDownloadPath(binPath)
      mkdirSync(interrupted)
      const dayAndHourAgo = new Date(Date.now() - 25 * 60 * 60 * 1000)
      utimesSync(interrupted, dayAndHourAgo, dayAndHourAgo)
      mockFetch()

      // When
      await install({SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}, 'linux', 'x64')

      // Then
      expect(existsSync(interrupted)).toBe(true)
    })
  })

  test.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'installs cloudflared when the download folder cannot be removed afterwards',
    async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        // Given
        const binPath = joinPath(tmpDir, 'cloudflared')
        mockFetch()
        let locked = ''
        vi.mocked(system.exec).mockImplementation(async (_command, _args, options) => {
          const cwd = options?.cwd as string
          // The folder stays inside the test's temporary folder, so that changing it can't touch anything else.
          if (!isSubpath(tmpDir, cwd, {native: true})) throw new Error(`Unexpected download folder ${cwd}`)
          writeFileSync(joinPath(cwd, 'cloudflared'), programFor('darwin', 'extracted binary'))
          const folder = joinPath(cwd, 'locked')
          mkdirSync(folder)
          writeFileSync(joinPath(folder, 'file'), '')
          chmodSync(folder, 0o500)
          locked = folder
        })

        try {
          // When
          await install({SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}, 'darwin', 'arm64')

          // Then
          expect(readFileSync(binPath)).toEqual(programFor('darwin', 'extracted binary'))
        } finally {
          if (locked) chmodSync(locked, 0o700)
        }
      })
    },
  )

  test('keeps the .exe extension of the binary in the binary cache on Windows', () => {
    expect(basename(cloudflaredBinaryPath({}, 'win32', 'x64'))).toBe(
      `cloudflared-${CURRENT_CLOUDFLARE_VERSION}-win32-x64.exe`,
    )
  })

  test('keeps a separate binary for each architecture that shares the binary cache', () => {
    expect(cloudflaredBinaryPath({}, 'linux', 'x64')).not.toBe(cloudflaredBinaryPath({}, 'linux', 'arm64'))
  })

  test('uses the binary that another process installed when the rename fails', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared.exe')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch(programFor('win32'))
      vi.mocked(renameFile).mockImplementationOnce(async () => {
        await writeFile(binPath, programFor('win32', 'cloudflared from another process'))
        throw new Error('EPERM: operation not permitted, rename')
      })
      vi.mocked(childProcess.execFileSync).mockReturnValue(
        `cloudflared version ${CURRENT_CLOUDFLARE_VERSION} (built 2026-10-01-0000 UTC)`,
      )

      // When
      await install(env, 'win32', 'x64')

      // Then
      expect(readFileSync(binPath)).toEqual(programFor('win32', 'cloudflared from another process'))
      await expect(readdir(tmpDir)).resolves.toEqual(['cloudflared.exe'])
    })
  })

  test('fails when the rename fails and the binary that is still there is older than the one it needs', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared.exe')
      const oldBinary = programFor('win32', 'old cloudflared that another process is running')
      await writeFile(binPath, oldBinary)
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch(programFor('win32'))
      vi.mocked(childProcess.execFileSync).mockReturnValue(`cloudflared version 2000.0.0 (built 2023-03-13-1444 UTC)`)
      vi.mocked(renameFile).mockRejectedValue(
        Object.assign(new Error('EPERM: operation not permitted, rename'), {code: 'EPERM'}),
      )

      // When
      const result = install(env, 'win32', 'x64')

      // Then
      await expect(result).rejects.toThrow('EPERM: operation not permitted, rename')
      expect(readFileSync(binPath)).toEqual(oldBinary)
    })
  })

  test('fails when the rename fails and no binary is installed', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      vi.mocked(renameFile).mockRejectedValueOnce(new Error('EACCES: permission denied, rename'))

      // When
      const result = install(env, 'linux', 'x64')

      // Then
      await expect(result).rejects.toThrow('EACCES: permission denied, rename')
      await expect(readdir(tmpDir)).resolves.toEqual([])
    })
  })

  test('skips install if bin exists and current version is up to date', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      await writeFile(binPath, programFor('linux', 'existing binary'))
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      vi.mocked(childProcess.execFileSync).mockReturnValue(
        `cloudflared version ${CURRENT_CLOUDFLARE_VERSION} (built 2023-03-13-1444 UTC)`,
      )
      mockFetch()

      // When
      await install(env, 'linux', 'x64')

      // Then
      expect(http.fetch).not.toHaveBeenCalled()
    })
  })

  test('updates install if bin exists but current version is not up to date', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      await writeFile(binPath, programFor('linux', 'old binary'))
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      vi.mocked(childProcess.execFileSync).mockReturnValue(`cloudflared version 2000.0.0 (built 2023-03-13-1444 UTC)`)
      mockFetch()

      // When
      await install(env, 'linux', 'x64')

      // Then
      expect(http.fetch).toHaveBeenCalled()
      expect(readFileSync(binPath)).toEqual(programFor('linux'))
    })
  })

  test('installs a version whose quick tunnels support --post-quantum', () => {
    // cloudflared added --post-quantum to quick tunnels in 2022.10.1, and the tunnel passes it by default
    expect(versionIsGreaterThan(CURRENT_CLOUDFLARE_VERSION, '2022.10.0')).toBe(true)
  })

  test('throws an error if the platform is unsupported', async () => {
    await inTemporaryDirectory(async (_tmpDir) => {
      // Given
      const env = {}

      // When
      const res = install(env, 'freebsd', 'x64')

      // Then
      await expect(res).rejects.toThrow('Unsupported system platform: freebsd')
    })
  })

  test('throws an error if the architecture is unsupported', async () => {
    await inTemporaryDirectory(async (_tmpDir) => {
      // Given
      const env = {}

      // When
      const res = install(env, 'darwin', 'mips')

      // Then
      await expect(res).rejects.toThrow('Unsupported system arch: mips')
    })
  })
})

describe('moveIntoPlace', () => {
  const busy = () => Object.assign(new Error('EBUSY: resource busy or locked, rename'), {code: 'EBUSY'})

  test('retries a rename that Windows refuses for a moment', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binary = joinPath(tmpDir, 'downloaded')
      const binTarget = joinPath(tmpDir, 'cloudflared.exe')
      await writeFile(binary, programFor('win32'))
      let attempts = 0
      const rename = async (from: string, to: string) => {
        attempts += 1
        if (attempts <= 2) throw busy()
        await renameFile(from, to)
      }

      // When
      await moveIntoPlace(binary, binTarget, 'win32', {rename})

      // Then
      expect(attempts).toBe(3)
      expect(readFileSync(binTarget)).toEqual(programFor('win32'))
    })
  })

  test('stops retrying a rename that Windows keeps refusing', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binary = joinPath(tmpDir, 'downloaded')
      await writeFile(binary, programFor('win32'))
      let attempts = 0
      const rename = async () => {
        attempts += 1
        throw busy()
      }

      // When
      const result = moveIntoPlace(binary, joinPath(tmpDir, 'cloudflared.exe'), 'win32', {rename})

      // Then
      await expect(result).rejects.toThrow('EBUSY')
      expect(attempts).toBe(5)
    })
  })

  test('does not retry a rename on other systems', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binary = joinPath(tmpDir, 'downloaded')
      await writeFile(binary, programFor('linux'))
      let attempts = 0
      const rename = async () => {
        attempts += 1
        throw busy()
      }

      // When
      const result = moveIntoPlace(binary, joinPath(tmpDir, 'cloudflared'), 'linux', {rename})

      // Then
      await expect(result).rejects.toThrow('EBUSY')
      expect(attempts).toBe(1)
    })
  })
})

describe('version-compare', () => {
  test('versionIsGreaterThan correctly compares versions', () => {
    expect(versionIsGreaterThan('1.0.0', '0.9.0')).toBe(true)
    expect(versionIsGreaterThan('0.9.0', '1.0.0')).toBe(false)
    expect(versionIsGreaterThan('1.0.0', '1.0.0')).toBe(false)
    expect(versionIsGreaterThan('1.0.0', '1.0.1')).toBe(false)
    expect(versionIsGreaterThan('1.0.1', '1.0.0')).toBe(true)
    expect(versionIsGreaterThan('2', '1.9.9')).toBe(true)
    expect(versionIsGreaterThan('2.9', '1.9.9')).toBe(true)
    expect(versionIsGreaterThan('2.9.9', '1.9.9')).toBe(true)
    expect(versionIsGreaterThan('2.0.0', '3')).toBe(false)
    expect(versionIsGreaterThan('2.0.0', '3.0')).toBe(false)
    expect(versionIsGreaterThan('5', '4')).toBe(true)
    expect(versionIsGreaterThan('4', '5')).toBe(false)
  })
})
