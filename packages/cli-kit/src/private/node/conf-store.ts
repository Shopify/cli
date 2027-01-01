import {isLocalEnvironment} from './context/service.js'
import {isUnitTest} from '../../public/node/context/local.js'
import {randomUUID} from '../../public/node/crypto.js'
import {LocalStorage} from '../../public/node/local-storage.js'
import {outputContent, outputDebug} from '../../public/node/output.js'
import envPaths from 'env-paths'

interface CacheValue<T> {
  value: T
  timestamp: number
}

export type PackageVersionKey = `npm-package-${string}`
export type NotificationsKey = `notifications-${string}`
export type NotificationKey = `notification-${string}`
export type GraphQLRequestKey = `q-${string}-${string}-${string}`
type MostRecentOccurrenceKey = `most-recent-occurrence-${string}`
type RateLimitKey = `rate-limited-occurrences-${string}`
type OnceKey = `once-${string}`

type ExportedKey = PackageVersionKey | NotificationsKey | NotificationKey | GraphQLRequestKey

interface Cache {
  [packageVersionKey: PackageVersionKey]: CacheValue<string>
  [notifications: NotificationsKey]: CacheValue<string>
  [notification: NotificationKey]: CacheValue<string>
  [graphQLRequestKey: GraphQLRequestKey]: CacheValue<string>
  [mostRecentOccurrenceKey: MostRecentOccurrenceKey]: CacheValue<boolean>
  [rateLimitKey: RateLimitKey]: CacheValue<number[]>
  [onceKey: OnceKey]: CacheValue<boolean>
}

export interface ConfSchema {
  sessionStore: string
  currentSessionId?: string
  devSessionStore?: string
  currentDevSessionId?: string
  cache?: Cache
  autoUpgradeEnabled?: boolean
  cliInstallId?: string
}

let _instance: LocalStorage<ConfSchema> | undefined

/**
 * CLIKIT Store.
 *
 * @returns CLIKitStore.
 */
function cliKitStore() {
  _instance ??= new LocalStorage<ConfSchema>({projectName: `shopify-cli-kit${isUnitTest() ? '-test' : ''}`})
  return _instance
}

/**
 * Returns the configuration directory used to coordinate session-store updates across CLI processes.
 *
 * @returns The CLI Kit configuration directory.
 */
export function getSessionStoreLockPath(): string {
  const projectName = `shopify-cli-kit${isUnitTest() ? '-test' : ''}`
  cliKitStore()
  return envPaths(projectName, {suffix: 'nodejs'}).config
}

function sessionStoreKey(): 'devSessionStore' | 'sessionStore' {
  return isLocalEnvironment() ? 'devSessionStore' : 'sessionStore'
}

function currentSessionIdKey(): 'currentDevSessionId' | 'currentSessionId' {
  return isLocalEnvironment() ? 'currentDevSessionId' : 'currentSessionId'
}

/**
 * Get session.
 *
 * @returns Session.
 */
export function getSessions(config: LocalStorage<ConfSchema> = cliKitStore()): string | undefined {
  outputDebug(outputContent`Getting session store...`)
  return config.get(sessionStoreKey())
}

/**
 * Set session.
 *
 * @param session - Session.
 */
export function setSessions(session: string, config: LocalStorage<ConfSchema> = cliKitStore()): void {
  outputDebug(outputContent`Setting session store...`)
  config.set(sessionStoreKey(), session)
}

/**
 * Remove session.
 */
export function removeSessions(config: LocalStorage<ConfSchema> = cliKitStore()): void {
  outputDebug(outputContent`Removing session store...`)
  config.delete(sessionStoreKey())
}

/**
 * Get current session ID.
 *
 * @returns Current session ID.
 */
export function getCurrentSessionId(config: LocalStorage<ConfSchema> = cliKitStore()): string | undefined {
  outputDebug(outputContent`Getting current session ID...`)
  return config.get(currentSessionIdKey())
}

/**
 * Set current session ID.
 *
 * @param sessionId - Session ID.
 */
export function setCurrentSessionId(sessionId: string, config: LocalStorage<ConfSchema> = cliKitStore()): void {
  outputDebug(outputContent`Setting current session ID...`)
  config.set(currentSessionIdKey(), sessionId)
}

/**
 * Remove current session ID.
 */
export function removeCurrentSessionId(config: LocalStorage<ConfSchema> = cliKitStore()): void {
  outputDebug(outputContent`Removing current session ID...`)
  config.delete(currentSessionIdKey())
}

