import {shopifyFetch} from './http.js'
import {nonRandomUUID} from './crypto.js'
import {getAppAutomationToken, getIdentityTokenInformation} from './environment.js'
import {AbortError, BugError} from './error.js'
import {identityFqdn, normalizeStoreFqdn} from './context/fqdn.js'
import {outputContent, outputToken, outputDebug} from './output.js'
import * as sessionStore from '../../private/node/session/store.js'
import {automationTokenVariable} from '../../private/node/session/automation-token.js'
import {environmentVariables} from '../../private/node/constants.js'
import {
  exchangeCustomPartnerToken,
  exchangeAppAutomationTokenForAppManagementAccessToken,
  exchangeAppAutomationTokenForBusinessPlatformAccessToken,
  revokeRefreshToken,
} from '../../private/node/session/exchange.js'
import {
  AdminAPIScope,
  AppManagementAPIScope,
  BusinessPlatformScope,
  EnsureAuthenticatedAdditionalOptions,
  PartnersAPIScope,
  StorefrontRendererScope,
  ensureAuthenticated,
  setCommandSessionId,
  setLastSeenAuthMethod,
  setLastSeenUserIdAfterAuth,
} from '../../private/node/session.js'
import {isThemeAccessSession} from '../../private/node/api/rest.js'
import {resolvePermanentStoreFqdn} from '../../private/node/session/permanent-store-domain.js'

/**
 * Session Object to access the Admin API, includes the token and the store FQDN.
 */
export interface AdminSession {
  token: string
  storeFqdn: string
}

/**
 * Session Object for Partners API and App Management API access.
 */
export interface Session {
  token: string
  businessPlatformToken: string
  accountInfo: AccountInfo
  userId: string
}

export type AccountInfo = UserAccountInfo | ServiceAccountInfo | UnknownAccountInfo

/**
 * Records the user ID that should be attached to command analytics for this process.
 *
 * @param userId - User identifier to report on the command analytics event.
 * @param kind - What the user ID identifies: a Shopify account UUID (`account`), the numeric ID of a user of a store's
 * admin (`store_admin_user`), the shop ID that a preview store created without an account reports
 * (`preview_store_shop`), or a pseudonym derived from a token or a password (`credential`). Omit it when it is not known.
 */
export function setLastSeenUserId(
  userId: string,
  kind?: 'account' | 'store_admin_user' | 'preview_store_shop' | 'credential',
): void {
  setLastSeenUserIdAfterAuth(userId, kind)
}

/**
 * Finds a stored Shopify account session by alias without changing the current session.
 *
 * @param alias - The account alias to find.
 * @returns The matching session ID, or undefined if no session matches.
 */
export async function findSessionIdByAlias(alias: string): Promise<string | undefined> {
  return sessionStore.findSessionByAlias(alias)
}

/**
 * Selects a stored Shopify account session by alias for the current command process.
 *
 * @param alias - The account alias to select. Passing undefined clears the command selection.
 */
export async function setCurrentSessionAlias(alias?: string): Promise<void> {
  if (!alias) {
    setCommandSessionId(undefined)
    return
  }

  const sessionId = await findSessionIdByAlias(alias)
  if (!sessionId) {
    throw new AbortError(
      outputContent`No authenticated account found for alias ${outputToken.yellow(alias)}.`,
      outputContent`Run ${outputToken.genericShellCommand(`shopify auth login`)} first.`,
    )
  }
  setCommandSessionId(sessionId)
}

interface UserAccountInfo {
  type: 'UserAccount'
  email: string
}

interface ServiceAccountInfo {
  type: 'ServiceAccount'
  orgName: string
}

interface UnknownAccountInfo {
  type: 'UnknownAccount'
}

/**
 * Type guard to check if an account is a UserAccount.
 *
 * @param account - The account to check.
 * @returns True if the account is a UserAccount.
 */
export function isUserAccount(account: AccountInfo): account is UserAccountInfo {
  return account.type === 'UserAccount'
}

/**
 * Type guard to check if an account is a ServiceAccount.
 *
 * @param account - The account to check.
 * @returns True if the account is a ServiceAccount.
 */
export function isServiceAccount(account: AccountInfo): account is ServiceAccountInfo {
  return account.type === 'ServiceAccount'
}

/**
 * Ensure that we have a valid session with no particular scopes.
 *
 * @param env - Optional environment variables to use.
 * @param options - Optional extra options to use.
 * @returns The user ID.
 */
export async function ensureAuthenticatedUser(
  env = process.env,
  options: EnsureAuthenticatedAdditionalOptions = {},
): Promise<{userId: string}> {
  outputDebug(outputContent`Ensuring that the user is authenticated with no particular scopes`)
  const tokens = await ensureAuthenticated({}, env, options)
  return {userId: tokens.userId}
}

