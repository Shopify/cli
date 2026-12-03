import {logTypesForFilter} from './catalog.js'
import {prepareLogInput, resolveLogWindow, type LogInput} from './input.js'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

beforeEach(() => vi.useFakeTimers({toFake: ['Date'], now: new Date('2026-10-06T14:00:00Z')}))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

function window(input: Pick<LogInput, 'since' | 'until'> = {}) {
  return resolveLogWindow(prepareLogInput(input).window)
}

test('defaults to all supported types and a bounded shared limit', () => {
  expect(prepareLogInput({})).toMatchObject({
    types: [
      {backend: 'WEBHOOK'},
      {backend: 'GRAPHQL_REQUEST'},
      {backend: 'FUNCTION_RUN'},
      {backend: 'APP_EVENT'},
      {backend: 'APP_BILLING_EVENT'},
      {backend: 'REST_REQUEST'},
      {backend: 'SIDEKICK_EVENT'},
      {backend: 'UI_EXTENSION'},
    ],
    limit: 20,
    filters: [],
  })
  expect(prepareLogInput({type: ['graphql', 'graphql']}).types).toEqual([
    expect.objectContaining({backend: 'GRAPHQL_REQUEST'}),
  ])
})

test.each([
  [{}, 'none'],
  [{sort: 'timestamp'}, 'timestamp-asc'],
  [{sort: 'timestamp', order: 'asc'}, 'timestamp-asc'],
  [{sort: 'timestamp', order: 'desc'}, 'timestamp-desc'],
] satisfies [LogInput, string][])('resolves ordering for %j without sorting by default', (input, ordering) => {
  expect(prepareLogInput(input).ordering).toBe(ordering)
})

test('normalizes the store and sends exact predicates to the server before the limit', () => {
  vi.stubEnv('SHOPIFY_SERVICE_ENV', 'local')
  expect(
    prepareLogInput({
      type: ['webhook'],
      store: 'https://EXAMPLE.myshopify.com/admin',
      topic: 'orders/create',
      status: 'failure',
      'status-code': '500',
    }).filters,
  ).toEqual([
    {field: 'SHOP_MYSHOPIFY_DOMAIN', operator: 'EQUALS', value: 'example.myshopify.com'},
    {field: 'RESULT_STATUS', operator: 'EQUALS', value: 'FAILURE'},
    {field: 'TOPIC', operator: 'EQUALS', value: 'orders/create'},
    {field: 'STATUS_CODE', operator: 'EQUALS', value: '500'},
  ])
  expect(prepareLogInput({store: 'EXAMPLE'}).filters).toEqual([
    {field: 'SHOP_MYSHOPIFY_DOMAIN', operator: 'EQUALS', value: 'example.myshopify.com'},
  ])
})

test.each(['/invalid', 'https://example.myshopify.com/products', 'https://user:password@example.myshopify.com'])(
  'rejects invalid store %s with a coded input error and the shared guidance',
  (store) => {
    expect(() => prepareLogInput({store})).toThrowError(
      expect.objectContaining({
        code: 'invalid-argument',
        message: expect.stringContaining('Invalid store'),
        tryMessage: expect.stringContaining('Provide a store handle or Shopify store domain'),
      }),
    )
  },
)

test.each(['1hr', '1.5h', 'yesterday'])('invalid since %s explains both duration and timestamp forms', (since) => {
  expect(() => prepareLogInput({since})).toThrowError(
    expect.objectContaining({
      code: 'invalid-argument',
      message: expect.stringMatching(/positive integer duration.*whole-second RFC 3339 timestamp/),
    }),
  )
})

test('maps every GraphQL flag without assuming Admin API or parsing opaque values', () => {
  expect(
    prepareLogInput({
      type: ['graphql'],
      status: 'success',
      'operation-name': 'MyQuery',
      'operation-type': 'query',
      'request-id': 'opaque,request-id',
    }).filters,
  ).toEqual([
    {field: 'RESULT_STATUS', operator: 'EQUALS', value: 'SUCCESS'},
    {field: 'OPERATION_TYPE', operator: 'EQUALS', value: 'query'},
    {field: 'OPERATION_NAME', operator: 'EQUALS', value: 'MyQuery'},
    {field: 'REQUEST_ID', operator: 'EQUALS', value: 'opaque,request-id'},
  ])
})