/**
 * Returns the random ID for the CLI installation. Creates and stores the ID on first use.
 *
 * The ID does not identify a device or person. The ID stays the same until you delete the CLI's configuration file.
 *
 * @param config - The CLI's local storage. Defaults to the CLI's own storage.
 * @returns The installation ID.
 */
export function getOrCreateCliInstallId(config: LocalStorage<ConfSchema> = cliKitStore()): string {
  const storedId = config.get('cliInstallId')
  if (storedId) return storedId
  const newId = randomUUID()
  config.set('cliInstallId', newId)
  return newId
}

type CacheValueForKey<TKey extends keyof Cache> = NonNullable<Cache[TKey]>['value']

/**
 * Fetch from cache, or run the provided function to get the value, and cache it
 * before returning it.
 * @param key - The key to use for the cache.
 * @param fn - The function to run to get the value to cache, if a cache miss occurs.
 * @param timeout - The maximum valid age of a cached value, in milliseconds.
 * If the cached value is older than this, it will be refreshed.
 * @returns The value from the cache or the result of the function.
 */
export async function cacheRetrieveOrRepopulate(
  key: ExportedKey,
  fn: () => Promise<CacheValueForKey<typeof key>>,
  timeout?: number,
  config = cliKitStore(),
): Promise<CacheValueForKey<typeof key>> {
  const cached = cacheRetrieve(key, config)

  if (cached?.value !== undefined && (timeout === undefined || isRecent(cached.timestamp, timeout))) {
    return cached.value
  }

  const value = await fn()
  cacheStore(key, value, config)
  return value
}

export function cacheStore(key: ExportedKey, value: string, config = cliKitStore()): void {
  const cache: Cache = config.get('cache') ?? {}
  cache[key] = {value, timestamp: Date.now()}
  config.set('cache', cache)
}

/**
 * Fetch from cache if already populated, otherwise return undefined.
 * @param key - The key to use for the cache.
 * @returns The cache element.
 */
export function cacheRetrieve(key: ExportedKey, config = cliKitStore()): CacheValue<string> | undefined {
  const cache: Cache = config.get('cache') ?? {}
  return cache[key]
}

export function cacheClear(config = cliKitStore()): void {
  config.delete('cache')
}

export interface TimeInterval {
  days?: number
  hours?: number
  minutes?: number
  seconds?: number
}

export function timeIntervalToMilliseconds({days = 0, hours = 0, minutes = 0, seconds = 0}: TimeInterval): number {
  return (days * 24 * 60 * 60 + hours * 60 * 60 + minutes * 60 + seconds) * 1000
}

/**
 * Whether a time that the cache stored is less than `maxAgeMs` milliseconds ago. A time in the future, which the
 * system clock leaves behind when it moves back, counts as expired, so it can't hold off a refresh until the clock
 * catches up with it.
 *
 * @param timestamp - The stored time, in milliseconds since the epoch.
 * @param maxAgeMs - The age, in milliseconds, at which the stored time expires.
 * @returns True if the stored time is in the past and less than `maxAgeMs` milliseconds ago.
 */
export function isRecent(timestamp: number, maxAgeMs: number): boolean {
  const age = Date.now() - timestamp
  return age >= 0 && age < maxAgeMs
}

/**
 * Execute a task only if the most recent occurrence of the task is older than the specified timeout.
 * The occurrence is recorded before the task runs, so a CLI process that starts while the task runs
 * skips it, and a task that fails isn't retried until the timeout passes.
 * @param key - The key to use for the cache.
 * @param timeout - The maximum valid age of the most recent occurrence, expressed as an object with
 * days, hours, minutes, and seconds properties.
 * If the most recent occurrence is older than this, the task will be executed.
 * @param task - The task to run if the most recent occurrence is older than the timeout.
 * @returns true if the task was run, or false if the task was not run.
 */
export async function runAtMinimumInterval(
  key: string,
  timeout: TimeInterval,
  task: () => Promise<void>,
  config = cliKitStore(),
): Promise<boolean> {
  const cacheKey: MostRecentOccurrenceKey = `most-recent-occurrence-${key}`
  const cached = (config.get('cache') ?? {})[cacheKey]

  if (cached?.value !== undefined && isRecent(cached.timestamp, timeIntervalToMilliseconds(timeout))) {
    return false
  }

  // Read the cache again right before writing it, so the write keeps entries that other CLI processes stored.
  const cache: Cache = config.get('cache') ?? {}
  cache[cacheKey] = {value: true, timestamp: Date.now()}
  config.set('cache', cache)
  await task()
  return true
}

