import {ApplicationToken, IdentityToken} from './schema.js'
import {applicationId, clientId as getIdentityClientId} from './identity.js'
import {tokenExchangeScopes} from './scopes.js'
import {automationTokenAuthMethod, automationTokenVariable} from './automation-token.js'
import {environmentVariables} from '../constants.js'
import {API} from '../api.js'
import {identityFqdn} from '../../../public/node/context/fqdn.js'
import {shopifyFetch} from '../../../public/node/http.js'
import {err, ok, Result} from '../../../public/node/result.js'
import {AbortError, BugError} from '../../../public/node/error.js'
import {type TokenItem} from '../../../public/node/ui.js'
import {setLastSeenAuthMethod, setLastSeenUserIdAfterAuth} from '../session.js'
import {nonRandomUUID} from '../../../public/node/crypto.js'
import {outputDebug} from '../../../public/node/output.js'

import * as jose from 'jose'

/** How long to wait for Identity to revoke a token on logout before giving up. */
const REVOKE_TOKEN_TIMEOUT_MS = 3000

export class InvalidGrantError extends Error {}
export class InvalidRequestError extends Error {
  /** Identity's `error_description`, when it sent one. Says what about the request was invalid. */
  readonly description: string

  constructor(description = '') {
    super()
    this.description = description
  }
}
class InvalidTargetError extends AbortError {}

/**
 * Why Identity refused to exchange an automation token, read from its `error_description`.
 *
 * - `missing_access`: the token doesn't hold a scope the exchange asked for, so the account lacks that capability.
 * - `rejected_token`: the token itself was refused: revoked, expired, malformed, or not a token Identity knows.
 * - `unknown`: anything else, including a network failure.
 */
type AutomationTokenExchangeFailure = 'missing_access' | 'rejected_token' | 'unknown'

function automationTokenExchangeFailure(error: unknown): AutomationTokenExchangeFailure {
  if (!(error instanceof InvalidRequestError)) return 'unknown'
  // Identity's two ways of saying the token holds no scope the exchange asked for. Its third 'scope' message,
  // "specified scopes cannot be granted to this audience", is about the CLI's own request, so it stays generic.
  if (
    error.description.includes("Invalid 'scope' value: new scopes must not be specified") ||
    error.description.includes("Invalid 'scope' value: no useable scope")
  ) {
    return 'missing_access'
  }
  if (error.description.includes("Invalid 'subject_token' value")) return 'rejected_token'
  return 'unknown'
}

/**
 * The capability a service account needs for the scopes an exchange asks for, named as the Shopify admin names it.
 */
function capabilityForScopes(scopes: string[]): string | undefined {
  if (scopes.includes('https://api.shopify.com/auth/organization.apps.manage')) return 'App development'
  if (scopes.includes('https://api.shopify.com/auth/organization.store-management')) return 'Dev store management'
  return undefined
}

/**
 * The error shown when an automation token can't be exchanged for an API's access token.
 *
 * Says what Identity refused, so a token that merely lacks a capability isn't reported as wrong or expired.
 */
class AutomationTokenExchangeError extends AbortError {
  constructor(apiName: API, scopes: string[], cause: unknown) {
    const {message, tryMessage} = automationTokenExchangeMessages(apiName, scopes, cause)
    super(message, tryMessage)
  }
}

