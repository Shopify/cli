import {
  downloadFile,
  shopifyFetch,
  formData,
  requestMode,
  fetch,
  Request,
  abortSignalFromRequestBehaviour,
} from './http.js'
import {mockAndCaptureOutput} from './testing/output.js'
import {fileExists, inTemporaryDirectory, readFile} from './fs.js'
import {joinPath} from './path.js'
import {getAllPublicMetadata} from './metadata.js'
import {platformAndArch} from './os.js'
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi} from 'vitest'
import {setupServer} from 'msw/node'
import {delay, http, HttpResponse, passthrough} from 'msw'
import FormData from 'form-data'
import {createServer} from 'http'
import type {AddressInfo} from 'net'

const DURATION_UNTIL_ABORT_IS_SEEN = 100

const mockResponse = {hello: 'world!'}

const handlers = [
  http.get('https://shopify.example/working', () => {
    return HttpResponse.json(mockResponse)
  }),
  http.get('https://shopify.example/a-slow-endpoint', async () => {
    await delay(500)
    return HttpResponse.json(mockResponse)
  }),
  http.get('https://shopify.example/a-blocked-endpoint', async () => {
    await delay('infinite')
    return HttpResponse.json(mockResponse)
  }),
  http.get('https://shopify.example/example.txt', async () => {
    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder()
        controller.enqueue(encoder.encode('Hello '))
        controller.enqueue(encoder.encode('world'))
        controller.close()
      },
    })
    return new HttpResponse(stream, {
      headers: {
        'Content-Type': 'text/plain',
      },
    })
  }),
  http.get('https://shopify.example/fails-to-download.txt', async () => {
    return HttpResponse.error()
  }),
  http.get('https://shopify.example/redirect-me', () => {
    return new HttpResponse(null, {
      status: 302,
      headers: {
        Location: 'https://shopify.example/example.txt',
      },
    })
  }),
  http.get('https://shopify.example/500.txt', () => {
    return new HttpResponse(null, {
      status: 500,
    })
  }),
]

// set up the server & clean-up
const server = setupServer(...handlers)
beforeAll(() => server.listen({onUnhandledRequest: 'error'}))
afterAll(() => server.close())
afterEach(() => {
  server.resetHandlers()
  server.events.removeAllListeners()
})

// set-up fake timers & clean-up
beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('formData', () => {
  test('make an empty form data object', () => {
    const res = formData()
    expect(res).toBeInstanceOf(FormData)
    expect(res.getLengthSync()).toBe(0)
  })
})

