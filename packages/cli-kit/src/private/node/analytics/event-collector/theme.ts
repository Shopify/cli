import {
  byteLength,
  isRecord,
  message,
  nonEmptyString,
  parseJson,
  timestamp,
  truncate,
  uint32,
  uint64,
} from './proto-json.js'
import {urlOriginAndPath, withUrlsRedacted} from './privacy.js'
import {JsonMap} from '../../../common/json.js'
import type {PublicData} from './command-event.js'

// The limit counts the UTF-8 bytes of the ProtoJSON arrays of all four theme record lists together.
export const EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES = 200_000

// The trim takes entries from these lists in this order.
export const trimmableThemeLists = ['events', 'retries', 'errors', 'timings']

export function themeDetail(data: PublicData): JsonMap | undefined {
  const timings = parseJson(data.cmd_theme_timings)
  const errors = parseJson(data.cmd_theme_errors)
  const retries = parseJson(data.cmd_theme_retries)
  const events = parseJson(data.cmd_theme_events)
  const lists = withinThemeRecordBudget({
    events: records(events, themeEvent),
    errors: records(errors, themeError),
    retries: records(retries, themeRetry),
    timings: records(timings, themeTiming),
  })
  return message({
    timing_count: Array.isArray(timings) ? timings.length : undefined,
    error_count: Array.isArray(errors) ? errors.length : undefined,
    retry_count: Array.isArray(retries) ? retries.length : undefined,
    event_count: Array.isArray(events) ? events.length : undefined,
    events: lists.events,
    errors: lists.errors,
    retries: lists.retries,
    timings: lists.timings,
  })
}

interface ThemeLists {
  [list: string]: JsonMap[] | undefined
}

function withinThemeRecordBudget(lists: ThemeLists): ThemeLists {
  const entryBytes = (entries: JsonMap[] | undefined) =>
    (entries ?? []).map((entry) => byteLength(JSON.stringify(entry)))
  // The size of a list is its entries, one comma between each two entries, and two brackets.
  const listBytes = (sizes: number[]) =>
    sizes.length === 0 ? 0 : sizes.reduce((total, size) => total + size, 0) + sizes.length - 1 + 2
  const sizes = Object.fromEntries(trimmableThemeLists.map((list) => [list, entryBytes(lists[list])]))
  let total = Object.values(sizes).reduce((sum, listSizes) => sum + listBytes(listSizes), 0)
  if (total < EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES) return lists

  const trimmed: ThemeLists = {...lists}
  for (const list of trimmableThemeLists) {
    const listSizes = sizes[list] ?? []
    let leftOut = 0
    while (leftOut < listSizes.length && total >= EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES) {
      total -= (listSizes[leftOut] ?? 0) + (leftOut === listSizes.length - 1 ? 2 : 1)
      leftOut += 1
    }
    if (leftOut > 0) {
      trimmed[list] = leftOut < listSizes.length ? trimmed[list]?.slice(leftOut) : undefined
    }
    if (total < EVENT_COLLECTOR_THEME_RECORDS_MAX_BYTES) break
  }
  return trimmed
}

function records(
  value: unknown,
  build: (record: {[key: string]: unknown}) => JsonMap | undefined,
): JsonMap[] | undefined {
  if (!Array.isArray(value)) return undefined
  const built = value
    .slice(-1000)
    .map((record) => (isRecord(record) ? build(record) : undefined))
    .filter((record): record is JsonMap => record !== undefined)
  return built.length > 0 ? built : undefined
}

function themeEvent(record: {[key: string]: unknown}): JsonMap | undefined {
  if (!nonEmptyString(record.name)) return undefined
  return {name: themeEventName(record.name), occurred_at: timestamp(record.timestamp)}
}

const themeErrorCategories = new Set([
  'LIQUID',
  'THEME_CHECK',
  'NETWORK',
  'FILE_SYSTEM',
  'AUTHENTICATION',
  'VALIDATION',
  'PERMISSION',
  'RATE_LIMIT',
  'JSON',
  'UNKNOWN',
])

function themeError(record: {[key: string]: unknown}): JsonMap | undefined {
  const hasCategory = nonEmptyString(record.category)
  const hasMessage = nonEmptyString(record.message)
  if (!hasCategory && !hasMessage) return undefined
  let category: string | undefined
  if (hasCategory) {
    category = themeErrorCategories.has(record.category as string) ? `CATEGORY_${record.category}` : 'CATEGORY_UNKNOWN'
  }
  return {
    category,
    message: hasMessage ? themeErrorMessage(record.message as string) : undefined,
    occurred_at: timestamp(record.timestamp),
  }
}

// Runtime storage keeps the first 200 UTF-16 code units of an error message. A message of that length can be cut.
const runtimeStorageMessageLength = 200

// The runtime storage cut can split a surrogate pair, and the collector refuses an event with a string that is not
// well-formed. An error message can quote a URL with credentials or a token, such as the URL of a failed request.
// The function cuts each URL to its scheme, host and path, and replaces a URL at the end of a cut message with `<url>`.
function themeErrorMessage(message: string): string {
  const wellFormed = message.toWellFormed()
  return truncate(withUrlsRedacted(wellFormed, wellFormed.length >= runtimeStorageMessageLength), 200)
}

function themeRetry(record: {[key: string]: unknown}): JsonMap | undefined {
  const hasOperation = nonEmptyString(record.operation)
  const url = urlOriginAndPath(record.url)
  if (url === undefined && !hasOperation) return undefined
  return {
    url,
    operation: hasOperation ? retryOperation(record.operation as string) : undefined,
    attempts: uint32(record.attempts),
    occurred_at: timestamp(record.timestamp),
  }
}

// A network retry records the error message after its kind. That message can quote the request URL with a token in
// its query string, so the event carries only the kind.
function retryOperation(operation: string): string {
  return isNetworkRetry(operation) ? 'network-retry' : truncate(operation, 1024)
}

function isNetworkRetry(operation: string): boolean {
  return operation === 'network-retry' || operation.startsWith('network-retry:')
}

function themeTiming(record: {[key: string]: unknown}): JsonMap | undefined {
  if (!nonEmptyString(record.event)) return undefined
  return {
    step: truncate(record.event, 64),
    duration_ms: typeof record.duration === 'number' ? uint64(record.duration) : undefined,
  }
}

function themeEventName(name: string): string {
  const error = /^error:([^:]*)/.exec(name)
  if (error) {
    const category = (error[1] ?? '').toUpperCase()
    return `error:${themeErrorCategories.has(category) ? category.toLowerCase() : 'unknown'}`
  }
  const retry = /^retry:(.*)(:attempt:\d+)$/s.exec(name)
  if (retry) {
    const suffix = retry[2] ?? ''
    const kindLength = Math.max(0, 128 - 'retry:'.length - suffix.length)
    return `retry:${truncate(retryOperationKind(retry[1] ?? ''), kindLength)}${suffix}`
  }
  return truncate(name, 128)
}

// A network retry records the error message after its kind. An HTTP retry records the reason between colons.
function retryOperationKind(operation: string): string {
  if (isNetworkRetry(operation)) return 'network-retry'
  const httpRetry = /^(http-retry-\d+:[a-z-]+):$/.exec(operation)
  if (httpRetry) return httpRetry[1] ?? operation
  return operation
}
