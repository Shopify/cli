import {
  retryAwareRequest,
  simpleRequestWithDebugLog,
  isNetworkError,
  isTransientNetworkError,
  isTransientServerError,
} from './api.js'
import {recordRetry} from '../../public/node/analytics.js'
import {mockAndCaptureOutput} from '../../public/node/testing/output.js'
import {FetchError} from 'node-fetch'
import {ClientError} from 'graphql-request'
import {GraphQLError} from 'graphql'
import {describe, test, vi, expect, beforeEach, afterEach} from 'vitest'
import {performance} from 'perf_hooks'

vi.mock('../../public/node/analytics.js', () => ({
  recordRetry: vi.fn(),
}))

describe('retryAwareRequest', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('handles retries', async () => {
    // First give a network error; then a rate limit with an explicit retry; then an unknown rate limit; then a successful call
    const rateLimitedResponseWithRetry = {
      status: 200,
      errors: [
        {
          extensions: {
            code: '429',
          },
        } as any,
      ],
      headers: new Headers({
        'retry-after': '0.2',
      }),
    }

    const rateLimitedResponse = {
      status: 200,
      errors: [
        {
          extensions: {
            code: '429',
          },
        } as any,
      ],
      headers: new Headers(),
    }

    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error('ENOTFOUND')
      })
      .mockImplementationOnce(() => {
        throw new ClientError(rateLimitedResponseWithRetry, {query: ''})
      })
      .mockImplementationOnce(() => {
        throw new ClientError(rateLimitedResponse, {query: ''})
      })
      .mockImplementationOnce(() => {
        return Promise.resolve({
          status: 200,
          data: {hello: 'world!'},
          headers: new Headers(),
        })
      })
    const mockScheduleDelayFn = vi.fn((fn, delay) => {
      return fn()
    })
    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 10000,
      },
      undefined,
      {
        defaultDelayMs: 500,
        scheduleDelay: mockScheduleDelayFn,
      },
    )
    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {hello: 'world!'},
    })

    expect(mockRequestFn).toHaveBeenCalledTimes(4)
    expect(mockScheduleDelayFn).toHaveBeenCalledTimes(2)
    expect(mockScheduleDelayFn).toHaveBeenNthCalledWith(1, expect.anything(), 200)
    expect(mockScheduleDelayFn).toHaveBeenNthCalledWith(2, expect.anything(), 750)
  })

  test('retries THROTTLED GraphQL errors that carry no 429 status or code', async () => {
    // Shopify GraphQL APIs (e.g. App Management) throttle with a 200 response
    // whose GraphQL error has extensions.code "THROTTLED" — no 429 status, no
    // retry-after header.
    const throttledResponse = {
      status: 200,
      errors: [
        {
          message: 'Throttled',
          extensions: {code: 'THROTTLED'},
        } as any,
      ],
      headers: new Headers(),
    }

    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new ClientError(throttledResponse, {query: ''})
      })
      .mockImplementationOnce(() => {
        return Promise.resolve({
          status: 200,
          data: {hello: 'world!'},
          headers: new Headers(),
        })
      })
    const mockScheduleDelayFn = vi.fn((fn, delay) => {
      return fn()
    })
    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com',
        useNetworkLevelRetry: false,
      },
      undefined,
      {
        defaultDelayMs: 500,
        scheduleDelay: mockScheduleDelayFn,
      },
    )
    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {hello: 'world!'},
    })

    expect(mockRequestFn).toHaveBeenCalledTimes(2)
    expect(mockScheduleDelayFn).toHaveBeenCalledWith(expect.anything(), 375)
  })

  test('does not retry errors whose message says Throttled without a rate-limit code', async () => {
    // The message can echo user-controlled strings (e.g. an app named
    // "Throttled") — only the server-set extensions.code marks rate limiting.
    // This test gives a false warning from vitest if fake timers are used. It thinks the exception is uncaught.
    vi.useRealTimers()
    const messageOnlyResponse = {
      status: 200,
      errors: [
        {
          message: 'Throttled app name is invalid',
        } as any,
      ],
      headers: new Headers(),
    }
    const mockRequestFn = vi.fn().mockImplementation(() => {
      throw new ClientError(messageOnlyResponse, {query: ''})
    })
    const mockScheduleDelayFn = vi.fn((fn, delay) => {
      return fn()
    })

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com',
        useNetworkLevelRetry: false,
      },
      undefined,
      {
        defaultDelayMs: 500,
        scheduleDelay: mockScheduleDelayFn,
      },
    )

    await expect(result).rejects.toThrowError(ClientError)

    expect(mockRequestFn).toHaveBeenCalledTimes(1)
    expect(mockScheduleDelayFn).not.toHaveBeenCalled()
  })

  test('backs off with jitter and recovers when the API needs 20 seconds to refill', async () => {
    const startedAt = Date.now()
    const success = {status: 200, headers: new Headers(), data: {version: 'created'}}
    const request = vi.fn(async () => {
      if (Date.now() - startedAt < 20_000) throw throttledError()
      return success
    })
    const scheduleDelay = vi.fn((fn, delay) => setTimeout(fn, delay))
    const result = retryAwareRequest(
      {request, url: 'https://example.com/graphql', useNetworkLevelRetry: false},
      undefined,
      {scheduleDelay},
    )
    const assertion = expect(result).resolves.toBe(success)
    await vi.runAllTimersAsync()
    await assertion

    expect(scheduleDelay.mock.calls.map(([, delay]) => delay)).toEqual([750, 1500, 3000, 6000, 6000, 6000])
    expect(request).toHaveBeenCalledTimes(7)
    expect(Date.now() - startedAt).toBe(23_250)
  })

  test('spreads concurrent callers across different retry times', async () => {
    vi.mocked(Math.random).mockReturnValueOnce(0).mockReturnValueOnce(0.999)
    const scheduleDelay = vi.fn((fn, delay) => setTimeout(fn, delay))
    const requests = [0, 1].map(() =>
      vi.fn().mockRejectedValueOnce(throttledError()).mockResolvedValue({status: 200, headers: new Headers()}),
    )
    const result = Promise.all(
      requests.map((request) =>
        retryAwareRequest({request, url: 'https://example.com/graphql', useNetworkLevelRetry: false}, undefined, {
          scheduleDelay,
        }),
      ),
    )
    await vi.runAllTimersAsync()
    await result

    expect(scheduleDelay.mock.calls.map(([, delay]) => delay)).toEqual([500, 999])
    for (const request of requests) expect(request).toHaveBeenCalledTimes(2)
  })

  test.each([
    {header: '2', delay: 2000},
    {header: '0.25', delay: 250},
    {header: 'Tue, 20 Oct 2026 12:00:10 GMT', delay: 10_000},
    {header: 'Tue, 20 Oct 2026 11:59:59 GMT', delay: 0},
    {header: 'Tuesday, 20-Oct-26 12:00:10 GMT', delay: 10_000},
    {header: 'Tue Oct 20 12:00:10 2026', delay: 10_000},
    {header: 'Tue Oct 20 11:59:59 2026', delay: 0},
    {header: 'Tue Oct  6 12:00:10 2026', delay: 10_000, now: '2026-10-06T12:00:00Z'},
    {header: 'invalid', delay: 750},
    {header: '-1', delay: 750},
    {header: 'Infinity', delay: 750},
    {header: '   ', delay: 750},
  ])('uses $delay milliseconds for Retry-After "$header"', async ({header, delay, now}) => {
    vi.setSystemTime(new Date(now ?? '2026-10-20T12:00:00Z'))
    const startedAt = Date.now()
    const success = {status: 200, headers: new Headers()}
    const request = vi
      .fn()
      .mockRejectedValueOnce(new ClientError({status: 429, headers: new Headers({'retry-after': header})}, {query: ''}))
      .mockResolvedValue(success)
    const result = retryAwareRequest({request, url: 'https://example.com/graphql', useNetworkLevelRetry: false})
    const assertion = expect(result).resolves.toBe(success)
    await Promise.all([vi.runAllTimersAsync(), assertion])

    expect(request).toHaveBeenCalledTimes(2)
    expect(Date.now() - startedAt).toBe(delay)
  })

  test('stops scheduling retries within 30 seconds and preserves the last error', async () => {
    const startedAt = Date.now()
    let lastError: ClientError
    const request = vi.fn(async () => {
      lastError = throttledError()
      throw lastError
    })
    const result = retryAwareRequest({request, url: 'https://example.com/graphql', useNetworkLevelRetry: false})
    const assertion = expect(result).rejects.toBeInstanceOf(ClientError)
    await vi.runAllTimersAsync()
    await assertion

    await expect(result).rejects.toBe(lastError!)
    expect(request).toHaveBeenCalledTimes(8)
    expect(Date.now() - startedAt).toBe(29_250)
  })

  test('does not shorten a server delay that exceeds the remaining retry budget', async () => {
    const error = throttledError({'retry-after': '60', 'x-request-id': 'throttled-request'})
    const request = vi.fn().mockRejectedValue(error)
    const scheduleDelay = vi.fn()
    const finalError = new Error('Rate limit could not recover')
    const errorHandler = vi.fn(() => finalError)

    await expect(
      retryAwareRequest({request, url: 'https://example.com/graphql', useNetworkLevelRetry: false}, errorHandler, {
        scheduleDelay,
      }),
    ).rejects.toBe(finalError)

    expect(request).toHaveBeenCalledTimes(1)
    expect(scheduleDelay).not.toHaveBeenCalled()
    expect(errorHandler).toHaveBeenCalledWith(error, 'throttled-request')
  })

  test('does not start a retry when its timer fires after the deadline', async () => {
    const error = throttledError()
    const request = vi.fn().mockRejectedValue(error)
    const scheduleDelay = vi.fn((fn) => setTimeout(fn, 30_000))
    const result = retryAwareRequest(
      {request, url: 'https://example.com/graphql', useNetworkLevelRetry: false},
      undefined,
      {scheduleDelay},
    )
    const assertion = expect(result).rejects.toBe(error)
    await vi.runAllTimersAsync()
    await assertion

    expect(request).toHaveBeenCalledTimes(1)
    expect(scheduleDelay).toHaveBeenCalledTimes(1)
  })

  test('includes time spent on retried requests in the retry budget', async () => {
    const error = throttledError()
    const request = vi
      .fn()
      .mockRejectedValueOnce(error)
      .mockImplementation(async () => {
        vi.advanceTimersByTime(30_000)
        throw error
      })
    const result = retryAwareRequest({request, url: 'https://example.com/graphql', useNetworkLevelRetry: false})
    const assertion = expect(result).rejects.toBe(error)
    await vi.runAllTimersAsync()
    await assertion

    expect(request).toHaveBeenCalledTimes(2)
  })

  test('retries a THROTTLED mutation whose root fields are all null', async () => {
    const throttledError = new ClientError(
      {
        status: 200,
        data: {themeFilesUpsert: null},
        errors: [new GraphQLError('Throttled', {extensions: {code: 'THROTTLED'}})],
        headers: new Headers(),
      },
      {query: 'mutation Upsert { themeFilesUpsert { upsertedThemeFiles { filename } } }'},
    )
    const request = vi
      .fn()
      .mockRejectedValueOnce(throttledError)
      .mockResolvedValue({status: 200, data: {themeFilesUpsert: {upsertedThemeFiles: []}}, headers: new Headers()})
    const scheduleDelay = vi.fn((fn: () => unknown) => fn())

    const result = retryAwareRequest(
      {request, url: 'https://example.com/graphql', useNetworkLevelRetry: false},
      undefined,
      {scheduleDelay},
    )
    await vi.runAllTimersAsync()

    await expect(result).resolves.toMatchObject({data: {themeFilesUpsert: {upsertedThemeFiles: []}}})
    expect(request).toHaveBeenCalledTimes(2)
    expect(scheduleDelay).toHaveBeenCalledTimes(1)
  })

  test.each([
    {
      name: 'partial mutation data',
      status: 200,
      data: {createdVersion: {id: '123'}},
      errors: [{message: 'Throttled', extensions: {code: 'THROTTLED'}}],
    },
    {
      name: 'a mutation with one null and one returned root field',
      status: 200,
      data: {themeFilesDelete: null, themeFilesUpsert: {upsertedThemeFiles: []}},
      errors: [{message: 'Throttled', extensions: {code: 'THROTTLED'}}],
    },
    {
      name: 'mixed permission and throttle errors',
      status: 200,
      data: undefined,
      errors: [
        {message: 'Throttled', extensions: {code: 'THROTTLED'}},
        {message: 'Access denied', extensions: {code: 'ACCESS_DENIED'}},
      ],
    },
    {
      name: 'an unrelated error without a code',
      status: 200,
      data: undefined,
      errors: [{message: 'Throttled', extensions: {code: 'THROTTLED'}}, {message: 'Invalid version'}],
    },
    {
      name: 'an HTTP 429 with permission errors',
      status: 429,
      data: undefined,
      errors: [{message: 'Access denied', extensions: {code: 'ACCESS_DENIED'}}],
    },
  ])('does not replay a response with $name', async ({status, data, errors}) => {
    const error = new ClientError(
      {
        status,
        data,
        errors: errors.map(({message, extensions}) => new GraphQLError(message, {extensions})),
        headers: new Headers(),
      },
      {query: ''},
    )
    const request = vi.fn().mockRejectedValue(error)
    const scheduleDelay = vi.fn()

    await expect(
      retryAwareRequest({request, url: 'https://example.com/graphql', useNetworkLevelRetry: false}, undefined, {
        scheduleDelay,
      }),
    ).rejects.toBe(error)

    expect(request).toHaveBeenCalledTimes(1)
    expect(scheduleDelay).not.toHaveBeenCalled()
  })

  test.each([
    {name: 'an invalid document', query: 'not graphql'},
    {
      name: 'an ambiguous document',
      query: 'query Read { app { id } } mutation Create { appCreate { id } }',
    },
    {name: 'a batch', query: ['query Read { app { id } }', 'mutation Create { appCreate { id } }']},
  ])('does not retry partial data for $name', async ({query}) => {
    const error = new ClientError(
      {
        status: 200,
        data: {createdVersion: {id: '123'}},
        errors: [new GraphQLError('Throttled', {extensions: {code: 'THROTTLED'}})],
        headers: new Headers(),
      },
      {query},
    )
    const request = vi.fn().mockRejectedValue(error)
    const scheduleDelay = vi.fn()

    await expect(
      retryAwareRequest({request, url: 'https://example.com/graphql', useNetworkLevelRetry: false}, undefined, {
        scheduleDelay,
      }),
    ).rejects.toBe(error)

    expect(request).toHaveBeenCalledTimes(1)
    expect(scheduleDelay).not.toHaveBeenCalled()
  })

  test('fails after too many retries', async () => {
    // This test gives a false warning from vitest if fake timers are used. It thinks the exception is uncaught.
    vi.useRealTimers()
    const rateLimitedResponse = {
      status: 200,
      errors: [
        {
          extensions: {
            code: '429',
          },
        } as any,
      ],
      headers: new Headers(),
    }
    const mockRequestFn = vi.fn().mockImplementation(() => {
      throw new ClientError(rateLimitedResponse, {query: ''})
    })

    const mockScheduleDelayFn = vi.fn((fn, delay) => {
      return fn()
    })

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 10000,
      },
      undefined,
      {
        limitRetriesTo: 7,
        scheduleDelay: mockScheduleDelayFn,
      },
    )

    await expect(result).rejects.toThrowError(ClientError)

    expect(mockRequestFn).toHaveBeenCalledTimes(8)
    expect(mockScheduleDelayFn).toHaveBeenCalledTimes(7)
  })

  test('fails on network issue if retries are disabled', async () => {
    // This test gives a false warning from vitest if fake timers are used. It thinks the exception is uncaught.
    vi.useRealTimers()
    const mockRequestFnEnabled = vi
      .fn()
      .mockImplementationOnce(() => {
        // network issue
        throw new Error('ENOTFOUND')
      })
      .mockImplementationOnce(() => {
        // good response -- won't hit this with retries disabled
        return Promise.resolve({
          status: 200,
          data: {hello: 'world!'},
          headers: new Headers(),
        })
      })
    const mockRequestFnDisabled = vi
      .fn()
      .mockImplementationOnce(() => {
        // network issue
        throw new Error('ENOTFOUND')
      })
      .mockImplementationOnce(() => {
        // good response -- won't hit this with retries disabled
        return Promise.resolve({
          status: 200,
          data: {hello: 'world!'},
          headers: new Headers(),
        })
      })
    const mockScheduleDelayFn = vi.fn((fn, delay) => {
      return fn()
    })
    const networkRetryEnabled = retryAwareRequest(
      {
        request: mockRequestFnEnabled,
        url: 'https://example.com',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 10000,
      },
      undefined,
      {
        defaultDelayMs: 500,
        scheduleDelay: mockScheduleDelayFn,
      },
    )

    await expect(networkRetryEnabled).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {hello: 'world!'},
    })

    const networkRetryDisabled = retryAwareRequest(
      {
        request: mockRequestFnDisabled,
        url: 'https://example.com',
        useNetworkLevelRetry: false,
      },
      undefined,
      {
        defaultDelayMs: 500,
        scheduleDelay: mockScheduleDelayFn,
      },
    )

    await expect(networkRetryDisabled).rejects.toThrowError('ENOTFOUND')
  })

  test('retries when request is aborted by client (AbortError message)', async () => {
    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error('the operation was aborted')
      })
      .mockImplementationOnce(() => {
        return Promise.resolve({
          status: 200,
          data: {ok: true},
          headers: new Headers(),
        })
      })

    const mockScheduleDelayFn = vi.fn((fn, _delay) => fn())

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com/graphql.json',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 2000,
      },
      undefined,
      {
        defaultDelayMs: 10,
        scheduleDelay: mockScheduleDelayFn,
      },
    )

    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {ok: true},
    })
    expect(mockRequestFn).toHaveBeenCalledTimes(2)
  })

  test('retries when fetch wrapper has blank reason in message', async () => {
    const blankReasonMessage = 'request to https://example.com/admin/api/unstable/graphql.json failed, reason:'

    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error(blankReasonMessage)
      })
      .mockImplementationOnce(() => {
        return Promise.resolve({
          status: 200,
          data: {ok: true},
          headers: new Headers(),
        })
      })

    const mockScheduleDelayFn = vi.fn((fn, _delay) => fn())

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com/graphql.json',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 2000,
      },
      undefined,
      {
        defaultDelayMs: 10,
        scheduleDelay: mockScheduleDelayFn,
      },
    )

    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {ok: true},
    })
    expect(mockRequestFn).toHaveBeenCalledTimes(2)
  })

  test('retries when blank reason contains trailing whitespace/newlines', async () => {
    const blankReasonWithWhitespace =
      'request to https://example.com/admin/api/unstable/graphql.json failed, reason:   \n\t'

    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error(blankReasonWithWhitespace)
      })
      .mockImplementationOnce(() => {
        return Promise.resolve({
          status: 200,
          data: {ok: true},
          headers: new Headers(),
        })
      })

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com/graphql.json',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 2000,
      },
      undefined,
      {defaultDelayMs: 10, scheduleDelay: (fn) => fn()},
    )

    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {ok: true},
    })
    expect(mockRequestFn).toHaveBeenCalledTimes(2)
  })

  test('does not treat non-blank reason as retryable when no known patterns match', async () => {
    vi.useRealTimers()
    const nonBlankUnknownReason =
      'request to https://example.com/admin/api/unstable/graphql.json failed, reason: gateway policy'

    const mockRequestFn = vi.fn().mockImplementationOnce(() => {
      throw new Error(nonBlankUnknownReason)
    })

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com/graphql.json',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 2000,
      },
      undefined,
      {defaultDelayMs: 10, scheduleDelay: (fn) => fn()},
    )

    await expect(result).rejects.toThrowError(nonBlankUnknownReason)
    expect(mockRequestFn).toHaveBeenCalledTimes(1)
  })

  test('does not retry certificate/TLS/SSL errors (permanent network errors)', async () => {
    vi.useRealTimers()
    const certificateErrors = [
      'certificate has expired',
      "Hostname/IP does not match certificate's altnames",
      'TLS handshake failed',
      'SSL certificate problem: unable to get local issuer certificate',
    ]

    await Promise.all(
      certificateErrors.map(async (certError) => {
        const mockRequestFn = vi.fn().mockImplementation(() => {
          throw new Error(certError)
        })

        const result = retryAwareRequest(
          {
            request: mockRequestFn,
            url: 'https://example.com/graphql.json',
            useNetworkLevelRetry: true,
            maxRetryTimeMs: 2000,
          },
          undefined,
          {defaultDelayMs: 10, scheduleDelay: (fn) => fn()},
        )

        await expect(result).rejects.toThrowError(certError)
        expect(mockRequestFn).toHaveBeenCalledTimes(1)
      }),
    )
  })

  test('records retry events when recordRetries is enabled', async () => {
    const rateLimitedResponse = {
      status: 200,
      errors: [
        {
          extensions: {
            code: '429',
          },
        } as any,
      ],
      headers: new Headers({'retry-after': '0.1'}),
    }

    const successResponse = {
      status: 200,
      data: {hello: 'world!'},
      headers: new Headers(),
    }

    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new ClientError(rateLimitedResponse, {query: ''})
      })
      .mockImplementation(() => {
        return Promise.resolve(successResponse)
      })

    const mockScheduleDelayFn = vi.fn((fn) => fn())

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://themes.example.com/api',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 10000,
        recordCommandRetries: true,
      },
      undefined,
      {
        scheduleDelay: mockScheduleDelayFn,
      },
    )
    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {hello: 'world!'},
    })

    expect(recordRetry).toHaveBeenCalledTimes(1)
    expect(recordRetry).toHaveBeenCalledWith('https://themes.example.com/api', 'http-retry-1:can-retry:')
  })

  test('does not record retry events when recordRetries is disabled', async () => {
    const rateLimitedResponse = {
      status: 200,
      errors: [
        {
          extensions: {
            code: '429',
          },
        } as any,
      ],
      headers: new Headers(),
    }

    const successResponse = {
      status: 200,
      data: {hello: 'world!'},
      headers: new Headers(),
    }

    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new ClientError(rateLimitedResponse, {query: ''})
      })
      .mockImplementation(() => {
        return Promise.resolve(successResponse)
      })

    const mockScheduleDelayFn = vi.fn((fn) => fn())

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://app.example.com/api',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 10000,
        recordCommandRetries: false,
      },
      undefined,
      {
        scheduleDelay: mockScheduleDelayFn,
      },
    )
    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {hello: 'world!'},
    })

    expect(recordRetry).not.toHaveBeenCalled()
  })

  test('records multiple retry events with correct attempt numbers', async () => {
    const rateLimitedResponse = {
      status: 200,
      errors: [
        {
          extensions: {
            code: '429',
          },
        } as any,
      ],
      headers: new Headers(),
    }

    const successResponse = {
      status: 200,
      data: {success: true},
      headers: new Headers(),
    }

    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new ClientError(rateLimitedResponse, {query: ''})
      })
      .mockImplementationOnce(() => {
        throw new ClientError(rateLimitedResponse, {query: ''})
      })
      .mockImplementation(() => {
        return Promise.resolve(successResponse)
      })

    const mockScheduleDelayFn = vi.fn((fn) => fn())

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://themes.example.com/upload',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 10000,
        recordCommandRetries: true,
      },
      undefined,
      {
        scheduleDelay: mockScheduleDelayFn,
      },
    )
    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {success: true},
    })

    expect(recordRetry).toHaveBeenCalledTimes(2)
    expect(recordRetry).toHaveBeenNthCalledWith(1, 'https://themes.example.com/upload', 'http-retry-1:can-retry:')
    expect(recordRetry).toHaveBeenNthCalledWith(2, 'https://themes.example.com/upload', 'http-retry-2:can-retry:')
  })

  test('records retry events for too many requests status', async () => {
    const rateLimitedResponse = {
      status: 200,
      errors: [
        {
          extensions: {
            code: '429',
          },
        } as any,
      ],
      headers: new Headers(),
    }

    const successResponse = {
      status: 200,
      data: {authenticated: true},
      headers: new Headers(),
    }

    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new ClientError(rateLimitedResponse, {query: ''})
      })
      .mockImplementation(() => {
        return Promise.resolve(successResponse)
      })

    const mockScheduleDelayFn = vi.fn((fn) => fn())

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://themes.example.com/auth',
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 10000,
        recordCommandRetries: true,
      },
      undefined,
      {
        scheduleDelay: mockScheduleDelayFn,
      },
    )
    await vi.runAllTimersAsync()

    await expect(result).resolves.toEqual({
      headers: expect.anything(),
      status: 200,
      data: {authenticated: true},
    })

    expect(recordRetry).toHaveBeenCalledTimes(1)
    expect(recordRetry).toHaveBeenCalledWith('https://themes.example.com/auth', 'http-retry-1:can-retry:')
  })
})

