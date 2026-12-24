import {
  cleanHeader,
  defaultHeaders,
  hasReservedMultipartParam,
  LOCALE_PREFIX_PATTERN,
  stripReservedFormBody,
  stripReservedSearchParams,
} from './storefront-utils.js'
import {buildCookies} from './storefront-renderer.js'
import {injectStandardEventsInspector, rewriteStandardEventsRuntimeReferences} from './standard-events.js'
import {logRequestLine} from '../log-request-line.js'

import {createFetchError, extractFetchErrorInfo} from '../errors.js'
import {renderWarning} from '@shopify/cli-kit/node/ui'
import {defineEventHandler, getRequestHeaders, getRequestWebStream, getRequestIP, readRawBody, type H3Event} from 'h3'
import {extname} from '@shopify/cli-kit/node/path'
import {lookupMimeType} from '@shopify/cli-kit/node/mimes'
import {recordError} from '@shopify/cli-kit/node/analytics'
import type {Theme} from '@shopify/cli-kit/node/themes/types'
import type {DevServerContext} from './types.js'

export const VANITY_CDN_PREFIX = '/cdn/'
export const EXTENSION_CDN_PREFIX = '/ext/cdn/'

const API_COLLECT_PATH = '/api/collect'
const CART_PATTERN = new RegExp(String.raw`^${LOCALE_PREFIX_PATTERN}/cart/`)
// Broader than CART_PATTERN (routing) -- covers /cart, /cart.js, /cart.json for auth exclusion.
// CART_PATTERN only matches /cart/... subpaths to avoid proxying GET /cart (the cart HTML page).
const CART_SESSION_PATTERN = new RegExp(String.raw`^${LOCALE_PREFIX_PATTERN}/cart(/|\.js|\.json|$)`)
const CHECKOUT_PATTERN = /^\/checkouts\/(?!internal\/)/
const ACCOUNT_PATTERN = new RegExp(String.raw`^${LOCALE_PREFIX_PATTERN}/account(/login/multipass(/[^/]+)?|/logout)?/?$`)
const ACCOUNT_ADDRESSES_PATTERN = new RegExp(String.raw`^${LOCALE_PREFIX_PATTERN}/account/addresses(?:/[^/]+)?/?$`, 'i')
const ADMIN_PATTERN = new RegExp(String.raw`^${LOCALE_PREFIX_PATTERN}/admin(?:/|\.|;|$)`, 'i')
const LOCALIZATION_PATTERN = new RegExp(String.raw`^${LOCALE_PREFIX_PATTERN}/localization(\.json)?/?$`)
const VANITY_CDN_PATTERN = new RegExp(`^${VANITY_CDN_PREFIX}`)
const EXTENSION_CDN_PATTERN = new RegExp(`^${EXTENSION_CDN_PREFIX}`)
const STOREFRONT_API_PATTERN = /^\/api\/(unstable|\d{4}-\d{2})\/graphql\.json/
const PAYLOAD_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const LOCALIZATION_ALLOWED_METHODS: ReadonlySet<string> = new Set(['put', 'patch'])
const ACCOUNT_ADDRESSES_ALLOWED_METHODS: ReadonlySet<string> = new Set(['put', 'patch', 'delete'])

function resolvePathname(input: string): string {
  const slashNormalized = input.replace(/\\/g, '/').replace(/\/{2,}/g, '/')
  const rooted = slashNormalized.startsWith('/') ? slashNormalized : `/${slashNormalized}`
  if (URL.canParse(rooted, 'https://placeholder.invalid')) {
    return new URL(rooted, 'https://placeholder.invalid').pathname
  }
  return rooted
}