function automationTokenExchangeMessages(
  apiName: API,
  scopes: string[],
  cause: unknown,
): {message: string; tryMessage: TokenItem} {
  const prettyName = apiName.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
  const variable = automationTokenVariable() ?? environmentVariables.serviceAccountToken
  // Named loosely on purpose: the admin page that manages service accounts has moved before and can move again.
  const admin: TokenItem = ["in your organization's settings in the Shopify admin"]

  switch (automationTokenExchangeFailure(cause)) {
    case 'missing_access': {
      const capability = capabilityForScopes(scopes)
      const access = capability ? `${capability} access` : `the access the ${prettyName} API needs`
      if (variable === environmentVariables.serviceAccountToken) {
        return {
          message: `The service account behind ${variable} doesn't have ${access}.`,
          tryMessage: [
            'Give it',
            ...(capability ? [{bold: capability}, 'access'] : ['that access']),
            ...admin,
            {char: ','},
            'or use a token from a service account that has it.',
          ],
        }
      }
      // Setting the new variable beside the old one is refused as a conflict, so say to unset it too.
      return {
        message: `The token in ${variable} doesn't have ${access}.`,
        tryMessage: [
          'Use a service account token that has it: create one',
          ...admin,
          {char: ','},
          'set it in',
          {command: environmentVariables.serviceAccountToken},
          'and unset',
          {command: variable},
          {char: '.'},
        ],
      }
    }
    case 'rejected_token':
      return {
        message: `The token in ${variable} was rejected: it has been revoked, has expired, or isn't a valid token.`,
        tryMessage: ['Check the value, or generate a new token', ...admin, {char: '.'}],
      }
    case 'unknown':
      return {
        message: `The custom token provided can't be used for the ${prettyName} API.`,
        tryMessage: 'Ensure the token is correct and not expired.',
      }
  }
}

export interface ExchangeScopes {
  admin: string[]
  partners: string[]
  storefront: string[]
  businessPlatform: string[]
  appManagement: string[]
}

/**
 * Given an identity token, request an application token.
 * @param identityToken - access token obtained in a previous step
 * @param store - the store to use, only needed for admin API
 * @returns An array with the application access tokens.
 */
export async function exchangeAccessForApplicationTokens(
  identityToken: IdentityToken,
  scopes: ExchangeScopes,
  store?: string,
): Promise<Record<string, ApplicationToken>> {
  const token = identityToken.accessToken

  const [partners, storefront, businessPlatform, admin, appManagement] = await Promise.all([
    requestAppToken('partners', token, scopes.partners),
    requestAppToken('storefront-renderer', token, scopes.storefront),
    requestAppToken('business-platform', token, scopes.businessPlatform),
    store ? requestAppToken('admin', token, scopes.admin, store) : {},
    requestAppToken('app-management', token, scopes.appManagement),
  ])

  return {
    ...partners,
    ...storefront,
    ...businessPlatform,
    ...admin,
    ...appManagement,
  }
}

/**
 * Given an expired access token, refresh it to get a new one.
 */
export async function refreshAccessToken(currentToken: IdentityToken): Promise<IdentityToken> {
  const clientId = getIdentityClientId()
  const params = {
    grant_type: 'refresh_token',
    access_token: currentToken.accessToken,
    refresh_token: currentToken.refreshToken,
    client_id: clientId,
  }
  const tokenResult = await tokenRequest(params)
  const value = tokenResult.mapError(tokenRequestErrorHandler).valueOrBug()
  return buildIdentityToken(value, currentToken.userId, currentToken.alias)
}

/**
 * Given a custom app automation token passed as ENV variable, request a valid API access token.
 * @param apiName - The API to exchange for the access token
 * @param token - The app automation token passed as ENV variable `SHOPIFY_APP_AUTOMATION_TOKEN`
 * @param scopes - The scopes to request with the access token
 * @returns An instance with the application access tokens.
 */
async function exchangeAppAutomationTokenForAccessToken(
  apiName: API,
  token: string,
  scopes: string[],
): Promise<{accessToken: string; userId: string}> {
  const appId = applicationId(apiName)
  try {
    const newToken = await requestAppToken(apiName, token, scopes)

    const accessToken = newToken[appId]!.accessToken
    const userId = nonRandomUUID(token)
    setLastSeenUserIdAfterAuth(userId, 'credential')
    setLastSeenAuthMethod(automationTokenAuthMethod())
    return {accessToken, userId}
  } catch (error) {
    const prettyName = apiName.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
    const reason = error instanceof Error ? error.message.slice(0, 200) : 'unknown error'
    outputDebug(`Token exchange for the ${prettyName} API failed: ${reason}`)
    throw new AutomationTokenExchangeError(apiName, scopes, error)
  }
}

/**
 * Given a custom app automation token passed as ENV variable, request a valid Partners API token.
 * This token does not accept extra scopes, just the cli one.
 * @param token - The app automation token passed as ENV variable `SHOPIFY_APP_AUTOMATION_TOKEN`
 * @returns An instance with the application access tokens.
 */