function throttledError(headers: Record<string, string> = {}): ClientError {
  return new ClientError(
    {
      status: 200,
      errors: [new GraphQLError('Throttled', {extensions: {code: 'THROTTLED'}})],
      headers: new Headers(headers),
    },
    {query: ''},
  )
}

describe('isTransientNetworkError', () => {
  test('identifies transient network errors that should be retried', () => {
    const transientErrors = [
      'socket hang up',
      'ECONNRESET',
      'ECONNABORTED',
      'ENOTFOUND',
      'ENETUNREACH',
      'network socket disconnected',
      'ETIMEDOUT',
      'ECONNREFUSED',
      'EAI_AGAIN',
      'EPIPE',
      'the operation was aborted',
      'timeout occurred',
      'premature close',
      'getaddrinfo ENOTFOUND',
    ]

    for (const errorMsg of transientErrors) {
      expect(isTransientNetworkError(new Error(errorMsg))).toBe(true)
    }
  })

  test('identifies blank reason network errors', () => {
    const blankReasonErrors = [
      'request to https://example.com failed, reason:',
      'request to https://example.com failed, reason:   ',
      'request to https://example.com failed, reason:\n\t',
    ]

    for (const errorMsg of blankReasonErrors) {
      expect(isTransientNetworkError(new Error(errorMsg))).toBe(true)
    }
  })

  test('does not identify certificate errors as transient (should not be retried)', () => {
    const permanentErrors = [
      'certificate has expired',
      'cert verification failed',
      'TLS handshake failed',
      'SSL certificate problem',
      "Hostname/IP does not match certificate's altnames",
    ]

    for (const errorMsg of permanentErrors) {
      expect(isTransientNetworkError(new Error(errorMsg))).toBe(false)
    }
  })

  test('does not identify non-network errors as transient', () => {
    const nonNetworkErrors = [
      'Invalid JSON',
      'Syntax error',
      'undefined is not a function',
      'request failed with status 500',
    ]

    for (const errorMsg of nonNetworkErrors) {
      expect(isTransientNetworkError(new Error(errorMsg))).toBe(false)
    }
  })

  test('returns false for non-Error objects', () => {
    expect(isTransientNetworkError('string error')).toBe(false)
    expect(isTransientNetworkError(null)).toBe(false)
    expect(isTransientNetworkError(undefined)).toBe(false)
    expect(isTransientNetworkError({message: 'ENOTFOUND'})).toBe(false)
  })
})

