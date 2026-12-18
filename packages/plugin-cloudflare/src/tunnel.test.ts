import {hookStart} from './tunnel.js'
import install from './install-cloudflared.js'
import {describe, vi, expect, test, beforeAll} from 'vitest'
import {exec} from '@shopify/cli-kit/node/system'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import {inTemporaryDirectory} from '@shopify/cli-kit/node/fs'
import {dirname} from '@shopify/cli-kit/node/path'
import {outputDebug} from '@shopify/cli-kit/node/output'

import {Writable} from 'stream'

const port = 1234
vi.mock('@shopify/cli-kit/node/system')
vi.mock('@shopify/cli-kit/node/output')
vi.mock('./install-cloudflared.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('./install-cloudflared.js')>()
  return {...original, default: vi.fn()}
})

describe('hookStart', () => {
  beforeAll(() => {
    vi.mocked(install).mockReturnValue(Promise.resolve())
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

  test('runs the cloudflared binary from the binary cache, so it survives CLI upgrades', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      vi.stubEnv('XDG_CACHE_HOME', tmpDir)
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
  })

  test('runs the cloudflared binary at SHOPIFY_CLI_CLOUDFLARED_PATH when it is set', async () => {
    // Given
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
