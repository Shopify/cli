import {
  EVENT_COLLECTOR_MAX_REQUEST_BYTES,
  EVENT_COLLECTOR_URL,
  eventCollectorRequestBody,
  publishEventCollectorEvent,
  sendsToTestDestination,
} from './index.js'
import {buildCliCommandEvent} from './command-event.js'
import {buildEventEnvelope} from './envelope.js'
import {commandEventSource, bytes, sentEvent, builtTheme, largeThemeEvents, sizedThemeSource} from './test-helpers.js'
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
  function expectNewestEntriesThatFit(body: string, sent: unknown[], built: unknown[]): void {
    expect(sent.length).toBeGreaterThan(0)
    expect(sent.length).toBeLessThan(built.length)
    expect(sent).toEqual(built.slice(-sent.length))
    const nextOldest = built[built.length - sent.length - 1]
    expect(bytes(body) + bytes(JSON.stringify(nextOldest)) + 1).toBeGreaterThan(EVENT_COLLECTOR_MAX_REQUEST_BYTES)
  }

  const largeConfigFiles = JSON.stringify(
    Object.fromEntries(
      Array.from({length: 1000}, (_, index) => [
        `${index}-`.padEnd(100, 'a').concat('.toml'),
        `client-${index}`.padEnd(32, '0'),
      ]),
    ),
  )

  test('sends an event within the limit unchanged', () => {
    // Given
    const source = sizedThemeSource({})

    // When
    const body = eventCollectorRequestBody(source)

    // Then
    expect(body).toBe(JSON.stringify({events: [buildEventEnvelope(source)]}))
  })

  test('sends theme records at their budget in a request within the limit', () => {
    // Given
    const source = sizedThemeSource({events: largeThemeEvents()})

    // When
    const body = eventCollectorRequestBody(source)!

    // Then
    expect(body).toBe(JSON.stringify({events: [buildEventEnvelope(source)]}))
    expect(bytes(body)).toBeLessThan(EVENT_COLLECTOR_MAX_REQUEST_BYTES)
  })

  test('leaves out more of the oldest theme records when the rest of the event makes it too large', () => {
    // Given
    const source = sizedThemeSource({events: largeThemeEvents()}, {cmd_app_all_configs_clients: largeConfigFiles})
    const built = builtTheme(source)
    expect(bytes(JSON.stringify({events: [buildEventEnvelope(source)]}))).toBeGreaterThan(
      EVENT_COLLECTOR_MAX_REQUEST_BYTES,
    )

    // When
    const body = eventCollectorRequestBody(source)!

    // Then
    expect(bytes(body)).toBeLessThanOrEqual(EVENT_COLLECTOR_MAX_REQUEST_BYTES)
    const payload = sentEvent(body).payload
    const theme = payload.theme_details!
    expect(theme.event_count).toBe(1000)
    expectNewestEntriesThatFit(body, theme.events as unknown[], built.events as unknown[])
    expect(theme.errors).toEqual(built.errors)
    expect((payload.app_command as {config_files: unknown[]}).config_files).toHaveLength(1000)
  })

  const largeAppConfigFiles = Object.fromEntries(
    Array.from({length: 1000}, (_, index) => [
      `${String(index).padStart(4, '0')}-${'\u65E5'.repeat(120)}.toml`,
      '\u00E9'.repeat(64),
    ]),
  )
  const linkedConfigName = Object.keys(largeAppConfigFiles)[999]!

  test('leaves out the app configuration files last in name order, but not the linked one, and keeps their count', () => {
    // Given
    const source = commandEventSource({
      command: 'app dev',
      cmd_app_all_configs_clients: JSON.stringify(largeAppConfigFiles),
      cmd_app_linked_config_name: linkedConfigName,
    })
    const built = (buildCliCommandEvent(source).app_command as {config_files: {file_name: string}[]}).config_files
    expect(bytes(JSON.stringify({events: [buildEventEnvelope(source)]}))).toBeGreaterThan(
      EVENT_COLLECTOR_MAX_REQUEST_BYTES,
    )

    // When
    const body = eventCollectorRequestBody(source)!

    // Then
    expect(bytes(body)).toBeLessThanOrEqual(EVENT_COLLECTOR_MAX_REQUEST_BYTES)
    const appCommand = sentEvent(body).payload.app_command as {
      available_config_count: number
      config_files: {file_name: string; linked: boolean}[]
    }
    expect(appCommand.available_config_count).toBe(1000)
    const sent = appCommand.config_files
    const linked = sent[sent.length - 1]!
    expect(linked).toMatchObject({file_name: built[999]!.file_name, linked: true})
    const unlinked = sent.slice(0, -1)
    expect(unlinked.length).toBeGreaterThan(0)
    expect(unlinked).toEqual(built.slice(0, unlinked.length))
    const nextFile = built[unlinked.length]
    expect(bytes(body) + bytes(JSON.stringify(nextFile)) + 1).toBeGreaterThan(EVENT_COLLECTOR_MAX_REQUEST_BYTES)
  })

  // The request body always keeps the access scopes and the four lists of deployed configuration sections.
  const oversizedDeploySource = (command: string) => {
    const longList = (count: number) =>
      JSON.stringify(Array.from({length: count}, (_, index) => `${index}-${'\u65E5'.repeat(124)}`))
    return commandEventSource({
      command,
      cmd_dev_tunnel_type: undefined,
      app_scopes: longList(500),
      cmd_deploy_config_modules_breakdown: longList(200),
      cmd_deploy_config_modules_updated: longList(200),
      cmd_deploy_config_modules_added: longList(200),
      cmd_deploy_config_modules_deleted: longList(200),
      cmd_app_all_configs_clients: JSON.stringify(largeAppConfigFiles),
    })
  }

  test('has no request body when the event is too large without the theme records and the app configuration files', () => {
    // When
    const body = eventCollectorRequestBody(oversizedDeploySource('app deploy'))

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

  test('sends a large theme event without its oldest records', async () => {
    // Given
    vi.mocked(http.fetch).mockResolvedValue({status: 200} as Awaited<ReturnType<typeof http.fetch>>)
    const source = sizedThemeSource({events: largeThemeEvents()}, {cmd_app_all_configs_clients: largeConfigFiles})
    source.public.command = 'theme console'

    // When
    const result = await publishEventCollectorEvent(source)

    // Then
    expect(result).toEqual({type: 'ok'})
    const body = vi.mocked(http.fetch).mock.calls[0]![1]!.body as string
    expect(body).toBe(eventCollectorRequestBody(source))
    expect(bytes(body)).toBeLessThanOrEqual(EVENT_COLLECTOR_MAX_REQUEST_BYTES)
    expect((sentEvent(body).payload.theme_details!.events as unknown[]).length).toBeLessThan(1000)
  })
})
