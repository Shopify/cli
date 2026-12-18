/* eslint-disable no-restricted-imports */
import {
  createDashboardRequest,
  DevDashboardClient,
  type DashboardHttp,
  type DashboardResponse,
} from '../setup/dashboard.js'
import {expect, test} from '@playwright/test'
import {execa} from 'execa'
import {randomUUID} from 'node:crypto'
import * as fs from 'node:fs'
import {createServer, type IncomingMessage, type ServerResponse} from 'node:http'
import {createRequire} from 'node:module'
import * as path from 'node:path'
import {fileURLToPath} from 'node:url'
import {inflateRawSync} from 'node:zlib'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appsUrl = 'https://dev.shopify.com/dashboard/123/apps'
const appUrl = `${appsUrl}/456`
const appName = 'E2E-test-app'
const csrf = '<meta name="csrf-token" content="test&amp;token">'
const appLink = `<a href="${appUrl}"><span>${appName}</span></a>`
const sessionCookieValue = 'synthetic-session-value'

test('deletes only the exact E2E app with CSRF protection and confirms its absence', async () => {
  const calls: string[] = []
  const http = {
    async get(url: string) {
      calls.push(url)
      if (url.includes('search_term=')) return response(200, csrf + appLink)
      return calls.length === 2 ? response(200, csrf) : response(404)
    },
    async delete(url: string, options: Parameters<DashboardHttp['delete']>[1]) {
      calls.push(`DELETE ${url}`)
      expect(options?.headers).toEqual({
        'X-CSRF-Token': 'test&token',
        Origin: 'https://dev.shopify.com',
        Referer: `${appUrl}/settings`,
      })
      return response(303, '', {location: '/dashboard/123/apps'})
    },
  }
  await new DevDashboardClient(http, '123').deleteApp({name: appName, url: appUrl})
  expect(calls).toEqual([
    `${appsUrl}?search_term=${appName}`,
    `${appUrl}/settings`,
    `DELETE ${appUrl}`,
    `${appUrl}/settings`,
  ])
})

for (const [name, html, status, message] of [
  ['login redirect', '', 302, 'Check the E2E session'],
  ['server error', '', 503, 'Check the E2E session'],
  ['missing CSRF', appLink, 200, 'no CSRF token'],
  ['unknown page', `${csrf}<p>Loading</p>`, 200, 'Could not verify app search'],
  ['duplicate names', `${csrf + appLink}<a href="${appsUrl}/789">${appName}</a>`, 200, 'Multiple apps'],
  [
    'foreign pagination',
    `${csrf + appLink}<a href="https://example.com/?next_cursor=x">Next</a>`,
    200,
    'outside the E2E organization',
  ],
] as const) {
  test(`rejects ${name} before sending deletion`, async () => {
    let deletionRequested = false
    const http = {
      async get() {
        return response(status, html)
      },
      async delete() {
        deletionRequested = true
        return response(303)
      },
    }
    await expect(new DevDashboardClient(http, '123').deleteApp({name: appName})).rejects.toThrow(message)
    expect(deletionRequested).toBe(false)
  })
}

test('does not delete similarly named apps', async () => {
  const http = {
    async get() {
      return response(200, `${csrf}<a href="${appUrl}">${appName}-other</a>`)
    },
    async delete() {
      throw new Error('Must not delete another app')
    },
  }
  await new DevDashboardClient(http, '123').deleteApp({name: appName})
})

test('requires explicit empty search results and verifies a known app URL', async () => {
  const http = {
    async get(url: string) {
      return url.includes('search_term=') ? response(200, `${csrf}<p>No apps matched your search.</p>`) : response(404)
    },
    async delete() {
      throw new Error('App is already absent')
    },
  }
  await new DevDashboardClient(http, '123').deleteApp({name: appName, url: appUrl})
})

