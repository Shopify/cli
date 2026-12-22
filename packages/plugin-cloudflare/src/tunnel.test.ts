import {hookStart} from './tunnel.js'
import install, {cloudflaredBinaryPath, cloudflaredPathToRun} from './install-cloudflared.js'
import {packageBinDirectory} from './package-bin-directory.js'
import {describe, vi, expect, test, beforeEach} from 'vitest'
import {exec} from '@shopify/cli-kit/node/system'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import {prepareDownloadedBinariesDirectory} from '@shopify/cli-kit/node/downloaded-binaries'
import {inTemporaryDirectory} from '@shopify/cli-kit/node/fs'
import {basename, dirname, isSubpath, joinPath} from '@shopify/cli-kit/node/path'
import {outputDebug} from '@shopify/cli-kit/node/output'

import {Writable} from 'stream'
import {chmodSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'

const port = 1234
vi.mock('@shopify/cli-kit/node/system')
vi.mock('@shopify/cli-kit/node/output')
vi.mock('./install-cloudflared.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('./install-cloudflared.js')>()
  return {...original, default: vi.fn()}
})
// When the binary cache can't be used, cloudflared runs from the package's own bin folder, which for the tests is a
// folder in their own temporary folder, never one of the repository's.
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

/**
 * Points the binary cache and the system's temporary folder at a new folder, which holds the folders for downloaded
 * binaries that the CLI picks, and returns a function that removes it.
 *
 * @returns A function that removes the folder.
 */
function useOwnFoldersForBinaries(): () => void {
  const folder = realpathSync.native(mkdtempSync(joinPath(tmpdir(), 'tunnel-')))
  vi.stubEnv('XDG_CACHE_HOME', folder)
  vi.stubEnv('TMPDIR', folder)
  vi.stubEnv('TEMP', folder)
  vi.stubEnv('TMP', folder)
  return () => {
    vi.unstubAllEnvs()
    rmSync(folder, {recursive: true, force: true})
  }
}

/**
 * Creates a folder in /tmp that everyone can write to, and removes it afterwards.
 *
 * @param callback - Receives the real path of the folder.
 * @returns What `callback` returns.
 */
async function inSharedDirectory<T>(callback: (directory: string) => Promise<T>): Promise<T> {
  const directory = realpathSync(mkdtempSync('/tmp/tunnel-shared-'))
  try {
    chmodSync(directory, 0o777)
    return await callback(directory)
  } finally {
    rmSync(directory, {recursive: true, force: true})
  }
}

/**
 * Puts a fake cloudflared for the platform that runs the tests at a path, as an earlier installation would leave it: the
 * start of a real program, followed by some text.
 *
 * @param path - The path.
 * @param mode - The mode of the file.
 */
function putCloudflaredAt(path: string, mode: number) {
  const start: {[platform: string]: number[]} = {darwin: [0xcf, 0xfa, 0xed, 0xfe], win32: [0x4d, 0x5a]}
  writeFileSync(
    path,
    Buffer.concat([Buffer.from(start[process.platform] ?? [0x7f, 0x45, 0x4c, 0x46]), Buffer.from('cloudflared')]),
  )
  chmodSync(path, mode)
}

// Where other users can write to the system's temporary folder, as to /tmp on Linux, the CLI keeps no binaries in a
// folder inside it.
const temporaryFoldersKeepBinaries = await (async () => {
  const removeFolder = useOwnFoldersForBinaries()
  try {
    const directory = joinPath(realpathSync.native(tmpdir()), 'binaries')
    return (
      (await prepareDownloadedBinariesDirectory(directory, {packageDirectory: packageBinDirectory()})) === directory
    )
  } finally {
    removeFolder()
  }
})()