describe('shopifyFetch', () => {
  test('make a successful request', async () => {
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()
    const response = shopifyFetch(`https://shopify.example/working?token=secret`)
    await vi.runAllTimersAsync()
    await expect(response).resolves.toBeDefined()

    const realResponse = await response

    expect(realResponse.status).toBe(200)
    await expect(realResponse.json()).resolves.toEqual(mockResponse)

    // NB: snapshot is not an option as the output is dynamic due to the completion time; fake timers don't cover performance.now()
    expect(mockOutput.debug()).toContain(`Sending GET request to URL https://shopify.example/working?token=****`)
    expect(mockOutput.debug()).toContain(`Request to https://shopify.example/working?token=**** completed in `)

    const metadata = getAllPublicMetadata()
    expect(metadata.cmd_all_timing_network_ms).toBeGreaterThan(0)
  })

  test('sets an abort signal by default', async () => {
    const failing = shopifyFetch(`https://shopify.example/a-slow-endpoint`, undefined, {
      useNetworkLevelRetry: false,
      useAbortSignal: true,
      timeoutMs: DURATION_UNTIL_ABORT_IS_SEEN,
    })
    await vi.advanceTimersByTimeAsync(DURATION_UNTIL_ABORT_IS_SEEN)

    await expect(failing).rejects.toThrow('The operation was aborted.')
  })

  test('abort signal is seen as a retryable error', async () => {
    // this test is complex with faked timers as we have the abort signal, the delay in response, and the retry logic
    // all competing to run at the same time. so: we use real timers and some adjusted limits -- the test takes 500ms.
    vi.useRealTimers()

    const requests: string[] = []
    server.events.on('request:start', ({request}) => {
      requests.push(request.url)
    })

    // the limit is 1100ms, which is enough for two retries plus maximum slack (e.g. running in a slow environment)
    const failingWithRetry = shopifyFetch(`https://shopify.example/a-blocked-endpoint`, undefined, {
      useNetworkLevelRetry: true,
      maxRetryTimeMs: 1100,
      useAbortSignal: true,
      timeoutMs: DURATION_UNTIL_ABORT_IS_SEEN,
    })
    await expect(failingWithRetry).rejects.toThrow('The operation was aborted.')

    // we have enough time for two requests in our 500ms allowance:
    // - we make a request
    // - we give it 100ms before the abort signal is seen
    // - we wait 300ms before a retry
    // - we retry the request
    // - there's 100ms before the abort signal is seen
    // - the next delay would be 600ms
    // - the next delay would take us over our 1100ms allowance, so retries are stopped
    expect(requests).toEqual([
      'https://shopify.example/a-blocked-endpoint',
      'https://shopify.example/a-blocked-endpoint',
    ])
  })

  test('provide an abort signal through a factory function', async () => {
    const signalFn = () => AbortSignal.timeout(DURATION_UNTIL_ABORT_IS_SEEN)
    const response = shopifyFetch(`https://shopify.example/a-slow-endpoint`, undefined, {
      useNetworkLevelRetry: false,
      useAbortSignal: signalFn,
    })
    await vi.advanceTimersByTimeAsync(DURATION_UNTIL_ABORT_IS_SEEN)

    await expect(response).rejects.toThrow('The operation was aborted.')
  })

  test('provide a hard-coded abort signal', async () => {
    const signalFn = AbortSignal.timeout(DURATION_UNTIL_ABORT_IS_SEEN)
    const response = shopifyFetch(`https://shopify.example/a-slow-endpoint`, undefined, {
      useNetworkLevelRetry: false,
      useAbortSignal: signalFn,
    })
    await vi.advanceTimersByTimeAsync(DURATION_UNTIL_ABORT_IS_SEEN)

    await expect(response).rejects.toThrow('The operation was aborted.')
  })

  test('provide an abort signal through request init option', async () => {
    const signalFn = AbortSignal.timeout(DURATION_UNTIL_ABORT_IS_SEEN)
    const response = shopifyFetch(
      `https://shopify.example/a-slow-endpoint`,
      {
        signal: signalFn,
      },
      {
        useNetworkLevelRetry: false,
        useAbortSignal: false,
      },
    )
    await vi.advanceTimersByTimeAsync(DURATION_UNTIL_ABORT_IS_SEEN)

    await expect(response).rejects.toThrow('The operation was aborted.')
  })
})