test('rejects unsafe app names and organization URLs before making requests', async () => {
  const http = {
    async get() {
      throw new Error('Must not make a request')
    },
    async delete() {
      throw new Error('Must not make a request')
    },
  }
  const dashboard = new DevDashboardClient(http, '123')
  await expect(dashboard.deleteApp({name: 'production-app'})).rejects.toThrow('non-E2E')
  await expect(
    dashboard.deleteApp({name: appName, url: 'https://dev.shopify.com/dashboard/999/apps/456'}),
  ).rejects.toThrow('configured E2E organization')
})

test('does not treat the remaining-installs redirect as deletion success', async () => {
  let deletionRequests = 0
  const http = {
    async get() {
      return response(200, csrf + appLink)
    },
    async delete() {
      deletionRequests++
      return response(303, '', {location: `${appUrl}/settings`})
    },
  }
  await expect(new DevDashboardClient(http, '123').deleteApp({name: appName})).rejects.toThrow('deletion was rejected')
  expect(deletionRequests).toBe(1)
})

test('retries a stale installation count after confirmed uninstall and refreshes CSRF', async () => {
  let deletionRequests = 0
  const http = {
    async get(url: string) {
      if (url.includes('search_term=')) return response(200, csrf + appLink)
      if (deletionRequests === 2) return response(404)
      return response(200, `<meta name="csrf-token" content="token-${deletionRequests}">`)
    },
    async delete(url: string, options: Parameters<DashboardHttp['delete']>[1]) {
      expect(url).toBe(appUrl)
      expect(options?.headers?.['X-CSRF-Token']).toBe(`token-${deletionRequests}`)
      deletionRequests++
      return response(303, '', {location: deletionRequests === 1 ? `${appUrl}/settings` : appsUrl})
    },
  }
  await new DevDashboardClient(http, '123').deleteApp({name: appName, url: appUrl, uninstallConfirmed: true})
  expect(deletionRequests).toBe(2)
})

for (const [status, location] of [
  [302, `${appUrl}/settings`],
  [503, `${appUrl}/settings`],
  [303, `${appsUrl}/789/settings`],
  [303, 'https://example.com/dashboard/123/apps/456/settings'],
  [303, 'https://accounts.shopify.com/lookup?token=secret-query#secret-fragment'],
  [303, ''],
  [303, 'http://[invalid'],
] as const) {
  test(`does not retry an unexpected deletion response after uninstall (${status}, ${location})`, async () => {
    let deletionRequests = 0
    const http = {
      async get() {
        return response(200, csrf + appLink)
      },
      async delete() {
        deletionRequests++
        return response(status, '', {location})
      },
    }
    const deletion = new DevDashboardClient(http, '123').deleteApp({name: appName, uninstallConfirmed: true})
    await expect(deletion).rejects.toThrow('deletion was rejected')
    await expect(deletion).rejects.not.toThrow('secret-query')
    await expect(deletion).rejects.not.toThrow('secret-fragment')
    expect(deletionRequests).toBe(1)
  })
}

test('stops retrying when the installation count has not settled after 15 seconds', async () => {
  const originalNow = Date.now
  let now = originalNow()
  let deletionRequests = 0
  try {
    Date.now = () => now
    const http = {
      async get() {
        return response(200, csrf + appLink)
      },
      async delete() {
        deletionRequests++
        now += 15_000
        return response(303, '', {location: `${appUrl}/settings`})
      },
    }
    await expect(
      new DevDashboardClient(http, '123').deleteApp({name: appName, uninstallConfirmed: true}),
    ).rejects.toThrow('timed out waiting for the dashboard installation count to reach zero')
    expect(deletionRequests).toBe(1)
  } finally {
    Object.defineProperty(Date, 'now', {value: originalNow})
  }
})

