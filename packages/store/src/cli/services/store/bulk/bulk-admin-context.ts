import {loadStoredStoreSession} from '../auth/session-lifecycle.js'
import {recordStoreFqdnMetadata} from '../attribution.js'
import {ensureNoServiceAccountToken, setLastSeenUserId} from '@shopify/cli-kit/node/session'
import {storedSessionUserIdKind} from '@shopify/cli-kit/node/store-auth-session'
import type {AdminSession} from '@shopify/cli-kit/node/session'

/**
 * Loads previously stored store authentication and builds an Admin API session for it.
 *
 * Run `shopify store auth` first to create stored auth for the store.
 *
 * @param store - The store domain to load stored auth for.
 * @returns The Admin session for the stored auth.
 */
export async function prepareBulkAdminContext(store: string): Promise<AdminSession> {
  ensureNoServiceAccountToken()
  const session = await loadStoredStoreSession(store)
  await recordStoreFqdnMetadata(session.store, true)
  setLastSeenUserId(session.userId, storedSessionUserIdKind(session))

  return {
    token: session.accessToken,
    storeFqdn: session.store,
  }
}
