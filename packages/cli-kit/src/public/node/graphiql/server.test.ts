import {deriveGraphiQLKey, resolveGraphiQLKey, setupGraphiQLServer, TokenProvider} from './server.js'
import {supportedApiVersions} from '../api/admin.js'
import {fetch as shopifyFetch, Response} from '../http.js'
import {afterEach, describe, expect, test, vi} from 'vitest'
import {http, HttpResponse} from 'msw'
import {setupServer} from 'msw/node'
import {once} from 'events'
import {Server} from 'http'
import {AddressInfo} from 'net'
import {Writable} from 'stream'

vi.mock('../api/admin.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../api/admin.js')>()
  return {...original, supportedApiVersions: vi.fn(async () => ['2024-10'])}
})
vi.mock('../http.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../http.js')>()
  return {
    ...original,
    fetch: vi.fn(async () => {
      throw new Error('Unexpected Admin API fetch')
    }),
  }
})

describe('deriveGraphiQLKey', () => {
  test('returns a 64-character hex string', () => {
    const key = deriveGraphiQLKey('secret', 'store.myshopify.com')
    expect(key).toMatch(/^[0-9a-f]{64}$/)
  })

  test('is deterministic — same inputs produce the same key', () => {
    const key1 = deriveGraphiQLKey('secret', 'store.myshopify.com')
    const key2 = deriveGraphiQLKey('secret', 'store.myshopify.com')
    expect(key1).toBe(key2)
  })

  test('different secrets produce different keys', () => {
    const key1 = deriveGraphiQLKey('secret-1', 'store.myshopify.com')
    const key2 = deriveGraphiQLKey('secret-2', 'store.myshopify.com')
    expect(key1).not.toBe(key2)
  })

  test('different stores produce different keys', () => {
    const key1 = deriveGraphiQLKey('secret', 'store-a.myshopify.com')
    const key2 = deriveGraphiQLKey('secret', 'store-b.myshopify.com')
    expect(key1).not.toBe(key2)
  })
})

describe('resolveGraphiQLKey', () => {
  test('uses provided key when non-empty', () => {
    const key = resolveGraphiQLKey('my-custom-key', 'secret', 'store.myshopify.com')
    expect(key).toBe('my-custom-key')
  })

  test('derives key when provided key is undefined', () => {
    const key = resolveGraphiQLKey(undefined, 'secret', 'store.myshopify.com')
    expect(key).toBe(deriveGraphiQLKey('secret', 'store.myshopify.com'))
  })

  test('derives key when provided key is empty string', () => {
    const key = resolveGraphiQLKey('', 'secret', 'store.myshopify.com')
    expect(key).toBe(deriveGraphiQLKey('secret', 'store.myshopify.com'))
  })

  test('derives key when provided key is whitespace-only', () => {
    const key = resolveGraphiQLKey('   ', 'secret', 'store.myshopify.com')
    expect(key).toBe(deriveGraphiQLKey('secret', 'store.myshopify.com'))
  })
})

