import {STORE_AUTH_APP_CLIENT_ID} from './config.js'
import {exchangeStoreAuthCodeForToken} from './token-client.js'
import {waitForStoreAuthCode} from './callback.js'
import {createPkceBootstrap} from './pkce.js'
import {mergeRequestedAndStoredScopes, parseStoreAuthScopes, resolveGrantedScopes} from './scopes.js'
import {resolveExistingStoreAuthScopes, type ResolvedStoreAuthScopes} from './existing-scopes.js'
import {createStoreAuthPresenter, type StoreAuthPresenter} from './result.js'
import {type StoreAuthResult} from './types.js'
import {recordStoreFqdnMetadata} from '../attribution.js'
import {getCurrentStoredStoreAppSession, setStoredStoreAppSession} from '@shopify/cli-kit/node/store-auth-session'
import {setLastSeenUserId} from '@shopify/cli-kit/node/session'
import {openURL} from '@shopify/cli-kit/node/system'
import {outputContent, outputDebug, outputToken} from '@shopify/cli-kit/node/output'
import {AbortError} from '@shopify/cli-kit/node/error'
import {normalizeStoreFqdn} from '@shopify/cli-kit/node/context/fqdn'
import {isInputDisabled} from '@shopify/cli-kit/node/no-input'

export {listStoredStoreAuthSummaries, type StoredStoreAuthSummary} from './stored-auth.js'

interface StoreAuthInput {
  store: string
  scopes: string
  signup?: string
}

interface StoreAuthDependencies {
  openURL: typeof openURL
  waitForStoreAuthCode: typeof waitForStoreAuthCode
  exchangeStoreAuthCodeForToken: typeof exchangeStoreAuthCodeForToken
  resolveExistingScopes: (store: string) => Promise<ResolvedStoreAuthScopes>
  getCurrentStoredStoreAppSession: typeof getCurrentStoredStoreAppSession
  presenter: StoreAuthPresenter
}

const defaultStoreAuthDependencies: StoreAuthDependencies = {
  openURL,
  waitForStoreAuthCode,
  exchangeStoreAuthCodeForToken,
  resolveExistingScopes: resolveExistingStoreAuthScopes,
  getCurrentStoredStoreAppSession,
  presenter: createStoreAuthPresenter('text'),
}

export async function authenticateStoreWithApp(
  input: StoreAuthInput,
  dependencies: Partial<StoreAuthDependencies> = {},
): Promise<StoreAuthResult> {
  const resolvedDependencies: StoreAuthDependencies = {...defaultStoreAuthDependencies, ...dependencies}
  const store = normalizeStoreFqdn(input.store)

  throwIfPreviewStore(store, resolvedDependencies)
  if (isInputDisabled()) {
    throw new AbortError(
      'Store authentication requires browser interaction, but user input is disabled.',
      'Remove `--no-input` and run the command in an interactive terminal.',
    )
  }

  await recordStoreFqdnMetadata(store, false)
  const requestedScopes = parseStoreAuthScopes(input.scopes)
  const existingScopeResolution = await resolvedDependencies.resolveExistingScopes(store)
  const scopes = mergeRequestedAndStoredScopes(requestedScopes, existingScopeResolution.scopes)
  const validationScopes = existingScopeResolution.authoritative ? scopes : requestedScopes

  if (existingScopeResolution.scopes.length > 0) {
    outputDebug(
      outputContent`Merged requested scopes ${outputToken.raw(requestedScopes.join(','))} with existing scopes ${outputToken.raw(existingScopeResolution.scopes.join(','))} for ${outputToken.raw(store)}`,
    )
  }

  const bootstrap = createPkceBootstrap({
    store,
    scopes,
    signup: input.signup,
    exchangeCodeForToken: resolvedDependencies.exchangeStoreAuthCodeForToken,
  })
  const {
    authorization: {authorizationUrl},
  } = bootstrap

  resolvedDependencies.presenter.openingBrowser()

  const code = await resolvedDependencies.waitForStoreAuthCode({
    ...bootstrap.waitForAuthCodeOptions,
    onListening: async () => {
      const opened = await resolvedDependencies.openURL(authorizationUrl)
      if (opened) return

      // The callback server can only be reached by a browser that was given a URL, so waiting after a
      // withheld one would idle until the timeout instead of reporting that authentication cannot proceed.
      const surfaced = resolvedDependencies.presenter.manualAuthUrl(authorizationUrl)
      if (!surfaced) throw new AbortError("Authentication can't continue without a browser.")
    },
  })
  const tokenResponse = await bootstrap.exchangeCodeForToken(code)
  await recordStoreFqdnMetadata(store, true)

  const userId = tokenResponse.associated_user?.id?.toString()
  if (!userId) {
    throw new AbortError('Shopify did not return associated user information for the online access token.')
  }
  setLastSeenUserId(userId, 'store_admin_user')

  const now = Date.now()
  const expiresAt = tokenResponse.expires_in ? new Date(now + tokenResponse.expires_in * 1000).toISOString() : undefined

  const result: StoreAuthResult = {
    store,
    userId,
    scopes: resolveGrantedScopes(tokenResponse, validationScopes),
    acquiredAt: new Date(now).toISOString(),
    expiresAt,
    refreshTokenExpiresAt: tokenResponse.refresh_token_expires_in
      ? new Date(now + tokenResponse.refresh_token_expires_in * 1000).toISOString()
      : undefined,
    hasRefreshToken: Boolean(tokenResponse.refresh_token),
    associatedUser: tokenResponse.associated_user
      ? {
          id: tokenResponse.associated_user.id,
          email: tokenResponse.associated_user.email,
          firstName: tokenResponse.associated_user.first_name,
          lastName: tokenResponse.associated_user.last_name,
          accountOwner: tokenResponse.associated_user.account_owner,
        }
      : undefined,
  }

  setStoredStoreAppSession({
    store,
    clientId: STORE_AUTH_APP_CLIENT_ID,
    userId,
    accessToken: tokenResponse.access_token,
    refreshToken: tokenResponse.refresh_token,
    scopes: result.scopes,
    acquiredAt: result.acquiredAt,
    expiresAt,
    refreshTokenExpiresAt: result.refreshTokenExpiresAt,
    associatedUser: result.associatedUser,
  })

  outputDebug(
    outputContent`Session persisted for ${outputToken.raw(store)} (user ${outputToken.raw(userId)}, expires ${outputToken.raw(expiresAt ?? 'unknown')})`,
  )

  resolvedDependencies.presenter.success(result)
  return result
}

/**
 * Preview stores aren't a logged-in experience, so there's no OAuth flow to run and no way to grant
 * additional Admin API scopes after creation. Running the standard `store auth` flow against one
 * would silently fail or confuse callers (including agents that habitually run `store auth` before
 * `store execute`), so we exit early and point them at the scopes already preapproved at creation.
 */
function throwIfPreviewStore(store: string, dependencies: StoreAuthDependencies): void {
  const session = dependencies.getCurrentStoredStoreAppSession(store)
  if (session?.kind !== 'preview') return

  const scopes = session.scopes
  const scopeList = scopes.length > 0 ? scopes.join(', ') : 'none'

  throw new AbortError(
    `\`store auth\` is unavailable for preview stores. Additional Admin API scopes can't be granted.`,
    `The following scopes are available: ${scopeList}.\n\nRun \`shopify store info --store ${store} --json\` to view this list again at any time.`,
    ['Run `shopify store execute` directly against the preview store; no `store auth` step is needed.'],
  )
}