function normalizePathname(path: string): string {
  const rawPathname = path.split(/[?#]/, 1)[0] ?? '/'
  const firstPass = resolvePathname(rawPathname)
  const asciiDecoded = firstPass.replace(/%([0-7][0-9a-fA-F])/g, (_match, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  )
  const secondPass = resolvePathname(asciiDecoded)
  return secondPass.replace(/\/{2,}/g, '/')
}

export function isAdminPath(path: string): boolean {
  return ADMIN_PATTERN.test(normalizePathname(path))
}

function allowedBodyMethodOverrides(pathname: string): ReadonlySet<string> | undefined {
  const normalized = normalizePathname(pathname)
  if (LOCALIZATION_PATTERN.test(normalized)) return LOCALIZATION_ALLOWED_METHODS
  if (ACCOUNT_ADDRESSES_PATTERN.test(normalized)) return ACCOUNT_ADDRESSES_ALLOWED_METHODS
  return undefined
}

const IGNORED_ENDPOINTS = [
  '/.well-known',
  '/shopify/monorail',
  '/mini-profiler-resources',
  '/web-pixels-manager',
  '/web-pixels@',
  '/wpm',
  '/services/',
  API_COLLECT_PATH,
  // Cloudflare's turnstile challenge #6416
  '/cdn-cgi/challenge-platform',
]

const SESSION_COOKIE_NAME = '_shopify_essential'
const SESSION_COOKIE_REGEXP = new RegExp(`${SESSION_COOKIE_NAME}=([^;]*)(;|$)`)

/**
 * Forwards non-HTML requests to the remote SFR instance,
 * or mocks the result for certain endpoints.
 */
export function getProxyHandler(_theme: Theme, ctx: DevServerContext) {
  return defineEventHandler(async (event) => {
    if (IGNORED_ENDPOINTS.some((endpoint) => event.path.startsWith(endpoint))) {
      // Mock successful status 204 response
      return null
    }

    if (isAdminPath(event.path)) {
      return new Response('Forbidden', {status: 403})
    }

    if (canProxyRequest(event)) {
      const pathname = event.path.split('?')[0] ?? ''

      return proxyStorefrontRequest(event, ctx)
        .then(async (response) => {
          logRequestLine(event, response, ctx)

          if (response.ok) {
            const fileName = pathname.split('/').at(-1) ?? ''
            if (ctx.localThemeFileSystem.files.has(`assets/${fileName}.liquid`)) {
              const newBody = injectCdnProxy(await response.text(), ctx)
              return new Response(newBody, response)
            }
          }

          return response
        })
        .catch(async (error: Error) => {
          const {status, statusText, ...errorInfo} = extractFetchErrorInfo(
            error,
            `Failed to proxy request to ${pathname}`,
          )

          if (status >= 500 && !pathname.endsWith('.js.map')) {
            renderWarning(errorInfo)
          }

          return new Response(error.message, {status, statusText})
        })
    }
  })
}

/**
 * Check if a request should be proxied to the remote SFR instance.
 *
 * Cases:
 *
 * | Path              | Accept header      | Action   |
 * |-------------------|--------------------|----------|
 * | /cdn/...          |                    | Proxy    |
 * | /ext/cdn/...      |                    | Proxy    |
 * | /.../file.js      |                    | Proxy    |
 * | /cart/...         |                    | Proxy    |
 * | /payments/config  | application/json   | Proxy    |
 * | /search/suggest   | * / *              | No proxy |
 * | /.../index.html   |                    | No Proxy |
 *
 */
export function canProxyRequest(event: H3Event) {
  if (isAdminPath(event.path)) return false
  if (event.method !== 'GET') return true
  if (event.path.match(CART_PATTERN)) return true
  if (event.path.match(CHECKOUT_PATTERN)) return true
  if (event.path.match(ACCOUNT_PATTERN)) return true
  if (event.path.match(VANITY_CDN_PATTERN)) return true
  if (event.path.match(EXTENSION_CDN_PATTERN)) return true

  const [pathname] = event.path.split('?') as [string]
  const extension = extname(pathname)
  const acceptsType = event.headers.get('accept') ?? '*/*'

  if (extension === '.html' || acceptsType.includes('text/html')) return false

  return Boolean(extension) || acceptsType !== '*/*'
}

// Cart, checkout, account, and localization endpoints use session-cookie auth
// and respond with 401 when they receive the Bearer token.
// CHECKOUT_PATTERN and ACCOUNT_PATTERN are reused from routing because their
// routing and auth scopes currently align; changes to those patterns should
// consider the auth implications here.
function needsBearerToken(path: string): boolean {
  if (isAdminPath(path)) return false
  const [pathname] = path.split('?') as [string]
  if (CART_SESSION_PATTERN.test(pathname)) return false
  if (CHECKOUT_PATTERN.test(pathname)) return false
  if (ACCOUNT_PATTERN.test(pathname)) return false
  if (LOCALIZATION_PATTERN.test(pathname)) return false
  return true
}

function getStoreFqdnForRegEx(ctx: DevServerContext) {
  return ctx.session.storeFqdn.replace(/\\/g, '\\\\').replace(/\./g, '\\.')
}

/**
 * Whether the request should be forwarded to SFR without modification.
 */
function isPassthroughRequest(event: H3Event) {
  // Forward Storefront API requests as-is. The public Storefront API expects
  // X-Shopify-Storefront-Access-Token from the caller and rejects our SFR
  // devtools bearer, so we must not inject theme auth, cookies, or dev params.
  return STOREFRONT_API_PATTERN.test(event.path)
}

/**
 * Replaces every VanityCDN-like (...myshopify.com/cdn/...) URL to pass through the local server.
 * It also replaces MainCDN-like (cdn.shopify.com/...) URLs to files that are known local assets.
 * Other MainCDN matches are left unmodified.
 */
export function injectCdnProxy(originalContent: string, ctx: DevServerContext) {
  let content = originalContent

  // -- The beacon endpoint is patched in injectCdnProxy to be proxied and ignored locally
  const beaconEndpointREStr = `(data-shs-beacon-endpoint=["'])https://${getStoreFqdnForRegEx(ctx)}${API_COLLECT_PATH}`
  const beaconEndpointRE = new RegExp(beaconEndpointREStr, 'g')
  content = content.replace(beaconEndpointRE, `$1${API_COLLECT_PATH}`)

  // -- Redirect all usages to the vanity CDN to the local server:
  const vanityCdnRE = new RegExp(`(https?:)?//${getStoreFqdnForRegEx(ctx)}${VANITY_CDN_PREFIX}`, 'g')
  content = content.replace(vanityCdnRE, VANITY_CDN_PREFIX)

  // -- Only redirect usages of the main CDN for known local theme and theme extension assets to the local server:
  const mainCdnRE = /(?:https?:)?\/\/cdn\.shopify\.com\/(.*?\/(assets\/[^?#"'`>\s]+))/g
  const filterAssets = (key: string) => key.startsWith('assets/')
  const existingAssets = new Set([...ctx.localThemeFileSystem.files.keys()].filter(filterAssets))
  const existingExtAssets = new Set([...ctx.localThemeExtensionFileSystem.files.keys()].filter(filterAssets))

  content = content.replace(mainCdnRE, (matchedUrl, pathname, matchedAsset) => {
    const isLocalAsset = matchedAsset && existingAssets.has(matchedAsset)
    const isLocalExtAsset = matchedAsset && existingExtAssets.has(matchedAsset) && pathname.startsWith('extensions/')
    const isImage = lookupMimeType(matchedAsset).startsWith('image/')

    // Do not proxy images, they may require filters or other CDN features
    if (isImage) return matchedUrl

    // Proxy theme extension assets
    if (isLocalExtAsset) return `${EXTENSION_CDN_PREFIX}${pathname}`

    // Proxy theme assets
    if (isLocalAsset) return `${VANITY_CDN_PREFIX}${pathname}`

    return matchedUrl
  })

  if (ctx.options.standardEventsDevBundle) {
    content = rewriteStandardEventsRuntimeReferences(content)
  }

  return content
}

function patchBaseUrlAttributes(html: string, ctx: DevServerContext) {
  const newBaseUrl = `http://${ctx.options.host}:${ctx.options.port}`
  const dataBaseUrlRE = new RegExp(`data-base-url=["']((?:https?:)?//${getStoreFqdnForRegEx(ctx)})[^"']*?["']`, 'g')

  return html.replace(dataBaseUrlRE, (match, m1) => match.replace(m1, newBaseUrl))
}

function patchCookieDomains(cookieHeader: string[], ctx: DevServerContext) {
  // Domains are invalid for localhost:
  const domainRE = new RegExp(`Domain=${getStoreFqdnForRegEx(ctx)};\\s*`, 'gi')
  return cookieHeader.map((value) => value.replace(domainRE, ''))
}

/**
 * Patches the result of an SFR HTML response to include the local proxies
 * and fix domain inconsistencies between remote instance and local dev.
 */
export async function patchRenderingResponse(
  ctx: DevServerContext,
  rawResponse: Response,
  patchCallback?: (html: string) => string | undefined,
  options?: PatchResponseOptions,
): Promise<Response> {
  const response = patchProxiedResponseHeaders(ctx, rawResponse, options)

  // 3xx responses should be returned
  if (response.status >= 300 && response.status < 400) {
    return response
  }

  // Only set HTML content-type for actual HTML responses, preserve JSON content-type:
  const originalContentType = rawResponse.headers.get('content-type')
  const isJsonResponse = originalContentType?.includes('application/json')

  if (!isJsonResponse) {
    // Ensure the content type indicates UTF-8 charset for HTML responses:
    response.headers.set('content-type', 'text/html; charset=utf-8')
  }

  let html = await response.text()
  html = injectCdnProxy(html, ctx)
  html = patchBaseUrlAttributes(html, ctx)
  if (ctx.options.standardEventsInspector) html = injectStandardEventsInspector(html)
  if (patchCallback) html = patchCallback(html) ?? html

  return new Response(html, response)
}

// These headers are meaningful only for a single transport-level connection,
// and must not be retransmitted by proxies or cached.
// https://tools.ietf.org/html/draft-ietf-httpbis-p1-messaging-14#section-7.1.3.1Acc
const HOP_BY_HOP_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'expect',
  'content-security-policy',
  'host',
]

interface PatchResponseOptions {
  /**
   * Keep redirects to other sites absolute instead of turning them into local paths.
   * Only the storefront exit page needs this: it redirects shoppers to another site.
   */
  keepExternalRedirects?: boolean
  /**
   * Store the response's `_shopify_essential` as the dev session cookie (default: true).
   * Only requests sent with the dev session's credentials get a cookie bound to the development theme.
   */
  captureSessionCookie?: boolean
}

function patchProxiedResponseHeaders(ctx: DevServerContext, rawResponse: Response, options?: PatchResponseOptions) {
  const response = new Response(rawResponse.body, rawResponse)

  // Node's `fetch` always decompresses the body, so we must remove these headers
  // to prevent the browser from decompressing it again:
  response.headers.delete('content-length')
  response.headers.delete('content-encoding')
  for (const header of HOP_BY_HOP_HEADERS) {
    response.headers.delete(header)
  }

  // Remove CORS headers from the proxied response. Our CORS middleware
  // will set the correct headers based on the allowed origins.
  response.headers.delete('access-control-allow-origin')
  response.headers.delete('access-control-allow-credentials')
  response.headers.delete('access-control-allow-methods')
  response.headers.delete('access-control-allow-headers')
  response.headers.delete('access-control-expose-headers')
  response.headers.delete('access-control-max-age')

  // Link header preloads resources from global CDN, proxy it:
  const linkHeader = response.headers.get('Link')
  if (linkHeader) response.headers.set('Link', injectCdnProxy(linkHeader, ctx))

  // Location header might contain the store domain, proxy it:
  const locationHeader = response.headers.get('Location')
  if (locationHeader) {
    response.headers.set('Location', patchLocationHeader(ctx, locationHeader, options))
  }

  // Cookies are set for the vanity domain, fix it for localhost:
  const setCookieHeader = response.headers.getSetCookie()
  if (setCookieHeader?.length) {
    response.headers.set('Set-Cookie', patchCookieDomains(setCookieHeader, ctx).join(','))

    const latestShopifyEssential = setCookieHeader.join(',').match(SESSION_COOKIE_REGEXP)?.[1]
    if (latestShopifyEssential && options?.captureSessionCookie !== false) {
      ctx.session.sessionCookies[SESSION_COOKIE_NAME] = latestShopifyEssential
    }
  }

  return response
}

function patchLocationHeader(ctx: DevServerContext, locationHeader: string, options?: PatchResponseOptions) {
  if (!options?.keepExternalRedirects) {
    const url = new URL(locationHeader, 'https://shopify.dev')
    if (CHECKOUT_PATTERN.test(url.pathname)) return locationHeader

    return toLocalPath(url)
  }

  // Redirects to other hosts (the exit page sending a shopper to another site) stay absolute:
  const storeOrigin = `https://${ctx.session.storeFqdn}`
  const url = new URL(locationHeader, storeOrigin)
  const isStoreHost = url.host === new URL(storeOrigin).host

  if (isStoreHost && !CHECKOUT_PATTERN.test(url.pathname)) return toLocalPath(url)

  // Browsers resolve protocol-relative URLs against the local HTTP server, so make them absolute HTTPS URLs:
  if (!isStoreHost && locationHeader.startsWith('//')) return url.href

  return locationHeader
}

function toLocalPath(url: URL) {
  url.searchParams.delete('_fd')
  url.searchParams.delete('pb')
  return url.href.replace(url.origin, '')
}

/**
 * Filters headers to forward to SFR.
 */
export function getProxyStorefrontHeaders(event: H3Event) {
  const proxyRequestHeaders = getRequestHeaders(event) as Record<string, string>

  for (const headerKey of HOP_BY_HOP_HEADERS) {
    delete proxyRequestHeaders[headerKey]
  }

  // Safari adds this by default. Remove it to prevent upgrading to HTTPS in localhost.
  // This header is however ignored by SFR and it always returns a CSP including it,
  // so we must also remove it from the response CSP.
  delete proxyRequestHeaders['upgrade-insecure-requests']
  delete proxyRequestHeaders['x-http-method-override']

  const ipAddress = getRequestIP(event)
  if (ipAddress) proxyRequestHeaders['X-Forwarded-For'] = ipAddress

  return proxyRequestHeaders
}

export async function proxyStorefrontRequest(event: H3Event, ctx: DevServerContext): Promise<Response> {
  const path = event.path.replace(new RegExp(EXTENSION_CDN_PREFIX, 'g'), '/')
  const host = event.path.startsWith(EXTENSION_CDN_PREFIX) ? 'cdn.shopify.com' : ctx.session.storeFqdn
  const url = new URL(path, `https://${host}`)

  // Check that we aren't redirecting to external hosts
  if (url.hostname !== host) {
    throw new Error(
      `Request failed: Hostname mismatch. Expected host: ${host}. Resulting URL hostname: ${url.hostname}`,
    )
  }

  if (isAdminPath(event.path) || isAdminPath(url.pathname)) {
    return new Response('Forbidden', {status: 403})
  }

  let headers = getProxyStorefrontHeaders(event)
  let body: RequestInit['body'] | Buffer | undefined
  let isStreamBody = false

  if (isPassthroughRequest(event)) {
    const stream = getRequestWebStream(event)
    body = stream ?? undefined
    isStreamBody = Boolean(stream)
  } else {
    // When a .css.liquid or .js.liquid file is requested but it doesn't exist in SFR,
    // it will be rendered with a query string like `assets/file.css?1234`.
    // For some reason, after refreshing, this rendered URL keeps the wrong `?1234`
    // query string for a while. We replace it with a proper timestamp here to fix it.
    if (/\/assets\/[^/]+\.(css|js)$/.test(url.pathname) && /\?\d+$/.test(url.search)) {
      url.search = `?v=${Date.now()}`
    }

    stripReservedSearchParams(url.searchParams)

    url.searchParams.set('_fd', '0')
    url.searchParams.set('pb', '0')

    const upperMethod = event.method.toUpperCase()
    if (PAYLOAD_METHODS.has(upperMethod)) {
      const mediaType = (headers['content-type'] ?? '').split(/[;,]/, 1)[0]?.trim().toLowerCase() ?? ''
      const isUrlEncoded = mediaType === 'application/x-www-form-urlencoded'
      const isMultipart = mediaType.startsWith('multipart/')
      const isImplicitForm = mediaType === '' && upperMethod === 'POST'
      const contentEncoding = (headers['content-encoding'] ?? '').trim()

      if (isUrlEncoded || isMultipart || isImplicitForm) {
        if (contentEncoding) {
          return new Response('Unsupported content encoding', {status: 400})
        }

        const rawBody = await readRawBody(event, false)
        const allowedMethods = allowedBodyMethodOverrides(url.pathname)

        if (rawBody && rawBody.length > 0) {
          if (isMultipart) {
            if (hasReservedMultipartParam(rawBody, headers['content-type'] ?? '', {allowedMethods})) {
              return new Response('Forbidden request parameter', {status: 400})
            }
            body = rawBody
          } else {
            const {body: sanitizedBody, stripped} = stripReservedFormBody(rawBody.toString('utf8'), {allowedMethods})
            if (stripped) {
              body = sanitizedBody
              for (const key of Object.keys(headers)) {
                if (key.toLowerCase() === 'content-length') {
                  delete headers[key]
                }
              }
            } else {
              body = rawBody
            }
          }
        } else {
          body = undefined
        }
      } else {
        const stream = getRequestWebStream(event)
        body = stream ?? undefined
        isStreamBody = Boolean(stream)
      }
    } else {
      const stream = getRequestWebStream(event)
      body = stream ?? undefined
      isStreamBody = Boolean(stream)
    }

    headers = cleanHeader({
      ...headers,
      ...defaultHeaders(),
      ...(host === ctx.session.storeFqdn ? ctx.session.crawlerSignatureHeaders : {}),
      referer: url.origin,
      Cookie: buildCookies(ctx.session, {headers}),
      ...(ctx.type === 'theme' && needsBearerToken(event.path)
        ? {Authorization: `Bearer ${ctx.session.storefrontToken}`}
        : {}),
    })
  }

  // eslint-disable-next-line no-restricted-globals
  return fetch(url, {
    method: event.method,
    body,
    duplex: isStreamBody ? 'half' : undefined,
    // Important to return 3xx responses to the client
    redirect: 'manual',
    headers,
  } as RequestInit & {duplex?: 'half'})
    .then((response) =>
      patchProxiedResponseHeaders(ctx, response, {
        captureSessionCookie: !isPassthroughRequest(event) && needsBearerToken(event.path),
      }),
    )
    .catch((error: Error) => {
      throw createFetchError(recordError(error), url)
    })
}