describe('fetch', () => {
  test('make a successful request', async () => {
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()
    const response = fetch(`https://shopify.example/working?token=secret`)
    await vi.runAllTimersAsync()
    await expect(response).resolves.toBeDefined()

    const realResponse = await response

    expect(realResponse.status).toBe(200)
    await expect(realResponse.json()).resolves.toEqual(mockResponse)

    // plain fetch doesn't have the same debug output
    expect(mockOutput.debug()).not.toContain(`Sending GET request to URL https://shopify.example/working`)
    expect(mockOutput.debug()).toContain(`Request to https://shopify.example/working?token=**** completed in `)

    const metadata = getAllPublicMetadata()
    expect(metadata.cmd_all_timing_network_ms).toBeGreaterThan(0)
  })

  test('hides the signature of a signed upload URL in debug output', async () => {
    const signedURL =
      'https://storage.example/app-bundle.br?X-Goog-Expires=3600&X-Goog-SignedHeaders=host&X-Goog-Signature=upload-signature'
    let receivedUrl: string | undefined
    server.use(
      http.put('https://storage.example/app-bundle.br', ({request}) => {
        receivedUrl = request.url
        return new HttpResponse(null, {status: 200})
      }),
    )
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()

    const response = fetch(signedURL, {method: 'put', body: 'bundle'}, 'slow-request')
    await vi.runAllTimersAsync()
    await expect(response).resolves.toBeDefined()

    expect(receivedUrl).toBe(signedURL)
    expect(mockOutput.debug()).toContain('Request to https://storage.example/app-bundle.br?')
    expect(mockOutput.debug()).toContain('X-Goog-Signature=****')
    expect(mockOutput.debug()).not.toContain('upload-signature')
  })

  test('hides the signature of a signed upload URL in debug output and rejected errors on transport failure', async () => {
    const signedURL =
      'https://storage.example/app-bundle.br?X-Goog-Expires=3600&X-Goog-SignedHeaders=host&X-Goog-Signature=upload-signature'
    let receivedUrl: string | undefined
    server.use(
      http.put('https://storage.example/app-bundle.br', ({request}) => {
        receivedUrl = request.url
        return HttpResponse.error()
      }),
    )
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()

    const response = fetch(signedURL, {method: 'put', body: 'bundle'}, 'slow-request')
    let thrownError: unknown
    try {
      await response
      // eslint-disable-next-line no-catch-all/no-catch-all
    } catch (error) {
      thrownError = error
    }

    expect(receivedUrl).toBe(signedURL)
    expect(thrownError).toBeInstanceOf(Error)
    const error = thrownError as Error
    expect(error.message).toContain('X-Goog-Signature=****')
    expect(error.message).not.toContain('upload-signature')
    expect(error.stack ?? '').not.toContain('upload-signature')
    expect(mockOutput.debug()).toContain('Request to https://storage.example/app-bundle.br?')
    expect(mockOutput.debug()).toContain('X-Goog-Signature=****')
    expect(mockOutput.debug()).not.toContain('upload-signature')
  })

  test('no abort signal by default', async () => {
    const completes = fetch(`https://shopify.example/a-slow-endpoint`)

    // unlike shopifyFetch, the abort signal won't interrupt the request
    await vi.advanceTimersByTimeAsync(500)

    await expect(completes).resolves.toBeDefined()
  })

  test('shows only the origin of the URL in debug output when asked to hide its path', async () => {
    server.use(http.get('https://registry.example/secret-token/package.tgz', () => HttpResponse.text('package')))
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()

    const response = fetch('https://registry.example/secret-token/package.tgz', undefined, 'slow-request', {
      hideUrlPathInDebugOutput: true,
    })
    await vi.runAllTimersAsync()

    await expect((await response).text()).resolves.toBe('package')
    expect(mockOutput.debug()).toContain('Request to https://registry.example completed in ')
    expect(mockOutput.debug()).not.toContain('secret-token')
  })

  test('omits the raw transport error from network retry debug output when hiding the URL path', async () => {
    vi.useRealTimers()
    let attempts = 0
    const localServer = createServer((req, res) => {
      attempts += 1
      if (attempts === 1) {
        req.socket.destroy()
        return
      }
      res.writeHead(200, {'Content-Type': 'text/plain', Connection: 'close'})
      res.end('package')
    })

    await new Promise<void>((resolve) => {
      localServer.listen(0, '127.0.0.1', () => resolve())
    })

    try {
      const {port} = localServer.address() as AddressInfo
      const origin = `http://127.0.0.1:${port}`
      const registryUrl = `${origin}/secret-token/package.tgz`
      server.use(http.get(registryUrl, () => passthrough()))

      const mockOutput = mockAndCaptureOutput()
      mockOutput.clear()

      const response = await fetch(
        registryUrl,
        undefined,
        {
          useNetworkLevelRetry: true,
          maxRetryTimeMs: 2000,
          useAbortSignal: false,
        },
        {hideUrlPathInDebugOutput: true},
      )

      await expect(response.text()).resolves.toBe('package')
      expect(attempts).toBe(2)
      expect(mockOutput.debug()).toContain(`Retrying request to ${origin} due to network error (code: ECONNRESET)`)
      expect(mockOutput.debug()).toContain(`Request to ${origin} completed in `)
      expect(mockOutput.debug()).not.toContain('secret-token')
    } finally {
      localServer.closeAllConnections()
      await new Promise<void>((resolve) => {
        localServer.close(() => resolve())
      })
    }
  })

  test('uses a fixed redacted label for opaque-origin URLs such as data URLs when hiding the URL path', async () => {
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()

    const response = fetch('data:text/plain;base64,SGVsbG8=', undefined, 'slow-request', {
      hideUrlPathInDebugOutput: true,
    })
    await vi.runAllTimersAsync()

    await expect((await response).text()).resolves.toBe('Hello')
    expect(mockOutput.debug()).toContain('Request to <redacted> completed in ')
    expect(mockOutput.debug()).not.toContain('SGVsbG8=')
  })

  test('reads Request.url for Request inputs with and without hiding the URL path', async () => {
    server.use(http.get('https://registry.example/secret-token/package.tgz', () => HttpResponse.text('package')))
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()

    const redactedResponse = fetch(
      new Request('https://registry.example/secret-token/package.tgz'),
      undefined,
      'slow-request',
      {hideUrlPathInDebugOutput: true},
    )
    await vi.runAllTimersAsync()

    await expect((await redactedResponse).text()).resolves.toBe('package')
    expect(mockOutput.debug()).toContain('Request to https://registry.example completed in ')
    expect(mockOutput.debug()).not.toContain('secret-token')

    mockOutput.clear()

    const defaultResponse = fetch(new Request('https://shopify.example/working?token=secret'))
    await vi.runAllTimersAsync()

    await expect((await defaultResponse).json()).resolves.toEqual(mockResponse)
    expect(mockOutput.debug()).toContain('Request to https://shopify.example/working?token=**** completed in ')
    expect(mockOutput.debug()).not.toContain('secret')
  })
})