export async function exchangeCustomPartnerToken(token: string): Promise<{accessToken: string; userId: string}> {
  return exchangeAppAutomationTokenForAccessToken('partners', token, tokenExchangeScopes('partners'))
}

/**
 * Given a custom app automation token passed as ENV variable, request a valid App Management API token.
 * @param token - The app automation token passed as ENV variable `SHOPIFY_APP_AUTOMATION_TOKEN`
 * @returns An instance with the application access tokens.
 */
export async function exchangeAppAutomationTokenForAppManagementAccessToken(
  token: string,
): Promise<{accessToken: string; userId: string}> {
  return exchangeAppAutomationTokenForAccessToken('app-management', token, tokenExchangeScopes('app-management'))
}

/**
 * Given a custom app automation token passed as ENV variable, request a valid Business Platform API token.
 * @param token - The app automation token passed as ENV variable `SHOPIFY_APP_AUTOMATION_TOKEN`
 * @param scopes - The scopes to request. An empty list makes Identity issue every Business Platform scope the token holds.
 * @returns An instance with the application access tokens.
 */
export async function exchangeAppAutomationTokenForBusinessPlatformAccessToken(
  token: string,
  scopes: string[] = tokenExchangeScopes('business-platform'),
): Promise<{accessToken: string; userId: string}> {
  return exchangeAppAutomationTokenForAccessToken('business-platform', token, scopes)
}

const identityDeviceErrors = [
  'authorization_pending',
  'access_denied',
  'expired_token',
  'slow_down',
  'unknown_failure',
] as const

type IdentityDeviceError = (typeof identityDeviceErrors)[number]

/**
 * Given a deviceCode obtained after starting a device identity flow, request an identity token.
 * @param deviceCode - The device code obtained after starting a device identity flow
 * @param scopes - The scopes to request
 * @returns An instance with the identity access tokens.
 */
export async function exchangeDeviceCodeForAccessToken(
  deviceCode: string,
): Promise<Result<IdentityToken, IdentityDeviceError>> {
  const clientId = await getIdentityClientId()

  const params = {
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    device_code: deviceCode,
    client_id: clientId,
  }

  const tokenResult = await tokenRequest(params)
  if (tokenResult.isErr()) {
    const deviceError = identityDeviceErrors.find((code) => code === tokenResult.error.error) ?? 'unknown_failure'
    return err(deviceError)
  }
  const identityToken = buildIdentityToken(tokenResult.value)
  return ok(identityToken)
}

export async function requestAppToken(
  api: API,
  token: string,
  scopes: string[] = [],
  store?: string,
): Promise<Record<string, ApplicationToken>> {
  const appId = applicationId(api)
  const clientId = await getIdentityClientId()

  const params = {
    grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
    requested_token_type: 'urn:ietf:params:oauth:token-type:access_token',
    subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
    client_id: clientId,
    audience: appId,
    scope: scopes.join(' '),
    subject_token: token,
    ...(api === 'admin' && {destination: `https://${store}/admin`, store}),
  }

  let identifier = appId
  if (api === 'admin' && store) {
    identifier = `${store}-${appId}`
  }
  const tokenResult = await tokenRequest(params)
  const value = tokenResult.mapError(tokenRequestErrorHandler).valueOrBug()
  const appToken = buildApplicationToken(value)
  return {[identifier]: appToken}
}

interface TokenRequestResult {
  access_token: string
  expires_in: number
  refresh_token: string
  scope: string
  id_token?: string
}

