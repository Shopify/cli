import {filterCustomHeaders} from './utilities.js'
import {CLI_KIT_VERSION} from '../../common/version.js'
import {AbortError} from '../error.js'
import {adminUrl, supportedApiVersions} from '../api/admin.js'
import {fetch, requestMode} from '../http.js'
import {maxRequestTimeForNetworkCallsMs} from '../environment.js'
import {outputDebug} from '../output.js'
import {containsMutation} from '../graphql.js'
import {UnexpectedRedirectError, withGraphQLRedirectPolicy} from '../../../private/node/api/graphql.js'
import {renderGraphiQLPage, renderUnauthorizedPage} from '../../../private/node/graphiql/templates.js'
import {GraphQLError, parse} from 'graphql'
import {
  createApp,
  createRouter,
  defineEventHandler,
  getQuery,
  getRequestHeaders,
  H3Event,
  readBody,
  sendError,
  setResponseHeader,
  setResponseStatus,
  toNodeListener,
} from 'h3'
import {createHash, createHmac, randomBytes, timingSafeEqual} from 'crypto'
import {createServer, Server} from 'http'
import {readFileSync} from 'fs'
import {Writable} from 'stream'
import {createRequire} from 'module'

/**
 * Derives a deterministic GraphiQL authentication key from the app's API secret and store FQDN.
 * The key is stable across dev server restarts (so browser tabs survive restarts)
 * but is not guessable without the app secret.
 *
 * @param apiSecret - The Partners app's client secret used as the HMAC key.
 * @param storeFqdn - The myshopify.com domain the GraphiQL session targets.
 * @returns A 64-character hex string suitable for use as the `?key=` query param.
 */
export function deriveGraphiQLKey(apiSecret: string, storeFqdn: string): string {
  return createHmac('sha256', apiSecret).update(`graphiql:${storeFqdn}`).digest('hex')
}

/**
 * Resolves the GraphiQL authentication key. Uses the explicitly provided key
 * if non-empty, otherwise derives one deterministically from the app secret.
 *
 * @param providedKey - An explicit key supplied by the caller; takes precedence when non-empty.
 * @param apiSecret - The Partners app's client secret, used to derive a stable key as a fallback.
 * @param storeFqdn - The myshopify.com domain the GraphiQL session targets.
 * @returns The resolved key.
 */
export function resolveGraphiQLKey(providedKey: string | undefined, apiSecret: string, storeFqdn: string): string {
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- intentional: empty string after trim should fall through to deriveGraphiQLKey
  return providedKey?.trim() || deriveGraphiQLKey(apiSecret, storeFqdn)
}

const require = createRequire(import.meta.url)

class TokenRefreshError extends AbortError {
  constructor() {
    super('Failed to refresh credentials. Check that your app is installed, and try again.')
  }
}

/**
 * Pluggable strategy for obtaining and refreshing the Admin API access token
 * that the GraphiQL proxy injects into every request.
 *
 * - `getToken` may return a cached token; the proxy calls it for every request.
 * - `refreshToken` (optional) is invoked when the upstream Admin API returns 401.
 * When omitted, the proxy falls back to calling `getToken` again on 401.
 * - Both operations receive a cancellation signal to pass to token requests.
 *
 * Implementations must throw `TokenRefreshError` (or any thrown error) when the
 * token cannot be obtained; the proxy renders the unauthorized template in that case.
 */
export interface TokenProvider {
  getToken: (signal?: AbortSignal) => Promise<string>
  refreshToken?: (signal?: AbortSignal) => Promise<string>
}

/**
 * Optional app-specific context, used to render the app pill and scopes note in the
 * GraphiQL header and to drive the deterministic key derivation. Pass when the GraphiQL
 * server is hosted as part of `shopify app dev`; omit for app-less use cases such as
 * `shopify store execute`.
 */
export interface GraphiQLAppContext {
  appName: string
  appUrl: string
  apiSecret: string
}