describe('isNetworkError', () => {
  test('identifies all transient network errors', () => {
    const transientErrors = ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'socket hang up', 'premature close']

    for (const errorMsg of transientErrors) {
      expect(isNetworkError(new Error(errorMsg))).toBe(true)
    }
  })

  test('identifies permanent network errors (certificate/TLS/SSL)', () => {
    const permanentErrors = [
      'certificate has expired',
      'cert verification failed',
      'TLS handshake failed',
      'SSL certificate problem',
      "Hostname/IP does not match certificate's altnames",
      'unable to verify the first certificate',
      'self signed certificate in certificate chain',
    ]

    for (const errorMsg of permanentErrors) {
      expect(isNetworkError(new Error(errorMsg))).toBe(true)
    }
  })

  test('does not identify non-network errors', () => {
    const nonNetworkErrors = [
      'Invalid JSON',
      'Syntax error',
      'undefined is not a function',
      'request failed with status 500',
    ]

    for (const errorMsg of nonNetworkErrors) {
      expect(isNetworkError(new Error(errorMsg))).toBe(false)
    }
  })

  test('returns false for non-Error objects', () => {
    expect(isNetworkError('string error')).toBe(false)
    expect(isNetworkError(null)).toBe(false)
    expect(isNetworkError(undefined)).toBe(false)
    expect(isNetworkError({message: 'certificate error'})).toBe(false)
  })
})