describe('hookStart', () => {
  // install() returns where it installed cloudflared, which the tunnel runs through the mocked exec. When it installs
  // nothing, the tunnel prepares the folder that cloudflared runs from, which must not be one of the user's real folders.
  beforeEach(() => {
    vi.mocked(install).mockResolvedValue('/installed/cloudflared')
    return useOwnFoldersForBinaries()
  })

  test('returns a url if cloudflare prints a URL and a connection is established', async () => {
    // Given
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
    })

    // When
    const tunnelClient = await hookStart(port)
    const result = tunnelClient.valueOrAbort().getTunnelStatus()

    // Then
    expect(result).toEqual({url: 'https://example.trycloudflare.com', status: 'connected'})
  })

  test('returns a url if cloudflare prints a URL and a connection is established with a different message', async () => {
    // Given
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Registered tunnel connection`))
    })

    // When
    const tunnelClient = await hookStart(port)
    const result = tunnelClient.valueOrAbort().getTunnelStatus()

    // Then
    expect(result).toEqual({url: 'https://example.trycloudflare.com', status: 'connected'})
  })

  test('starts cloudflared with post-quantum key agreement enforced', async () => {
    // Given
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
    })

    // When
    await hookStart(port)

    // Then
    expect(exec).toHaveBeenLastCalledWith(
      expect.any(String),
      ['tunnel', '--url', `http://localhost:${port}`, '--no-autoupdate', '--post-quantum'],
      expect.anything(),
    )
  })

  test.each(['0', 'false'])(
    'does not enforce post-quantum key agreement when SHOPIFY_CLI_CLOUDFLARED_ENFORCE_POST_QUANTUM is %s',
    async (value) => {
      // Given
      vi.stubEnv('SHOPIFY_CLI_CLOUDFLARED_ENFORCE_POST_QUANTUM', value)
      vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
        const writable = options?.stdout as Writable
        writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
        writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
      })

      try {
        // When
        await hookStart(port)

        // Then
        expect(exec).toHaveBeenLastCalledWith(
          expect.any(String),
          ['tunnel', '--url', `http://localhost:${port}`, '--no-autoupdate'],
          expect.anything(),
        )
      } finally {
        vi.unstubAllEnvs()
      }
    },
  )

  test('keeps enforcing post-quantum key agreement when SHOPIFY_CLI_CLOUDFLARED_ENFORCE_POST_QUANTUM is not a falsy value', async () => {
    // Given
    vi.stubEnv('SHOPIFY_CLI_CLOUDFLARED_ENFORCE_POST_QUANTUM', 'disabled')
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
    })

    try {
      // When
      await hookStart(port)

      // Then
      expect(exec).toHaveBeenLastCalledWith(
        expect.any(String),
        ['tunnel', '--url', `http://localhost:${port}`, '--no-autoupdate', '--post-quantum'],
        expect.anything(),
      )
    } finally {
      vi.unstubAllEnvs()
    }
  })

  test('throws if a connection is established but we didnt find a URL', async () => {
    // Given
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://bad_url.com`))
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
    })

    // When
    const tunnelClient = await hookStart(port)
    const result = tunnelClient.valueOrAbort().getTunnelStatus()

    // Then
    expect(result).toEqual({status: 'error', message: 'Could not start Cloudflare tunnel: URL not found.'})
  })

  test('returns starting status if a URL is detected but there is no connection yet', async () => {
    // Given
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
    })

    // When
    const tunnelClient = await hookStart(port)
    const result = tunnelClient.valueOrAbort().getTunnelStatus()

    // Then
    expect(result).toEqual({status: 'starting'})
  })

  test('if the process crashes, it retries again', async () => {
    // Given
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      await options?.externalErrorHandler?.(new Error('Process crashed'))
    })

    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
    })

    // When
    const tunnelClient = await hookStart(port)
    const result = tunnelClient.valueOrAbort().getTunnelStatus()

    // Then
    expect(exec).toBeCalledTimes(2)
    expect(result).toEqual({url: 'https://example.trycloudflare.com', status: 'connected'})
  })

  test('if the process crashes many times, stops retrying', async () => {
    // Given
    vi.mocked(exec).mockImplementation(async (command, args, options) => {
      await options?.externalErrorHandler?.(new Error('Process crashed'))
    })

    // When
    const tunnelClient = (await hookStart(port)).valueOrAbort()
    const result = tunnelClient.getTunnelStatus()

    // Then
    expect(exec).toBeCalledTimes(5)
    expect(result).toEqual({
      status: 'error',
      message: 'Could not start Cloudflare tunnel: max retries reached.',
      tryMessage: expect.anything(),
    })
  })

  test('cleans errors coming from the log', async () => {
    // Given
    vi.useFakeTimers()
    try {
      vi.mocked(exec).mockImplementation(async (command, args, options) => {
        const writable = options?.stdout as Writable
        writable.write(
          Buffer.from(
            `2023-10-11T13:32:45Z ERR Failed to serve quic connection error="Application error 0x0 (remote)" connIndex=0 event=0 ip=123.123.123.123`,
          ),
        )
      })
      // When
      const tunnelClient = (await hookStart(port)).valueOrAbort()
      await vi.advanceTimersByTimeAsync(250)
      const result = tunnelClient.getTunnelStatus()

      // Then
      expect(result).toEqual({
        status: 'error',
        message:
          'Could not start Cloudflare tunnel: Failed to serve quic connection error="Application error 0x0 (remote)" ',
        tryMessage: expect.anything(),
      })
    } finally {
      vi.useRealTimers()
    }
  })

  test.skipIf(!temporaryFoldersKeepBinaries)(
    'runs the cloudflared binary from the binary cache, so it survives CLI upgrades',
    async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        // Given
        // install() installs nothing when SHOPIFY_CLI_IGNORE_CLOUDFLARED is set.
        vi.mocked(install).mockResolvedValueOnce(undefined)
        vi.stubEnv('XDG_CACHE_HOME', tmpDir)
        const cloudflared = await cloudflaredPathToRun()
        expect(isSubpath(realpathSync.native(tmpDir), cloudflared, {native: true})).toBe(true)
        putCloudflaredAt(cloudflared, 0o755)
        vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
          const writable = options?.stdout as Writable
          writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
          writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
        })

        try {
          // When
          await hookStart(port)

          // Then
          const command = vi.mocked(exec).mock.lastCall?.[0] ?? ''
          expect(dirname(command)).toBe(cacheVendorBinariesDirectory())
        } finally {
          vi.unstubAllEnvs()
        }
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "runs cloudflared from the package's own bin folder when it wasn't installed and other users could change the binary cache",
    async () => {
      await inSharedDirectory(async (shared) => {
        // Given
        // install() installs nothing when SHOPIFY_CLI_IGNORE_CLOUDFLARED is set.
        vi.mocked(install).mockResolvedValueOnce(undefined)
        vi.stubEnv('XDG_CACHE_HOME', shared)
        const cloudflared = await cloudflaredPathToRun()
        expect(dirname(cloudflared)).toBe(realpathSync.native(packageBin()))
        putCloudflaredAt(cloudflared, 0o755)
        vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
          const writable = options?.stdout as Writable
          writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
          writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
        })

        // When
        await hookStart(port)

        // Then
        const command = vi.mocked(exec).mock.lastCall?.[0] ?? ''
        expect(dirname(command)).toBe(realpathSync.native(packageBin()))
        expect(basename(command)).toBe(basename(cloudflaredBinaryPath()))
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "doesn't run cloudflared from the package's own bin folder, when it wasn't installed, if its group can change it",
    async () => {
      await inSharedDirectory(async (shared) => {
        // Given
        // install() installs nothing when SHOPIFY_CLI_IGNORE_CLOUDFLARED is set.
        vi.mocked(install).mockResolvedValueOnce(undefined)
        vi.stubEnv('XDG_CACHE_HOME', shared)
        const cloudflared = await cloudflaredPathToRun()
        expect(dirname(cloudflared)).toBe(realpathSync.native(packageBin()))
        putCloudflaredAt(cloudflared, 0o775)

        // When
        const tunnelClient = (await hookStart(port)).valueOrAbort()

        // Then
        expect(exec).not.toHaveBeenCalled()
        expect(tunnelClient.getTunnelStatus()).toEqual({
          status: 'error',
          message: 'Could not start Cloudflare tunnel: max retries reached.',
          tryMessage: expect.anything(),
        })
      })
    },
  )

  test('runs the cloudflared binary where it was installed', async () => {
    // Given
    vi.mocked(install).mockResolvedValueOnce('/private/folder/cloudflared')
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
    })

    // When
    await hookStart(port)

    // Then
    expect(exec).toHaveBeenLastCalledWith('/private/folder/cloudflared', expect.any(Array), expect.anything())
  })

  test('runs the cloudflared binary at SHOPIFY_CLI_CLOUDFLARED_PATH when it is set', async () => {
    // Given
    // install() installs nothing when SHOPIFY_CLI_IGNORE_CLOUDFLARED is set, and a cloudflared that the user names runs
    // as it is.
    vi.mocked(install).mockResolvedValueOnce(undefined)
    vi.stubEnv('SHOPIFY_CLI_CLOUDFLARED_PATH', '/custom/cloudflared')
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Connection registered`))
    })

    try {
      // When
      await hookStart(port)

      // Then
      expect(exec).toHaveBeenLastCalledWith('/custom/cloudflared', expect.any(Array), expect.anything())
    } finally {
      vi.unstubAllEnvs()
    }
  })

  test('returns error if it fails to install cloudflared', async () => {
    // Given
    vi.mocked(install).mockReturnValueOnce(Promise.reject(new Error('Failed to install cloudflared')))
    // When
    const tunnelClient = await hookStart(port)
    const result = tunnelClient.valueOrAbort().getTunnelStatus()

    // Then
    expect(result).toEqual({status: 'error', message: 'Failed to install cloudflared', tryMessage: expect.anything()})
  })

  test('keeps reading the cloudflared output after the connection is established without logging post-connect chunks', async () => {
    // Given
    const writtenAfterConnecting = vi.fn()
    // Installed, so that only the tunnel's own output is logged.
    vi.mocked(install).mockResolvedValueOnce('/private/folder/cloudflared')
    vi.mocked(outputDebug).mockClear()
    vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
      const writable = options?.stdout as Writable
      writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com\n`))
      writable.write(
        Buffer.from(
          `2023-01-30T15:37:11Z INF Registered tunnel connection\n2023-01-30T15:37:12Z DBG Cookie: inline=secret\n`,
        ),
      )
      writable.write(Buffer.from(`2023-01-30T15:38:00Z DBG Cookie: secret=value\n`), writtenAfterConnecting)
      writable.write(Buffer.from(`2023-01-30T15:39:00Z ERR Request failed\n`), writtenAfterConnecting)
    })

    // When
    await hookStart(port)
    await new Promise((resolve) => setImmediate(resolve))

    // Then
    expect(writtenAfterConnecting).toHaveBeenCalledTimes(2)
    expect(outputDebug).toHaveBeenCalledTimes(2)
    expect(outputDebug).not.toHaveBeenCalledWith(expect.stringContaining('Cookie: inline=secret'))
    expect(outputDebug).not.toHaveBeenCalledWith(expect.stringContaining('Cookie: secret=value'))
  })

  test('keeps the tunnel of a retry that connected once the timeout of the crashed attempt is over', async () => {
    // Given
    vi.useFakeTimers()
    try {
      vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
        await options?.externalErrorHandler?.(new Error('Process crashed'))
      })
      let retrySignal: AbortSignal | undefined
      vi.mocked(exec).mockImplementationOnce(async (command, args, options) => {
        retrySignal = options?.signal
        const writable = options?.stdout as Writable
        writable.write(Buffer.from(`2023-01-30T15:37:11Z INF |  https://example.trycloudflare.com`))
        writable.write(Buffer.from(`2023-01-30T15:37:11Z INF Registered tunnel connection`))
      })

      // When
      const tunnelClient = (await hookStart(port)).valueOrAbort()
      await vi.advanceTimersByTimeAsync(250)

      // Then
      expect(exec).toBeCalledTimes(2)
      expect(retrySignal?.aborted).toBe(false)
      expect(tunnelClient.getTunnelStatus()).toEqual({url: 'https://example.trycloudflare.com', status: 'connected'})
    } finally {
      vi.useRealTimers()
    }
  })
})