export interface SetupGraphiQLServerOptions {
  stdout: Writable
  port: number
  storeFqdn: string
  tokenProvider: TokenProvider
  /**
   * Authentication key required as a `?key=` query string on every request. When omitted:
   * - if `appContext` is provided, derived deterministically from `apiSecret` + `storeFqdn`
   * so browser tabs survive dev server restarts.
   * - otherwise, generated randomly per process.
   */
  key?: string
  appContext?: GraphiQLAppContext
  /**
   * When true, the proxy rejects mutation operations with HTTP 400 before forwarding
   * them to the Admin API. Use this to mirror non-interactive safety guarantees in the
   * interactive UI.
   */
  protectMutations?: boolean
  /** Called for request failures that leave the server available for subsequent requests. */
  onRequestError?: (message: string) => void
  /** Routes diagnostics through command events and leaves readiness output to the session. */
  json?: boolean
}

export const MUTATIONS_BLOCKED_MESSAGE = 'Mutations are disabled. Re-run with --allow-mutations to enable mutations.'

const MISSING_QUERY_MESSAGE =
  'Mutations are disabled, and the request could not be checked because it has no GraphQL query string.'

const INVALID_API_VERSION_MESSAGE = 'Invalid API version. Use unstable or a version in the YYYY-MM format.'

/**
 * Starts a local HTTP server that hosts the GraphiQL UI and proxies requests to the
 * Admin API for the configured store. Authentication is delegated to the supplied
 * `tokenProvider`, so the same server can serve both `shopify app dev` and stored-session
 * use cases.
 *
 * @param options - Configuration for the server, including the target store, the
 * pluggable token provider, and the local port to bind to.
 * @returns The underlying Node `http.Server` instance, already listening on `options.port`.
 */
