import {applicationId} from './session/identity.js'
import {validateSession} from './session/validate.js'
import {allDefaultScopes, apiScopes} from './session/scopes.js'
import {
  exchangeAccessForApplicationTokens,
  exchangeCustomPartnerToken,
  ExchangeScopes,
  refreshAccessToken,
  InvalidGrantError,
  InvalidRequestError,
} from './session/exchange.js'
import {IdentityToken, Session} from './session/schema.js'
import * as sessionStore from './session/store.js'
import {pollForDeviceAuthorization, requestDeviceAuthorization} from './session/device-authorization.js'
import {automationTokenAuthMethod, automationTokenVariablesProblem} from './session/automation-token.js'
import {isThemeAccessSession} from './api/rest.js'
import {getCurrentSessionId} from './conf-store.js'
import {UserEmailQueryString, UserEmailQuery} from './api/graphql/business-platform-destinations/user-email.js'
import {outputContent, outputToken, outputDebug, outputCompleted} from '../../public/node/output.js'
import {themeToken} from '../../public/node/context/local.js'
import {AbortError} from '../../public/node/error.js'
import {normalizeStoreFqdn, identityFqdn} from '../../public/node/context/fqdn.js'
import {getIdentityTokenInformation, getAppAutomationToken} from '../../public/node/environment.js'
import {AdminSession, ensureNoServiceAccountToken} from '../../public/node/session.js'
import {nonRandomUUID} from '../../public/node/crypto.js'
import {isEmpty} from '../../public/common/object.js'
import {businessPlatformRequest} from '../../public/node/api/business-platform.js'

/**
 * Fetches the user's email from the Business Platform API
 * @param businessPlatformToken - The business platform token
 * @returns The user's email address or undefined if not found
 */
async function fetchEmail(businessPlatformToken: string | undefined): Promise<string | undefined> {
  if (!businessPlatformToken) return undefined

  try {
    const userEmailResult = await businessPlatformRequest<UserEmailQuery>(UserEmailQueryString, businessPlatformToken)
    return userEmailResult.currentUserAccount?.email ?? undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    outputDebug(outputContent`Failed to fetch user email: ${(error as Error).message ?? String(error)}`)
    return undefined
  }
}

/**
 * A scope supported by the Shopify Admin API.
 */
export type AdminAPIScope = 'graphql' | 'themes' | 'collaborator'

/**
 * It represents the options to authenticate against the Shopify Admin API.
 */

interface AdminAPIOAuthOptions {
  /** Store to request permissions for. */
  storeFqdn: string
  /** List of scopes to request permissions for. */
  scopes: AdminAPIScope[]
}

/**
 * A scope supported by the Partners API.
 */
export type PartnersAPIScope = 'cli'
interface PartnersAPIOAuthOptions {
  /** List of scopes to request permissions for. */
  scopes: PartnersAPIScope[]
}

/**
 * A scope supported by the Developer Platform API.
 */
export type AppManagementAPIScope = 'https://api.shopify.com/auth/organization.apps.manage'
interface AppManagementAPIOauthOptions {
  /** List of scopes to request permissions for. */
  scopes: AppManagementAPIScope[]
}

/**
 * A scope supported by the Storefront Renderer API.
 */
export type StorefrontRendererScope = 'devtools' | 'graphql'
interface StorefrontRendererAPIOAuthOptions {
  /** List of scopes to request permissions for. */
  scopes: StorefrontRendererScope[]
}

export type BusinessPlatformScope = 'destinations'
interface BusinessPlatformAPIOAuthOptions {
  /** List of scopes to request permissions for. */
  scopes: BusinessPlatformScope[]
}

/**
 * It represents the authentication requirements and
 * is the input necessary to trigger the authentication
 * flow.
 */
export interface OAuthApplications {
  adminApi?: AdminAPIOAuthOptions
  storefrontRendererApi?: StorefrontRendererAPIOAuthOptions
  partnersApi?: PartnersAPIOAuthOptions
  businessPlatformApi?: BusinessPlatformAPIOAuthOptions
  appManagementApi?: AppManagementAPIOauthOptions
}

export interface OAuthSession {
  admin?: AdminSession
  partners?: string
  storefront?: string
  businessPlatform?: string
  appManagement?: string
  userId: string
}