test('stops retrying if the dashboard session is lost after an installation-count redirect', async () => {
  let deletionRequests = 0
  const http = {
    async get() {
      return deletionRequests === 0 ? response(200, csrf + appLink) : response(302)
    },
    async delete() {
      deletionRequests++
      return response(303, '', {location: `${appUrl}/settings`})
    },
  }
  await expect(
    new DevDashboardClient(http, '123').deleteApp({name: appName, uninstallConfirmed: true}),
  ).rejects.toThrow('Check the E2E session')
  expect(deletionRequests).toBe(1)
})

test('follows pagination and rejects repeated cursors', async () => {
  let requests = 0
  const nextLink = `<a href="${appsUrl}?next_cursor=repeat">Next</a>`
  const http = {
    async get() {
      requests++
      return response(200, csrf + appLink + nextLink)
    },
    async delete() {
      throw new Error('Must finish discovery before deletion')
    },
  }
  await expect(new DevDashboardClient(http, '123').deleteApp({name: appName})).rejects.toThrow(
    'pagination did not complete',
  )
  expect(requests).toBe(2)
})

test('sends the session cookies that match each request and keeps the cookies the dashboard sets', async () => {
  const requests: IncomingMessage[] = []
  let deleted = false
  const server = await startServer((request, serverResponse) => {
    requests.push(request)
    if (request.url?.includes('search_term=')) {
      serverResponse.setHeader('Set-Cookie', [
        '_dashboard_session=rotated; Path=/dashboard; HttpOnly',
        '_stale=; Path=/; Max-Age=0',
        '_foreign=value; Domain=example.com',
      ])
      serverResponse.writeHead(200, {'Content-Type': 'text/html'}).end(csrf + appLink)
    } else if (request.method === 'DELETE') {
      deleted = true
      serverResponse.writeHead(303, {Location: '/dashboard/123/apps'}).end()
    } else if (deleted) {
      serverResponse.writeHead(404).end()
    } else {
      serverResponse.writeHead(200, {'Content-Type': 'text/html'}).end(csrf)
    }
  })
  const loadtestHeader = `X-Shopify-Loadtest-${randomUUID()}`
  const savedLoadtestHeader = process.env.E2E_LOADTEST_HEADER
  process.env.E2E_LOADTEST_HEADER = loadtestHeader
  try {
    const past = Math.floor(Date.now() / 1000) - 60
    const http = await createDashboardRequest(
      storageState([
        {name: '_session', value: sessionCookieValue},
        {name: '_dashboard_session', value: 'initial', path: '/dashboard'},
        {name: '_stale', value: 'old'},
        {name: '_secure_only', value: 'not-over-http', secure: true},
        {name: '_expired', value: 'old', expires: past},
        {name: '_other_host', value: 'other', domain: 'example.com'},
        {name: '_other_path', value: 'other', path: '/admin'},
      ]),
    )
    await new DevDashboardClient(atServer(http, server.origin), '123').deleteApp({name: appName, url: appUrl})

    const afterRotation = `_session=${sessionCookieValue}; _dashboard_session=rotated`
    expect(requests.map(({method, url, headers}) => [method, url, headers.cookie])).toEqual([
      [
        'GET',
        `/dashboard/123/apps?search_term=${appName}`,
        `_session=${sessionCookieValue}; _dashboard_session=initial; _stale=old`,
      ],
      ['GET', '/dashboard/123/apps/456/settings', afterRotation],
      ['DELETE', '/dashboard/123/apps/456', afterRotation],
      ['GET', '/dashboard/123/apps/456/settings', afterRotation],
    ])
    for (const {headers} of requests) {
      expect(headers.accept).toBe('text/html')
      expect(headers[loadtestHeader.toLowerCase()]).toBe('true')
    }
    expect(requests[2]?.headers).toMatchObject({
      'x-csrf-token': 'test&token',
      origin: 'https://dev.shopify.com',
      referer: `${appUrl}/settings`,
    })
  } finally {
    if (savedLoadtestHeader === undefined) delete process.env.E2E_LOADTEST_HEADER
    else process.env.E2E_LOADTEST_HEADER = savedLoadtestHeader
    server.close()
  }
})

