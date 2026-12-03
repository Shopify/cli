import {loadStoredStoreSession} from './session-lifecycle.js'
import {recordStoreFqdnMetadata} from '../attribution.js'
import {normalizeStoreFqdn} from '@shopify/cli-kit/node/context/fqdn'
import {ensureNoServiceAccountToken, setLastSeenUserId} from '@shopify/cli-kit/node/session'
import {storedSessionUserIdKind} from '@shopify/cli-kit/node/store-auth-session'
import type {AdminSession} from '@shopify/cli-kit/node/session'
import type {StoredStoreAppSession} from '@shopify/cli-kit/node/store-auth-session'

export async function loadAdminSessionFromStoreAuth(store: string): Promise<{
  adminSession: AdminSession
  session: StoredStoreAppSession
}> {
  ensureNoServiceAccountToken()
  const session = await loadStoredStoreSession(normalizeStoreFqdn(store))
  await recordStoreFqdnMetadata(session.store, true)
  setLastSeenUserId(session.userId, storedSessionUserIdKind(session))

  return {
    adminSession: {
      token: session.accessToken,
      storeFqdn: session.store,
    },
    session,
  }
}