/**
 * What a command analytics user ID identifies:
 *
 * - `account`: a Shopify account UUID.
 * - `store_admin_user`: the numeric ID of a user of a store's admin.
 * - `preview_store_shop`: the shop ID that a preview store created without an account reports.
 * - `credential`: a pseudonym derived from a token or a password.
 */
export type UserIdKind = 'account' | 'store_admin_user' | 'preview_store_shop' | 'credential'

/** A command analytics user ID and what it identifies. `kind` is `undefined` when that is not known. */
interface AnalyticsUserId {
  id: string
  kind: UserIdKind | undefined
}

export type AuthMethod =
  | 'partners_token'
  | 'service_account_token'
  | 'device_auth'
  | 'theme_access_token'
  | 'custom_app_token'
  | 'none'

let userId: undefined | string
let userIdKind: UserIdKind | undefined
let authMethod: AuthMethod = 'none'
let commandSessionId: string | undefined

/**
 * Retrieves a stable user identifier for analytics, and what it identifies, from one decision, so that the kind always
 * describes the ID that is returned.
 *
 * Evaluation order:
 * 1. If an automation token or theme token variable is set, returns a deterministic UUID derived from that secret, of
 *    kind `credential`.
 * 2. Otherwise, if `setLastSeenUserIdAfterAuth` was called (e.g. after OAuth), returns that ID and the kind recorded
 *    with it.
 * 3. Otherwise, if a persisted CLI session ID is available, returns it, of kind `account`.
 * 4. Otherwise returns `'unknown'`, of no kind.
 *
 * @returns A Promise that resolves to the user ID and its kind.
 */
export async function getLastSeenUserIdWithKindAfterAuth(): Promise<AnalyticsUserId> {
  const customToken = getAppAutomationToken() ?? themeToken()
  if (customToken) return {id: nonRandomUUID(customToken), kind: 'credential'}

  if (userId) return {id: userId, kind: userIdKind}

  const currentSessionId = getCurrentSessionId()
  if (currentSessionId) return {id: currentSessionId, kind: 'account'}

  return {id: 'unknown', kind: undefined}
}

/**
 * Retrieves a stable user identifier for analytics, or `'unknown'` if none applies. The ID is the one that
 * `getLastSeenUserIdWithKindAfterAuth` returns, in the same evaluation order.
 *
 * @returns A Promise that resolves to the user ID as a string.
 */
export async function getLastSeenUserIdAfterAuth(): Promise<string> {
  return (await getLastSeenUserIdWithKindAfterAuth()).id
}

/**
 * Records the user ID of the command analytics event and what that ID identifies.
 *
 * `getLastSeenUserIdWithKindAfterAuth` returns the kind only together with this ID. A token variable takes precedence
 * over both, so that the kind never describes an ID that the event does not report.
 *
 * @param id - The user ID.
 * @param kind - What the user ID identifies. `undefined` records that it is not known.
 */
export function setLastSeenUserIdAfterAuth(id: string, kind: UserIdKind | undefined) {
  userId = id
  userIdKind = kind
}

/**
 * Retrieves the last seen authentication method used in the current session.
 *
 * This function checks for the authentication method in the following order:
 * 1. Returns the cached auth method if it's not 'none'.
 * 2. Checks for a cached session, which implies 'device_auth' was used.
 * 3. Checks for an automation token in the environment: `service_account_token` for SHOPIFY_SERVICE_ACCOUNT_TOKEN,
 *    `partners_token` for the app and Partner variables.
 * 4. Checks for a theme password in the environment.
 * 5. If none of the above are true, returns 'none'.
 *
 * @returns A Promise that resolves to the last seen authentication method as an AuthMethod type.
 */
export async function getLastSeenAuthMethod(): Promise<AuthMethod> {
  if (authMethod !== 'none') return authMethod

  if (getCurrentSessionId()) return 'device_auth'

  return getCredentialAuthMethod() ?? 'none'
}

/**
 * Retrieves the authentication method of the token variable that `getLastSeenUserIdWithKindAfterAuth` derives a user ID
 * of kind `credential` from. Both functions check the variables in the same order:
 * 1. An automation token: `service_account_token` for SHOPIFY_SERVICE_ACCOUNT_TOKEN, `partners_token` for the app and
 *    Partner variables.
 * 2. A theme password: `theme_access_token` for a Theme Access password, `custom_app_token` for any other password.
 *
 * @returns The authentication method of the token variable, or `undefined` when no token variable is set.
 */