describe('setupGraphiQLServer', () => {
  const servers: Server[] = []

  afterEach(() => {
    for (const server of servers) server.close()
    servers.length = 0
  })

  /**
   * Starts the GraphiQL server with the given options and returns its base URL. Server is auto-closed by the
   * afterEach hook. Port 0 lets the system pick a free port as the server binds: a port picked before binding can be
   * taken by another test process in between.
   */
  async function startServer(options: {
    tokenProvider: TokenProvider
    storeFqdn?: string
    key?: string
    protectMutations?: boolean
    appContext?: {appName: string; appUrl: string; apiSecret: string}
    onRequestError?: (message: string) => void
  }) {
    const noopStdout = new Writable({write: (_chunk, _enc, cb) => cb()})
    const server = setupGraphiQLServer({
      stdout: noopStdout,
      port: 0,
      storeFqdn: options.storeFqdn ?? 'store.myshopify.com',
      tokenProvider: options.tokenProvider,
      key: options.key,
      protectMutations: options.protectMutations,
      appContext: options.appContext,
      onRequestError: options.onRequestError,
    })
    servers.push(server)
    // Rejects when the server can't bind, rather than waiting for the test's timeout.
    await once(server, 'listening')
    const {port} = server.address() as AddressInfo
    return {url: `http://localhost:${port}`}
  }

  test('refreshes credentials and retries API-version loading while the server is running', async () => {
    vi.mocked(supportedApiVersions).mockRejectedValueOnce(new Error('Token expired'))
    const tokenProvider = {
      getToken: vi.fn(async () => 'access-token'),
      refreshToken: vi.fn(async () => 'refreshed-token'),
    }
    const {url} = await startServer({tokenProvider, key: 'k'})

    const response = await fetch(`${url}/graphiql/status?key=k`)

    await expect(response.json()).resolves.toMatchObject({status: 'OK'})
    expect(tokenProvider.refreshToken).toHaveBeenCalledTimes(1)
    expect(tokenProvider.getToken).toHaveBeenCalledTimes(2)
    expect(supportedApiVersions).toHaveBeenCalledTimes(2)
  })

  test('rejects mutations with HTTP 400 when protectMutations is true', async () => {
    const tokenProvider: TokenProvider = {getToken: vi.fn(async () => 'access-token')}
    const {url} = await startServer({tokenProvider, key: 'k', protectMutations: true})

    const response = await fetch(`${url}/graphiql/graphql.json?key=k&api_version=2024-10`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query: 'mutation M { shopUpdate(input: {}) { id } }'}),
    })

    expect(response.status).toBe(400)
    const body = (await response.json()) as {errors: {message: string}[]}
    expect(body.errors[0]?.message).toMatch(/mutations are disabled/i)
    expect(tokenProvider.getToken).not.toHaveBeenCalled()
  })

  test('does not invoke the token provider for blocked mutations', async () => {
    const tokenProvider: TokenProvider = {
      getToken: vi.fn(async () => 'access-token'),
      refreshToken: vi.fn(async () => 'refreshed-token'),
    }
    const {url} = await startServer({tokenProvider, key: 'k', protectMutations: true})

    await fetch(`${url}/graphiql/graphql.json?key=k&api_version=2024-10`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query: 'mutation M { shopUpdate(input: {}) { id } }'}),
    })

    expect(tokenProvider.getToken).not.toHaveBeenCalled()
    expect(tokenProvider.refreshToken).not.toHaveBeenCalled()
  })

  test.each([
    ['a missing closing brace', 'mutation M { shopUpdate(input: {}) { id }'],
    ['an extra closing brace', 'mutation M { shopUpdate(input: {}) { id } } }'],
  ])('refuses a query that does not parse (%s) when protectMutations is true', async (_case, query) => {
    const tokenProvider: TokenProvider = {getToken: vi.fn(async () => 'access-token')}
    const {url} = await startServer({tokenProvider, key: 'k', protectMutations: true})

    const response = await fetch(`${url}/graphiql/graphql.json?key=k&api_version=2024-10`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query}),
    })

    expect(response.status).toBe(400)
    const body = (await response.json()) as {errors: {message: string}[]}
    expect(body.errors[0]?.message).toMatch(/not valid GraphQL: Syntax Error/)
    expect(tokenProvider.getToken).not.toHaveBeenCalled()
    expect(shopifyFetch).not.toHaveBeenCalled()
  })

  test.each([
    ['no query', {operationName: 'M'}],
    ['a query that is not a string', {query: ['mutation M { shopUpdate(input: {}) { id } }']}],
    ['a list of operations', [{query: 'mutation M { shopUpdate(input: {}) { id } }'}]],
  ])('refuses a body with %s when protectMutations is true', async (_case, requestBody) => {
    const tokenProvider: TokenProvider = {getToken: vi.fn(async () => 'access-token')}
    const {url} = await startServer({tokenProvider, key: 'k', protectMutations: true})

    const response = await fetch(`${url}/graphiql/graphql.json?key=k&api_version=2024-10`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(requestBody),
    })

    expect(response.status).toBe(400)
    const body = (await response.json()) as {errors: {message: string}[]}
    expect(body.errors[0]?.message).toMatch(/has no GraphQL query string/)
    expect(tokenProvider.getToken).not.toHaveBeenCalled()
    expect(shopifyFetch).not.toHaveBeenCalled()
  })

  test.each(['2024-1', '2024-10-01', 'v2024-10', '2024/10', 'latest', ''])(
    'rejects invalid API version %j with HTTP 400',
    async (apiVersion) => {
      const tokenProvider: TokenProvider = {getToken: vi.fn(async () => 'access-token')}
      const {url} = await startServer({tokenProvider, key: 'k'})

      const response = await fetch(`${url}/graphiql/graphql.json?key=k&api_version=${encodeURIComponent(apiVersion)}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({query: 'query Q { shop { name } }'}),
      })

      expect(response.status).toBe(400)
      const body = (await response.json()) as {errors: {message: string}[]}
      expect(body.errors[0]?.message).toMatch(/invalid API version/i)
      expect(tokenProvider.getToken).not.toHaveBeenCalled()
      expect(shopifyFetch).not.toHaveBeenCalled()
    },
  )

  test.each([
    ['api_version=2024-10', '2024-10', 'https://store.myshopify.com/admin/api/2024-10/graphql.json'],
    ['api_version=unstable', 'unstable', 'https://store.myshopify.com/admin/api/unstable/graphql.json'],
    ['api_version omitted', undefined, 'https://store.myshopify.com/admin/api/unstable/graphql.json'],
  ])(
    'lets queries through to the Admin API when protectMutations is true (%s)',
    async (_label, apiVersion, expectedUrl) => {
      vi.mocked(shopifyFetch).mockResolvedValueOnce(new Response(JSON.stringify({data: {shop: {name: 'Shop'}}})))
      const tokenProvider: TokenProvider = {getToken: vi.fn(async () => 'access-token')}
      const {url} = await startServer({tokenProvider, key: 'k', protectMutations: true})
      const queryString = apiVersion === undefined ? 'key=k' : `key=k&api_version=${apiVersion}`

      const response = await fetch(`${url}/graphiql/graphql.json?${queryString}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({query: 'query Q { shop { name } }'}),
      })

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({data: {shop: {name: 'Shop'}}})
      expect(tokenProvider.getToken).toHaveBeenCalledTimes(1)
      expect(shopifyFetch).toHaveBeenCalledTimes(1)
      expect(shopifyFetch).toHaveBeenCalledWith(expectedUrl, expect.objectContaining({method: 'POST'}))
    },
  )

  test('returns 404 when the request key does not match', async () => {
    const tokenProvider: TokenProvider = {getToken: async () => 'access-token'}
    const {url} = await startServer({tokenProvider, key: 'expected-key'})

    const response = await fetch(`${url}/graphiql/graphql.json?key=wrong-key&api_version=2024-10`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query: '{ shop { name } }'}),
    })

    expect(response.status).toBe(404)
  })

  test('uses the deterministic derived key when appContext is provided and no key is set', async () => {
    const tokenProvider: TokenProvider = {getToken: async () => 'access-token'}
    const derived = deriveGraphiQLKey('app-secret', 'store.myshopify.com')
    const {url} = await startServer({
      tokenProvider,
      protectMutations: true,
      appContext: {appName: 'My App', appUrl: 'https://example.com', apiSecret: 'app-secret'},
    })

    const valid = await fetch(`${url}/graphiql/graphql.json?key=${derived}&api_version=2024-10`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query: 'mutation M { x { id } }'}),
    })
    expect(valid.status).toBe(400)
    const validBody = (await valid.json()) as {errors: {message: string}[]}
    expect(validBody.errors[0]?.message).toMatch(/mutations are disabled/i)

    const invalid = await fetch(`${url}/graphiql/graphql.json?key=wrong&api_version=2024-10`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query: 'mutation M { x { id } }'}),
    })
    expect(invalid.status).toBe(404)
  })

  test('generates a random per-process key when no appContext and no key are provided', async () => {
    const tokenProvider: TokenProvider = {getToken: async () => 'access-token'}
    const {url} = await startServer({tokenProvider})

    const response = await fetch(`${url}/graphiql/graphql.json?key=anything&api_version=2024-10`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query: '{ shop { name } }'}),
    })

    // We don't know the key; hitting the endpoint with an arbitrary key should 404.
    expect(response.status).toBe(404)
  })

  test('renders app install guidance for unauthorized app GraphiQL sessions', async () => {
    const tokenProvider: TokenProvider = {getToken: async () => Promise.reject(new Error('No token'))}
    const {url} = await startServer({
      tokenProvider,
      appContext: {appName: 'My App', appUrl: 'https://example.com', apiSecret: 'app-secret'},
    })
    const derived = deriveGraphiQLKey('app-secret', 'store.myshopify.com')

    const response = await fetch(`${url}/graphiql?key=${derived}`)
    const body = await response.text()

    expect(body).toContain('Install your app to access GraphiQL')
    expect(body).toContain('Install your app')
    expect(body).not.toContain('shopify store auth --store store.myshopify.com')
  })

  test('renders store auth guidance for unauthorized app-less GraphiQL sessions', async () => {
    const tokenProvider: TokenProvider = {getToken: async () => Promise.reject(new Error('No token'))}
    const {url} = await startServer({tokenProvider, key: 'k'})

    const response = await fetch(`${url}/graphiql?key=k`)
    const body = await response.text()

    expect(body).toContain('Reconnect store authentication to access GraphiQL')
    expect(body).toContain('The GraphiQL Explorer couldn&#x27;t access this store with the stored authentication.')
    expect(body).toContain('shopify store auth --store store.myshopify.com')
    expect(body).toContain('GraphiQL Explorer - Authentication Required')
    expect(body).not.toContain('Install your app to access GraphiQL')
    expect(body).not.toContain('id="app-install-button"')
  })

  describe('initial query and variables', () => {
    function inlineScriptValue(body: string, name: 'query' | 'variables'): string {
      const match = new RegExp(`^\\s*${name}: (.*),$`, 'm').exec(body)
      if (!match) throw new Error(`No ${name} property in the rendered page`)
      return match[1]!
    }

    async function renderPage(params: {query?: string; variables?: string}) {
      const tokenProvider: TokenProvider = {getToken: async () => 'access-token'}
      const {url} = await startServer({tokenProvider, key: 'k'})
      const search = new URLSearchParams({key: 'k', ...params})
      const response = await fetch(`${url}/graphiql?${search.toString()}`)
      expect(response.status).toBe(200)
      return response.text()
    }

    test('keeps markup in the variables inside the inline script', async () => {
      const variables = '{"note": "</script><p id=\\"injected\\">&amp;</p>"}'

      const body = await renderPage({variables})

      expect(body).not.toContain('<p id="injected">')
      const rendered = inlineScriptValue(body, 'variables')
      expect(rendered).not.toMatch(/[<>&]/)
      expect(JSON.parse(rendered)).toBe(variables)
    })

    test('keeps markup in the query inside the inline script', async () => {
      const query = 'query { shop { name } } # </script><p id="injected">'

      const body = await renderPage({query})

      expect(body).not.toContain('<p id="injected">')
      const rendered = inlineScriptValue(body, 'query')
      expect(rendered).not.toMatch(/[<>&]/)
      expect(JSON.parse(rendered)).toBe(query)
    })

    test('preserves multiline queries and percent-encoded JSON variables without double-decoding', async () => {
      const query = 'query Product($id: ID!) {\n  # 100%25%20literal\n  product(id: $id) { title }\n}'
      const variables = '{"id": "gid://shopify/Product/1", "title": "Caf\u00e9 \u2028 line", "coupon": "50%25%20off"}'

      const body = await renderPage({query, variables})

      expect(JSON.parse(inlineScriptValue(body, 'query'))).toBe(query)
      expect(JSON.parse(inlineScriptValue(body, 'variables'))).toBe(variables)
      expect(inlineScriptValue(body, 'variables')).not.toContain('\u2028')
    })
  })

  describe('page rendering and request handling', () => {
    test('renders app metadata with HTML escaping and omits non-http links', async () => {
      const tokenProvider: TokenProvider = {getToken: async () => 'access-token'}
      const httpsServer = await startServer({
        tokenProvider,
        key: 'k',
        appContext: {
          appName: 'App <v2> & "test"',
          appUrl: 'https://example.com/app',
          apiSecret: 'app-secret',
        },
      })

      const httpsResponse = await fetch(`${httpsServer.url}/graphiql?key=k`)
      expect(httpsResponse.status).toBe(200)
      const httpsBody = await httpsResponse.text()

      expect(httpsBody).toContain('App &lt;v2&gt; &amp; &quot;test&quot;')
      expect(httpsBody).toContain('href="https://example.com/app"')
      expect(httpsBody).toContain('/graphiql/graphql.json')
      expect(httpsBody).toContain('/graphiql/status')

      const ftpServer = await startServer({
        tokenProvider,
        key: 'k',
        appContext: {
          appName: 'App Name',
          appUrl: 'ftp://example.com/app',
          apiSecret: 'app-secret',
        },
      })

      const ftpResponse = await fetch(`${ftpServer.url}/graphiql?key=k`)
      expect(ftpResponse.status).toBe(200)
      const ftpBody = await ftpResponse.text()

      expect(ftpBody).toContain('App Name')
      expect(ftpBody).not.toContain('ftp://example.com/app')
    })

    test('renders the unauthorized page with valid preview URLs and a relative status path', async () => {
      const failingProvider: TokenProvider = {getToken: async () => Promise.reject(new Error('No token'))}
      const httpsUrlServer = await startServer({
        tokenProvider: failingProvider,
        key: 'k',
        appContext: {
          appName: 'My App',
          appUrl: 'https://example.com/install',
          apiSecret: 'app-secret',
        },
      })

      const httpsResponse = await fetch(`${httpsUrlServer.url}/graphiql?key=k`)
      expect(httpsResponse.status).toBe(200)
      const httpsBody = await httpsResponse.text()
      expect(httpsBody).toContain('const previewUrl = "https://example.com/install"')
      expect(httpsBody).toContain('const statusEndpointPath = "/graphiql/status?key=k"')

      const ftpUrlServer = await startServer({
        tokenProvider: failingProvider,
        key: 'k',
        appContext: {
          appName: 'My App',
          appUrl: 'ftp://example.com/install',
          apiSecret: 'app-secret',
        },
      })

      const ftpResponse = await fetch(`${ftpUrlServer.url}/graphiql?key=k`)
      expect(ftpResponse.status).toBe(200)
      const ftpBody = await ftpResponse.text()
      expect(ftpBody).toContain('const previewUrl = null')
      expect(ftpBody).not.toContain('ftp://example.com/install')
    })

    test('requires a valid key on /graphiql/status, omits wildcard CORS headers, and returns plain-text 404s', async () => {
      const tokenProvider: TokenProvider = {getToken: vi.fn(async () => 'access-token')}
      const {url} = await startServer({tokenProvider, key: 'k'})

      await Promise.all(
        ['/graphiql/status', '/graphiql/status?key=wrong', '/graphiql?key=wrong'].map(async (path) => {
          const res = await fetch(`${url}${path}`)
          expect(res.status).toBe(404)
          expect(res.headers.get('content-type')).toMatch(/^text\/plain\b/)
          expect(res.headers.get('access-control-allow-origin')).toBeNull()
          await expect(res.text()).resolves.toBe('Invalid path')
        }),
      )
      expect(tokenProvider.getToken).not.toHaveBeenCalled()

      vi.mocked(shopifyFetch).mockResolvedValueOnce(new Response(JSON.stringify({data: {shop: {name: 'Shop'}}})))
      const pageRes = await fetch(`${url}/graphiql?key=k`)
      const statusRes = await fetch(`${url}/graphiql/status?key=k`)
      const pingRes = await fetch(`${url}/graphiql/ping`)
      const proxyRes = await fetch(`${url}/graphiql/graphql.json?key=k&api_version=2024-10`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({query: '{ shop { name } }'}),
      })

      expect(pageRes.status).toBe(200)
      expect(statusRes.status).toBe(200)
      expect(pingRes.status).toBe(200)
      expect(proxyRes.status).toBe(200)
      for (const res of [pageRes, statusRes, pingRes, proxyRes]) {
        expect(res.headers.get('access-control-allow-origin')).toBeNull()
      }
    })

    test.each([301, 302, 307, 308])(
      'returns 502 without following HTTP %s upstream redirects',
      async (redirectStatus) => {
        vi.mocked(shopifyFetch).mockResolvedValueOnce(
          new Response('', {
            status: redirectStatus,
            headers: {Location: 'https://store.myshopify.com/admin/api/2024-10/graphql.json'},
          }),
        )
        const tokenProvider: TokenProvider = {getToken: vi.fn(async () => 'access-token')}
        const {url} = await startServer({tokenProvider, key: 'k'})

        const response = await fetch(`${url}/graphiql/graphql.json?key=k&api_version=2024-10`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({query: '{ shop { name } }'}),
        })

        expect(shopifyFetch).toHaveBeenCalledWith(
          'https://store.myshopify.com/admin/api/2024-10/graphql.json',
          expect.objectContaining({redirect: 'manual'}),
        )
        expect(response.status).toBe(502)
        expect(response.headers.get('content-type')).toContain('application/json')
        const body = (await response.json()) as {errors: {message: string}[]}
        expect(body.errors[0]?.message).toMatch(/redirect/i)
      },
    )

    test('returns 502 when a 401 token refresh is followed by an upstream redirect', async () => {
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(new Response('', {status: 401}))
        .mockResolvedValueOnce(
          new Response('', {
            status: 302,
            headers: {Location: 'https://store.myshopify.com/admin/api/2024-10/graphql.json'},
          }),
        )
      const tokenProvider = {
        getToken: vi.fn(async () => 'access-token'),
        refreshToken: vi.fn(async () => 'refreshed-token'),
      }
      const {url} = await startServer({tokenProvider, key: 'k'})

      const response = await fetch(`${url}/graphiql/graphql.json?key=k&api_version=2024-10`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({query: '{ shop { name } }'}),
      })

      expect(tokenProvider.refreshToken).toHaveBeenCalledTimes(1)
      expect(shopifyFetch).toHaveBeenCalledTimes(2)
      expect(shopifyFetch).toHaveBeenNthCalledWith(
        1,
        'https://store.myshopify.com/admin/api/2024-10/graphql.json',
        expect.objectContaining({redirect: 'manual'}),
      )
      expect(shopifyFetch).toHaveBeenNthCalledWith(
        2,
        'https://store.myshopify.com/admin/api/2024-10/graphql.json',
        expect.objectContaining({redirect: 'manual'}),
      )
      expect(response.status).toBe(502)
      expect(response.headers.get('content-type')).toContain('application/json')
      const body = (await response.json()) as {errors: {message: string}[]}
      expect(body.errors[0]?.message).toMatch(/redirect/i)
    })
  })

  describe('API-version discovery redirect policy', () => {
    const redirectedAdminUrl = 'https://store.myshopify.com/admin/api/2024-10/graphql.json'

    test.each([
      ['/graphiql?key=k', 301],
      ['/graphiql?key=k', 302],
      ['/graphiql?key=k', 307],
      ['/graphiql?key=k', 308],
      ['/graphiql/status?key=k', 301],
      ['/graphiql/status?key=k', 302],
      ['/graphiql/status?key=k', 307],
      ['/graphiql/status?key=k', 308],
    ] as const)('rejects HTTP %s redirects during API-version discovery for %s', async (path, redirectStatus) => {
      const {supportedApiVersions: realSupportedApiVersions} =
        await vi.importActual<typeof import('../api/admin.js')>('../api/admin.js')
      vi.mocked(supportedApiVersions).mockImplementation(realSupportedApiVersions)

      let redirectedRequests = 0
      const mswServer = setupServer(
        http.post('https://store.myshopify.com/admin/api/unstable/graphql.json', () => {
          return new HttpResponse(null, {
            status: redirectStatus,
            headers: {Location: redirectedAdminUrl},
          })
        }),
        http.all(redirectedAdminUrl, () => {
          redirectedRequests += 1
          return HttpResponse.json({data: {publicApiVersions: [{handle: '2024-10', supported: true}]}})
        }),
      )
      mswServer.listen({onUnhandledRequest: 'bypass'})

      try {
        const onRequestError = vi.fn()
        const tokenProvider = {
          getToken: vi.fn(async () => 'access-token'),
          refreshToken: vi.fn(async () => 'refreshed-token'),
        }
        const {url} = await startServer({tokenProvider, key: 'k', onRequestError})

        const response = await fetch(`${url}${path}`)

        expect(redirectedRequests).toBe(0)
        expect(tokenProvider.refreshToken).not.toHaveBeenCalled()
        expect(onRequestError).toHaveBeenCalledWith(expect.stringMatching(/unexpected redirect/i))
        if (path.startsWith('/graphiql/status')) {
          expect(response.status).toBe(200)
          await expect(response.json()).resolves.toEqual({status: 'UNAUTHENTICATED'})
        } else {
          expect(response.status).toBe(502)
          expect(response.headers.get('content-type')).toMatch(/^text\/plain\b/)
          await expect(response.text()).resolves.toMatch(/unexpected redirect/i)
        }
      } finally {
        mswServer.close()
        vi.mocked(supportedApiVersions).mockImplementation(async () => ['2024-10'])
      }
    })

    test.each(['/graphiql?key=k', '/graphiql/status?key=k'] as const)(
      'rejects redirects on retry after a 401 token refresh during API-version discovery for %s',
      async (path) => {
        const {supportedApiVersions: realSupportedApiVersions} =
          await vi.importActual<typeof import('../api/admin.js')>('../api/admin.js')
        vi.mocked(supportedApiVersions).mockImplementation(realSupportedApiVersions)

        let upstreamAttempts = 0
        let redirectedRequests = 0
        const mswServer = setupServer(
          http.post('https://store.myshopify.com/admin/api/unstable/graphql.json', () => {
            upstreamAttempts += 1
            if (upstreamAttempts === 1) {
              return new HttpResponse(null, {status: 401})
            }
            return new HttpResponse(null, {
              status: 302,
              headers: {Location: redirectedAdminUrl},
            })
          }),
          http.all(redirectedAdminUrl, () => {
            redirectedRequests += 1
            return HttpResponse.json({data: {publicApiVersions: [{handle: '2024-10', supported: true}]}})
          }),
        )
        mswServer.listen({onUnhandledRequest: 'bypass'})

        try {
          let token = 'expired-token'
          const tokenProvider = {
            getToken: vi.fn(async () => token),
            refreshToken: vi.fn(async () => {
              token = 'refreshed-token'
              return token
            }),
          }
          const {url} = await startServer({tokenProvider, key: 'k'})

          const response = await fetch(`${url}${path}`)

          expect(upstreamAttempts).toBe(2)
          expect(tokenProvider.refreshToken).toHaveBeenCalledTimes(1)
          expect(redirectedRequests).toBe(0)
          if (path.startsWith('/graphiql/status')) {
            expect(response.status).toBe(200)
            await expect(response.json()).resolves.toEqual({status: 'UNAUTHENTICATED'})
          } else {
            expect(response.status).toBe(502)
            await expect(response.text()).resolves.toMatch(/unexpected redirect/i)
          }
        } finally {
          mswServer.close()
          vi.mocked(supportedApiVersions).mockImplementation(async () => ['2024-10'])
        }
      },
    )

    test('preserves default redirect handling for Admin API calls outside GraphiQL', async () => {
      const {supportedApiVersions: realSupportedApiVersions} =
        await vi.importActual<typeof import('../api/admin.js')>('../api/admin.js')
      vi.mocked(supportedApiVersions).mockImplementation(realSupportedApiVersions)

      let redirectedRequests = 0
      const mswServer = setupServer(
        http.post('https://store.myshopify.com/admin/api/unstable/graphql.json', () => {
          return new HttpResponse(null, {
            status: 307,
            headers: {Location: redirectedAdminUrl},
          })
        }),
        http.post(redirectedAdminUrl, () => {
          redirectedRequests += 1
          return HttpResponse.json({data: {publicApiVersions: [{handle: '2024-10', supported: true}]}})
        }),
      )
      mswServer.listen({onUnhandledRequest: 'bypass'})

      try {
        const tokenProvider: TokenProvider = {getToken: vi.fn(async () => 'access-token')}
        const {url} = await startServer({tokenProvider, key: 'k'})

        const graphiqlResponse = await fetch(`${url}/graphiql?key=k`)
        expect(graphiqlResponse.status).toBe(502)
        expect(redirectedRequests).toBe(0)

        const versions = await realSupportedApiVersions({
          storeFqdn: 'store.myshopify.com',
          token: 'access-token',
        })

        expect(versions).toEqual(['2024-10'])
        expect(redirectedRequests).toBe(1)
      } finally {
        mswServer.close()
        vi.mocked(supportedApiVersions).mockImplementation(async () => ['2024-10'])
      }
    })
  })
})