test('times out a request that gets no response', async () => {
  const server = await startServer(() => {})
  try {
    const http = await createDashboardRequest(storageState([]))
    await expect(http.get(server.origin, {timeout: 200})).rejects.toThrow('aborted due to timeout')
  } finally {
    server.close()
  }
})

test("refuses a header value that HTTP headers can't carry without quoting it", async () => {
  const http = await createDashboardRequest(storageState([{name: '_session', value: `${sessionCookieValue}\r\nX: 1`}]))
  await expect(http.get('http://127.0.0.1/dashboard')).rejects.toThrow(
    new Error("A request header has a character that HTTP headers can't carry."),
  )
})

test('leaves the organization ID out of a rejected deletion', async () => {
  const orgAppUrl = 'https://dev.shopify.com/dashboard/918273645/apps/456'
  const http = {
    async get() {
      return response(200, `${csrf}<a href="${orgAppUrl}">${appName}</a>`)
    },
    async delete() {
      return response(303, '', {location: `${orgAppUrl}/settings`})
    },
  }
  await expect(new DevDashboardClient(http, '918273645').deleteApp({name: appName})).rejects.toThrow(
    new Error(
      `App ${appName} deletion was rejected (HTTP 303, redirect: https://dev.shopify.com/dashboard/<id>/apps/<id>/settings).`,
    ),
  )
})

test('names a failed request without its URL or the session cookie', async () => {
  const server = await startServer((request) => request.socket.destroy())
  try {
    const http = await createDashboardRequest(storageState([{name: '_session', value: sessionCookieValue}]))
    const deletion = new DevDashboardClient(atServer(http, server.origin), '918273645').deleteApp({name: appName})
    await expect(deletion).rejects.toThrow(/^Dashboard request failed \(app search\): fetch failed/)
    await expect(deletion).rejects.not.toThrow(sessionCookieValue)
    await expect(deletion).rejects.not.toThrow('918273645')
  } finally {
    server.close()
  }
})

test('keeps only the first line of a failure and of its cause', async () => {
  const http = {
    async get() {
      return response(200, csrf + appLink)
    },
    async delete() {
      throw new TypeError(`fetch failed\n    cookie: _session=${sessionCookieValue}`, {
        cause: new Error(`other side closed\n    cookie: _session=${sessionCookieValue}`),
      })
    },
  }
  await expect(new DevDashboardClient(http, '123').deleteApp({name: appName})).rejects.toThrow(
    new Error('Dashboard request failed (app deletion): fetch failed: other side closed'),
  )
})

test('records no test step for a failed dashboard request', async () => {
  // A separate Playwright run runs the fixture, and its HTML report lists every step that the run recorded.
  const runDir = test.info().outputPath('report-run')
  const reportDir = path.join(runDir, 'report')
  const configPath = path.join(runDir, 'playwright.config.mjs')
  const config = {
    testDir: path.join(__dirname, 'fixtures'),
    testMatch: 'failed-dashboard-request.ts',
    outputDir: path.join(runDir, 'test-results'),
    reporter: [['html', {outputFolder: reportDir, open: 'never'}]],
  }
  fs.mkdirSync(runDir, {recursive: true})
  fs.writeFileSync(configPath, `export default ${JSON.stringify(config)}\n`)
  const fixtureAppName = `E2E-${randomUUID()}`
  // The run gets none of the harness's E2E_ settings, nor the PLAYWRIGHT_ and PW_ variables, which the HTML
  // reporter prefers to its config.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(E2E_|PLAYWRIGHT_|PW_)/.test(name)))

  const run = await execa(
    process.execPath,
    [createRequire(import.meta.url).resolve('@playwright/test/cli'), 'test', '--config', configPath],
    {env: {...env, E2E_FIXTURE_APP_NAME: fixtureAppName}, extendEnv: false, reject: false},
  )

  expect(run.exitCode, `${run.stdout}\n${run.stderr}`).toBe(0)
  const report = readHtmlReportData(path.join(reportDir, 'index.html'))
  expect(report.includes('Dashboard request failed'), 'the report holds the failure that the fixture logged').toBe(true)
  expect(report.includes(fixtureAppName), 'the report records the dashboard request').toBe(false)
})