describe('downloadFile', () => {
  test('Downloads a file from a URL to a local path', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const url = 'https://shopify.example/example.txt'
      const filename = '/bin/example.txt'
      const to = joinPath(tmpDir, filename)

      // When
      const result = await downloadFile(url, to)
      const exists = await fileExists(result)
      const contents = await readFile(result)

      // Then
      expect(result).toBe(to)
      expect(exists).toBe(true)
      expect(contents).toBe('Hello world')
    })
  })

  test('Sanitizes the URL in debug output', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const mockOutput = mockAndCaptureOutput()
      mockOutput.clear()
      const url = 'https://shopify.example/example.txt?token=secret'
      const filename = '/bin/example-sanitized.txt'
      const to = joinPath(tmpDir, filename)

      // When
      await downloadFile(url, to)

      // Then
      expect(mockOutput.debug()).toContain('Downloading https://shopify.example/example.txt?token=****')
    })
  })

  test('Follows redirects when downloading a file', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const url = 'https://shopify.example/redirect-me'
      const filename = '/bin/redirected-file.txt'
      const to = joinPath(tmpDir, filename)

      // When
      const result = await downloadFile(url, to)
      const exists = await fileExists(result)
      const contents = await readFile(result)

      // Then
      expect(result).toBe(to)
      expect(exists).toBe(true)
      expect(contents).toBe('Hello world')
    })
  })

  const runningOnWindows = platformAndArch().platform === 'windows'

  test.skipIf(runningOnWindows)('Cleans up if download fails', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const url = 'https://shopify.example/fails-to-download.txt'
      const filename = '/bin/fails-to-download.txt'
      const to = joinPath(tmpDir, filename)

      // When
      const result = downloadFile(url, to)

      await expect(result).rejects.toThrow('Network error')
      await expect(fileExists(to)).resolves.toBe(false)
    })
  })
})