export function setupGraphiQLServer(options: SetupGraphiQLServerOptions): Server {
  const {stdout, port, storeFqdn, tokenProvider, key: providedKey, appContext, protectMutations = false} = options
  const key = resolveGraphiQLServerKey(providedKey, appContext, storeFqdn)
  const debug = (message: string) => (options.json ? outputDebug(message) : outputDebug(message, stdout))
  const requests = new AbortController()
  const requestSignal = () => AbortSignal.any([requests.signal, AbortSignal.timeout(maxRequestTimeForNetworkCallsMs())])
  const reportRequestError = (message: string) => {
    if (!requests.signal.aborted) options.onRequestError?.(message)
  }
  debug(`Setting up GraphiQL HTTP server on port ${port}...`)

  const app = createApp({
    onError: options.json
      ? (error, event) => {
          reportRequestError('GraphiQL could not complete the HTTP request.')
          return sendError(event, error)
        }
      : undefined,
  })
  const router = createRouter()

  const refreshUpstreamToken = async (): Promise<string> => {
    requests.signal.throwIfAborted()
    try {
      debug('refreshing token')
      return await (tokenProvider.refreshToken ?? tokenProvider.getToken)(requestSignal())
    } catch (_error) {
      throw new TokenRefreshError()
    }
  }

  const currentToken = async (): Promise<string> => {
    requests.signal.throwIfAborted()
    try {
      return await tokenProvider.getToken(requestSignal())
    } catch (_error) {
      throw new TokenRefreshError()
    }
  }

  async function fetchApiVersionsWithTokenRefresh(): Promise<string[]> {
    const loadApiVersions = async (): Promise<string[]> => {
      const token = await currentToken()
      return withGraphQLRedirectPolicy('error', () =>
        supportedApiVersions(
          {storeFqdn, token},
          {
            ...requestMode(),
            useAbortSignal: requestSignal,
          },
        ),
      )
    }

    try {
      return await loadApiVersions()
    } catch (error) {
      if (error instanceof UnexpectedRedirectError) {
        throw error
      }
      await refreshUpstreamToken()
      return loadApiVersions()
    }
  }

  const faviconPath = require.resolve('../../../../assets/graphiql/favicon.ico')
  const faviconContent = readFileSync(faviconPath)
  const stylePath = require.resolve('../../../../assets/graphiql/style.css')
  const styleContent = readFileSync(stylePath, 'utf8')

  router.get(
    '/graphiql/ping',
    defineEventHandler(() => 'pong'),
  )

  router.get(
    '/graphiql/favicon.ico',
    defineEventHandler((event) => {
      setResponseHeader(event, 'Content-Type', 'image/x-icon')
      return faviconContent
    }),
  )

  router.get(
    '/graphiql/simple.css',
    defineEventHandler((event) => {
      setResponseHeader(event, 'Content-Type', 'text/css')
      return styleContent
    }),
  )

  router.get(
    '/graphiql/status',
    defineEventHandler(async (event) => {
      const query = getQuery(event)
      if (!isValidGraphiQLKey(query.key, key)) {
        return rejectUnauthorizedKey(event)
      }

      try {
        await fetchApiVersionsWithTokenRefresh()
        return {status: 'OK', storeFqdn, appName: appContext?.appName, appUrl: appContext?.appUrl}
        // eslint-disable-next-line no-catch-all/no-catch-all
      } catch (error) {
        reportRequestError(
          error instanceof UnexpectedRedirectError
            ? error.message
            : 'GraphiQL could not authenticate with the Admin API.',
        )
        return {status: 'UNAUTHENTICATED'}
      }
    }),
  )

  router.get(
    '/graphiql',
    defineEventHandler(async (event) => {
      debug('Handling /graphiql request')

      const query = getQuery(event)

      if (!isValidGraphiQLKey(query.key, key)) {
        return rejectUnauthorizedKey(event)
      }

      let apiVersions: string[]
      try {
        apiVersions = await fetchApiVersionsWithTokenRefresh()
      } catch (err) {
        if (err instanceof TokenRefreshError) {
          reportRequestError('GraphiQL could not load the Admin API versions.')
          setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8')
          return renderUnauthorizedPage({
            hasAppContext: Boolean(appContext),
            key,
            previewUrl: appContext?.appUrl,
            storeFqdn,
          })
        }
        if (err instanceof UnexpectedRedirectError) {
          reportRequestError(err.message)
          setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
          setResponseStatus(event, 502)
          return err.message
        }
        throw err
      }

      const apiVersion = apiVersions.sort().reverse()[0]!

      const queryParam = nonEmptyQueryParam(query.query)
      const variables = nonEmptyQueryParam(query.variables)

      setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8')
      return renderGraphiQLPage({
        apiVersion,
        apiVersions: [...apiVersions, 'unstable'],
        appName: appContext?.appName,
        appUrl: appContext?.appUrl,
        key,
        storeFqdn,
        protectMutations,
        query: queryParam,
        variables,
      })
    }),
  )

  router.post(
    '/graphiql/graphql.json',
    defineEventHandler(async (event) => {
      debug('Handling /graphiql/graphql.json request')

      const query = getQuery(event)

      if (!isValidGraphiQLKey(query.key, key)) {
        return rejectUnauthorizedKey(event)
      }

      const apiVersion = query.api_version
      if (apiVersion !== undefined && !isApiVersionHandle(apiVersion)) {
        reportRequestError(INVALID_API_VERSION_MESSAGE)
        setResponseStatus(event, 400)
        return {errors: [{message: INVALID_API_VERSION_MESSAGE}]}
      }

      const graphqlUrl = adminUrl(storeFqdn, apiVersion)
      try {
        const body = await readBody(event)

        const refusal = protectMutations ? mutationGuardRefusal(body) : undefined
        if (refusal) {
          reportRequestError(refusal)
          setResponseStatus(event, 400)
          return {errors: [{message: refusal}]}
        }

        const reqBody = JSON.stringify(body)

        const reqHeaders = getRequestHeaders(event)
        const customHeaders = filterCustomHeaders(reqHeaders)

        const runRequest = async (token: string) => {
          const headers = {
            ...customHeaders,
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Shopify-Access-Token': token,
            'User-Agent': `ShopifyCLIGraphiQL/${CLI_KIT_VERSION}`,
          }

          return fetch(graphqlUrl, {
            method: 'POST',
            headers,
            body: reqBody,
            redirect: 'manual',
            signal: requestSignal(),
          })
        }

        let result = await runRequest(await currentToken())
        if (result.status === 401) {
          debug('Token expired, fetching new token')
          result = await runRequest(await refreshUpstreamToken())
        }

        if (result.status >= 300 && result.status < 400) {
          const message = `GraphiQL Admin API request received an unexpected redirect (HTTP ${result.status}).`
          reportRequestError(message)
          setResponseHeader(event, 'Content-Type', 'application/json')
          setResponseStatus(event, 502)
          return {errors: [{message}]}
        }

        setResponseHeader(event, 'Content-Type', 'application/json')
        setResponseStatus(event, result.status)
        if (!result.ok) reportRequestError(`GraphiQL Admin API request failed with HTTP ${result.status}.`)
        return result.json()
        // eslint-disable-next-line no-catch-all/no-catch-all
      } catch (error: unknown) {
        reportRequestError('GraphiQL could not complete the Admin API request.')
        setResponseStatus(event, 500)
        if (error instanceof Error) {
          return {errors: [error.message]}
        }
        return {errors: ['Unknown error']}
      }
    }),
  )

  app.use(router)

  const server = createServer(toNodeListener(app))
  server.once('close', () => requests.abort())
  server.listen(port, 'localhost', () => {
    if (!options.json) stdout.write(`GraphiQL server started on port ${port}`)
  })
  return server
}

