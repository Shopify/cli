import {STORE_AUTH_APP_CLIENT_ID} from './constants.js'
import {normalizeStoreFqdn} from './context/fqdn.js'
import {LocalStorage} from './local-storage.js'
import {setLastSeenUserId} from './session.js'
import type {JsonMapType} from './toml/codec.js'
import type {AdminSession} from './session.js'

const STORE_AUTH_PROJECT_NAME = 'shopify-cli-store'
const EXPIRY_MARGIN_MS = 4 * 60 * 1000

/**
 * Discriminator for a stored store auth session.
 *
 * - 'standard': created via `shopify store auth`.
 * - 'preview': created via `shopify store create preview`; backed by a server-issued Admin API token.
 *
 * Stored sessions written before this discriminator existed have no `kind` field and are
 * read back as 'standard'.
 */
export type StoredStoreSessionKind = 'standard' | 'preview'

export interface StoredPreviewStoreMetadata {
  /** Placeholder account UUID returned by the preview-store backend when available. */
  placeholderAccountUuid?: string
  /** Numeric shop id returned by the preview-store backend. */
  shopId: string
  /** Store name returned by the preview-store backend. */
  name: string
  /** ISO country code requested for the store, when provided by the caller. */
  country?: string
  /** ISO timestamp for when the preview store was created locally. */
  createdAt: string
  /** Access URL returned by the preview-store backend. */
  accessUrl?: string
}

export interface StoredStoreAppSession {
  store: string
  clientId: string
  userId: string
  accessToken: string
  refreshToken?: string
  scopes: string[]
  acquiredAt: string
  expiresAt?: string
  refreshTokenExpiresAt?: string
  associatedUser?: {
    id: number
    email?: string
    firstName?: string
    lastName?: string
    accountOwner?: boolean
  }
  /**
   * Discriminator. Optional in storage for back-compat with sessions written before the
   * field existed; `sessionKind()` resolves missing values to 'standard'.
   */
  kind?: StoredStoreSessionKind
  /** Preview-store-only metadata. Set iff `kind === 'preview'`. */
  preview?: StoredPreviewStoreMetadata
}

interface StoredStoreAppSessionBucket {
  currentUserId: string
  sessionsByUserId: {[userId: string]: StoredStoreAppSession}
}

interface StoreAuthSessionSchema {
  [key: string]: StoredStoreAppSessionBucket
}

type RawStoreAuthSessionStorage = JsonMapType

let _storeAuthSessionStorage: LocalStorage<StoreAuthSessionSchema> | undefined

function storeAuthSessionStorage() {
  _storeAuthSessionStorage ??= new LocalStorage<StoreAuthSessionSchema>({projectName: STORE_AUTH_PROJECT_NAME})
  return _storeAuthSessionStorage
}

/**
 * Build the local-storage key used for store-auth sessions.
 *
 * @param store - The normalized store FQDN.
 * @returns The store-auth session storage key.
 */
export function storeAuthSessionKey(store: string): string {
  return `${STORE_AUTH_APP_CLIENT_ID}::${escapeStoreAuthSessionKeySegment(store)}`
}

function escapeStoreAuthSessionKeySegment(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\./g, '\\.')
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function sanitizeAssociatedUser(value: unknown): StoredStoreAppSession['associatedUser'] | undefined {
  if (!value || typeof value !== 'object') return undefined

  const associatedUser = value as Record<string, unknown>
  if (typeof associatedUser.id !== 'number') return undefined

  return {
    id: associatedUser.id,
    ...(isString(associatedUser.email) ? {email: associatedUser.email} : {}),
    ...(isString(associatedUser.firstName) ? {firstName: associatedUser.firstName} : {}),
    ...(isString(associatedUser.lastName) ? {lastName: associatedUser.lastName} : {}),
    ...(typeof associatedUser.accountOwner === 'boolean' ? {accountOwner: associatedUser.accountOwner} : {}),
  }
}

function sanitizePreviewMetadata(value: unknown): StoredPreviewStoreMetadata | undefined {
  if (!value || typeof value !== 'object') return undefined

  const metadata = value as Record<string, unknown>
  if (!isString(metadata.shopId) || !isString(metadata.name) || !isString(metadata.createdAt)) return undefined

  return {
    shopId: metadata.shopId,
    name: metadata.name,
    createdAt: metadata.createdAt,
    ...(isString(metadata.placeholderAccountUuid) ? {placeholderAccountUuid: metadata.placeholderAccountUuid} : {}),
    ...(isString(metadata.country) ? {country: metadata.country} : {}),
    ...(isString(metadata.accessUrl) ? {accessUrl: metadata.accessUrl} : {}),
  }
}

