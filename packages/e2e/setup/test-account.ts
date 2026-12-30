/* eslint-disable no-restricted-globals -- the harness requests the test account's login itself; the cli-kit
   fetch wrapper (and its proxy support) is for the CLI under test */
import {AuthSetupError, readAuthRetryOptions, retryAuthOperation, type AuthRetryOptions} from './auth-diagnostics.js'
import {CLI_TIMEOUT} from './constants.js'
import {stripAnsi} from '../helpers/strip-ansi.js'
import type {BrowserContext} from '@playwright/test'

/**
 * A test account logs the suite in without a browser login: the harness requests a login for it, which holds
 * a browser storage state and a CLI token set. The account's URL and secret work as passwords, and the login
 * holds live sessions, so none of them, and no part of the URL, may reach a log, a trace or an error.
 */

/**
 * The scopes `shopify auth login` requests: cli-kit's `allDefaultScopes()`, in its order. The token set is
 * requested for exactly these. `tests/cli-scopes.spec.ts` fails when this list drifts from cli-kit's.
 */
export const CLI_DEFAULT_SCOPES = [
  'openid',
  'https://api.shopify.com/auth/shop.admin.graphql',
  'https://api.shopify.com/auth/shop.admin.themes',
  'https://api.shopify.com/auth/partners.collaborator-relationships.readonly',
  'https://api.shopify.com/auth/shop.storefront-renderer.devtools',
  'https://api.shopify.com/auth/partners.app.cli.access',
  'https://api.shopify.com/auth/destinations.readonly',
  'https://api.shopify.com/auth/organization.store-management',
  'https://api.shopify.com/auth/organization.on-demand-user-access',
  'https://api.shopify.com/auth/organization.apps.manage',
]

const TEST_ACCOUNT_VARIABLES = ['E2E_TEST_ACCOUNT_ID', 'E2E_TEST_ACCOUNT_TOKEN_SECRET'] as const

/** Test-account variables the harness doesn't read but a CI workflow can still pass. */
const RETIRED_TEST_ACCOUNT_VARIABLES = ['E2E_TEST_ACCOUNT_READER_SECRET']

export interface TestAccountConfig {
  /** The URL in E2E_TEST_ACCOUNT_ID, without its user. */
  loginUrl: string
  /** The client that requests the login: the user of the URL in E2E_TEST_ACCOUNT_ID. */
  client: string
  /** The client's secret for the login URL. */
  clientSecret: string
  orgId: string
}

/** A browser session in Playwright's storage-state format. */
export type TestAccountStorageState = Exclude<Parameters<BrowserContext['setStorageState']>[0], string>

/** A token set for the CLI, in the shape `auth login` reads from its environment. */
export interface TestAccountTokenSet {
  accessToken: string
  refreshToken: string
}

/** The test account's login: its email, a browser session and a token set for the CLI. */
export interface TestAccountLogin {
  email: string
  storageState: TestAccountStorageState
  tokenSet: TestAccountTokenSet
}

/** Test-account mode is on when E2E_TEST_ACCOUNT_ID and E2E_TEST_ACCOUNT_TOKEN_SECRET are both set. */
export function isTestAccountMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return TEST_ACCOUNT_VARIABLES.every((name) => Boolean(env[name]?.trim()))
}

/**
 * The test-account configuration, or undefined when no test-account variable is set. Setting only one of
 * them is a configuration error rather than a silent fallback to the shared account.
 * Errors name the variables, never their values.
 */
export function readTestAccountConfig(env: NodeJS.ProcessEnv = process.env): TestAccountConfig | undefined {
  if (!TEST_ACCOUNT_VARIABLES.some((name) => env[name]?.trim())) return undefined

  const requiredVariables = [...TEST_ACCOUNT_VARIABLES, 'E2E_ORG_ID', 'E2E_LOADTEST_HEADER']
  const missingVariables = requiredVariables.filter((name) => !env[name]?.trim())
  if (missingVariables.length > 0) {
    throw new AuthSetupError('configuration', `missing-${missingVariables.join(',')}`)
  }

  const testAccountUrl = env.E2E_TEST_ACCOUNT_ID!.trim()
  if (!isLoginUrl(testAccountUrl)) {
    throw new AuthSetupError('configuration', 'invalid-E2E_TEST_ACCOUNT_ID')
  }
  const loginUrl = new URL(testAccountUrl)
  let client: string
  try {
    client = decodeURIComponent(loginUrl.username)
  } catch (_error) {
    throw new AuthSetupError('configuration', 'invalid-E2E_TEST_ACCOUNT_ID')
  }
  // HTTP Basic can't send a blank user or one with a colon (RFC 7617), which `%3A` in the URL decodes to.
  if (client.trim() === '' || client.includes(':')) {
    throw new AuthSetupError('configuration', 'invalid-E2E_TEST_ACCOUNT_ID')
  }
  // fetch refuses a URL with a user, so the client travels in the Authorization header instead, the way
  // a browser sends a URL's user.
  loginUrl.username = ''

  return {
    loginUrl: loginUrl.toString(),
    client,
    clientSecret: env.E2E_TEST_ACCOUNT_TOKEN_SECRET!.trim(),
    orgId: env.E2E_ORG_ID!.trim(),
  }
}