function tokenRequestErrorHandler({error, description, store}: TokenRequestError) {
  const invalidTargetErrorMessage = `You are not authorized to use the CLI to develop in the provided store${
    store ? `: ${store}` : '.'
  }`

  if (error === 'invalid_grant') {
    // There's an scenario when Identity returns "invalid_grant" when trying to refresh the token
    // using a valid refresh token. When that happens, we take the user through the authentication flow.
    return new InvalidGrantError()
  }
  if (error === 'invalid_request') {
    // There's an scenario when Identity returns "invalid_request" when exchanging an identity token.
    // This means the token is invalid. We clear the session and throw an error to let the caller know.
    return new InvalidRequestError(description)
  }
  if (error === 'invalid_target') {
    return new InvalidTargetError(invalidTargetErrorMessage, '', [
      'Ensure you have logged in to the store using the Shopify admin at least once.',
      'Ensure you are the store owner, or have a staff account if you are attempting to log in to a dev store.',
      'Ensure you are using the permanent store domain, not a vanity domain.',
    ])
  }
  // eslint-disable-next-line @shopify/cli/no-error-factory-functions
  return new AbortError(error)
}

interface TokenRequestError {
  error: string
  /** Identity's `error_description`, truncated. Empty when it sent none. */
  description: string
  store?: string
}

async function tokenRequest(params: Record<string, string>): Promise<Result<TokenRequestResult, TokenRequestError>> {
  const fqdn = await identityFqdn()
  const url = `https://${fqdn}/oauth/token`

  // Send OAuth parameters in the request body (per RFC 6749) rather than the
  // URL query string. This prevents sensitive credentials (subject_token,
  // refresh_token, device_code, client_id, etc.) from being written to
  // verbose CLI debug output or otherwise leaking through URLs.
  const body = new URLSearchParams(Object.entries(params)).toString()

  const res = await shopifyFetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body,
  })
  try {
    const responseText = await res.text()

    const payload = JSON.parse(responseText)
    if (res.ok) return ok(payload)

    // Normalize malformed OAuth error responses before logging.
    const oauthError = typeof payload.error === 'string' && payload.error !== '' ? payload.error : 'unknown_error'
    const rawDescription = typeof payload.error_description === 'string' ? payload.error_description : ''
    const oauthDescription = rawDescription.slice(0, 200)

    outputDebug(
      `Token request to Identity failed with status ${res.status}: ${oauthError}${
        oauthDescription === '' ? '' : ` - ${oauthDescription}`
      }`,
    )

    return err({error: oauthError, description: oauthDescription, store: params.store})
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new AbortError(
        `Received invalid response from authentication service (HTTP ${res.status}).`,
        'The response could not be parsed as JSON. The service may be temporarily unavailable. Please try again.',
      )
    }
    throw error
  }
}

/**
 * Revokes a refresh token at Identity, which also revokes every access token minted from it.
 * Best effort: never throws.
 *
 * @param refreshToken - The refresh token to revoke.
 * @returns Whether Identity confirmed the revocation.
 */
export async function revokeRefreshToken(refreshToken: string): Promise<boolean> {
  try {
    const url = `https://${await identityFqdn()}/oauth/revoke`
    const body = new URLSearchParams({client_id: getIdentityClientId(), token: refreshToken}).toString()
    const res = await shopifyFetch(
      url,
      {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body},
      {useNetworkLevelRetry: false, useAbortSignal: true, timeoutMs: REVOKE_TOKEN_TIMEOUT_MS},
    )
    if (!res.ok) {
      outputDebug(`Token revocation at Identity failed with status ${res.status}`)
      return false
    }
    return true
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    outputDebug(`Token revocation at Identity failed: ${error instanceof Error ? error.message : String(error)}`)
    return false
  }
}

function buildIdentityToken(
  result: TokenRequestResult,
  existingUserId?: string,
  existingAlias?: string,
): IdentityToken {
  const userId = existingUserId ?? (result.id_token ? jose.decodeJwt(result.id_token).sub! : undefined)

  if (!userId) {
    throw new BugError('Error setting userId for session. No id_token or pre-existing user ID provided.')
  }

  return {
    accessToken: result.access_token,
    refreshToken: result.refresh_token,
    expiresAt: new Date(Date.now() + result.expires_in * 1000),
    scopes: result.scope.split(' '),
    userId,
    alias: existingAlias,
  }
}

function buildApplicationToken(result: TokenRequestResult): ApplicationToken {
  return {
    accessToken: result.access_token,
    expiresAt: new Date(Date.now() + result.expires_in * 1000),
    scopes: result.scope.split(' '),
  }
}