export function getCredentialAuthMethod(): AuthMethod | undefined {
  if (getAppAutomationToken()) return automationTokenAuthMethod()

  const themePassword = themeToken()
  if (themePassword) {
    return isThemeAccessSession({token: themePassword, storeFqdn: ''}) ? 'theme_access_token' : 'custom_app_token'
  }

  return undefined
}

export function setLastSeenAuthMethod(method: AuthMethod) {
  authMethod = method
}

export function setCommandSessionId(sessionId: string | undefined) {
  commandSessionId = sessionId
}

export interface EnsureAuthenticatedAdditionalOptions {
  noPrompt?: boolean
  forceRefresh?: boolean
  forceNewSession?: boolean
}

/**
 * This method ensures that we have a valid session to authenticate against the given applications using the provided scopes.
 *
 * @param applications - An object containing the applications we need to be authenticated with.
 * @param _env - Optional environment variables to use.
 * @param options - Optional extra options to use.
 * @returns An instance with the access tokens organized by application.
 */
export async function ensureAuthenticated(
  applications: OAuthApplications,
  _env?: NodeJS.ProcessEnv,
  {forceRefresh = false, noPrompt = false, forceNewSession = false}: EnsureAuthenticatedAdditionalOptions = {},
): Promise<OAuthSession> {
  // Commands that support automation tokens exchange them before calling this function, and getAppAutomationToken
  // returns no token when the variables are invalid, so an invalid environment always reaches this check before any
  // login starts.
  const variablesProblem = automationTokenVariablesProblem()
  if (variablesProblem) throw new AbortError(variablesProblem.message, variablesProblem.tryMessage)
  ensureNoServiceAccountToken()

  const fqdn = await identityFqdn()

  const previousStoreFqdn = applications.adminApi?.storeFqdn
  if (previousStoreFqdn) {
    const normalizedStoreName = normalizeStoreFqdn(previousStoreFqdn)
    if (previousStoreFqdn === applications.adminApi?.storeFqdn) {
      applications.adminApi.storeFqdn = normalizedStoreName
    }
  }

  const sessions = (await sessionStore.fetch()) ?? {}

  const storedCurrentSessionId = commandSessionId ? undefined : getCurrentSessionId()
  let currentSessionId = forceNewSession ? undefined : (commandSessionId ?? storedCurrentSessionId)
  if (!currentSessionId && !commandSessionId) {
    const userIds = Object.keys(sessions[fqdn] ?? {})
    if (userIds.length > 0) currentSessionId = userIds[0]
  }
  const currentSession: Session | undefined =
    currentSessionId && !forceNewSession ? sessions[fqdn]?.[currentSessionId] : undefined
  const scopes = getFlattenScopes(applications)

  outputDebug(outputContent`Validating existing session against the scopes:
${outputToken.json(scopes)}
For applications:
${outputToken.json(applications)}
`)

  const validationResult = await validateSession(scopes, applications, currentSession)

  let newSession = {}
  let sessionWasRefreshed = false
  let refreshedSession: Session | undefined

  if (validationResult === 'needs_full_auth') {
    await throwOnNoPrompt(noPrompt)
    outputDebug(outputContent`Initiating the full authentication flow...`)
    newSession = await executeCompleteFlow(applications, currentSession?.identity.alias)
  } else if (validationResult === 'needs_refresh' || forceRefresh) {
    outputDebug(outputContent`The current session is valid but needs refresh. Refreshing...`)
    const refreshResult = await sessionStore.withSessionStoreLock(async (store) => {
      const latestSessions = (await store.fetch()) ?? {}
      const latestSession = currentSessionId ? latestSessions[fqdn]?.[currentSessionId] : undefined
      if (!latestSession) {
        return {kind: 'reauthenticate' as const, alias: currentSession?.identity.alias}
      }

      if (!currentSession || !hasSameSessionCredentials(latestSession, currentSession)) {
        const latestValidationResult = await validateSession(scopes, applications, latestSession)
        if (latestValidationResult === 'needs_full_auth') {
          return {kind: 'reauthenticate' as const, alias: latestSession.identity.alias}
        }
        if (latestValidationResult === 'ok' && !forceRefresh) {
          return {kind: 'session' as const, session: latestSession, refreshed: false}
        }
      }

      try {
        const refreshedSession = {...latestSession, ...(await refreshTokens(latestSession, applications))}
        await store.storeSession(fqdn, latestSession.identity.userId, refreshedSession)
        return {kind: 'session' as const, session: refreshedSession, refreshed: true}
      } catch (error) {
        if (error instanceof InvalidGrantError) {
          if (noPrompt) {
            await store.removeSession(fqdn, latestSession.identity.userId, latestSession)
            await throwOnNoPrompt(true)
          }
          return {kind: 'reauthenticate' as const, alias: latestSession.identity.alias}
        }
        if (error instanceof InvalidRequestError) {
          await store.removeSession(fqdn, latestSession.identity.userId, latestSession)
          throw new AbortError('\nError validating auth session', "We've cleared the current session, please try again")
        }
        throw error
      }
    })

    if (refreshResult.kind === 'reauthenticate') {
      await throwOnNoPrompt(noPrompt)
      newSession = await executeCompleteFlow(applications, refreshResult.alias)
    } else {
      refreshedSession = refreshResult.session
      sessionWasRefreshed = refreshResult.refreshed
    }
  }

  const completeSession = {...(refreshedSession ?? currentSession), ...newSession} as Session
  const newSessionId = completeSession.identity.userId
  // Save the new session info if it has changed
  if (!isEmpty(newSession)) {
    await sessionStore.withSessionStoreLock(async (store) => {
      await store.storeSession(fqdn, newSessionId, completeSession)
      if (!commandSessionId) store.setCurrentSessionId(newSessionId)
    })
  } else if (sessionWasRefreshed && !commandSessionId) {
    await sessionStore.withSessionStoreLock(async (store) => {
      if (store.getCurrentSessionId() === storedCurrentSessionId) store.setCurrentSessionId(newSessionId)
    })
  }

  const tokens = await tokensFor(applications, completeSession)

  const envToken = getAppAutomationToken()
  if (envToken && applications.partnersApi) {
    tokens.partners = (await exchangeCustomPartnerToken(envToken)).accessToken
  }

  setLastSeenAuthMethod(envToken ? 'partners_token' : 'device_auth')
  setLastSeenUserIdAfterAuth(tokens.userId, 'account')
  return tokens
}