/** An https URL with a user, but no password, query or fragment. */
function isLoginUrl(value: string): boolean {
  if (!URL.canParse(value)) return false
  const {protocol, username, password, search, hash} = new URL(value)
  return protocol === 'https:' && username !== '' && password === '' && search === '' && hash === ''
}

/**
 * Every configuration value that must never be logged, the URL's parts included: a log that masks the
 * whole URL would still show its host, path or user.
 */
export function testAccountSecretParts(config: TestAccountConfig): string[] {
  const url = new URL(config.loginUrl)
  return [config.loginUrl, url.host, config.client, ...url.pathname.split('/').filter(Boolean), config.clientSecret]
}

/**
 * Requests the test account's login, with a token set for the CLI's default scopes. Errors carry the HTTP
 * status only: the response body holds the login. A request that stalls times out, so that it fails as
 * retryable.
 */
export async function fetchTestAccountLogin(
  config: Pick<TestAccountConfig, 'loginUrl' | 'client' | 'clientSecret'>,
  fetchLogin: typeof fetch = fetch,
): Promise<TestAccountLogin> {
  const url = new URL(config.loginUrl)
  url.search = new URLSearchParams({scope: CLI_DEFAULT_SCOPES.join(' ')}).toString()
  const clientAndSecret = Buffer.from(`${config.client}:${config.clientSecret}`).toString('base64')

  let response: Response
  try {
    response = await fetchLogin(url.toString(), {
      headers: {Authorization: `Basic ${clientAndSecret}`, Accept: 'application/json'},
      // Not followed, so that a wrong URL fails with its own status.
      redirect: 'manual',
      signal: AbortSignal.timeout(CLI_TIMEOUT.short),
    })
  } catch (error) {
    throw new AuthSetupError('test-account-request', isTimeout(error) ? 'timeout' : 'request-failed')
  }

  if (!response.ok) {
    throw new AuthSetupError('test-account-request', `http-${response.status}`, response.status)
  }

  let body: unknown
  try {
    body = await response.json()
  } catch (error) {
    throw new AuthSetupError('test-account-request', isTimeout(error) ? 'timeout' : 'invalid-json')
  }
  return parseTestAccountLogin(body)
}

/** Whether `error` is the abort of an `AbortSignal.timeout`, which fetch and a response's body reject with. */
function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === 'TimeoutError'
}