test.each([
  [{type: ['graphql,webhook']}, 'Supported log types'],
  [{type: ['unsupported']}, 'Supported log types'],
  [{method: ' '}, 'nonempty'],
  [{'request-path': ' '}, 'nonempty'],
  [{'function-handle': ' '}, 'nonempty'],
  [{target: ' '}, 'nonempty'],
  [{'event-handle': ' '}, 'nonempty'],
  [{type: []}, 'at least one'],
  [{'status-code': '5xx'}, 'exact code'],
  [{topic: 'orders/*'}, 'slash-form'],
  [{store: 'custom.example.com'}, 'myshopify.com'],
  [{status: 'unknown'}, 'success or failure'],
  [{topic: ' '}, 'nonempty'],
  [{limit: 0}, '--limit'],
  [{limit: 1001}, '--limit'],
  [{limit: 1.5}, '--limit'],
  [{sort: 'id'}, '--sort'],
  [{sort: 'timestamp', order: 'ascending'}, '--order'],
  [{order: 'asc'}, '--order requires --sort'],
  [{order: 'desc'}, '--order requires --sort'],
] satisfies [LogInput, string][])('rejects unsupported query %j', (input, message) => {
  expect(() => prepareLogInput(input)).toThrow(message)
})

test('unsupported types list the supported selections', () => {
  expect(() => prepareLogInput({type: 'unsupported'})).toThrow(
    'Supported log types are webhook, graphql, function, app-event, app-billing-event, rest, sidekick, and ui-extension.',
  )
})

test('preserves exact REST filter values without normalizing methods or paths', () => {
  expect(
    prepareLogInput({type: 'rest', method: 'get', 'request-path': '/admin/api/products.json?ids=1,2'}),
  ).toMatchObject({
    types: [{name: 'rest', backend: 'REST_REQUEST'}],
    filters: [
      {field: 'METHOD', operator: 'EQUALS', value: 'get'},
      {field: 'REQUEST_PATH', operator: 'EQUALS', value: '/admin/api/products.json?ids=1,2'},
    ],
  })
})

test('preserves all AND filters even when their types do not overlap', () => {
  expect(
    prepareLogInput({type: ['webhook', 'graphql'], topic: 'orders/create', 'operation-name': 'MyQuery'}).filters,
  ).toEqual([
    {field: 'TOPIC', operator: 'EQUALS', value: 'orders/create'},
    {field: 'OPERATION_NAME', operator: 'EQUALS', value: 'MyQuery'},
  ])
  expect(prepareLogInput({type: ['graphql'], topic: 'orders/create'}).filters).toEqual([
    {field: 'TOPIC', operator: 'EQUALS', value: 'orders/create'},
  ])
})

test.each(['operation-name', 'function-handle', 'target', 'event-handle', 'method', 'request-path'] as const)(
  'enforces the byte limit without truncating --%s',
  (flag) => {
    const type = logTypesForFilter(flag)
    expect(prepareLogInput({type, [flag]: 'é'.repeat(512)}).filters[0]?.value).toBe('é'.repeat(512))
    expect(() => prepareLogInput({type, [flag]: 'é'.repeat(513)})).toThrow('1024 UTF-8 bytes')
  },
)

test.each([
  ['topic', '--topic needs a --type it applies to: --type webhook.'],
  ['operation-type', '--operation-type needs a --type it applies to: --type graphql.'],
  ['operation-name', '--operation-name needs a --type it applies to: --type graphql.'],
  ['function-handle', '--function-handle needs a --type it applies to: --type function.'],
  ['target', '--target needs a --type it applies to: --type function or --type ui-extension.'],
  ['event-handle', '--event-handle needs a --type it applies to: --type app-event or --type app-billing-event.'],
  ['method', '--method needs a --type it applies to: --type rest.'],
  ['request-path', '--request-path needs a --type it applies to: --type rest.'],
])('rejects --%s without --type', (flag, message) => {
  expect(() => prepareLogInput({[flag]: 'orders/create'})).toThrow(message)
})

