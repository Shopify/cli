/* eslint-disable no-await-in-loop */
import {authFixture} from './auth.js'
import {authStatePaths} from './auth-state.js'
import {requireEnv} from './env.js'
import {loadtestHeaderRecord} from '../helpers/loadtest-header.js'
import {parse, type DefaultTreeAdapterTypes} from 'parse5'
import {readFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import type {BrowserContext} from '@playwright/test'

const DASHBOARD_ORIGIN = 'https://dev.shopify.com'
const APP_DELETION_TIMEOUT_MS = 15_000
const MIN_REQUEST_TIMEOUT_MS = 5_000
const DEFAULT_REQUEST_TIMEOUT_MS = 20_000
type HtmlNode = DefaultTreeAdapterTypes.Node
type HtmlElement = DefaultTreeAdapterTypes.Element

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>
/** The fields of a saved cookie that decide which requests it goes with. */
type StoredCookie = Pick<StorageState['cookies'][number], 'name' | 'value' | 'domain' | 'path' | 'expires' | 'secure'>

interface DashboardRequestOptions {
  timeout?: number
  headers?: {[name: string]: string}
}

/** A dashboard response, with its body already read. */
export interface DashboardResponse {
  status: number
  headers: Headers
  body: string
}

/** Sends the dashboard's requests. `createDashboardRequest` makes one from a saved browser session. */
export interface DashboardHttp {
  get(url: string, options?: DashboardRequestOptions): Promise<DashboardResponse>
  delete(url: string, options?: DashboardRequestOptions): Promise<DashboardResponse>
}

/** Uses the dashboard's authenticated HTTP routes without launching a browser. */
export class DevDashboardClient {
  private readonly appsUrl: string

  constructor(
    private readonly http: DashboardHttp,
    orgId: string,
  ) {
    if (!/^\d+$/.test(orgId)) throw new Error('A numeric E2E organization ID is required.')
    this.appsUrl = `${DASHBOARD_ORIGIN}/dashboard/${orgId}/apps`
  }

  async deleteApp({
    name,
    url,
    uninstallConfirmed = false,
  }: {
    name: string
    url?: string
    /** Allow the dashboard installation count to settle after a successful uninstall. */
    uninstallConfirmed?: boolean
  }): Promise<void> {
    if (!name.startsWith('E2E-')) throw new Error(`Refusing to delete non-E2E app ${name}.`)
    if (url) this.requireAppUrl(url)

    const appUrl = await this.findApp(name)
    if (!appUrl) {
      if (url && (await this.get('absence check', `${url}/settings`)).status !== 404) {
        throw new Error(`App ${name} was absent from search but its deletion could not be verified.`)
      }
      return
    }
    if (url && url !== appUrl) throw new Error(`App ${name} has an unexpected dashboard ID.`)

    const deadline = Date.now() + APP_DELETION_TIMEOUT_MS
    let deletionAccepted = false
    do {
      const settings = await this.get('app settings', `${appUrl}/settings`, {timeout: requestTimeout(deadline)})
      const csrfToken = readCsrfToken(readDashboardPage(settings))
      const deleted = await this.delete('app deletion', appUrl, {
        timeout: requestTimeout(deadline),
        headers: {'X-CSRF-Token': csrfToken, Origin: DASHBOARD_ORIGIN, Referer: `${appUrl}/settings`},
      })
      const location = deleted.headers.get('location')
      const redirect =
        location && URL.canParse(location, DASHBOARD_ORIGIN) ? new URL(location, DASHBOARD_ORIGIN) : undefined
      if (deleted.status === 303 && redirect?.href === this.appsUrl) {
        deletionAccepted = true
        break
      }
      if (!uninstallConfirmed || deleted.status !== 303 || redirect?.href !== `${appUrl}/settings`) {
        // Without its IDs, since the path holds the organization ID.
        const target = redirect
          ? `${redirect.origin}${redirect.pathname.replace(/\d+/g, '<id>')}`
          : 'missing or invalid'
        throw new Error(`App ${name} deletion was rejected (HTTP ${deleted.status}, redirect: ${target}).`)
      }
      // The dashboard guards deletion with a search index that can lag behind a successful uninstall.
      await delay(Math.min(1000, Math.max(0, deadline - Date.now())))
    } while (Date.now() < deadline)
    if (!deletionAccepted) {
      throw new Error(`App ${name} deletion timed out waiting for the dashboard installation count to reach zero.`)
    }

    do {
      const response = await this.get('deletion check', `${appUrl}/settings`, {timeout: requestTimeout(deadline)})
      if (response.status === 404) return
      readDashboardPage(response)
      await delay(Math.min(1000, Math.max(0, deadline - Date.now())))
    } while (Date.now() < deadline)
    throw new Error(`Deletion of app ${name} was not confirmed.`)
  }

  private async findApp(name: string): Promise<string | undefined> {
    let nextUrl: string | undefined = `${this.appsUrl}?search_term=${encodeURIComponent(name)}`
    const visited = new Set<string>()
    const matches = new Set<string>()

    while (nextUrl) {
      if (visited.has(nextUrl) || visited.size >= 50) throw new Error('App search pagination did not complete.')
      visited.add(nextUrl)
      const document = readDashboardPage(await this.get('app search', nextUrl))
      const links = elements(document).filter((element) => element.tagName === 'a')
      const appLinks = links.filter((link) => {
        const href = attribute(link, 'href')
        return href && new URL(href, DASHBOARD_ORIGIN).href.startsWith(`${this.appsUrl}/`)
      })
      if (!appLinks.length && !textContent(document).includes('No apps matched your search.')) {
        throw new Error(`Could not verify app search results for ${name}.`)
      }
      for (const link of appLinks) {
        if (textContent(link).trim() !== name) continue
        const appUrl = new URL(attribute(link, 'href')!, DASHBOARD_ORIGIN).href
        this.requireAppUrl(appUrl)
        matches.add(appUrl)
      }
      const nextLinks = links.filter((link) => attribute(link, 'href')?.includes('next_cursor='))
      if (nextLinks.length > 1) throw new Error('App search returned ambiguous pagination.')
      const nextHref = nextLinks[0] && attribute(nextLinks[0], 'href')
      nextUrl = nextHref ? new URL(nextHref, DASHBOARD_ORIGIN).href : undefined
      if (nextUrl && new URL(nextUrl).origin + new URL(nextUrl).pathname !== this.appsUrl) {
        throw new Error('App search returned a URL outside the E2E organization.')
      }
    }
    if (matches.size > 1) throw new Error(`Multiple apps have the E2E name ${name}.`)
    return [...matches][0]
  }

  private async get(request: string, url: string, options?: DashboardRequestOptions): Promise<DashboardResponse> {
    return withFailureSummary(request, () => this.http.get(url, options))
  }

  private async delete(request: string, url: string, options?: DashboardRequestOptions): Promise<DashboardResponse> {
    return withFailureSummary(request, () => this.http.delete(url, options))
  }

  private requireAppUrl(url: string): void {
    if (!url.startsWith(`${this.appsUrl}/`) || !/^\d+$/.test(url.slice(this.appsUrl.length + 1))) {
      throw new Error('App URL must belong to the configured E2E organization.')
    }
  }
}

/**
 * Names a failed request instead of giving its URL, which holds the organization ID, and keeps only the
 * first line of the error and of its cause, since later lines could hold request details.
 */
async function withFailureSummary(request: string, send: () => Promise<DashboardResponse>): Promise<DashboardResponse> {
  try {
    return await send()
  } catch (error) {
    const reasons = [error, error instanceof Error ? error.cause : undefined].map(firstLine).filter(Boolean)
    throw new Error(`Dashboard request failed (${request}): ${reasons.join(': ')}`)
  }
}

function firstLine(error: unknown): string {
  if (error === undefined) return ''
  const [line = ''] = (error instanceof Error ? error.message : String(error)).split(/\r?\n/, 1)
  return line.trim()
}

/** A request that starts close to the deadline still gets enough time to finish. */
function requestTimeout(deadline: number): number {
  return Math.max(MIN_REQUEST_TIMEOUT_MS, deadline - Date.now())
}

function readDashboardPage(response: DashboardResponse): DefaultTreeAdapterTypes.Document {
  if (response.status !== 200 || !response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`Dashboard request failed (HTTP ${response.status}). Check the E2E session.`)
  }
  const document = parse(response.body)
  readCsrfToken(document)
  return document
}