function isObject(value: unknown): value is {[field: string]: unknown} {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNonEmptyString(value: unknown): value is string {
  return isString(value) && value.trim() !== ''
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean'
}

type FieldCheck = (value: unknown) => boolean

/** The check that each field of a Playwright cookie must pass. */
const COOKIE_FIELD_CHECKS: {[field: string]: FieldCheck} = {
  name: isString,
  value: isString,
  domain: isString,
  path: isString,
  expires: (value) => typeof value === 'number',
  httpOnly: isBoolean,
  secure: isBoolean,
  sameSite: (value) => isString(value) && ['Strict', 'Lax', 'None'].includes(value),
}

/** The names of the fields of `object` that fail their checks, each after `prefix`. */
function invalidFields(object: unknown, checks: {[field: string]: FieldCheck}, prefix = ''): string[] {
  const fields: {[field: string]: unknown} = isObject(object) ? object : {}
  return Object.entries(checks)
    .filter(([name, isValid]) => !isValid(fields[name]))
    .map(([name]) => `${prefix}${name}`)
}

/** The fields of a storage state that don't match Playwright's format, each by its path in the response. */
function invalidStorageStateFields(storageState: unknown): string[] {
  if (!isObject(storageState)) return ['storage_state']
  const {cookies, origins} = storageState
  const cookieFields = Array.isArray(cookies)
    ? cookies.flatMap((cookie) =>
        isObject(cookie)
          ? invalidFields(cookie, COOKIE_FIELD_CHECKS, 'storage_state.cookies.')
          : ['storage_state.cookies'],
      )
    : ['storage_state.cookies']
  const originFields = Array.isArray(origins) ? [] : ['storage_state.origins']
  return [...new Set([...cookieFields, ...originFields])]
}

/**
 * Validates a login body and keeps its email, storage state and token set. Errors name the fields that are
 * missing or of the wrong type, never a value.
 */
export function parseTestAccountLogin(body: unknown): TestAccountLogin {
  const login: {[field: string]: unknown} = isObject(body) ? body : {}
  const invalidLoginFields = [
    ...invalidFields(login, {email: isNonEmptyString}),
    ...invalidStorageStateFields(login.storage_state),
    ...invalidFields(
      login.oauth_tokens,
      {access_token: isNonEmptyString, refresh_token: isNonEmptyString},
      'oauth_tokens.',
    ),
  ]
  if (invalidLoginFields.length > 0) {
    throw new AuthSetupError('test-account-request', `invalid-response-${invalidLoginFields.join(',')}`)
  }

  const storageState = login.storage_state as TestAccountStorageState
  const oauthTokens = login.oauth_tokens as {access_token: string; refresh_token: string}
  return {
    email: login.email as string,
    storageState: {cookies: storageState.cookies, origins: storageState.origins},
    tokenSet: {accessToken: oauthTokens.access_token, refreshToken: oauthTokens.refresh_token},
  }
}

/**
 * `env` without the test-account variables, for every process the harness starts: none needs them, and
 * GitHub masks a secret only as a whole value, so a process that printed part of one would publish it.
 */
export function withoutTestAccountVariables(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const names = [...TEST_ACCOUNT_VARIABLES, ...RETIRED_TEST_ACCOUNT_VARIABLES]
  return {...env, ...Object.fromEntries(names.map((name) => [name, undefined]))}
}

/**
 * The environment for the `auth login` that uses the token set: `processEnv` without the test-account
 * variables, and with the token set where `auth login` reads it.
 */
export function tokenSetLoginEnv(processEnv: NodeJS.ProcessEnv, tokenSet: TestAccountTokenSet): NodeJS.ProcessEnv {
  return {
    ...withoutTestAccountVariables(processEnv),
    SHOPIFY_CLI_IDENTITY_TOKEN: tokenSet.accessToken,
    SHOPIFY_CLI_REFRESH_TOKEN: tokenSet.refreshToken,
  }
}

const IDENTITY_TOKEN_FAILURE = 'Token request to Identity failed'
const MAX_IDENTITY_TOKEN_FAILURE_LINES = 5

/**
 * The lines of a failed `auth login --verbose` that say why Identity refused a token request: its HTTP
 * status, OAuth error and description, from the CLI's message on, without the timestamp before it. Each of
 * `secrets` is replaced in case one appears, the longest first so no part of a longer one survives.
 */
export function identityTokenFailureLines(output: string, secrets: string[]): string[] {
  const values = secrets.filter((secret) => secret !== '').sort((first, second) => second.length - first.length)
  return stripAnsi(output)
    .split(/\r?\n/)
    .filter((line) => line.includes(IDENTITY_TOKEN_FAILURE))
    .map((line) => line.slice(line.indexOf(IDENTITY_TOKEN_FAILURE)))
    .map((line) => values.reduce((text, secret) => text.split(secret).join('[redacted]'), line).trim())
    .slice(0, MAX_IDENTITY_TOKEN_FAILURE_LINES)
}

/** Signs `context` in as the test account: replaces its cookies and local storage with the login's. */
export async function applyTestAccountStorageState(
  context: Pick<BrowserContext, 'setStorageState'>,
  storageState: TestAccountStorageState,
): Promise<void> {
  try {
    await context.setStorageState(storageState)
  } catch (_error) {
    throw new AuthSetupError('session-prewarm', 'storage-state-apply')
  }
}

/**
 * Fetches the test account's login, with the auth setup's retries, and signs `context` in with its storage
 * state. Returns the account's email, the one an account picker lists.
 */
export async function signInAsTestAccount(
  context: Pick<BrowserContext, 'setStorageState'>,
  config: TestAccountConfig,
  {
    fetchLogin = fetch,
    retryOptions = readAuthRetryOptions(),
  }: {fetchLogin?: typeof fetch; retryOptions?: AuthRetryOptions} = {},
): Promise<string> {
  const login = await retryAuthOperation(() => fetchTestAccountLogin(config, fetchLogin), retryOptions)
  await applyTestAccountStorageState(context, login.storageState)
  return login.email
}