describe('requestMode', () => {
  const mockedEnv = {
    SHOPIFY_CLI_MAX_REQUEST_TIME_FOR_NETWORK_CALLS: DURATION_UNTIL_ABORT_IS_SEEN.toString(),
    SHOPIFY_CLI_SKIP_NETWORK_LEVEL_RETRY: 'false',
  }

  test('no preference uses default', () => {
    const expected = {
      useNetworkLevelRetry: true,
      useAbortSignal: true,
      timeoutMs: 100,
      maxRetryTimeMs: 10000,
    }
    expect(requestMode(undefined, mockedEnv)).toEqual(expected)
    expect(requestMode('default', mockedEnv)).toEqual(expected)
  })

  test('non-blocking requests', () => {
    expect(requestMode('non-blocking', mockedEnv)).toEqual({
      useNetworkLevelRetry: false,
      useAbortSignal: true,
      timeoutMs: 100,
    })
  })

  test('slow-request requests', () => {
    expect(requestMode('slow-request', mockedEnv)).toEqual({
      useNetworkLevelRetry: false,
      useAbortSignal: false,
    })
  })

  test('default, with networkLevelRetry disabled', () => {
    expect(
      requestMode('default', {
        ...mockedEnv,
        SHOPIFY_CLI_SKIP_NETWORK_LEVEL_RETRY: 'true',
      }),
    ).toMatchObject({
      useNetworkLevelRetry: false,
      useAbortSignal: true,
      timeoutMs: 100,
    })
  })

  test('custom behaviour', () => {
    expect(
      requestMode({
        useNetworkLevelRetry: false,
        useAbortSignal: true,
        timeoutMs: 100,
      }),
    ).toEqual({
      useNetworkLevelRetry: false,
      useAbortSignal: true,
      timeoutMs: 100,
    })
  })

  test('custom behaviour, with networkLevelRetry disabled', () => {
    expect(
      requestMode(
        {
          useNetworkLevelRetry: true,
          maxRetryTimeMs: 10000,
          useAbortSignal: true,
          timeoutMs: 100,
        },
        {
          ...mockedEnv,
          SHOPIFY_CLI_SKIP_NETWORK_LEVEL_RETRY: 'true',
        },
      ),
    ).toMatchObject({
      useNetworkLevelRetry: false,
      useAbortSignal: true,
      timeoutMs: 100,
    })
  })
})

describe('abortSignalFromRequestBehaviour', () => {
  // `AbortSignal.timeout` is backed by libuv rather than a JS timer, so faked timers never
  // fire it. These tests use real timers and wait for the abort event instead of sleeping.
  const timeoutBehaviour = {
    useNetworkLevelRetry: false,
    useAbortSignal: true,
    timeoutMs: 10,
  } as const

  const abortOf = async (signal: ReturnType<typeof abortSignalFromRequestBehaviour>) =>
    new Promise<void>((resolve) => signal?.addEventListener('abort', () => resolve()))

  test('cancels the request once the configured timeout elapses', async () => {
    vi.useRealTimers()

    const signal = abortSignalFromRequestBehaviour(timeoutBehaviour)
    expect(signal?.aborted).toBe(false)

    await abortOf(signal)

    expect(signal?.aborted).toBe(true)
  })

  test('leaves the request uncancelled when no abort signal is wanted', () => {
    expect(
      abortSignalFromRequestBehaviour({
        useNetworkLevelRetry: false,
        useAbortSignal: false,
      }),
    ).toBeUndefined()
  })

  test('uses the signal a factory function produces', () => {
    const provided = AbortSignal.timeout(DURATION_UNTIL_ABORT_IS_SEEN)

    const signal = abortSignalFromRequestBehaviour({
      useNetworkLevelRetry: false,
      useAbortSignal: () => provided,
    })

    expect(signal).toBe(provided)
  })

  test('uses a signal supplied directly', () => {
    const provided = AbortSignal.timeout(DURATION_UNTIL_ABORT_IS_SEEN)

    const signal = abortSignalFromRequestBehaviour({
      useNetworkLevelRetry: false,
      useAbortSignal: provided,
    })

    expect(signal).toBe(provided)
  })

  test('returns a fresh signal on each call so a retried request is not born aborted', async () => {
    vi.useRealTimers()

    const first = abortSignalFromRequestBehaviour(timeoutBehaviour)
    await abortOf(first)
    expect(first?.aborted).toBe(true)

    const second = abortSignalFromRequestBehaviour(timeoutBehaviour)

    expect(second).not.toBe(first)
    expect(second?.aborted).toBe(false)
  })
})