describe('retryAwareRequest with transient server errors', () => {
  const internalServerErrorResponse = {
    status: 200,
    errors: [
      {
        message: 'Internal error. Looks like something went wrong on our end.',
        extensions: {code: 'INTERNAL_SERVER_ERROR', requestId: 'request-id'},
      } as any,
    ],
    headers: new Headers(),
  }
  const okResponse = {status: 200, data: {hello: 'world!'}, headers: new Headers()}

  test('retries INTERNAL_SERVER_ERROR and records each attempt when enabled', async () => {
    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new ClientError(internalServerErrorResponse, {query: ''})
      })
      .mockImplementationOnce(() => {
        throw new ClientError(internalServerErrorResponse, {query: ''})
      })
      .mockImplementationOnce(() => Promise.resolve(okResponse))
    const mockScheduleDelayFn = vi.fn((fn, _delay) => fn())

    const result = await retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com',
        useNetworkLevelRetry: false,
        retryTransientServerErrors: true,
        recordCommandRetries: true,
      },
      undefined,
      {scheduleDelay: mockScheduleDelayFn},
    )

    expect(result).toEqual(okResponse)
    expect(mockRequestFn).toHaveBeenCalledTimes(3)
    expect(recordRetry).toHaveBeenCalledWith('https://example.com', 'http-retry-1:transient-server-error:')
    expect(recordRetry).toHaveBeenCalledWith('https://example.com', 'http-retry-2:transient-server-error:')
  })

  test('preserves jittered throttling and the separate transient retry budget for mixed failures', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const serverError = new ClientError(internalServerErrorResponse, {query: ''})
    const mockRequestFn = vi
      .fn()
      .mockRejectedValueOnce(throttledError())
      .mockRejectedValueOnce(serverError)
      .mockRejectedValueOnce(serverError)
      .mockRejectedValueOnce(throttledError())
      .mockRejectedValueOnce(serverError)
      .mockRejectedValueOnce(serverError)
    const mockScheduleDelayFn = vi.fn((fn, _delay) => fn())

    await expect(
      retryAwareRequest(
        {
          request: mockRequestFn,
          url: 'https://example.com',
          useNetworkLevelRetry: false,
          retryTransientServerErrors: true,
        },
        undefined,
        {scheduleDelay: mockScheduleDelayFn},
      ),
    ).rejects.toBe(serverError)

    expect(mockRequestFn).toHaveBeenCalledTimes(6)
    expect(mockScheduleDelayFn.mock.calls.map(([, delay]) => delay)).toEqual([750, 1000, 2000, 6000, 4000])
  })

  test.each([503, 520])('retries HTTP %i gateway errors when retryTransientServerErrors is enabled', async (status) => {
    const gatewayErrorResponse = {status, headers: new Headers()}
    const mockRequestFn = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new ClientError(gatewayErrorResponse, {query: ''})
      })
      .mockImplementationOnce(() => Promise.resolve(okResponse))
    const mockScheduleDelayFn = vi.fn((fn, _delay) => fn())

    const result = await retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com',
        useNetworkLevelRetry: false,
        retryTransientServerErrors: true,
      },
      undefined,
      {scheduleDelay: mockScheduleDelayFn},
    )

    expect(result).toEqual(okResponse)
    expect(mockRequestFn).toHaveBeenCalledTimes(2)
  })

  test('gives up after 3 retries of a transient server error, even when the overall retry limit is higher', async () => {
    vi.useRealTimers()
    const mockRequestFn = vi.fn().mockImplementation(() => {
      throw new ClientError(internalServerErrorResponse, {query: ''})
    })
    const mockScheduleDelayFn = vi.fn((fn, _delay) => fn())

    const result = retryAwareRequest(
      {
        request: mockRequestFn,
        url: 'https://example.com',
        useNetworkLevelRetry: false,
        retryTransientServerErrors: true,
      },
      undefined,
      {scheduleDelay: mockScheduleDelayFn},
    )

    await expect(result).rejects.toThrowError(ClientError)
    expect(mockRequestFn).toHaveBeenCalledTimes(4)
    expect(mockScheduleDelayFn.mock.calls.map(([, delay]) => delay)).toEqual([1000, 2000, 4000])
  })
})