function readCsrfToken(document: HtmlNode): string {
  const meta = elements(document).find(
    (element) => element.tagName === 'meta' && attribute(element, 'name') === 'csrf-token',
  )
  const token = meta && attribute(meta, 'content')
  if (!token) throw new Error('Dashboard response has no CSRF token. Check the E2E session.')
  return token
}

function attribute(element: HtmlElement, name: string): string | undefined {
  return element.attrs.find((attr) => attr.name === name)?.value
}

function elements(node: HtmlNode): HtmlElement[] {
  const children = 'childNodes' in node ? node.childNodes.flatMap(elements) : []
  return 'tagName' in node ? [node, ...children] : children
}

function textContent(node: HtmlNode): string {
  if ('value' in node) return node.value
  return 'childNodes' in node ? node.childNodes.map(textContent).join('') : ''
}

export const dashboardFixture = authFixture.extend<{}, {dashboard: DevDashboardClient}>({
  dashboard: [
    async ({env, authLogin: _authLogin}, use) => {
      requireEnv(env, 'orgId')
      const http = await createDashboardRequest(authStatePaths().storageStatePath)
      await use(new DevDashboardClient(http, env.orgId))
    },
    {scope: 'worker'},
  ],
})

/**
 * Sends requests with fetch and the cookies of a saved browser session, given as a storage state or the
 * path of one. Unlike calls through Playwright's request context, these requests add no test steps. Like
 * a browser, it sends the cookies that match each URL and keeps the cookies that responses set.
 */