function sanitizeStoredStoreAppSession(value: unknown): StoredStoreAppSession | undefined {
  if (!value || typeof value !== 'object') return undefined

  const session = value as Record<string, unknown>
  if (
    !isString(session.store) ||
    !isString(session.clientId) ||
    !isString(session.userId) ||
    !isString(session.accessToken) ||
    !Array.isArray(session.scopes) ||
    !session.scopes.every(isString) ||
    !isString(session.acquiredAt)
  ) {
    return undefined
  }

  const associatedUser = sanitizeAssociatedUser(session.associatedUser)

  // Discriminator is optional for back-compat: sessions written before this field existed
  // are read back as 'standard'. Unknown values are coerced to 'standard' and the field is
  // omitted from the result so it doesn't pollute legacy buckets.
  const kind: StoredStoreSessionKind = session.kind === 'preview' ? 'preview' : 'standard'
  const preview = kind === 'preview' ? sanitizePreviewMetadata(session.preview) : undefined

  // A session declared as 'preview' but missing/malformed metadata is rejected outright,
  // because store-list fallback and future re-mint/claim flows rely on this metadata.
  if (kind === 'preview' && !preview) return undefined

  return {
    store: session.store,
    clientId: session.clientId,
    userId: session.userId,
    accessToken: session.accessToken,
    scopes: session.scopes,
    acquiredAt: session.acquiredAt,
    ...(isString(session.refreshToken) ? {refreshToken: session.refreshToken} : {}),
    ...(isString(session.expiresAt) ? {expiresAt: session.expiresAt} : {}),
    ...(isString(session.refreshTokenExpiresAt) ? {refreshTokenExpiresAt: session.refreshTokenExpiresAt} : {}),
    ...(associatedUser ? {associatedUser} : {}),
    ...(kind === 'preview' ? {kind} : {}),
    ...(preview ? {preview} : {}),
  }
}

function sanitizeStoredStoreAppSessionBucket(
  store: string,
  storedBucket: unknown,
  storage: LocalStorage<StoreAuthSessionSchema>,
): StoredStoreAppSessionBucket | undefined {
  if (!storedBucket || typeof storedBucket !== 'object') return undefined

  const {sessionsByUserId, currentUserId} = storedBucket as Partial<StoredStoreAppSessionBucket>
  const looksLikeBucket = sessionsByUserId !== undefined || currentUserId !== undefined
  if (!looksLikeBucket) return undefined

  const key = storeAuthSessionKey(store)
  if (
    !sessionsByUserId ||
    typeof sessionsByUserId !== 'object' ||
    Array.isArray(sessionsByUserId) ||
    typeof currentUserId !== 'string'
  ) {
    storage.delete(key)
    return undefined
  }

  const sanitizedSessionsByUserId = Object.fromEntries(
    Object.entries(sessionsByUserId).flatMap(([userId, session]) => {
      const sanitizedSession = sanitizeStoredStoreAppSession(session)
      return sanitizedSession ? [[userId, sanitizedSession]] : []
    }),
  )

  if (Object.keys(sanitizedSessionsByUserId).length !== Object.keys(sessionsByUserId).length) {
    if (sanitizedSessionsByUserId[currentUserId]) {
      storage.set(key, {
        currentUserId,
        sessionsByUserId: sanitizedSessionsByUserId,
      })
    } else {
      storage.delete(key)
      return undefined
    }
  }

  return {
    currentUserId,
    sessionsByUserId: sanitizedSessionsByUserId,
  }
}

function readStoredStoreAppSessionBucket(
  store: string,
  storage: LocalStorage<StoreAuthSessionSchema>,
): StoredStoreAppSessionBucket | undefined {
  return sanitizeStoredStoreAppSessionBucket(store, storage.get(storeAuthSessionKey(store)), storage)
}

// `conf` persists dotted keys as nested objects. Store-auth callers should not
// learn that layout directly; this helper keeps the current traversal private to
// the persistence seam while higher-level code projects summaries instead.
function readRawStoreAuthSessionStorage(storage: LocalStorage<StoreAuthSessionSchema>): RawStoreAuthSessionStorage {
  return (storage as unknown as {config?: {store?: RawStoreAuthSessionStorage}}).config?.store ?? {}
}

/**
 * Project the current session for every store that has locally stored store auth.
 *
 * @param storage - Optional storage override for tests.
 * @returns Current stored store auth sessions.
 */
export function listCurrentStoredStoreAppSessions(
  storage: LocalStorage<StoreAuthSessionSchema> = storeAuthSessionStorage(),
): StoredStoreAppSession[] {
  const sessions: StoredStoreAppSession[] = []
  const keyPrefix = `${STORE_AUTH_APP_CLIENT_ID}::`

  for (const [key, value] of Object.entries(readRawStoreAuthSessionStorage(storage))) {
    if (!key.startsWith(keyPrefix)) continue

    const bucket = sanitizeStoredStoreAppSessionBucket(key.slice(keyPrefix.length), value, storage)
    const session = bucket?.sessionsByUserId[bucket.currentUserId]
    if (session) sessions.push(session)
  }

  return sessions
}

