import {
  EVENT_COLLECTOR_MAX_REQUEST_BYTES,
  EVENT_COLLECTOR_URL,
  eventCollectorRequestBody,
  publishEventCollectorEvent,
  sendsToTestDestination,
} from './index.js'
import {buildEventEnvelope} from './envelope.js'
import {commandEventSource, bytes} from './test-helpers.js'
import {mockAndCaptureOutput} from '../../../../public/node/testing/output.js'
import * as http from '../../../../public/node/http.js'
import {afterEach, describe, expect, test, vi} from 'vitest'

vi.mock('../../../../public/node/http.js')

describe('sendsToTestDestination', () => {
  test.each([
    ['marks a run in development mode', {SHOPIFY_CLI_ENV: 'development'}, true],
    ['marks a run against local services', {SHOPIFY_SERVICE_ENV: 'local'}, true],
    ['does not mark a production run', {SHOPIFY_CLI_ENV: 'production', SHOPIFY_SERVICE_ENV: 'production'}, false],
    ['does not mark a run with neither variable set', {}, false],
  ])('%s', (_, env, expected) => {
    expect(sendsToTestDestination(env)).toBe(expected)
  })
})

describe('publishEventCollectorEvent', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test('sends the event to the collector as a batch of one, with no retry and a timeout of 5 seconds', async () => {
    // Given
    vi.stubEnv('SHOPIFY_CLI_ENV', 'production')
    vi.mocked(http.fetch).mockResolvedValue({status: 200} as Awaited<ReturnType<typeof http.fetch>>)
    const source = commandEventSource({command: 'app deploy'})

    // When
    const result = await publishEventCollectorEvent(source)

    // Then
    expect(result).toEqual({type: 'ok'})
    expect(http.fetch).toHaveBeenCalledWith(
      EVENT_COLLECTOR_URL,
      {
        method: 'POST',
        body: JSON.stringify({events: [buildEventEnvelope(source)]}),
        headers: {'Content-Type': 'application/json; charset=utf-8'},
      },
      {useNetworkLevelRetry: false, useAbortSignal: true, timeoutMs: 5000},
    )
  })

  test.each([
    ['in development mode', {SHOPIFY_CLI_ENV: 'development'}, 'app versions list'],
    ['against local services', {SHOPIFY_CLI_ENV: 'production', SHOPIFY_SERVICE_ENV: 'local'}, 'app env show'],
  ])('marks the event for the test destination %s', async (_, env, command) => {
    // Given
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
    vi.mocked(http.fetch).mockResolvedValue({status: 200} as Awaited<ReturnType<typeof http.fetch>>)

    // When
    await publishEventCollectorEvent(commandEventSource({command}))

    // Then
    expect(vi.mocked(http.fetch).mock.calls[0]![1]!.headers).toEqual({
      'Content-Type': 'application/json; charset=utf-8',
      'X-Event-Destination': 'test',
    })
  })

  test('does not mark the event for the test destination in a production run', async () => {
    // Given
    vi.stubEnv('SHOPIFY_CLI_ENV', 'production')
    vi.stubEnv('SHOPIFY_SERVICE_ENV', 'production')
    vi.mocked(http.fetch).mockResolvedValue({status: 200} as Awaited<ReturnType<typeof http.fetch>>)

    // When
    await publishEventCollectorEvent(commandEventSource({command: 'app env pull'}))

    // Then
    expect(vi.mocked(http.fetch).mock.calls[0]![1]!.headers).not.toHaveProperty('X-Event-Destination')
  })

  test('returns an error when the collector rejects the event', async () => {
    // Given
    vi.mocked(http.fetch).mockResolvedValue({status: 400, statusText: 'Bad Request'} as Awaited<
      ReturnType<typeof http.fetch>
    >)
    const outputMock = mockAndCaptureOutput()

    // When
    const result = await publishEventCollectorEvent(commandEventSource({command: 'app info'}))

    // Then
    expect(result).toEqual({
      type: 'error',
      message: 'Failed to report usage analytics to the event collector: 400 Bad Request',
    })
    expect(outputMock.debug()).toContain('Failed to report usage analytics to the event collector: 400 Bad Request')
  })

  test('returns an error when the request fails', async () => {
    // Given
    vi.mocked(http.fetch).mockRejectedValue(new Error('The operation was aborted'))

    // When
    const result = await publishEventCollectorEvent(commandEventSource({command: 'app build'}))

    // Then
    expect(result).toEqual({
      type: 'error',
      message: 'Failed to report usage analytics to the event collector: The operation was aborted',
    })
  })

  test('sends a command at most once', async () => {
    // Given
    vi.mocked(http.fetch).mockResolvedValue({status: 200} as Awaited<ReturnType<typeof http.fetch>>)
    const source = commandEventSource({command: 'app release'})

    // When
    const first = await publishEventCollectorEvent(source)
    const second = await publishEventCollectorEvent(source)

    // Then
    expect(first).toEqual({type: 'ok'})
    expect(second).toEqual({type: 'ok'})
    expect(http.fetch).toHaveBeenCalledOnce()
  })
})

describe('the size of the request', () => {
  const largeList = (length: number) =>
    JSON.stringify(Array.from({length}, (_, index) => `${index}-`.padEnd(128, '\u65E5')))
  const oversizedDeploySource = (command: string) =>
    commandEventSource({
      command,
      cmd_dev_tunnel_type: undefined,
      app_scopes: largeList(500),
      cmd_deploy_config_modules_breakdown: largeList(200),
      cmd_deploy_config_modules_updated: largeList(200),
      cmd_deploy_config_modules_added: largeList(200),
      cmd_deploy_config_modules_deleted: largeList(200),
    })

  test('sends an event within the limit unchanged', () => {
    // Given
    const source = commandEventSource()

    // When
    const body = eventCollectorRequestBody(source)

    // Then
    expect(body).toBe(JSON.stringify({events: [buildEventEnvelope(source)]}))
  })

  test('has no request body when the event is too large', () => {
    // Given
    const source = oversizedDeploySource('app deploy')
    expect(bytes(JSON.stringify({events: [buildEventEnvelope(source)]}))).toBeGreaterThan(
      EVENT_COLLECTOR_MAX_REQUEST_BYTES,
    )

    // When
    const body = eventCollectorRequestBody(source)

    // Then
    expect(body).toBeUndefined()
  })

  test('does not send an event that is too large', async () => {
    // Given
    vi.mocked(http.fetch).mockResolvedValue({status: 200} as Awaited<ReturnType<typeof http.fetch>>)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    const result = await publishEventCollectorEvent(oversizedDeploySource('app function run'))

    // Then
    const message = 'Command event not sent to the event collector: it is larger than 300000 bytes'
    expect(result).toEqual({type: 'error', message})
    expect(outputMock.debug()).toContain(message)
    expect(http.fetch).not.toHaveBeenCalled()
  })
})
