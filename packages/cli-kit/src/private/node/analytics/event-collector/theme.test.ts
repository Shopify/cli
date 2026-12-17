import {buildCliCommandEvent} from './command-event.js'
import {EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES} from './theme.js'
import {
  commandEventSource,
  Theme,
  bytes,
  builtTheme,
  themeEvents,
  largeThemeEvents,
  themeErrors,
  themeRetries,
  themeTimings,
  sizedThemeSource,
  themeLists,
  themeRecordBytes,
  builtRecords,
} from './test-helpers.js'
import {compileData, recordError, recordEvent, recordRetry, reset as resetRuntimeData} from '../storage.js'
import {describe, expect, test, vi} from 'vitest'

vi.mock('../../../../public/node/http.js')
describe('the runtime records of a theme command', () => {
  const themeSource = (records: {timings?: unknown; errors?: unknown; retries?: unknown; events?: unknown}) =>
    commandEventSource({
      command: 'theme dev',
      cmd_all_topic: 'theme',
      cmd_theme_timings: records.timings === undefined ? undefined : JSON.stringify(records.timings),
      cmd_theme_errors: records.errors === undefined ? undefined : JSON.stringify(records.errors),
      cmd_theme_retries: records.retries === undefined ? undefined : JSON.stringify(records.retries),
      cmd_theme_events: records.events === undefined ? undefined : JSON.stringify(records.events),
    })

  test('lists each kind of record with its count', () => {
    // Given
    const source = themeSource({
      timings: [{event: 'theme-service:upload', duration: 1250}],
      errors: [{category: 'LIQUID', message: 'Unknown tag "render2"', timestamp: 1767225600000}],
      retries: [
        {
          url: 'https://example.myshopify.com/admin/api/graphql.json',
          operation: 'http-retry-2:status:',
          attempts: 2,
          timestamp: 1767225601000,
        },
      ],
      events: [
        {name: 'timing:start:theme-service:upload', timestamp: 1767225598750},
        {name: 'timing:end:theme-service:upload', timestamp: 1767225600000},
      ],
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toEqual({
      timing_count: 1,
      error_count: 1,
      retry_count: 1,
      event_count: 2,
      events: [
        {name: 'timing:start:theme-service:upload', occurred_at: '2025-12-31T23:59:58.750Z'},
        {name: 'timing:end:theme-service:upload', occurred_at: '2026-01-01T00:00:00.000Z'},
      ],
      errors: [
        {category: 'CATEGORY_LIQUID', message: 'Unknown tag "render2"', occurred_at: '2026-01-01T00:00:00.000Z'},
      ],
      retries: [
        {
          url: 'https://example.myshopify.com/admin/api/graphql.json',
          operation: 'http-retry-2:status:',
          attempts: 2,
          occurred_at: '2026-01-01T00:00:01.000Z',
        },
      ],
      timings: [{step: 'theme-service:upload', duration_ms: '1250'}],
    })
  })

  test.each([
    ['LIQUID', 'CATEGORY_LIQUID'],
    ['THEME_CHECK', 'CATEGORY_THEME_CHECK'],
    ['NETWORK', 'CATEGORY_NETWORK'],
    ['FILE_SYSTEM', 'CATEGORY_FILE_SYSTEM'],
    ['AUTHENTICATION', 'CATEGORY_AUTHENTICATION'],
    ['VALIDATION', 'CATEGORY_VALIDATION'],
    ['PERMISSION', 'CATEGORY_PERMISSION'],
    ['RATE_LIMIT', 'CATEGORY_RATE_LIMIT'],
    ['JSON', 'CATEGORY_JSON'],
    ['UNKNOWN', 'CATEGORY_UNKNOWN'],
    ['SOMETHING_NEW', 'CATEGORY_UNKNOWN'],
  ])('records the error category %s as %s', (category, enumName) => {
    // Given
    const source = themeSource({errors: [{category, message: 'Failed', timestamp: 1767225600000}]})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toHaveProperty(['errors', 0, 'category'], enumName)
  })

  test('leaves out the records it cannot use and keeps the counts of the recorded lists', () => {
    // Given
    const source = themeSource({
      timings: [{duration: 10}, 'theme-service:upload', {event: 'theme-service:sync', duration: 'fast'}],
      errors: [{timestamp: 1767225600000}, {message: 'No category'}, null],
      retries: [{attempts: 3}, {url: 'https://example.com/', attempts: -1, timestamp: Number.MAX_SAFE_INTEGER}],
      events: [{name: ''}, {name: 'theme-command:start', timestamp: '2026-01-01'}, 42],
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toEqual({
      timing_count: 3,
      error_count: 3,
      retry_count: 2,
      event_count: 3,
      events: [{name: 'theme-command:start'}],
      errors: [{message: 'No category'}],
      retries: [{url: 'https://example.com/', attempts: 0}],
      timings: [{step: 'theme-service:sync'}],
    })
  })

  test('sends no theme detail when the records do not parse', () => {
    // Given
    const source = commandEventSource({
      command: 'theme dev',
      cmd_all_topic: 'theme',
      cmd_theme_timings: '{',
      cmd_theme_errors: JSON.stringify({category: 'LIQUID'}),
      cmd_theme_events: '',
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toBeUndefined()
  })

  test.each([
    ['timings', 'timing_count', (index: number) => ({event: `theme-service:step-${index}`, duration: index})],
    ['errors', 'error_count', (index: number) => ({category: 'JSON', message: `Error ${index}`, timestamp: index})],
    [
      'retries',
      'retry_count',
      (index: number) => ({url: `https://example.com/${index}`, operation: 'http-retry-1:status:', attempts: 1}),
    ],
    ['events', 'event_count', (index: number) => ({name: `timing:start:step-${index}`, timestamp: index})],
  ] as const)('keeps the newest 1,000 %s', (list, count, record) => {
    // Given
    const source = themeSource({[list]: Array.from({length: 1010}, (_, index) => record(index))})
    const builtRecord = (index: number) =>
      (buildCliCommandEvent(themeSource({[list]: [record(index)]})).theme_details as {[list: string]: unknown[]})[
        list
      ]![0]

    // When
    const event = buildCliCommandEvent(source)

    // Then
    const theme = event.theme_details as {[field: string]: unknown}
    expect(theme[count]).toBe(1010)
    const entries = theme[list] as unknown[]
    expect(entries).toHaveLength(1000)
    expect(entries[0]).toEqual(builtRecord(10))
    expect(entries[999]).toEqual(builtRecord(1009))
  })

  test('cuts every value to the bounds of the schema', () => {
    // Given
    const long = (length: number) => '\u00e9'.repeat(length + 10)
    const two = <T>(record: (index: number) => T) => [record(0), record(1)]
    const source = themeSource({
      timings: two((index) => ({event: `${index}:${long(64)}`, duration: index})),
      errors: two((index) => ({category: 'JSON', message: `${index}:${long(200)}`, timestamp: index})),
      retries: two((index) => ({
        url: `https://example.com/${index}:${long(2048)}`,
        operation: `${index}:${long(1024)}`,
        attempts: 1,
      })),
      events: two((index) => ({name: `${index}:${long(128)}`, timestamp: index})),
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    const theme = event.theme_details as {[list: string]: {[field: string]: string}[]}
    for (const [list, field, maxLength] of [
      ['timings', 'step', 64],
      ['errors', 'message', 200],
      ['retries', 'url', 2048],
      ['retries', 'operation', 1024],
      ['events', 'name', 128],
    ] as const) {
      expect(theme[list]).toHaveLength(2)
      expect(
        theme[list]![1]![field]!.startsWith(list === 'retries' && field === 'url' ? 'https://example.com/1:' : '1:'),
      ).toBe(true)
      expect([...theme[list]![1]![field]!]).toHaveLength(maxLength)
    }
  })

  test('sends home directories in error messages unchanged and only the kind of a network retry', () => {
    // Given
    const text =
      "ENOENT: no such file or directory, open '/Users/sample-user/theme' and 'C:\\Users\\Other Person\\theme'"
    const source = themeSource({
      errors: [{category: 'FILE_SYSTEM', message: text, timestamp: 1767225600000}],
      retries: [{url: 'https://example.com/home/page', operation: `network-retry:${text}`, attempts: 1}],
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toHaveProperty(['errors', 0, 'message'], text)
    expect(event.theme_details).toHaveProperty(['retries', 0, 'operation'], 'network-retry')
    expect(event.theme_details).toHaveProperty(['retries', 0, 'url'], 'https://example.com/home/page')
  })

  test('sends only the kind of operation for a network retry whose message quotes a URL', () => {
    // Given
    const message = 'request to https://example.com/admin/api/graphql.json?access_token=sample-token failed'
    const source = themeSource({
      retries: [
        {
          url: 'https://example.com/admin/api/graphql.json?access_token=sample-token',
          operation: `network-retry:${message}`,
          attempts: 2,
        },
        {url: 'https://example.com/admin/api/graphql.json', operation: 'http-retry-1:throttled:', attempts: 1},
      ],
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toHaveProperty('retries', [
      {url: 'https://example.com/admin/api/graphql.json', operation: 'network-retry', attempts: 2},
      {url: 'https://example.com/admin/api/graphql.json', operation: 'http-retry-1:throttled:', attempts: 1},
    ])
    expect(JSON.stringify(event)).not.toContain('sample-token')
  })

  test('replaces the half of a character that runtime storage cut off an error message', () => {
    // Given
    resetRuntimeData()
    try {
      recordError(new Error(`${'x'.repeat(199)}\u{1F600} in sections/header.liquid`))
      const source = themeSource(compileData())

      // When
      const event = buildCliCommandEvent(source)

      // Then
      const message = (event.theme_details as {errors: {message: string}[]}).errors[0]!.message
      expect(message).toBe(`${'x'.repeat(199)}\uFFFD`)
      expect(message.isWellFormed()).toBe(true)
    } finally {
      resetRuntimeData()
    }
  })

  test.each([
    ['a password', 'https://sample-user:sample-password@example.com/notify?token=sample-token'],
    ['a quote in its password', "https://sample-user:sample-pass'word@example.com/notify?token=sample-token"],
  ])(
    'sends the error of a failed request to a URL with %s without the credentials or the query',
    async (_, notifyUrl) => {
      // Given
      resetRuntimeData()
      try {
        // Node's fetch refuses a URL with credentials, and the error message quotes the URL.
        const error = await fetch(notifyUrl, {method: 'POST'}).catch((failure: unknown) => failure)
        recordError(error)
        const source = themeSource(compileData())

        // When
        const event = buildCliCommandEvent(source)

        // Then
        const message = (event.theme_details as {errors: {message: string}[]}).errors[0]!.message
        expect(message).toContain('https://example.com/notify')
        expect(JSON.stringify(event)).not.toMatch(/sample-pass|word@|sample-token/)
      } finally {
        resetRuntimeData()
      }
    },
  )

  test('replaces a URL that runtime storage cut at the end of an error message', () => {
    // Given
    resetRuntimeData()
    try {
      // Runtime storage keeps the first 200 code units of a message. The cut ends the three URLs inside the query,
      // inside the password, and after four digits of a numeric password. The last cut URL still parses, with a port.
      const prefix = `${'x'.repeat(150)} at `
      recordError(new Error(`${prefix}https://example.com/notify?token=sample-token-${'y'.repeat(50)}`))
      recordError(new Error(`${prefix}https://user:sample-password${'z'.repeat(50)}@example.com/notify`))
      const numericPasswordPrefix = `${'x'.repeat(200 - ' at https://user:1234'.length)} at `
      recordError(new Error(`${numericPasswordPrefix}https://user:1234567890@example.com/notify`))
      const source = themeSource(compileData())

      // When
      const event = buildCliCommandEvent(source)

      // Then
      const messages = (event.theme_details as {errors: {message: string}[]}).errors.map((entry) => entry.message)
      expect(messages).toEqual([`${prefix}<url>`, `${prefix}<url>`, `${numericPasswordPrefix}<url>`])
    } finally {
      resetRuntimeData()
    }
  })

  test('sends only the origin and path of a retried URL', () => {
    // Given
    const source = themeSource({
      retries: [
        {
          url: 'https://user:password@example.myshopify.com/admin/api/graphql.json?access_token=secret#frag',
          attempts: 2,
        },
      ],
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toHaveProperty(
      ['retries', 0, 'url'],
      'https://example.myshopify.com/admin/api/graphql.json',
    )
  })

  test.each([
    ['a value that is not a URL', 'example.com/admin?access_token=secret'],
    ['a URL that is not HTTP or HTTPS', 'file:///Users/sample-user/theme/config.json'],
  ])('leaves out the URL of a retry when it is %s', (_, url) => {
    // Given
    const source = themeSource({
      retries: [
        {url, operation: 'http-retry-1:status:', attempts: 1},
        {url, attempts: 1},
      ],
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toHaveProperty('retry_count', 2)
    expect(event.theme_details).toHaveProperty('retries', [{operation: 'http-retry-1:status:', attempts: 1}])
  })

  test.each([
    [
      'an error name keeps only its category',
      'error:file_system:enoent-no-such-file-or-directory-open-users-sample-user-the',
      'error:file_system',
    ],
    ['an error name with an empty message', 'error:network:', 'error:network'],
    ['an error name with a category that is not known', 'error:users-sample-user:failed', 'error:unknown'],
    [
      'a network retry name keeps only the kind of operation',
      'retry:network-retry:EACCES /Users/sample-user/.config/x:attempt:2',
      'retry:network-retry:attempt:2',
    ],
    [
      'a network retry message that holds colons and an attempt',
      'retry:network-retry:failed: retry:x:attempt:3, see /Users/sample-user:attempt:4',
      'retry:network-retry:attempt:4',
    ],
    [
      'an HTTP retry name keeps why it was retried',
      'retry:http-retry-2:throttled::attempt:2',
      'retry:http-retry-2:throttled:attempt:2',
    ],
    [
      'a retry name with a fixed operation',
      'retry:device-authorization-gateway-error:attempt:1',
      'retry:device-authorization-gateway-error:attempt:1',
    ],
    [
      'a retry operation that holds an attempt',
      'retry:sync:attempt:3 of 5:attempt:2',
      'retry:sync:attempt:3 of 5:attempt:2',
    ],
    [
      'a home directory in a retry operation unchanged',
      'retry:upload /Users/sample-user/theme:attempt:3',
      'retry:upload /Users/sample-user/theme:attempt:3',
    ],
    [
      'a home directory in another event unchanged',
      'theme-dev:/Users/sample-user/theme',
      'theme-dev:/Users/sample-user/theme',
    ],
    ['nothing from other events', 'theme-service:home-page:users-list', 'theme-service:home-page:users-list'],
  ])('sends %s', (_, name, sent) => {
    // Given
    const source = themeSource({events: [{name, timestamp: 1767225600000}]})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toHaveProperty(['events', 0, 'name'], sent)
  })

  test('cuts a long retry operation in an event name and keeps the attempt', () => {
    // Given
    const source = themeSource({events: [{name: `retry:${'a'.repeat(300)}:attempt:12`, timestamp: 1767225600000}]})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.theme_details).toHaveProperty(['events', 0, 'name'], `retry:${'a'.repeat(111)}:attempt:12`)
    expect([...(event.theme_details as {events: {name: string}[]}).events[0]!.name]).toHaveLength(128)
  })

  test('sends an error or a retry entry for each error or retry name the runtime records', () => {
    // Given
    resetRuntimeData()
    try {
      recordError(new Error("ENOENT: no such file or directory, open '/Users/sample-user/theme/config.json'"))
      recordError(new Error('Liquid syntax error: Unknown tag in sections/header.liquid'))
      recordRetry('https://example.com/a', 'network-retry:socket hang up: retry:attempt:9')
      recordRetry('https://example.com/a', 'network-retry:socket hang up: retry:attempt:9')
      recordRetry('https://example.com/b', 'http-retry-1:throttled:')
      recordRetry('https://example.com/c', 'device-authorization-gateway-error')
      recordEvent('theme-dev:started')
      const recorded = compileData()
      const source = themeSource(recorded)
      const monorailEvents = source.public.cmd_theme_events

      // When
      const event = buildCliCommandEvent(source)

      // Then
      const theme = event.theme_details as {
        events: {name: string}[]
        errors: {category: string; message: string}[]
        retries: {operation: string; attempts: number}[]
      }
      const names = theme.events.map((entry) => entry.name)
      expect(names).toEqual([
        'error:json',
        'error:liquid',
        'retry:network-retry:attempt:1',
        'retry:network-retry:attempt:2',
        'retry:http-retry-1:throttled:attempt:1',
        'retry:device-authorization-gateway-error:attempt:1',
        'theme-dev:started',
      ])
      for (const name of names) {
        const error = /^error:(.+)$/.exec(name)
        if (error) {
          expect(theme.errors).toContainEqual(
            expect.objectContaining({category: `CATEGORY_${error[1]!.toUpperCase()}`}),
          )
        }
        const retry = /^retry:(.+):attempt:(\d+)$/.exec(name)
        if (retry) {
          const kind = (operation: string) => operation.replace(/:$/, '')
          expect(
            theme.retries.some((entry) => kind(entry.operation) === retry[1] && entry.attempts === Number(retry[2])),
          ).toBe(true)
        }
      }
      expect(theme.errors.map((entry) => entry.message)).toEqual([
        "ENOENT: no such file or directory, open '/Users/sample-user/theme/config.json'",
        'Liquid syntax error: Unknown tag in sections/header.liquid',
      ])
      expect(theme.retries.map((entry) => entry.operation)).toContain('network-retry')
      expect(JSON.stringify(theme.retries)).not.toContain('socket hang up')
      expect(source.public.cmd_theme_events).toBe(monorailEvents)
      expect(source.public.cmd_theme_events).toContain('error:json:enoent')
      expect(source.public.cmd_theme_events).toContain('retry:network-retry:socket hang up')
    } finally {
      resetRuntimeData()
    }
  })
})

describe('the size budget of the theme records', () => {
  function expectNewestEntriesWithinBudget(theme: Theme, sent: unknown[], built: unknown[]): void {
    expect(sent.length).toBeGreaterThan(0)
    expect(sent.length).toBeLessThan(built.length)
    expect(sent).toEqual(built.slice(-sent.length))
    expect(themeRecordBytes(theme)).toBeLessThan(EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES)
    const nextOldest = built[built.length - sent.length - 1]
    expect(themeRecordBytes(theme) + bytes(JSON.stringify(nextOldest)) + 1).toBeGreaterThanOrEqual(
      EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES,
    )
  }

  function errorsMeasuring(target: number): {message: string}[] {
    const errors = themeErrors(750, 140)
    let missing =
      target - themeRecordBytes(builtTheme(sizedThemeSource({errors, events: [], retries: [], timings: []})))
    for (const error of errors) {
      const added = Math.min(missing, 200 - error.message.length)
      error.message = error.message.padEnd(error.message.length + added, 'x')
      missing -= added
    }
    expect(missing).toBe(0)
    return errors
  }

  test('keeps theme records under the budget unchanged', () => {
    // Given
    const records = {
      events: themeEvents(500, (index) => `timing:start:step-${index}`),
      errors: themeErrors(300, 200),
      retries: themeRetries(100, 100),
      timings: themeTimings(500),
    }

    // When
    const theme = builtTheme(sizedThemeSource(records))

    // Then
    expect(themeRecordBytes(theme)).toBeLessThan(EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES)
    for (const list of themeLists) {
      expect(theme[list]).toEqual(builtRecords(list, records[list]))
    }
  })

  test('leaves out as few of the oldest theme events as it must, and keeps their count', () => {
    // Given
    const events = largeThemeEvents()
    const source = sizedThemeSource({events})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    const theme = event.theme_details as Theme
    expect(theme.event_count).toBe(1000)
    expectNewestEntriesWithinBudget(theme, theme.events as unknown[], builtRecords('events', events))
    expect(theme.errors).toEqual(builtRecords('errors', themeErrors(2, 40)))
    expect(theme.retries).toEqual(builtRecords('retries', themeRetries(2, 40)))
    expect(theme.timings).toEqual(builtRecords('timings', themeTimings(2)))
  })

  test('keeps the theme records at one byte under the budget, and leaves out the oldest at the budget', () => {
    // Given
    const under = errorsMeasuring(EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES - 1)
    const at = under.map((error) => ({...error}))
    at[at.length - 1]!.message += 'x'
    const empty = {events: [], retries: [], timings: []}

    // When
    const themeUnder = builtTheme(sizedThemeSource({...empty, errors: under}))
    const themeAt = builtTheme(sizedThemeSource({...empty, errors: at}))

    // Then
    expect(themeRecordBytes(themeUnder)).toBe(EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES - 1)
    expect(themeUnder.errors).toHaveLength(750)
    const built = builtRecords('errors', at)
    expect(themeAt.errors).toEqual(built.slice(1))
    expect(themeRecordBytes(themeAt) + bytes(JSON.stringify(built[0])) + 1).toBe(
      EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES,
    )
    expect(themeAt.error_count).toBe(750)
  })

  test('measures the budget in bytes, not in characters', () => {
    // Given: each name has 60 four-byte characters, so the events exceed the budget in bytes but not in code units.
    const events = themeEvents(1000, (index) => `${index}:${'\u{1F600}'.repeat(60)}`)
    const source = sizedThemeSource({events})
    const built = builtRecords('events', events)
    expect(JSON.stringify(built).length).toBeLessThan(EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES)

    // When
    const theme = builtTheme(source)

    // Then
    expectNewestEntriesWithinBudget(theme, theme.events as unknown[], built)
  })

  test('leaves out every theme event before any retry', () => {
    // Given
    const retries = themeRetries(1000, 400)
    const source = sizedThemeSource({retries})

    // When
    const theme = builtTheme(source)

    // Then
    expect(theme.events).toBeUndefined()
    expect(theme.event_count).toBe(2)
    expect(theme.retry_count).toBe(1000)
    expectNewestEntriesWithinBudget(theme, theme.retries as unknown[], builtRecords('retries', retries))
    expect(theme.errors).toEqual(builtRecords('errors', themeErrors(2, 40)))
    expect(theme.timings).toEqual(builtRecords('timings', themeTimings(2)))
  })

  test('leaves out events, then retries, then errors, and keeps the timings and every count', () => {
    // Given
    const records = {
      events: themeEvents(1000, (index) => `timing:start:step-${index}:`.padEnd(200, 'x')),
      retries: themeRetries(1000, 150),
      errors: themeErrors(1000, 200),
      timings: themeTimings(1000),
    }
    const source = sizedThemeSource(records)

    // When
    const event = buildCliCommandEvent(source)

    // Then
    const theme = event.theme_details as Theme
    expect(theme.events).toBeUndefined()
    expect(theme.retries).toBeUndefined()
    expectNewestEntriesWithinBudget(theme, theme.errors as unknown[], builtRecords('errors', records.errors))
    expect(theme.timings).toEqual(builtRecords('timings', records.timings))
    expect([theme.event_count, theme.retry_count, theme.error_count, theme.timing_count]).toEqual([
      1000, 1000, 1000, 1000,
    ])
  })
})