/**
 * Get the current stored store auth session for a store.
 *
 * @param store - The store FQDN or URL to load a store-auth session for.
 * @param storage - Optional storage override for tests.
 * @returns The current stored store auth session, or undefined when missing or malformed.
 */
export function getCurrentStoredStoreAppSession(
  store: string,
  storage: LocalStorage<StoreAuthSessionSchema> = storeAuthSessionStorage(),
): StoredStoreAppSession | undefined {
  const storeFqdn = normalizeStoreFqdn(store)
  const bucket = readStoredStoreAppSessionBucket(storeFqdn, storage)
  if (!bucket) return undefined

  const session = bucket.sessionsByUserId[bucket.currentUserId]
  if (!session) {
    storage.delete(storeAuthSessionKey(storeFqdn))
    return undefined
  }

  return session
}

/**
 * Persist a store auth session and mark it as current for its store.
 *
 * @param session - The store auth session to persist.
 * @param storage - Optional storage override for tests.
 */
export function setStoredStoreAppSession(
  session: StoredStoreAppSession,
  storage: LocalStorage<StoreAuthSessionSchema> = storeAuthSessionStorage(),
): void {
  const key = storeAuthSessionKey(session.store)
  const existingBucket = readStoredStoreAppSessionBucket(session.store, storage)

  const nextBucket: StoredStoreAppSessionBucket = {
    currentUserId: session.userId,
    sessionsByUserId: {
      ...(existingBucket?.sessionsByUserId ?? {}),
      [session.userId]: session,
    },
  }

  storage.set(key, nextBucket)
}

/**
 * Clear stored store auth sessions for a store.
 *
 * @param store - The store FQDN or URL to clear sessions for.
 * @param userIdOrStorage - Optional user ID to clear, or storage override when clearing all users.
 * @param maybeStorage - Optional storage override when clearing one user.
 */
export function clearStoredStoreAppSession(
  store: string,
  userIdOrStorage?: string | LocalStorage<StoreAuthSessionSchema>,
  maybeStorage?: LocalStorage<StoreAuthSessionSchema>,
): void {
  const storeFqdn = normalizeStoreFqdn(store)
  const userId = typeof userIdOrStorage === 'string' ? userIdOrStorage : undefined
  const storage = (typeof userIdOrStorage === 'string' ? maybeStorage : userIdOrStorage) ?? storeAuthSessionStorage()

  const key = storeAuthSessionKey(storeFqdn)

  if (!userId) {
    storage.delete(key)
    return
  }

  const existingBucket = readStoredStoreAppSessionBucket(storeFqdn, storage)
  if (!existingBucket) return

  const {[userId]: _removedSession, ...remainingSessions} = existingBucket.sessionsByUserId

  const remainingUserIds = Object.keys(remainingSessions)
  if (remainingUserIds.length === 0) {
    storage.delete(key)
    return
  }

  storage.set(key, {
    currentUserId: existingBucket.currentUserId === userId ? remainingUserIds[0]! : existingBucket.currentUserId,
    sessionsByUserId: remainingSessions,
  })
}

/**
 * Load an Admin API session from the local store-auth cache when one is currently usable.
 *
 * @param store - The store FQDN or URL to load a store-auth session for.
 * @param storage - Optional storage override for tests.
 * @returns An Admin session, or undefined when no usable session is cached.
 */
export function getStoreAuthAdminSession(
  store: string,
  storage: LocalStorage<StoreAuthSessionSchema> = storeAuthSessionStorage(),
): AdminSession | undefined {
  const storeFqdn = normalizeStoreFqdn(store)
  const session = getCurrentStoredStoreAppSession(storeFqdn, storage)
  if (!session || isSessionExpired(session)) return undefined

  setLastSeenUserId(session.userId, storedSessionUserIdKind(session))

  return {
    token: session.accessToken,
    storeFqdn,
  }
}

/**
 * What the user ID of a stored store auth session identifies, for command analytics.
 *
 * - A standard session's user ID is the numeric ID of a user of the store's admin.
 * - A preview store created without an account reports its shop ID as the user ID.
 * - A preview store created with a placeholder account reports that account's UUID.
 *
 * @param session - The stored store auth session.
 * @returns The kind of the session's user ID.
 */
export function storedSessionUserIdKind(
  session: StoredStoreAppSession,
): 'account' | 'store_admin_user' | 'preview_store_shop' {
  if (session.kind !== 'preview') return 'store_admin_user'
  return session.userId === session.preview?.shopId ? 'preview_store_shop' : 'account'
}

/**
 * Check whether a stored store auth session is expired, including the refresh margin.
 *
 * @param session - The stored store auth session.
 * @returns True when the session is expired or has an invalid expiry timestamp.
 */
export function isSessionExpired(session: StoredStoreAppSession): boolean {
  if (!session.expiresAt) return false

  const expiresAtMs = new Date(session.expiresAt).getTime()
  if (Number.isNaN(expiresAtMs)) return true

  return expiresAtMs - EXPIRY_MARGIN_MS < Date.now()
}