/**
 * Ensure that we have a valid session to access the Partners API.
 * If SHOPIFY_CLI_PARTNERS_TOKEN exists, that token will be used to obtain a valid Partners Token
 * If SHOPIFY_CLI_PARTNERS_TOKEN exists, scopes will be ignored.
 *
 * @param scopes - Optional array of extra scopes to authenticate with.
 * @param env - Optional environment variables to use.
 * @param options - Optional extra options to use.
 * @returns The access token for the Partners API.
 */
export async function ensureAuthenticatedPartners(
  scopes: PartnersAPIScope[] = [],
  env = process.env,
  options: EnsureAuthenticatedAdditionalOptions = {},
): Promise<{token: string; userId: string}> {
  outputDebug(outputContent`Ensuring that the user is authenticated with the Partners API with the following scopes:
${outputToken.json(scopes)}
`)
  const envToken = getAppAutomationToken()
  if (envToken) {
    const result = await exchangeCustomPartnerToken(envToken)
    return {token: result.accessToken, userId: result.userId}
  }
  const tokens = await ensureAuthenticated({partnersApi: {scopes}}, env, options)
  if (!tokens.partners) {
    throw new BugError('No partners token found after ensuring authenticated')
  }
  return {token: tokens.partners, userId: tokens.userId}
}

/**
 * Ensure that we have a valid session to access the App Management API.
 *
 * @param options - Optional extra options to use.
 * @param appManagementScopes - Optional array of extra scopes to authenticate with.
 * @param businessPlatformScopes - Optional array of extra scopes to authenticate with.
 * @param env - Optional environment variables to use.
 * @returns The access token for the App Management API.
 */
export async function ensureAuthenticatedAppManagementAndBusinessPlatform(
  options: EnsureAuthenticatedAdditionalOptions = {},
  appManagementScopes: AppManagementAPIScope[] = [],
  businessPlatformScopes: BusinessPlatformScope[] = [],
  env = process.env,
): Promise<{appManagementToken: string; userId: string; businessPlatformToken: string}> {
  outputDebug(outputContent`Ensuring that the user is authenticated with the App Management API with the following scopes:
${outputToken.json(appManagementScopes)}
`)

  const envToken = getAppAutomationToken()
  if (envToken) {
    const appManagementToken = await exchangeAppAutomationTokenForAppManagementAccessToken(envToken)
    // Request no explicit scopes, as ensureAuthenticatedBusinessPlatform does. App commands also call the
    // organizations API to find and list stores, which admits the token only with an organization scope such as
    // organization.store-management. Only some tokens hold it, so naming it would fail the exchange for the others.
    const businessPlatformToken = await exchangeAppAutomationTokenForBusinessPlatformAccessToken(envToken, [])

    return {
      appManagementToken: appManagementToken.accessToken,
      userId: appManagementToken.userId,
      businessPlatformToken: businessPlatformToken.accessToken,
    }
  }

  const tokens = await ensureAuthenticated(
    {appManagementApi: {scopes: appManagementScopes}, businessPlatformApi: {scopes: businessPlatformScopes}},
    env,
    options,
  )
  if (!tokens.appManagement || !tokens.businessPlatform) {
    throw new BugError('No App Management or Business Platform token found after ensuring authenticated')
  }

  return {
    appManagementToken: tokens.appManagement,
    userId: tokens.userId,
    businessPlatformToken: tokens.businessPlatform,
  }
}

/**
 * Ensure that we have a valid session to access the Storefront API.
 *
 * @param scopes - Optional array of extra scopes to authenticate with.
 * @param password - Optional password to use.
 * @param options - Optional extra options to use.
 * @returns The access token for the Storefront API.
 */
export async function ensureAuthenticatedStorefront(
  scopes: StorefrontRendererScope[] = [],
  password: string | undefined = undefined,
  options: EnsureAuthenticatedAdditionalOptions = {},
): Promise<string> {
  if (password) {
    const session = {token: password, storeFqdn: ''}
    const authMethod = isThemeAccessSession(session) ? 'theme_access_token' : 'custom_app_token'
    setLastSeenAuthMethod(authMethod)
    setLastSeenUserIdAfterAuth(nonRandomUUID(password), 'credential')
    return password
  }

  outputDebug(outputContent`Ensuring that the user is authenticated with the Storefront API with the following scopes:
${outputToken.json(scopes)}
`)
  const tokens = await ensureAuthenticated({storefrontRendererApi: {scopes}}, process.env, options)
  if (!tokens.storefront) {
    throw new BugError('No storefront token found after ensuring authenticated')
  }
  return tokens.storefront
}