export async function createDashboardRequest(storageState: string | StorageState): Promise<DashboardHttp> {
  const saved: StorageState =
    typeof storageState === 'string' ? JSON.parse(await readFile(storageState, 'utf8')) : storageState
  let cookies: StoredCookie[] = saved.cookies
  const send = async (method: string, url: string, options: DashboardRequestOptions = {}) => {
    const requestUrl = new URL(url)
    const cookie = cookieHeader(cookies, requestUrl)
    let headers: Headers
    try {
      headers = new Headers({
        Accept: 'text/html',
        ...loadtestHeaderRecord(),
        ...options.headers,
        ...(cookie ? {Cookie: cookie} : {}),
      })
    } catch (_error) {
      // Node's error message would quote the header's value.
      throw new Error("A request header has a character that HTTP headers can't carry.")
    }
    // eslint-disable-next-line no-restricted-globals -- cli-kit's fetch is for the CLI under test, which this package doesn't depend on.
    const response = await fetch(requestUrl, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(options.timeout ?? DEFAULT_REQUEST_TIMEOUT_MS),
      headers,
    })
    cookies = withSetCookies(cookies, requestUrl, response.headers.getSetCookie())
    return {status: response.status, headers: response.headers, body: await response.text()}
  }
  return {
    get: async (url, options) => send('GET', url, options),
    delete: async (url, options) => send('DELETE', url, options),
  }
}

/** The Cookie header a browser would send to `url`, as RFC 6265 matches cookies to a request. */
function cookieHeader(cookies: StoredCookie[], url: URL): string | undefined {
  const matching = cookies.filter(
    (cookie) =>
      !isExpired(cookie) &&
      (!cookie.secure || url.protocol === 'https:') &&
      domainMatches(url.hostname, cookie.domain) &&
      withTrailingSlash(url.pathname).startsWith(withTrailingSlash(cookie.path)),
  )
  return matching.length ? matching.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ') : undefined
}

/** Replaces or adds the cookies that `Set-Cookie` headers set, ignoring any for another domain. */
function withSetCookies(cookies: StoredCookie[], url: URL, setCookieHeaders: string[]): StoredCookie[] {
  return setCookieHeaders.reduce((current, header) => {
    const cookie = parseSetCookie(header, url)
    if (!cookie || !domainMatches(url.hostname, cookie.domain)) return current
    const others = current.filter(
      (other) => other.name !== cookie.name || other.domain !== cookie.domain || other.path !== cookie.path,
    )
    return isExpired(cookie) ? others : [...others, cookie]
  }, cookies)
}

function parseSetCookie(header: string, url: URL): StoredCookie | undefined {
  const [pair = '', ...attributes] = header.split(';')
  const separator = pair.indexOf('=')
  const name = separator < 0 ? '' : pair.slice(0, separator).trim()
  if (!name) return undefined
  const cookie: StoredCookie = {
    name,
    value: pair.slice(separator + 1).trim(),
    domain: url.hostname,
    // RFC 6265's default path: the request path up to, but not including, its last slash.
    path: url.pathname.slice(0, url.pathname.lastIndexOf('/')) || '/',
    expires: -1,
    secure: false,
  }
  let maxAge: number | undefined
  for (const attribute of attributes) {
    const [key = '', ...valueParts] = attribute.split('=')
    const value = valueParts.join('=').trim()
    switch (key.trim().toLowerCase()) {
      case 'domain':
        if (value) cookie.domain = `.${value.replace(/^\./, '').toLowerCase()}`
        break
      case 'path':
        if (value.startsWith('/')) cookie.path = value
        break
      case 'expires':
        if (!Number.isNaN(Date.parse(value))) cookie.expires = Date.parse(value) / 1000
        break
      case 'max-age':
        if (/^-?\d+$/.test(value)) maxAge = Number(value)
        break
      case 'secure':
        cookie.secure = true
        break
    }
  }
  // Max-Age takes precedence over Expires.
  if (maxAge !== undefined) cookie.expires = Date.now() / 1000 + maxAge
  return cookie
}

function isExpired(cookie: StoredCookie): boolean {
  return cookie.expires !== -1 && cookie.expires * 1000 <= Date.now()
}

/** Whether a cookie for `domain` goes to `hostname`. A leading dot shares the cookie with subdomains. */
function domainMatches(hostname: string, domain: string): boolean {
  return hostname === domain || (domain.startsWith('.') && `.${hostname}`.endsWith(domain))
}

function withTrailingSlash(path: string): string {
  return path.endsWith('/') ? path : `${path}/`
}