async function throwOnNoPrompt(noPrompt: boolean) {
  if (!noPrompt) return
  throw new AbortError(
    `The currently available CLI credentials are invalid.

The CLI is currently unable to prompt for reauthentication.`,
    'Restart the CLI process you were running. If in an interactive terminal, you will be prompted to reauthenticate. If in a non-interactive terminal, ensure the correct credentials are available in the program environment.',
  )
}

function hasSameSessionCredentials(first: Session, second: Session): boolean {
  return (
    first.identity.userId === second.identity.userId &&
    first.identity.accessToken === second.identity.accessToken &&
    first.identity.refreshToken === second.identity.refreshToken &&
    first.identity.expiresAt.getTime() === second.identity.expiresAt.getTime()
  )
}

/**
 * Execute the full authentication flow.
 *
 * @param applications - An object containing the applications we need to be authenticated with.
 * @param existingAlias - Optional alias from a previous session to preserve if the email fetch fails.
 */
async function executeCompleteFlow(applications: OAuthApplications, existingAlias?: string): Promise<Session> {
  const scopes = getFlattenScopes(applications)
  const exchangeScopes = getExchangeScopes(applications)
  const store = applications.adminApi?.storeFqdn

  let identityToken: IdentityToken
  const identityTokenInformation = getIdentityTokenInformation()
  if (identityTokenInformation) {
    identityToken = buildIdentityTokenFromEnv(scopes, identityTokenInformation)
  } else {
    // Request a device code to authorize without a browser redirect.
    outputDebug(outputContent`Requesting device authorization code...`)
    const deviceAuth = await requestDeviceAuthorization(scopes)

    // Poll for the identity token
    outputDebug(outputContent`Starting polling for the identity token...`)
    identityToken = await pollForDeviceAuthorization(deviceAuth.deviceCode, deviceAuth.interval)
  }

  // Exchange identity token for application tokens
  outputDebug(outputContent`CLI token received. Exchanging it for application tokens...`)
  const result = await exchangeAccessForApplicationTokens(identityToken, exchangeScopes, store)

  // Preserve existing alias if available, otherwise try fetching email
  const businessPlatformToken = result[applicationId('business-platform')]?.accessToken
  const alias = existingAlias ?? (await fetchEmail(businessPlatformToken)) ?? identityToken.userId

  const session: Session = {
    identity: {
      ...identityToken,
      alias,
    },
    applications: result,
  }

  outputCompleted(`Logged in.`)

  return session
}