/**
 * Runs a task the first time it's asked to for a key, and never again for that key: the conf store keeps a record that
 * it ran, written before the task runs.
 *
 * @param key - The key that the record is kept under.
 * @param task - The task.
 * @param config - The conf store.
 * @returns Whether the task ran.
 */
export function runOnce(key: string, task: () => void, config: LocalStorage<ConfSchema> = cliKitStore()): boolean {
  const cacheKey: OnceKey = `once-${key}`
  const cache: Cache = config.get('cache') ?? {}
  if (cache[cacheKey]) return false
  cache[cacheKey] = {value: true, timestamp: Date.now()}
  config.set('cache', cache)
  task()
  return true
}

interface RunWithRateLimitOptions {
  /**
   * The key to use for the cache.
   */
  key: string

  /**
   * The number of times the task can be run within the limit
   */
  limit: number

  /**
   * The window of time after which the rate limit is refreshed,
   * expressed as an object with days, hours, minutes, and seconds properties.
   * If the most recent occurrence is older than this, the task will be executed.
   */
  timeout: TimeInterval

  /**
   * The task to run if the most recent occurrence is older than the timeout.
   */
  task: () => Promise<void>
}

/**
 * Execute a task with a time-based rate limit. The rate limit is enforced by
 * checking how many times that task has been executed in a window of time ending
 * at the current time. If the task has been executed more than the allowed number
 * of times in that window, the task will not be executed.
 *
 * Note that this function has side effects, as it will also remove events outside
 * the window of time that is being checked.
 * @param options - The options for the rate limiting.
 * @returns true, or undefined if the task was not run.
 */
export async function runWithRateLimit(options: RunWithRateLimitOptions, config = cliKitStore()): Promise<boolean> {
  const {key, limit, timeout, task} = options
  const cache: Cache = config.get('cache') ?? {}
  const cacheKey: RateLimitKey = `rate-limited-occurrences-${key}`
  const cached = cache[cacheKey]
  const now = Date.now()

  if (cached?.value) {
    // First sweep through the cache and eliminate old events, and events after now, which the system clock leaves
    // behind when it moves back
    const windowStart = now - timeIntervalToMilliseconds(timeout)
    const occurrences = cached.value.filter((occurrence) => occurrence >= windowStart && occurrence <= now)

    // Now check that the number of occurrences within the interval is below the limit
    if (occurrences.length >= limit) {
      // First remove the old occurrences from the cache
      cache[cacheKey] = {value: occurrences, timestamp: Date.now()}
      config.set('cache', cache)

      return false
    }

    await task()
    cache[cacheKey] = {value: [...occurrences, now], timestamp: now}
  } else {
    await task()
    cache[cacheKey] = {value: [now], timestamp: now}
  }
  config.set('cache', cache)

  return true
}

/**
 * Get auto-upgrade preference.
 * Defaults to true if the preference has never been explicitly set.
 *
 * @returns Whether auto-upgrade is enabled.
 */
export function getAutoUpgradeEnabled(config: LocalStorage<ConfSchema> = cliKitStore()): boolean {
  return config.get('autoUpgradeEnabled') ?? true
}

/**
 * Set auto-upgrade preference.
 *
 * @param enabled - Whether auto-upgrade should be enabled.
 */
export function setAutoUpgradeEnabled(enabled: boolean, config: LocalStorage<ConfSchema> = cliKitStore()): void {
  config.set('autoUpgradeEnabled', enabled)
}

export function getConfigStoreForPartnerStatus() {
  return new LocalStorage<Record<string, {status: true; checkedAt: string}>>({
    projectName: 'shopify-cli-kit-partner-status',
  })
}

export function getCachedPartnerAccountStatus(partnersToken: string): true | null {
  if (!partnersToken) return null
  const store = getConfigStoreForPartnerStatus()

  const hasPartnerAccount = store.get(partnersToken)
  if (hasPartnerAccount) {
    // this never needs to expire
    return true
  }
  return null
}

export function setCachedPartnerAccountStatus(partnersToken: string) {
  const store = getConfigStoreForPartnerStatus()

  store.set(partnersToken, {status: true, checkedAt: new Date().toISOString()})
}