describe('simpleRequestWithDebugLog with hideUrlPathInDebugOutput', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('omits the raw transport error from retry debug output and retry analytics while keeping a safe error code', async () => {
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()

    const transientErrorWithCode = new FetchError(
      'request to https://registry.example/secret-token/package.tgz failed, reason: socket hang up',
      'system',
      {code: 'ECONNRESET', errno: -104, syscall: 'read'},
    )
    const transientErrorWithoutCode = new FetchError(
      'request to https://registry.example/secret-token/package.tgz failed, reason: socket hang up',
      'system',
    )

    const request = vi
      .fn()
      .mockRejectedValueOnce(transientErrorWithCode)
      .mockRejectedValueOnce(transientErrorWithoutCode)
      .mockResolvedValueOnce({status: 200, headers: new Headers()})

    const resultPromise = simpleRequestWithDebugLog({
      request,
      url: 'https://registry.example',
      hideUrlPathInDebugOutput: true,
      useNetworkLevelRetry: true,
      maxRetryTimeMs: 10000,
      recordCommandRetries: true,
    })

    await vi.runAllTimersAsync()
    await expect(resultPromise).resolves.toEqual({status: 200, headers: expect.anything()})

    expect(mockOutput.debug()).toContain(
      'Retrying request to https://registry.example due to network error (code: ECONNRESET)',
    )
    expect(mockOutput.debug()).toContain('Retrying request to https://registry.example due to network error\n')
    expect(mockOutput.debug()).toContain('Request to https://registry.example completed in ')
    expect(mockOutput.debug()).not.toContain('secret-token')
    expect(recordRetry).toHaveBeenNthCalledWith(1, 'https://registry.example', 'network-retry:ECONNRESET')
    expect(recordRetry).toHaveBeenNthCalledWith(2, 'https://registry.example', 'network-retry:network-error')
  })

  test('logs non-URL display text without reparsing it through sanitizeURL', async () => {
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()

    const result = await simpleRequestWithDebugLog({
      request: async () => ({status: 200, headers: new Headers()}),
      url: '<redacted>',
      hideUrlPathInDebugOutput: true,
      useNetworkLevelRetry: false,
    })

    expect(result.status).toBe(200)
    expect(mockOutput.debug()).toContain('Request to <redacted> completed in ')
  })
})

