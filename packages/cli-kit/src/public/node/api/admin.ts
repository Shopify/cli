import {
  graphqlRequest,
  graphqlRequestDoc,
  GraphQLResponseOptions,
  GraphQLVariables,
  UnauthorizedHandler,
} from './graphql.js'
import {AdminSession} from '../session.js'
import {outputContent, outputToken} from '../output.js'
import {AbortError, BugError, MfaRequiredError} from '../error.js'
import {
  restRequestBody,
  restRequestHeaders,
  restRequestUrl,
  isThemeAccessSession,
} from '../../../private/node/api/rest.js'
import {isAbortedFetchError, isNetworkError} from '../../../private/node/api.js'
import {
  isMfaRequiredError,
  isRedirectFetchError,
  requestIdFromClientError,
  UnexpectedRedirectError,
} from '../../../private/node/api/graphql.js'
import {RequestModeInput, shopifyFetch} from '../http.js'
import {PublicApiVersions} from '../../../cli/api/graphql/admin/generated/public_api_versions.js'
import {themeKitAccessDomain} from '../../../private/node/constants.js'
import {serviceEnvironment} from '../../../private/node/context/service.js'
import {DevServerCore} from '../vendor/dev_server/index.js'
import {ClientError, Variables} from 'graphql-request'

import {TypedDocumentNode} from '@graphql-typed-document-node/core'

const LatestApiVersionByFQDN = new Map<string, string>()

/**
 * Executes a GraphQL query against the Admin API.
 *
 * @param query - GraphQL query to execute.
 * @param session - Shopify admin session including token and Store FQDN.
 * @param variables - GraphQL variables to pass to the query.
 * @param version - API version.
 * @returns The response of the query of generic type <T>.
 */
export async function adminRequest<T>(
  query: string,
  session: AdminSession,
  variables?: GraphQLVariables,
  version?: string,
): Promise<T> {
  const api = 'Admin'
  const apiVersion = version ?? (await fetchLatestSupportedApiVersion(session))
  let storeDomain = session.storeFqdn
  const addedHeaders = themeAccessHeaders(session)

  if (serviceEnvironment() === 'local') {
    addedHeaders['x-forwarded-host'] = storeDomain
    storeDomain = new DevServerCore().host('app')
  }

  const url = adminUrl(storeDomain, apiVersion, session)
  return graphqlRequest({query, api, addedHeaders, url, token: session.token, variables})
}

export interface AdminRequestOptions<TResult, TVariables extends Variables> {
  /** GraphQL query to execute. */
  query: TypedDocumentNode<TResult, TVariables>
  /** Shopify admin session including token and Store FQDN. */
  session: AdminSession
  /** GraphQL variables to pass to the query. */
  variables?: TVariables
  /** API version. */
  version?: string
  /** Control how API responses will be handled. */
  responseOptions?: GraphQLResponseOptions<TResult>
  /** Custom request behaviour for retries and timeouts. */
  preferredBehaviour?: RequestModeInput
}

/**
 * Executes a GraphQL query against the Admin API. Uses typed documents.
 *
 * @param options - Admin request options.
 * @returns The response of the query of generic type <TResult>.
 */
export async function adminRequestDoc<TResult, TVariables extends Variables>(
  options: AdminRequestOptions<TResult, TVariables>,
): Promise<TResult> {
  const {query, session, variables, version, responseOptions, preferredBehaviour} = options

  let apiVersion = version ?? LatestApiVersionByFQDN.get(session.storeFqdn)
  apiVersion ??= await fetchLatestSupportedApiVersion(session, preferredBehaviour)
  let storeDomain = session.storeFqdn
  const addedHeaders = themeAccessHeaders(session)

  if (serviceEnvironment() === 'local') {
    addedHeaders['x-forwarded-host'] = storeDomain
    storeDomain = new DevServerCore().host('app')
  }

  const opts = {
    url: adminUrl(storeDomain, apiVersion, session),
    api: 'Admin',
    token: session.token,
    addedHeaders,
  }
  let unauthorizedHandler: UnauthorizedHandler | undefined
  if ('refresh' in session) {
    unauthorizedHandler = {type: 'token_refresh', handler: session.refresh as () => Promise<{token: string}>}
  }
  const result = graphqlRequestDoc<TResult, TVariables>({
    ...opts,
    query,
    variables,
    responseOptions,
    unauthorizedHandler,
    preferredBehaviour,
  })
  return result
}

function themeAccessHeaders(session: AdminSession): Record<string, string> {
  return isThemeAccessSession(session)
    ? {'X-Shopify-Shop': session.storeFqdn, 'X-Shopify-Access-Token': session.token}
    : {}
}