/**
 * Ensure that we have a valid Admin session for the given store.
 *
 * @param store - Store fqdn to request auth for.
 * @param scopes - Optional array of extra scopes to authenticate with.
 * @param options - Optional extra options to use.
 * @returns The access token for the Admin API.
 */
export async function ensureAuthenticatedAdmin(
  store: string,
  scopes: AdminAPIScope[] = [],
  options: EnsureAuthenticatedAdditionalOptions = {},
): Promise<AdminSession> {
  outputDebug(outputContent`Ensuring that the user is authenticated with the Admin API with the following scopes for the store ${outputToken.raw(
    store,
  )}:
${outputToken.json(scopes)}
`)
  const tokens = await ensureAuthenticated({adminApi: {scopes, storeFqdn: store}}, process.env, {
    ...options,
  })
  if (!tokens.admin) {
    throw new BugError('No admin token found after ensuring authenticated')
  }
  return tokens.admin
}

/**
 * Ensure that we have a valid session to access the Theme API.
 * If a password is provided, that token will be used against Theme Access API.
 * Otherwise, it will ensure that the user is authenticated with the Admin API.
 *
 * Theme Access passwords only work with the store's permanent `.myshopify.com` domain, so when the password is a
 * Theme Access password the returned session uses the permanent domain of `store`, even if `store` is another of the
 * store's domains.
 *
 * @param store - Store fqdn to request auth for.
 * @param password - Password generated from Theme Access app.
 * @param scopes - Optional array of extra scopes to authenticate with.
 * @param options - Optional extra options to use.
 * @returns The access token and store.
 */
export async function ensureAuthenticatedThemes(
  store: string,
  password: string | undefined,
  scopes: AdminAPIScope[] = [],
  options: EnsureAuthenticatedAdditionalOptions = {},
): Promise<AdminSession> {
  outputDebug(outputContent`Ensuring that the user is authenticated with the Theme API with the following scopes:
${outputToken.json(scopes)}
`)
  if (password) {
    validateThemePassword(password, store)
    const session = {token: password, storeFqdn: store}
    const themeAccess = isThemeAccessSession(session)
    setLastSeenAuthMethod(themeAccess ? 'theme_access_token' : 'custom_app_token')
    setLastSeenUserIdAfterAuth(nonRandomUUID(password), 'credential')
    if (themeAccess) session.storeFqdn = await resolvePermanentStoreFqdn(store)
    return session
  }
  return ensureAuthenticatedAdmin(store, scopes, options)
}

/**
 * Rejects a password with a character outside printable ASCII, which no Theme Access password or Admin API token has.
 * The password goes into a request header. The HTTP client refuses most of these characters before the request leaves
 * the machine, with an error that repeats the password, and the store rejects the rest.
 *
 * @param password - Password generated from the Theme Access app, or an Admin API access token.
 * @param store - Store the password is for.
 * @throws AbortError when the password has a character outside printable ASCII.
 */
function validateThemePassword(password: string, store: string): void {
  if (/^[\x20-\x7E]*$/.test(password)) return

  throw new AbortError(
    `The password for ${store} contains a character that isn't allowed.`,
    'A password can contain only printable ASCII characters. Line breaks, arrow-key presses, and the dots that hide a password often get into a password when it is copied.',
    [
      'Copy the password again from the Theme Access app, or the Admin API access token again from your app, and run the command again.',
    ],
  )
}

/**
 * Options for `ensureAuthenticatedBusinessPlatform`.
 */
export interface EnsureAuthenticatedBusinessPlatformOptions extends EnsureAuthenticatedAdditionalOptions {
  /**
   * Authenticate with the automation token set in the environment, when there is one, instead of the
   * logged-in user. Only commands that support automation tokens opt in; other callers, such as
   * Hydrogen's login, keep using the user's session.
   */
  allowAutomationToken?: boolean
}

/**
 * Ensure that we have a valid session to access the Business Platform API.
 *
 * @param scopes - Optional array of extra scopes to authenticate with. Ignored when an automation token is used.
 * @param options - Optional extra options to use.
 * @returns The access token for the Business Platform API.
 */
export async function ensureAuthenticatedBusinessPlatform(
  scopes: BusinessPlatformScope[] = [],
  options: EnsureAuthenticatedBusinessPlatformOptions = {},
): Promise<string> {
  outputDebug(outputContent`Ensuring that the user is authenticated with the Business Platform API with the following scopes:
${outputToken.json(scopes)}
`)
  const {allowAutomationToken = false, ...authenticationOptions} = options
  const automationToken = allowAutomationToken ? getAppAutomationToken() : undefined
  if (automationToken) {
    // Request no explicit scopes, so Identity issues every Business Platform scope the token holds. The organizations
    // API admits a CLI token only with a scope such as organization.store-management, and naming that scope would
    // fail the exchange for app and Partner tokens, which don't hold it.
    const result = await exchangeAppAutomationTokenForBusinessPlatformAccessToken(automationToken, [])
    return result.accessToken
  }

  const tokens = await ensureAuthenticated({businessPlatformApi: {scopes}}, process.env, authenticationOptions)
  if (!tokens.businessPlatform) {
    throw new BugError('No business-platform token found after ensuring authenticated')
  }
  return tokens.businessPlatform
}