describe('isTransientServerError', () => {
  test('does not identify other errors', () => {
    const accessDenied = new ClientError(
      {status: 200, errors: [{message: 'Access denied', extensions: {code: 'ACCESS_DENIED'}} as any]},
      {query: ''},
    )
    expect(isTransientServerError(accessDenied)).toBe(false)
    expect(isTransientServerError(new ClientError({status: 500}, {query: ''}))).toBe(false)
    expect(isTransientServerError(new Error('INTERNAL_SERVER_ERROR'))).toBe(false)
    expect(isTransientServerError(undefined)).toBe(false)
  })
})

describe('simpleRequestWithDebugLog', () => {
  test('masks sensitive query parameters in network-retry debug output, retry analytics, and thrown errors', async () => {
    vi.useRealTimers()
    vi.mocked(recordRetry).mockClear()
    const mockOutput = mockAndCaptureOutput()
    mockOutput.clear()
    const signedURL = 'https://storage.example/app-bundle.br?X-Goog-Expires=3600&X-Goog-Signature=upload-signature'
    const mockRequestFn = vi.fn().mockRejectedValue(new Error(`request to ${signedURL} failed, reason: socket hang up`))

    let thrownError: unknown
    try {
      await simpleRequestWithDebugLog({
        request: mockRequestFn,
        url: signedURL,
        useNetworkLevelRetry: true,
        maxRetryTimeMs: 100,
        recordCommandRetries: true,
      })
      // eslint-disable-next-line no-catch-all/no-catch-all
    } catch (error) {
      thrownError = error
    }

    expect(thrownError).toBeInstanceOf(Error)
    const error = thrownError as Error
    expect(error.message).toContain('X-Goog-Signature=****')
    expect(error.message).not.toContain('upload-signature')
    expect(error.stack ?? '').not.toContain('upload-signature')
    expect(mockOutput.debug()).toContain('X-Goog-Signature=****')
    expect(mockOutput.debug()).not.toContain('upload-signature')
    expect(recordRetry).toHaveBeenCalled()
    for (const call of vi.mocked(recordRetry).mock.calls) {
      expect(call.join(' ')).not.toContain('upload-signature')
    }
  })
})