// Picks the right key based on what the caller supplied:
// - explicit non-empty key → use it
// - app context with apiSecret → derive deterministically (stable across restarts)
// - otherwise → random per-process key (browser tabs won't survive restarts, which is
//   the right tradeoff when there's no stable secret to derive from).
function resolveGraphiQLServerKey(
  providedKey: string | undefined,
  appContext: GraphiQLAppContext | undefined,
  storeFqdn: string,
): string {
  const trimmed = providedKey?.trim()
  if (trimmed) return trimmed
  if (appContext) return deriveGraphiQLKey(appContext.apiSecret, storeFqdn)
  return randomBytes(32).toString('hex')
}

function isValidGraphiQLKey(providedKey: unknown, expectedKey: string): boolean {
  if (typeof providedKey !== 'string') return false
  const providedDigest = createHash('sha256').update(providedKey).digest()
  const expectedDigest = createHash('sha256').update(expectedKey).digest()
  return timingSafeEqual(providedDigest, expectedDigest)
}

function rejectUnauthorizedKey(event: H3Event): string {
  setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  setResponseStatus(event, 404)
  return 'Invalid path'
}

function nonEmptyQueryParam(input: unknown): string | undefined {
  return typeof input === 'string' && input.length > 0 ? input : undefined
}

// The value goes into the path of the Admin API URL, so only a version handle is accepted.
function isApiVersionHandle(apiVersion: unknown): apiVersion is string {
  return typeof apiVersion === 'string' && /^(?:\d{4}-\d{2}|unstable)$/.test(apiVersion)
}

// Returns why the request can't go to the Admin API while mutations are disabled, or undefined when it can. The guard
// fails closed: it refuses a request that it can't check.
function mutationGuardRefusal(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return MISSING_QUERY_MESSAGE
  const {query, operationName} = body as {query?: unknown; operationName?: unknown}
  if (typeof query !== 'string') return MISSING_QUERY_MESSAGE

  try {
    parse(query)
  } catch (error) {
    if (error instanceof GraphQLError) {
      return `Mutations are disabled, and the query could not be checked because it is not valid GraphQL: ${error.message}`
    }
    throw error
  }

  const mutation = containsMutation(query, typeof operationName === 'string' ? operationName : undefined)
  return mutation ? MUTATIONS_BLOCKED_MESSAGE : undefined
}