/**
 * Refresh the tokens for a given session.
 *
 * @param session - The session to refresh.
 */
async function refreshTokens(session: Session, applications: OAuthApplications): Promise<Session> {
  // Refresh Identity Token
  const identityToken = await refreshAccessToken(session.identity)
  // Exchange new identity token for application tokens
  const exchangeScopes = getExchangeScopes(applications)
  const applicationTokens = await exchangeAccessForApplicationTokens(
    identityToken,
    exchangeScopes,
    applications.adminApi?.storeFqdn,
  )

  return {
    identity: {...identityToken, alias: session.identity.alias},
    applications: applicationTokens,
  }
}

/**
 * Get the application tokens for a given session.
 *
 * @param applications - An object containing the applications we need the tokens for.
 * @param session - The current session.
 * @param fqdn - The identity FQDN.
 */
async function tokensFor(applications: OAuthApplications, session: Session): Promise<OAuthSession> {
  const tokens: OAuthSession = {
    userId: session.identity.userId,
  }

  if (applications.adminApi) {
    const appId = applicationId('admin')
    const realAppId = `${applications.adminApi.storeFqdn}-${appId}`
    const token = session.applications[realAppId]?.accessToken
    if (token) {
      tokens.admin = {token, storeFqdn: applications.adminApi.storeFqdn}
    }
  }

  if (applications.partnersApi) {
    const appId = applicationId('partners')
    tokens.partners = session.applications[appId]?.accessToken
  }

  if (applications.storefrontRendererApi) {
    const appId = applicationId('storefront-renderer')
    tokens.storefront = session.applications[appId]?.accessToken
  }

  if (applications.businessPlatformApi) {
    const appId = applicationId('business-platform')
    tokens.businessPlatform = session.applications[appId]?.accessToken
  }

  if (applications.appManagementApi) {
    const appId = applicationId('app-management')
    tokens.appManagement = session.applications[appId]?.accessToken
  }

  return tokens
}

// Scope Helpers
/**
 * Get a flattened array of scopes for the given applications.
 *
 * @param apps - An object containing the applications we need the scopes for.
 * @returns A flattened array of scopes.
 */
function getFlattenScopes(apps: OAuthApplications): string[] {
  const admin = apps.adminApi?.scopes ?? []
  const partner = apps.partnersApi?.scopes ?? []
  const storefront = apps.storefrontRendererApi?.scopes ?? []
  const businessPlatform = apps.businessPlatformApi?.scopes ?? []
  const appManagement = apps.appManagementApi?.scopes ?? []
  const requestedScopes = [...admin, ...partner, ...storefront, ...businessPlatform, ...appManagement]
  return allDefaultScopes(requestedScopes)
}

/**
 * Get the scopes for the given applications.
 *
 * @param apps - An object containing the applications we need the scopes for.
 * @returns An object containing the scopes for each application.
 */
function getExchangeScopes(apps: OAuthApplications): ExchangeScopes {
  const adminScope = apps.adminApi?.scopes ?? []
  const partnerScope = apps.partnersApi?.scopes ?? []
  const storefrontScopes = apps.storefrontRendererApi?.scopes ?? []
  const businessPlatformScopes = apps.businessPlatformApi?.scopes ?? []
  const appManagementScopes = apps.appManagementApi?.scopes ?? []
  return {
    admin: apiScopes('admin', adminScope),
    partners: apiScopes('partners', partnerScope),
    storefront: apiScopes('storefront-renderer', storefrontScopes),
    businessPlatform: apiScopes('business-platform', businessPlatformScopes),
    appManagement: apiScopes('app-management', appManagementScopes),
  }
}

function buildIdentityTokenFromEnv(
  scopes: string[],
  identityTokenInformation: {accessToken: string; refreshToken: string; userId: string},
) {
  return {
    ...identityTokenInformation,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    scopes,
    alias: undefined,
  }
}