test('gives each request at least 5 seconds when the deletion deadline is near', async () => {
  const originalNow = Date.now
  const start = originalNow()
  let now = start
  const timeouts: [string, number | undefined][] = []
  try {
    Date.now = () => now
    const http = {
      async get(url: string, options?: Parameters<DashboardHttp['get']>[1]) {
        if (url.includes('search_term=')) return response(200, csrf + appLink)
        timeouts.push(['GET', options?.timeout])
        now = start + 14_999
        return timeouts.length === 1 ? response(200, csrf) : response(404)
      },
      async delete(_url: string, options?: Parameters<DashboardHttp['delete']>[1]) {
        timeouts.push(['DELETE', options?.timeout])
        return response(303, '', {location: appsUrl})
      },
    }
    await new DevDashboardClient(http, '123').deleteApp({name: appName, url: appUrl})
    expect(timeouts).toEqual([
      ['GET', 15_000],
      ['DELETE', 5_000],
      ['GET', 5_000],
    ])
  } finally {
    Object.defineProperty(Date, 'now', {value: originalNow})
  }
})

function response(status: number, body = '', headers: {[name: string]: string} = {}): DashboardResponse {
  return {status, headers: new Headers({'content-type': 'text/html', ...headers}), body}
}

type TestCookie = {name: string; value: string} & Partial<{
  domain: string
  path: string
  secure: boolean
  expires: number
}>

/** A saved storage state, its cookies for the local test server unless they say otherwise. */
function storageState(cookies: TestCookie[]) {
  return {
    cookies: cookies.map((cookie) => ({
      domain: '127.0.0.1',
      path: '/',
      expires: -1,
      httpOnly: true,
      secure: false,
      sameSite: 'Lax' as const,
      ...cookie,
    })),
    origins: [],
  }
}

/** Sends the dashboard's requests to a local server instead. */
function atServer(http: DashboardHttp, origin: string): DashboardHttp {
  const local = (url: string) => url.replace('https://dev.shopify.com', origin)
  return {
    get: async (url, options) => http.get(local(url), options),
    delete: async (url, options) => http.delete(local(url), options),
  }
}

async function startServer(handler: (request: IncomingMessage, response: ServerResponse) => void) {
  const server = createServer(handler)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('The test server has no port.')
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}

/**
 * The text of every file in the zip that an HTML report embeds in base64. A zip ends with a record
 * that locates its central directory, whose entries locate each file's local header and data.
 */
function readHtmlReportData(indexPath: string): string {
  const base64 = /data:application\/zip;base64,([A-Za-z0-9+/=]+)/.exec(fs.readFileSync(indexPath, 'utf8'))?.[1]
  if (!base64) throw new Error('The HTML report has no embedded data.')
  const zip = Buffer.from(base64, 'base64')
  const directoryEnd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  const files: string[] = []
  let entry = zip.readUInt32LE(directoryEnd + 16)
  for (let index = 0; index < zip.readUInt16LE(directoryEnd + 10); index++) {
    const localHeader = zip.readUInt32LE(entry + 42)
    const dataStart = localHeader + 30 + zip.readUInt16LE(localHeader + 26) + zip.readUInt16LE(localHeader + 28)
    const data = zip.subarray(dataStart, dataStart + zip.readUInt32LE(entry + 20))
    const deflated = zip.readUInt16LE(entry + 10) === 8
    files.push((deflated ? inflateRawSync(data) : data).toString('utf8'))
    entry += 46 + zip.readUInt16LE(entry + 28) + zip.readUInt16LE(entry + 30) + zip.readUInt16LE(entry + 32)
  }
  return files.join('\n')
}