/**
 * GraphQL query to retrieve the latest supported API version.
 *
 * @param session - Shopify admin session including token and Store FQDN.
 * @param preferredBehaviour - Custom request behaviour for retries and timeouts.
 * @returns - The latest supported API version.
 */
async function fetchLatestSupportedApiVersion(
  session: AdminSession,
  preferredBehaviour?: RequestModeInput,
): Promise<string> {
  const apiVersions = await supportedApiVersions(session, preferredBehaviour)

  const latest = apiVersions.reverse()[0]!
  LatestApiVersionByFQDN.set(session.storeFqdn, latest)
  return latest
}

/**
 * GraphQL query to retrieve all supported API versions.
 *
 * @param session - Shopify admin session including token and Store FQDN.
 * @param preferredBehaviour - Custom request behaviour for retries and timeouts.
 * @returns - An array of supported API versions.
 */
export async function supportedApiVersions(
  session: AdminSession,
  preferredBehaviour?: RequestModeInput,
): Promise<string[]> {
  const apiVersions = await fetchApiVersions(session, preferredBehaviour)
  return apiVersions
    .filter((item) => item.supported)
    .map((item) => item.handle)
    .sort()
}

/**
 * An Admin API request that failed on the Shopify side, such as an HTTP 5xx. It is an `AbortError`,
 * so the CLI does not report it as a bug.
 */
export class AdminServerError extends AbortError {
  /**
   * Creates the error with the store, the HTTP status and the request ID in its message.
   *
   * @param storeFqdn - The store that the request went to.
   * @param status - The HTTP status of the response, when it is a 5xx.
   * @param requestId - The request ID of the response, when it has one.
   */
  constructor(storeFqdn: string, status?: number, requestId?: string) {
    const httpStatus = status === undefined ? '' : ` (HTTP ${status})`
    const contactSupport = requestId
      ? ` If the problem continues, contact Shopify support and include this request ID: ${requestId}`
      : ''
    super(
      `The Admin API for ${storeFqdn} returned a server error${httpStatus}.`,
      `This is a problem on the Shopify side, not with your command. Wait a moment and try again.${contactSupport}`,
    )
  }
}

/**
 * GraphQL query to retrieve all API versions.
 *
 * @param session - Shopify admin session including token and Store FQDN.
 * @param preferredBehaviour - Custom request behaviour for retries and timeouts.
 * @returns - An array of supported and unsupported API versions.
 */