test('accepts the filters that work across types without --type', () => {
  const input = prepareLogInput({store: 'example', status: 'failure', 'request-id': 'abc', 'status-code': '500'})
  expect(input.types).toHaveLength(8)
  expect(input.filters.map(({field}) => field)).toEqual([
    'SHOP_MYSHOPIFY_DOMAIN',
    'RESULT_STATUS',
    'STATUS_CODE',
    'REQUEST_ID',
  ])
})

test('anchors the default hour to the local clock truncated to whole seconds', () => {
  vi.setSystemTime(new Date('2026-10-06T14:02:03.987Z'))
  expect(window()).toEqual({
    since: '2026-10-06T13:02:03Z',
    until: '2026-10-06T14:02:03Z',
  })
})

test('normalizes whole-second offset inputs to UTC and makes since relative to until', () => {
  expect(window({until: '2026-10-06T09:30:00-04:00', since: '1h'})).toMatchObject({
    until: '2026-10-06T13:30:00Z',
    since: '2026-10-06T12:30:00Z',
  })
})

test('accepts windows at the API limits', () => {
  expect(window({since: '1d'})).toEqual({since: '2026-10-05T14:00:00Z', until: '2026-10-06T14:00:00Z'})
  expect(window({since: '2026-09-29T14:00:00Z', until: '2026-09-29T15:00:00Z'})).toEqual({
    since: '2026-09-29T14:00:00Z',
    until: '2026-09-29T15:00:00Z',
  })
  expect(window({until: '2026-10-06T14:01:00Z'})).toEqual({
    since: '2026-10-06T13:01:00Z',
    until: '2026-10-06T14:01:00Z',
  })
})

test.each([
  [{since: '8d'}, '--since must be within the last 7 days.'],
  [{since: '2026-09-29T13:59:59Z', until: '2026-09-29T14:30:00Z'}, '--since must be within the last 7 days.'],
  [{until: '2026-09-28T14:00:00Z'}, '--since must be within the last 7 days.'],
  [{since: '2d'}, '--since and --until must be at most 1 day apart (--until is the current time by default).'],
  [
    {since: '2026-10-04T14:00:00Z', until: '2026-10-05T14:00:01Z'},
    '--since and --until must be at most 1 day apart (--until is the current time by default).',
  ],
  [{until: '2026-10-06T14:01:01Z'}, '--until must not be more than 1 minute in the future.'],
] satisfies [LogInput, string][])(
  'rejects windows outside the API limits for %j with the flag to change',
  (input, message) => {
    expect(() => window(input)).toThrow(expect.objectContaining({code: 'invalid-argument', message}))
  },
)

test.each([
  {since: '0h'},
  {since: '-1h'},
  {since: '1.5h'},
  {since: '999999999999999999d'},
  {since: '100000000000000s'},
  {since: '2026-10-06'},
  {since: '2026-10-06T13:00:00'},
  {since: '2026-09-31T13:00:00Z'},
  {since: '2026-10-06T24:00:00Z'},
  {since: '2026-10-06T13:00:00+25:00'},
  {until: '2026-10-06T14:00:00.000Z'},
  {until: '2026-10-06T14:00:00.123456789Z'},
  {since: '2026-10-06T13:00:00Z', until: '2026-10-06T13:00:00Z'},
  {since: '2026-10-06T14:00:00Z', until: '2026-10-06T13:00:00Z'},
  {since: '2026-10-06T14:00:00Z'},
])('rejects invalid or empty windows %j', (input) => {
  expect(() => window(input)).toThrow(expect.objectContaining({code: 'invalid-argument'}))
})

test('preserves explicit bounds independently of the current time', () => {
  expect(window({since: '2026-10-05T09:00:00-04:00', until: '2026-10-05T10:00:00-04:00'})).toEqual({
    since: '2026-10-05T13:00:00Z',
    until: '2026-10-05T14:00:00Z',
  })
})