/**
 * Whether SHOPIFY_SERVICE_ACCOUNT_TOKEN is set, which makes it the automation token the CLI authenticates with.
 *
 * True even when it's empty or set together with another automation token variable. Commands use this to skip logins
 * saved on this machine, and authentication then reports any problem with the variables.
 *
 * @returns True when SHOPIFY_SERVICE_ACCOUNT_TOKEN is set.
 */
export function isServiceAccountTokenSet(): boolean {
  return automationTokenVariable() === environmentVariables.serviceAccountToken
}

/**
 * Fails when SHOPIFY_SERVICE_ACCOUNT_TOKEN is set, for commands that can't run with that token.
 *
 * Service account tokens can't log in as a user or call a store's Admin API, so commands that need either
 * refuse to run instead of quietly using the person's own login. `ensureAuthenticated` runs this check before any
 * login. Commands that run on a login saved by `shopify store auth` call it before loading that login.
 *
 * @throws AbortError when SHOPIFY_SERVICE_ACCOUNT_TOKEN is set.
 */
export function ensureNoServiceAccountToken(): void {
  if (!isServiceAccountTokenSet()) return
  const variable = environmentVariables.serviceAccountToken

  throw new AbortError(`This command can't use ${variable}.`, `Unset ${variable} to run it with your Shopify account.`)
}

async function fetchSessionsForLogout() {
  try {
    return await sessionStore.fetch()
  } catch (error) {
    // Logout is the recovery path for an unreadable store, so clear it instead of failing.
    if (error instanceof sessionStore.UnreadableSessionStoreError) return undefined
    throw error
  }
}

/**
 * Logout from Shopify. Revokes the stored tokens at Identity, best effort, then removes local session data.
 *
 * @returns A promise that resolves when the logout is complete.
 */
export async function logout(): Promise<void> {
  let revokeFailed = false
  try {
    const sessions = await fetchSessionsForLogout()
    const envRefreshToken = getIdentityTokenInformation()?.refreshToken
    const refreshTokens = Object.values(sessions?.[await identityFqdn()] ?? {})
      .map((session) => session.identity.refreshToken)
      .filter((token) => token !== envRefreshToken)
    const results = await Promise.all(refreshTokens.map((token) => revokeRefreshToken(token)))
    revokeFailed = results.includes(false)
  } finally {
    await sessionStore.remove()
  }
  if (revokeFailed)
    outputDebug("Couldn't revoke your CLI tokens at Shopify. They were still removed from this machine.")
}

/**
 * Ensure that we have a valid Admin session for the given store, with access on behalf of the app.
 *
 * See `ensureAuthenticatedAdmin` for access on behalf of a user.
 *
 * @param storeFqdn - Store handle or domain, normalized with `normalizeStoreFqdn`. Unsupported URL components are
 * rejected before the client secret is sent.
 * @param clientId - Client ID of the app.
 * @param clientSecret - Client secret of the app.
 * @returns The access token for the Admin API.
 */
export async function ensureAuthenticatedAdminAsApp(
  storeFqdn: string,
  clientId: string,
  clientSecret: string,
): Promise<AdminSession> {
  const normalizedStoreFqdn = normalizeStoreFqdn(storeFqdn)
  const bodyData = {
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'client_credentials',
  }
  const tokenResponse = await shopifyFetch(
    `https://${normalizedStoreFqdn}/admin/oauth/access_token`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyData),
    },
    'slow-request',
  )

  const body = await tokenResponse.text()

  if (tokenResponse.status === 400) {
    if (body.includes('app_not_installed')) {
      throw new AbortError(
        outputContent`App is not installed on ${outputToken.green(
          normalizedStoreFqdn,
        )}. Try running ${outputToken.genericShellCommand(`shopify app dev`)} to connect your app to the shop.`,
      )
    }
    throw new AbortError(
      `Failed to get access token for app ${clientId} on store ${normalizedStoreFqdn}: ${tokenResponse.statusText}`,
    )
  }
  try {
    const tokenJson = JSON.parse(body) as {access_token: string}
    return {token: tokenJson.access_token, storeFqdn: normalizedStoreFqdn}
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new AbortError(
        `Received invalid response from admin authentication service (HTTP ${tokenResponse.status}).`,
        'The response could not be parsed as JSON. The service may be temporarily unavailable. Please try again.',
      )
    }
    throw error
  }
}