export async function fetchApiVersions(
  session: AdminSession,
  preferredBehaviour?: RequestModeInput,
): Promise<ApiVersion[]> {
  try {
    const response = await adminRequestDoc({
      query: PublicApiVersions,
      session,
      variables: {},
      version: 'unstable',
      responseOptions: {handleErrors: false},
      preferredBehaviour,
    })
    return response.publicApiVersions
  } catch (error) {
    if (error instanceof ClientError && isMfaRequiredError(error)) {
      throw new MfaRequiredError(requestIdFromClientError(error))
    }
    if (error instanceof ClientError && error.response.status === 403) {
      const storeName = session.storeFqdn.replace('.myshopify.com', '')
      throw new AbortError(
        outputContent`Looks like you don't have access to this dev store: (${outputToken.link(
          storeName,
          `https://${session.storeFqdn}`,
        )})`,
        outputContent`If you're not the owner, create a dev store staff account for yourself`,
      )
    }
    if (error instanceof ClientError && error.response.status === 401 && isThemeAccessSession(session)) {
      throw new AbortError(
        `The Theme Access password was rejected for the store ${session.storeFqdn}.`,
        'Theme Access passwords only work on the store they were generated for, and only with its permanent .myshopify.com domain.',
        [
          'Check that the password was created in the Theme Access app on this store and has not been deleted.',
          [
            'Pass the permanent domain to',
            {command: '--store'},
            {char: '.'},
            'It is the .myshopify.com domain listed in the Shopify admin under',
            {subdued: 'Settings > Domains'},
            {char: '.'},
          ],
        ],
      )
    }
    if (error instanceof ClientError && (error.response.status === 401 || error.response.status === 404)) {
      throw new AbortError(
        `Error connecting to your store ${session.storeFqdn}: ${error.message} ${error.response.status} ${error.response.data}`,
      )
    }

    // HTTP 402 means the shop is frozen, paused, or closed. That is a store state the user can
    // fix, not a CLI bug, so it must not reach the BugError below.
    if (error instanceof ClientError && error.response.status === 402) {
      throw new AbortError(
        `The store ${session.storeFqdn} is currently unavailable.`,
        'This usually means the store is frozen, paused, or closed. Check the store in the Shopify admin and try again once it is reactivated.',
      )
    }

    // HTTP 423 means Shopify locked the store for a short time. The lock ends without any action from the user.
    if (error instanceof ClientError && error.response.status === 423) {
      throw new AbortError(
        `The store ${session.storeFqdn} is temporarily locked.`,
        'Shopify locks a store for a short time, for example during maintenance. Wait a few minutes and try again.',
      )
    }

    // HTTP 422 on this query, which takes no input, comes from the store and not from the request.
    if (error instanceof ClientError && error.response.status === 422) {
      throw new AbortError(
        `The store ${session.storeFqdn} can't accept requests yet.`,
        "This usually means the store's setup isn't complete. Finish setting up the store in the Shopify admin and try again.",
      )
    }

    // HTTP 5xx is a Shopify-side failure. This query takes no user input, so the user's command
    // cannot have caused it. `isExpectedApiError` covers 502/503/504, but only for raw errors, so
    // it never sees one we have already wrapped in a BugError.
    if (error instanceof ClientError && error.response.status >= 500) {
      throw new AdminServerError(session.storeFqdn, error.response.status, requestIdFromClientError(error))
    }

    if (isRedirectFetchError(error)) {
      throw new UnexpectedRedirectError(session.storeFqdn)
    }

    if (error instanceof ClientError && error.response.status >= 300 && error.response.status < 400) {
      throw new UnexpectedRedirectError(session.storeFqdn, error.response.status)
    }

    // A cancelled request is neither a store-state failure nor a CLI bug. Checked before
    // `isNetworkError` so the message says the request was aborted instead of blaming the
    // user's connection.
    if (isAbortedFetchError(error)) {
      throw new AbortError(
        `Request to ${session.storeFqdn} was aborted before it completed.`,
        'The request was cancelled or timed out before the store responded. Try running the command again.',
      )
    }

    // Check for network-level errors (connection issues, timeouts, DNS failures, TLS/certificate errors, etc.)
    // All network errors should be treated as user-facing errors, not CLI bugs
    // Note: Some of these may have been retried already by lower-level retry logic
    if (isNetworkError(error)) {
      throw new AbortError(
        `Network error connecting to your store ${session.storeFqdn}: ${
          error instanceof Error ? error.message : String(error)
        }`,
        'Check your internet connection and try again.',
      )
    }

    // Unknown errors are likely bugs in the CLI
    throw new BugError(
      `Unknown error connecting to your store ${session.storeFqdn}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }
}

/**
 * Returns the Admin API URL for the given store and version.
 *
 * @param store - Store FQDN.
 * @param version - API version.
 * @param session - User session.
 * @returns - Admin API URL.
 */
export function adminUrl(store: string, version: string | undefined, session?: AdminSession): string {
  const realVersion = version ?? 'unstable'

  const url =
    session && isThemeAccessSession(session)
      ? `https://${themeKitAccessDomain}/cli/admin/api/${realVersion}/graphql.json`
      : `https://${store}/admin/api/${realVersion}/graphql.json`
  return url
}

interface ApiVersion {
  handle: string
  supported: boolean
}

/**
 * Executes a REST request against the Admin API.
 *
 * @param method - Request's HTTP method.
 * @param path - Path of the REST resource.
 * @param session - Shopify Admin session including token and Store FQDN.
 * @param requestBody - Request body of including REST resource specific parameters.
 * @param searchParams - Search params, appended to the URL.
 * @param apiVersion - Admin API version.
 * @returns - The {@link RestResponse}.
 */
export async function restRequest<T>(
  method: string,
  path: string,
  session: AdminSession,
  requestBody?: T,
  searchParams: Record<string, string> = {},
  apiVersion = 'unstable',
): Promise<RestResponse> {
  const url = restRequestUrl(session, apiVersion, path, searchParams)
  const body = restRequestBody<T>(requestBody)

  const headers = restRequestHeaders(session)
  const response = await shopifyFetch(url, {
    headers,
    method,
    body,
  })

  const json = await response.json().catch(() => ({}))

  return {
    json,
    status: response.status,
    headers: response.headers.raw(),
  }
}

/**
 * Respose of a REST request.
 */
export interface RestResponse {
  /**
   * REST JSON respose.
   */
  // Using `any` to avoid introducing extra DTO layers.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json: any

  /**
   * HTTP response status.
   */
  status: number

  /**
   * HTTP response headers.
   */
  headers: Record<string, string[]>
}
