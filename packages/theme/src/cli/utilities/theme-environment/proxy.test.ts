import {
  canProxyRequest,
  getProxyStorefrontHeaders,
  injectCdnProxy,
  patchRenderingResponse,
  proxyStorefrontRequest,
} from './proxy.js'
import {
  standardEventsInspectorScriptId,
  standardEventsInspectorUrl,
  standardEventsRuntimeDevUrl,
  standardEventsRuntimeUrl,
} from './standard-events.js'
import {describe, test, expect, vi, beforeEach, afterEach} from 'vitest'
import {createEvent} from 'h3'
import {IncomingMessage, ServerResponse} from 'node:http'

import {Socket} from 'node:net'

import type {DevServerContext} from './types.js'

function createH3Event(method = 'GET', path = '/', headers: Record<string, string> = {}, body?: string | Buffer) {
  const req = new IncomingMessage(new Socket())
  const res = new ServerResponse(req)

  req.method = method
  req.url = path
  req.headers = {...headers}

  if (body !== undefined) {
    const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body)
    req.headers['content-length'] = String(buffer.byteLength)
    req.push(buffer)
    req.push(null)
  }

  return createEvent(req, res)
}

describe('dev proxy', () => {
  const html = String.raw

  const ctx = {
    session: {storeFqdn: 'my-store.myshopify.com', sessionCookies: {}},
    options: {host: 'localhost', port: 1337, standardEventsDevBundle: false, standardEventsInspector: false},
    localThemeFileSystem: {files: new Map([['assets/file1', 'content']])},
    localThemeExtensionFileSystem: {files: new Map([['assets/file-ext', 'content']])},
  } as unknown as DevServerContext

  describe('injectCdnProxy', () => {
    test('proxies Vanity CDN to through local server', () => {
      const content = html`<html>
        <head>
          <script src="https://my-store.myshopify.com/cdn/path/to/assets/file1"></script>
          <link href="https://my-store.myshopify.com/cdn/path/to/assets/file2"></link>
        </head>
        <body></body>
      </html>`

      expect(injectCdnProxy(content, ctx)).toMatchInlineSnapshot(`
        "<html>
                <head>
                  <script src="/cdn/path/to/assets/file1"></script>
                  <link href="/cdn/path/to/assets/file2"></link>
                </head>
                <body></body>
              </html>"
      `)
    })

    test('proxies requests to main global CDN for known local assets through local server', () => {
      const content = html`<html>
          <head>
            <script src="https://cdn.shopify.com/path/to/assets/file1"></script>
            <link href="https://cdn.shopify.com/path/to/assets/file1?v=123"></link>
            <link href="https://cdn.shopify.com/path/to/assets/file2"></link>
          </head>
          <body></body>
        </html>`

      expect(injectCdnProxy(content, ctx)).toMatchInlineSnapshot(`
        "<html>
                  <head>
                    <script src="/cdn/path/to/assets/file1"></script>
                    <link href="/cdn/path/to/assets/file1?v=123"></link>
                    <link href="https://cdn.shopify.com/path/to/assets/file2"></link>
                  </head>
                  <body></body>
                </html>"
      `)
    })

    test('proxies requests to main global CDN for known local theme extension assets through local server', () => {
      const content = html`<html>
          <head>
            <script src="https://cdn.shopify.com/extensions/1aaaa11a-2b22-333c-4444-ee55555e55ee/0.0.0/assets/file-ext"></script>
            <link href="https://cdn.shopify.com/extensions/1aaaa11a-2b22-333c-0000-ee55555e55ee/0.1.0/assets/file-ext?v=123"></link>
            <link href="https://cdn.shopify.com/extensions/1aaaa11a-2b22-333c-0000-ee55555e55ee/0.1.0/file2"></link>
          </head>
          <body></body>
        </html>`

      expect(injectCdnProxy(content, ctx)).toMatchInlineSnapshot(`
        "<html>
                  <head>
                    <script src="/ext/cdn/extensions/1aaaa11a-2b22-333c-4444-ee55555e55ee/0.0.0/assets/file-ext"></script>
                    <link href="/ext/cdn/extensions/1aaaa11a-2b22-333c-0000-ee55555e55ee/0.1.0/assets/file-ext?v=123"></link>
                    <link href="https://cdn.shopify.com/extensions/1aaaa11a-2b22-333c-0000-ee55555e55ee/0.1.0/file2"></link>
                  </head>
                  <body></body>
                </html>"
      `)
    })

    test('proxies urls in JS files', () => {
      const content = `
        console.log('https://cdn.shopify.com/path/to/assets/file1');
        // Comment: https://cdn.shopify.com/path/to/assets/file1 something
        const url = "https://cdn.shopify.com/path/to/assets/file1#zzz";
        fetch(\`https://cdn.shopify.com/path/to/assets/file1?q=123\`);
      `

      expect(injectCdnProxy(content, ctx)).toMatchInlineSnapshot(
        `
        "
                console.log('/cdn/path/to/assets/file1');
                // Comment: /cdn/path/to/assets/file1 something
                const url = "/cdn/path/to/assets/file1#zzz";
                fetch(\`/cdn/path/to/assets/file1?q=123\`);
              "
        `,
      )
    })

    test('rewrites standard events runtime URLs in JS files when enabled', () => {
      const standardEventsCtx = {
        ...ctx,
        options: {...ctx.options, standardEventsDevBundle: true},
      } as unknown as DevServerContext
      const content = `
        const runtimeUrl = "${standardEventsRuntimeUrl}";
        import("${standardEventsRuntimeUrl}");
      `

      expect(injectCdnProxy(content, standardEventsCtx)).toContain(standardEventsRuntimeDevUrl)
      expect(injectCdnProxy(content, standardEventsCtx)).not.toContain(standardEventsRuntimeUrl)
    })

    test('proxies urls in Link header', () => {
      const linkHeader =
        `<https://cdn.shopify.com>; rel="preconnect", <https://cdn.shopify.com>; rel="preconnect"; crossorigin,` +
        `<https://my-store.myshopify.com/cdn/shop/t/10/assets/component-localization-form.css?v=120620094879297847921723560016>; as="style"; rel="preload"`

      expect(injectCdnProxy(linkHeader, ctx)).toMatchInlineSnapshot(
        `"<https://cdn.shopify.com>; rel="preconnect", <https://cdn.shopify.com>; rel="preconnect"; crossorigin,</cdn/shop/t/10/assets/component-localization-form.css?v=120620094879297847921723560016>; as="style"; rel="preload""`,
      )
    })

    test('proxies beacon endpoint URLs to local server', () => {
      const content = html`<html>
        <head></head>
        <body>
          <div data-shs-beacon-endpoint="https://my-store.myshopify.com/api/collect"></div>
        </body>
      </html>`

      expect(injectCdnProxy(content, ctx)).toMatchInlineSnapshot(`
        "<html>
                <head></head>
                <body>
                  <div data-shs-beacon-endpoint="/api/collect"></div>
                </body>
              </html>"
      `)
    })

    test('proxies beacon endpoint URLs with single quotes', () => {
      const content = `<div data-shs-beacon-endpoint='https://my-store.myshopify.com/api/collect'></div>`

      expect(injectCdnProxy(content, ctx)).toMatchInlineSnapshot(
        `"<div data-shs-beacon-endpoint='/api/collect'></div>"`,
      )
    })

    test('proxies multiple beacon endpoint URLs in the same content', () => {
      const content = html`<html>
        <body>
          <div data-shs-beacon-endpoint="https://my-store.myshopify.com/api/collect"></div>
          <span data-shs-beacon-endpoint="https://my-store.myshopify.com/api/collect"></span>
        </body>
      </html>`

      expect(injectCdnProxy(content, ctx)).toMatchInlineSnapshot(`
        "<html>
                <body>
                  <div data-shs-beacon-endpoint="/api/collect"></div>
                  <span data-shs-beacon-endpoint="/api/collect"></span>
                </body>
              </html>"
      `)
    })
  })

  describe('patchRenderingResponse', () => {
    test('replaces CDN links in body and headers', async () => {
      const event = createH3Event()

      const renderingResponse = new Response(
        html`<html>
          <head>
            <script src="https://my-store.myshopify.com/cdn/path/to/assets/file1"></script>
            <script src="https://cdn.shopify.com/path/to/assets/file1"></script>
          </head>
          <body>
            <div data-base-url="https://my-store.myshopify.com"></div>
          </body>
        </html>`,
        {
          headers: {
            Link:
              `<https://cdn.shopify.com>; rel="preconnect", <https://cdn.shopify.com>; rel="preconnect"; crossorigin,` +
              `<https://my-store.myshopify.com/cdn/shop/t/10/assets/component-localization-form.css?v=120620094879297847921723560016>; as="style"; rel="preload"`,

            'Set-Cookie':
              'keep_alive=b810fe75-4242-4554-a19c-0a5ecb70e92f; path=/; expires=Fri,' +
              ' 16 Aug 2024 12:16:24 GMT; HttpOnly; SameSite=Lax,' +
              ' secure_customer_sig=; path=/; expires=Sat,' +
              ' 16 Aug 2025 11:46:24 GMT; secure; HttpOnly; SameSite=Lax,' +
              ' localization=ES; path=/; expires=Sat,' +
              ' 16 Aug 2025 11:46:24 GMT; SameSite=Lax,' +
              ' cart_currency=EUR; path=/; expires=Fri,' +
              ' 30 Aug 2024 11:46:24 GMT; SameSite=Lax,' +
              ' _tracking_consent=%7B..%22; domain=my-store.myshopify.com; path=/; expires=Sat,' +
              ' 16 Aug 2025 11:46:24 GMT; SameSite=Lax,' +
              ' _cmp_a=%7B..%22purposes%22%; domain=my-store.myshopify.com; path=/; expires=Sat,' +
              ' 17 Aug 2024 11:46:24 GMT; SameSite=Lax,' +
              ' _shopify_essential=:AZFbAlZ..yAAH:; path=/; Max-Age=31536000; secure; HttpOnly; SameSite=Lax,' +
              ' _shopify_sa_t=; Expires=Thu,' +
              ' 01 Jan 1970 00:00:00 GMT; Max-Age=0; Domain=my-store.myshopify.com; Path=/; SameSite=Lax,' +
              ' _shopify_sa_p=; Expires=Thu,' +
              ' 01 Jan 1970 00:00:00 GMT; Max-Age=0; Domain=my-store.myshopify.com; Path=/; SameSite=Lax,' +
              ' _shopify_y=; Expires=Thu,' +
              ' 01 Jan 1970 00:00:00 GMT; Max-Age=0; Domain=my-store.myshopify.com; Path=/; SameSite=Lax,' +
              ' _shopify_s=; Expires=Thu,' +
              ' 01 Jan 1970 00:00:00 GMT; Max-Age=0; Domain=my-store.myshopify.com; Path=/; SameSite=Lax',
          },
        },
      )

      const patchedResponse = await patchRenderingResponse(ctx, renderingResponse)

      await expect(patchedResponse.text()).resolves.toMatchInlineSnapshot(`
        "<html>
                  <head>
                    <script src="/cdn/path/to/assets/file1"></script>
                    <script src="/cdn/path/to/assets/file1"></script>
                  </head>
                  <body>
                    <div data-base-url="http://localhost:1337"></div>
                  </body>
                </html>"
      `)

      expect(patchedResponse.headers.get('link')).toMatchInlineSnapshot(
        `"<https://cdn.shopify.com>; rel="preconnect", <https://cdn.shopify.com>; rel="preconnect"; crossorigin,</cdn/shop/t/10/assets/component-localization-form.css?v=120620094879297847921723560016>; as="style"; rel="preload""`,
      )

      expect(patchedResponse.headers.getSetCookie()).toMatchInlineSnapshot(
        `
        [
          "keep_alive=b810fe75-4242-4554-a19c-0a5ecb70e92f; path=/; expires=Fri, 16 Aug 2024 12:16:24 GMT; HttpOnly; SameSite=Lax, secure_customer_sig=; path=/; expires=Sat, 16 Aug 2025 11:46:24 GMT; secure; HttpOnly; SameSite=Lax, localization=ES; path=/; expires=Sat, 16 Aug 2025 11:46:24 GMT; SameSite=Lax, cart_currency=EUR; path=/; expires=Fri, 30 Aug 2024 11:46:24 GMT; SameSite=Lax, _tracking_consent=%7B..%22; path=/; expires=Sat, 16 Aug 2025 11:46:24 GMT; SameSite=Lax, _cmp_a=%7B..%22purposes%22%; path=/; expires=Sat, 17 Aug 2024 11:46:24 GMT; SameSite=Lax, _shopify_essential=:AZFbAlZ..yAAH:; path=/; Max-Age=31536000; secure; HttpOnly; SameSite=Lax, _shopify_sa_t=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/; SameSite=Lax, _shopify_sa_p=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/; SameSite=Lax, _shopify_y=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/; SameSite=Lax, _shopify_s=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/; SameSite=Lax",
        ]
      `,
      )

      // Stores _shopify_essential for the following requests
      expect(ctx.session.sessionCookies).toHaveProperty('_shopify_essential', ':AZFbAlZ..yAAH:')
    })

    test('injects the standard events inspector at the beginning of the head when enabled', async () => {
      const standardEventsCtx = {
        ...ctx,
        options: {...ctx.options, standardEventsInspector: true},
      } as unknown as DevServerContext

      const renderingResponse = new Response('<html><head><meta charset="utf-8"></head><body></body></html>')

      const patchedResponse = await patchRenderingResponse(standardEventsCtx, renderingResponse)

      await expect(patchedResponse.text()).resolves.toBe(
        `<html><head><script id="${standardEventsInspectorScriptId}" src="${standardEventsInspectorUrl}" defer></script><meta charset="utf-8"></head><body></body></html>`,
      )
    })

    test('does not rewrite standard events runtime URLs when only the inspector is enabled', async () => {
      const standardEventsCtx = {
        ...ctx,
        options: {...ctx.options, standardEventsInspector: true},
      } as unknown as DevServerContext

      const renderingResponse = new Response(
        `<html><head><script src="${standardEventsRuntimeUrl}"></script></head><body></body></html>`,
      )

      const patchedResponse = await patchRenderingResponse(standardEventsCtx, renderingResponse)

      await expect(patchedResponse.text()).resolves.toBe(
        `<html><head><script id="${standardEventsInspectorScriptId}" src="${standardEventsInspectorUrl}" defer></script><script src="${standardEventsRuntimeUrl}"></script></head><body></body></html>`,
      )
    })

    test('captures _shopify_essential from Set-Cookie into session on 3xx responses', async () => {
      const localCtx = {
        ...ctx,
        session: {storeFqdn: 'my-store.myshopify.com', sessionCookies: {}},
      } as unknown as DevServerContext

      const redirectResponse = new Response('should-not-be-read', {
        status: 302,
        headers: {
          Location: 'https://my-store.myshopify.com/foo?bar=1',
          'Set-Cookie':
            '_shopify_essential=ABC123; Domain=my-store.myshopify.com; Path=/; Max-Age=31536000; secure; HttpOnly; SameSite=Lax',
        },
      })

      const patchedResponse = await patchRenderingResponse(localCtx, redirectResponse)

      expect(patchedResponse.status).toBe(302)
      expect(localCtx.session.sessionCookies).toHaveProperty('_shopify_essential', 'ABC123')
    })

    test('rewrites Location header from store domain to local path on 3xx responses', async () => {
      const localCtx = {
        ...ctx,
        session: {storeFqdn: 'my-store.myshopify.com', sessionCookies: {}},
      } as unknown as DevServerContext

      const redirectResponse = new Response('should-not-be-read', {
        status: 302,
        headers: {
          Location: 'https://my-store.myshopify.com/foo?bar=1',
        },
      })

      const patchedResponse = await patchRenderingResponse(localCtx, redirectResponse)

      expect(patchedResponse.status).toBe(302)
      expect(patchedResponse.headers.get('Location')).toBe('/foo?bar=1')
    })

    const exitPage = {keepExternalRedirects: true}

    test.each([
      ['a relative path', '/foo?_fd=0&pb=0&bar=1', '/foo?bar=1', undefined],
      ['the store domain over http', 'http://my-store.myshopify.com/foo?pb=0', '/foo', undefined],
      ['an uppercase store domain', 'https://MY-STORE.myshopify.com/foo', '/foo', undefined],
      ['a protocol-relative store domain', '//my-store.myshopify.com/foo?_fd=0&bar=1', '/foo?bar=1', undefined],
      ['a market domain', 'https://mystore.fr/products/new', '/products/new', undefined],
      ['another site', 'https://example.com/path?_fd=0&pb=0&q=1', '/path?q=1', undefined],
      ['a protocol-relative host', '//other.example.com/foo', '/foo', undefined],
      ['a relative path on the exit page', '/foo?_fd=0&pb=0&bar=1', '/foo?bar=1', exitPage],
      ['the store domain over http on the exit page', 'http://my-store.myshopify.com/foo?pb=0', '/foo', exitPage],
      ['an uppercase store domain on the exit page', 'https://MY-STORE.myshopify.com/foo', '/foo', exitPage],
      [
        'a protocol-relative store domain on the exit page',
        '//my-store.myshopify.com/foo?_fd=0&bar=1',
        '/foo?bar=1',
        exitPage,
      ],
    ])('rewrites a Location header with %s to a local path', async (_, location, expected, options) => {
      const redirectResponse = new Response(null, {status: 302, headers: {Location: location}})

      const patchedResponse = await patchRenderingResponse(ctx, redirectResponse, undefined, options)

      expect(patchedResponse.status).toBe(302)
      expect(patchedResponse.headers.get('Location')).toBe(expected)
    })

    test.each([
      ['a store checkout', 'https://my-store.myshopify.com/checkouts/cn/abc123', undefined],
      ['a store checkout on the exit page', 'https://my-store.myshopify.com/checkouts/cn/abc123', exitPage],
      ['another site on the exit page', 'https://example.com/path?_fd=0&pb=0&q=1', exitPage],
      ['another site on a subdomain on the exit page', 'https://checkout.jplhomer.org/', exitPage],
      [
        'a host that starts with the store domain on the exit page',
        'https://my-store.myshopify.com.example.com/foo',
        exitPage,
      ],
    ])('keeps a Location header to %s unchanged', async (_, location, options) => {
      const redirectResponse = new Response(null, {status: 302, headers: {Location: location}})

      const patchedResponse = await patchRenderingResponse(ctx, redirectResponse, undefined, options)

      expect(patchedResponse.status).toBe(302)
      expect(patchedResponse.headers.get('Location')).toBe(location)
    })

    test.each([
      ['//example.com/foo', 'https://example.com/foo'],
      ['//checkout.jplhomer.org/path?_fd=0&pb=0&q=1', 'https://checkout.jplhomer.org/path?_fd=0&pb=0&q=1'],
    ])(
      'makes a protocol-relative Location header to another site HTTPS on the exit page (%s)',
      async (location, expected) => {
        const redirectResponse = new Response(null, {status: 302, headers: {Location: location}})

        const patchedResponse = await patchRenderingResponse(ctx, redirectResponse, undefined, exitPage)

        expect(patchedResponse.status).toBe(302)
        expect(patchedResponse.headers.get('Location')).toBe(expected)
      },
    )

    test('returns 3xx responses without reading or patching the body', async () => {
      const localCtx = {
        ...ctx,
        session: {storeFqdn: 'my-store.myshopify.com', sessionCookies: {}},
      } as unknown as DevServerContext

      const body = '<a href="https://my-store.myshopify.com/cdn/path/to/assets/file1">link</a>'
      const redirectResponse = new Response(body, {
        status: 301,
        headers: {
          Location: 'https://my-store.myshopify.com/foo',
        },
      })

      const patchedResponse = await patchRenderingResponse(localCtx, redirectResponse)

      expect(patchedResponse.status).toBe(301)
      // CDN injection would rewrite the href; body should be passed through unchanged.
      await expect(patchedResponse.text()).resolves.toBe(body)
    })

    test('handles 304 Not Modified responses without crashing', async () => {
      // Create 304 response with no body as per HTTP spec
      const notModifiedResponse = new Response(null, {
        status: 304,
        statusText: 'Not Modified',
        headers: {
          etag: '"abc123"',
          'cache-control': 'max-age=3600',
          'x-request-id': 'test-123',
        },
      })

      const result = await patchRenderingResponse(ctx, notModifiedResponse)

      expect(result.status).toBe(304)
      expect(result.statusText).toBe('Not Modified')
      expect(result.headers.get('etag')).toBe('"abc123"')
      expect(result.body).toBeNull()
    })
  })

  describe('getProxyStorefrontHeaders', () => {
    test('filters out hop-by-hop headers and adds required headers', () => {
      const event = createH3Event()
      event.context.clientAddress = '42'
      // Removed:
      event.node.req.headers.connection = '...'
      event.node.req.headers['proxy-authenticate'] = '...'
      event.node.req.headers.host = 'abnb'
      // Kept:
      event.node.req.headers.accept = 'text/html'
      event.node.req.headers.cookie = 'oreo'
      event.node.req.headers['user-agent'] = 'vitest'
      event.node.req.headers['x-custom'] = 'true'

      expect(getProxyStorefrontHeaders(event)).toMatchInlineSnapshot(`
        {
          "X-Forwarded-For": "42",
          "accept": "text/html",
          "cookie": "oreo",
          "user-agent": "vitest",
          "x-custom": "true",
        }
      `)
    })

    test('removes x-http-method-override header', () => {
      const event = createH3Event('POST', '/cart/add.js', {
        accept: 'application/json',
        'x-http-method-override': 'GET',
      })

      const headers = getProxyStorefrontHeaders(event)
      expect(headers['x-http-method-override']).toBeUndefined()
      expect(headers.accept).toBe('application/json')
    })
  })

  describe('canProxyRequest', () => {
    test('should proxy non-GET requests', () => {
      const event = createH3Event('POST', '/some-path.html')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should proxy Cart requests as they are not supported by the SFR client', () => {
      const event = createH3Event('GET', '/cart/some-path')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should proxy cart.json and other cart-related JSON endpoints', () => {
      const cartJsonEvent = createH3Event('GET', '/cart.json')
      expect(canProxyRequest(cartJsonEvent)).toBeTruthy()

      const collectionsJsonEvent = createH3Event('GET', '/collections.json')
      expect(canProxyRequest(collectionsJsonEvent)).toBeTruthy()

      const productsJsonEvent = createH3Event('GET', '/products/handle.json')
      expect(canProxyRequest(productsJsonEvent)).toBeTruthy()
    })

    test.each(['/fr/cart/change?id=1&quantity=0', '/en-us/cart/add?id=1'])(
      'should proxy Cart requests under a locale or market subfolder (%s)',
      (path) => {
        const event = createH3Event('GET', path)
        expect(canProxyRequest(event)).toBeTruthy()
      },
    )

    test('should not proxy the Cart page under a locale or market subfolder', () => {
      const event = createH3Event('GET', '/en-us/cart', {accept: 'text/html'})
      expect(canProxyRequest(event)).toBeFalsy()
    })

    test('should proxy Checkout requests as they are not supported by the SFR client', () => {
      const event = createH3Event('GET', '/checkouts/xyz')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should proxy CDN requests', () => {
      const event = createH3Event('GET', '/cdn/some-path')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should proxy CDN requests for extensions', () => {
      const event = createH3Event('GET', '/ext/cdn/some-path')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should proxy requests with file extensions', () => {
      const event = createH3Event('GET', '/some-path.js')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should proxy requests with a non-default accept header', () => {
      const event = createH3Event('GET', '/some-path', {accept: 'application/json'})
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should not proxy requests with a default accept header and no extension, allowing them to be rendered by the SFR client', () => {
      const event = createH3Event('GET', '/some-path', {accept: '*/*'})
      expect(canProxyRequest(event)).toBeFalsy()
    })

    test('should not proxy HTML requests (based on the extension), allowing them to be rendered by the SFR client', () => {
      const event = createH3Event('GET', '/some-path.html')
      expect(canProxyRequest(event)).toBeFalsy()
    })

    test('should not proxy HTML requests (based on the "accept" header), allowing them to be rendered by the SFR client', () => {
      const event = createH3Event('GET', '/some-path', {accept: 'text/html'})
      expect(canProxyRequest(event)).toBeFalsy()
    })

    /*
     * "Sign in with Shop" users face an error if the rendering happens via the
     * SFR API (as it results in a broken 200, instead of a 302)
     */
    test('should proxy the /account requests as it may result on a 302 that must be followed', () => {
      const event = createH3Event('GET', '/account')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should not proxy the /account/login requests', () => {
      const event = createH3Event('GET', '/account/login')
      expect(canProxyRequest(event)).toBeFalsy()
    })

    test('should proxy /account/login/multipass and /account/login/multipass/ requests', () => {
      const event = createH3Event('GET', '/account/login/multipass')
      const event2 = createH3Event('GET', '/account/login/multipass/')
      expect(canProxyRequest(event)).toBeTruthy()
      expect(canProxyRequest(event2)).toBeTruthy()
    })

    test('should proxy /account/login/multipass/<token> requests', () => {
      const event = createH3Event('GET', '/account/login/multipass/<token>')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should proxy /account/logout requests', () => {
      const event = createH3Event('GET', '/account/logout')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test('should proxy /account requests under a locale or market subfolder', () => {
      const event = createH3Event('GET', '/fr/account')
      expect(canProxyRequest(event)).toBeTruthy()
    })

    test.each([
      ['GET', '/admin'],
      ['POST', '/admin/settings'],
      ['POST', '/fr/admin/settings'],
    ])('should not proxy %s %s', (method, path) => {
      const event = createH3Event(method, path)
      expect(canProxyRequest(event)).toBe(false)
    })
  })
  describe('proxyStorefrontRequest', () => {
    test('should reject hostname mismatch and throw error for non-CDN paths (SSRF protection)', async () => {
      const event = createH3Event('GET', '//evil.com/some-path')
      await expect(proxyStorefrontRequest(event, ctx)).rejects.toThrow(
        'Request failed: Hostname mismatch. Expected host: my-store.myshopify.com. Resulting URL hostname: evil.com',
      )
    })
    test('should reject hostname mismatch and throw error for CDN paths (SSRF protection)', async () => {
      const event = createH3Event('GET', '/ext/cdn//evil.com/some-path')
      await expect(proxyStorefrontRequest(event, ctx)).rejects.toThrow(
        'Request failed: Hostname mismatch. Expected host: cdn.shopify.com. Resulting URL hostname: evil.com',
      )
    })

    test('passes crawler signature headers to proxied SFR requests', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response('OK'))
      vi.stubGlobal('fetch', fetchMock)
      const event = createH3Event('GET', '/cart.js')
      const localCtx = {
        ...ctx,
        type: 'theme',
        session: {
          storeFqdn: 'my-store.myshopify.com',
          sessionCookies: {},
          storefrontToken: 'sfr-devtools-token',
          crawlerSignatureHeaders: {
            Signature: 'signature-value',
            'Signature-Input': 'signature-input-value',
            'Signature-Agent': 'signature-agent-value',
          },
        },
      } as unknown as DevServerContext

      try {
        await proxyStorefrontRequest(event, localCtx)

        const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
        expect(init.headers).toEqual(
          expect.objectContaining({
            Signature: 'signature-value',
            'Signature-Input': 'signature-input-value',
            'Signature-Agent': 'signature-agent-value',
          }),
        )
      } finally {
        vi.unstubAllGlobals()
      }
    })
  })

  describe('proxyStorefrontRequest — Bearer token auth scoping', () => {
    let fetchMock: ReturnType<typeof vi.fn>
    const tokenCtx = {
      ...ctx,
      type: 'theme',
      session: {
        storeFqdn: 'my-store.myshopify.com',
        sessionCookies: {},
        storefrontToken: 'sfr-devtools-token',
      },
    } as unknown as DevServerContext

    beforeEach(() => {
      fetchMock = vi.fn().mockResolvedValue(new Response('OK'))
      vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    test('sends Bearer token for CDN asset requests', async () => {
      const event = createH3Event('GET', '/cdn/shop/files/style.css')
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBe('Bearer sfr-devtools-token')
    })

    test('does NOT send Bearer token for /cart/add.js', async () => {
      const event = createH3Event('POST', '/cart/add.js')
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
    })

    test('does NOT send Bearer token for /cart.js', async () => {
      const event = createH3Event('GET', '/cart.js')
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
    })

    test('does NOT send Bearer token for /cart.json', async () => {
      const event = createH3Event('GET', '/cart.json')
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
    })

    test('does NOT send Bearer token for /cart/', async () => {
      const event = createH3Event('GET', '/cart/')
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
    })

    test('does NOT send Bearer token for checkout endpoints', async () => {
      const event = createH3Event('GET', '/checkouts/xyz')
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
    })

    test('does NOT send Bearer token for account endpoints', async () => {
      const event = createH3Event('GET', '/account/logout')
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
    })

    test('does NOT send Bearer token for theme-extension type', async () => {
      const extCtx = {
        ...tokenCtx,
        type: 'theme-extension',
      } as unknown as DevServerContext
      const event = createH3Event('GET', '/assets/style.css')
      await proxyStorefrontRequest(event, extCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
    })

    test('strips query string before auth check for /cart.js?sections=header', async () => {
      const event = createH3Event('GET', '/cart.js?sections=header')
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
    })

    test('sends Bearer token for non-CDN paths that are not cart/checkout/account', async () => {
      const event = createH3Event('GET', '/products/some-product')
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBe('Bearer sfr-devtools-token')
    })

    test.each(['/localization', '/localization.json', '/fr/localization', '/en-us/localization'])(
      'does NOT send Bearer token for the localization form (%s)',
      async (path) => {
        const event = createH3Event('POST', path)
        await proxyStorefrontRequest(event, tokenCtx)
        const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
        const headers = init.headers as Record<string, string>
        expect(headers.Authorization).toBeUndefined()
      },
    )

    test.each([
      ['POST', '/en-us/cart/add.js'],
      ['POST', '/zh-hans-cn/cart/add.js'],
      ['GET', '/fr/cart.js'],
      ['POST', '/en-us/cart'],
      ['GET', '/fr/account/logout'],
    ])('does NOT send Bearer token for %s %s under a locale or market subfolder', async (method, path) => {
      const event = createH3Event(method, path)
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
    })

    test.each(['/fr/products/some-product', '/pages/localization'])('sends Bearer token for %s', async (path) => {
      const event = createH3Event('GET', path)
      await proxyStorefrontRequest(event, tokenCtx)
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBe('Bearer sfr-devtools-token')
    })
  })

  describe('proxyStorefrontRequest — dev session cookie', () => {
    const responseSettingEssential = () =>
      new Response('OK', {
        headers: [
          ['set-cookie', '_shopify_essential=:ROTATED:; path=/; secure; HttpOnly; SameSite=Lax'],
          ['set-cookie', 'cart_currency=USD; path=/; SameSite=Lax'],
        ],
      })

    const createSessionCtx = () =>
      ({
        ...ctx,
        type: 'theme',
        session: {
          storeFqdn: 'my-store.myshopify.com',
          sessionCookies: {_shopify_essential: ':DEV-THEME-BOUND:'},
          storefrontToken: 'sfr-devtools-token',
        },
      }) as unknown as DevServerContext

    beforeEach(() => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(async () => responseSettingEssential()),
      )
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    test.each([
      ['GET', '/cart.js'],
      ['POST', '/cart/add.js'],
      ['POST', '/cart/change.js?sections=cart-drawer'],
      ['GET', '/cart'],
      ['GET', '/checkouts/xyz'],
      ['GET', '/account/logout'],
      ['POST', '/api/2025-01/graphql.json'],
    ])('keeps the dev session cookie when %s %s rotates _shopify_essential', async (method, path) => {
      const sessionCtx = createSessionCtx()
      const response = await proxyStorefrontRequest(createH3Event(method, path), sessionCtx)

      expect(sessionCtx.session.sessionCookies).toHaveProperty('_shopify_essential', ':DEV-THEME-BOUND:')
      // The browser still receives the cookie for its own jar:
      expect(response.headers.getSetCookie().join(',')).toContain('_shopify_essential=:ROTATED:')
    })

    test('stores _shopify_essential from requests sent with the dev session', async () => {
      const sessionCtx = createSessionCtx()
      await proxyStorefrontRequest(createH3Event('GET', '/products/some-product.js'), sessionCtx)

      expect(sessionCtx.session.sessionCookies).toHaveProperty('_shopify_essential', ':ROTATED:')
    })
  })

  describe('proxyStorefrontRequest — Storefront API passthrough', () => {
    const passthroughCtx = {
      ...ctx,
      type: 'theme',
      session: {
        storeFqdn: 'my-store.myshopify.com',
        sessionCookies: {_shopify_essential: 'essential-value'},
        storefrontToken: 'sfr-devtools-token',
      },
    } as unknown as DevServerContext

    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(() => {
      fetchMock = vi.fn().mockResolvedValue(new Response('{"data":{}}'))
      vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    test('forwards /api/YYYY-MM/graphql.json without injecting theme auth, cookies, referer, or dev params', async () => {
      const event = createH3Event('POST', '/api/2026-01/graphql.json', {
        'x-shopify-storefront-access-token': 'public-access-token',
        authorization: 'Bearer client-supplied-token',
      })

      await proxyStorefrontRequest(event, passthroughCtx)

      expect(fetchMock).toHaveBeenCalledOnce()
      const [requestUrl, init] = fetchMock.mock.calls[0] as [URL, RequestInit]

      expect(requestUrl.toString()).toBe('https://my-store.myshopify.com/api/2026-01/graphql.json')
      expect(requestUrl.searchParams.has('_fd')).toBe(false)
      expect(requestUrl.searchParams.has('pb')).toBe(false)

      const headers = init.headers as Record<string, string>
      expect(headers['x-shopify-storefront-access-token']).toBe('public-access-token')
      expect(headers.authorization).toBe('Bearer client-supplied-token')
      expect(headers.Authorization).toBeUndefined()
      expect(headers.Cookie).toBeUndefined()
      expect(headers.referer).toBeUndefined()
    })

    test('forwards /api/unstable/graphql.json through the passthrough path', async () => {
      const event = createH3Event('POST', '/api/unstable/graphql.json')

      await proxyStorefrontRequest(event, passthroughCtx)

      expect(fetchMock).toHaveBeenCalledOnce()
      const [requestUrl, init] = fetchMock.mock.calls[0] as [URL, RequestInit]

      expect(requestUrl.toString()).toBe('https://my-store.myshopify.com/api/unstable/graphql.json')
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
      expect(headers.Cookie).toBeUndefined()
    })

    test('does not passthrough non-matching paths (e.g. /api/2026-01/graphql.js) — falls back to SFR auth injection', async () => {
      const event = createH3Event('POST', '/api/2026-01/graphql.js')

      await proxyStorefrontRequest(event, passthroughCtx)

      expect(fetchMock).toHaveBeenCalledOnce()
      const [requestUrl, init] = fetchMock.mock.calls[0] as [URL, RequestInit]

      expect(requestUrl.searchParams.get('_fd')).toBe('0')
      expect(requestUrl.searchParams.get('pb')).toBe('0')
      const headers = init.headers as Record<string, string>
      expect(headers.Authorization).toBe('Bearer sfr-devtools-token')
    })
  })

  describe('proxyStorefrontRequest — path and form parameter handling', () => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(() => {
      fetchMock = vi.fn().mockResolvedValue(new Response('OK'))
      vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    test.each([
      ['GET', '/admin'],
      ['GET', '/fr/admin'],
    ])('returns 403 for disallowed /admin paths without calling fetch (%s %s)', async (method, path) => {
      const event = createH3Event(method, path)
      const response = await proxyStorefrontRequest(event, ctx)

      expect(response.status).toBe(403)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    test('omits reserved rendering query parameters while preserving storefront query parameters', async () => {
      const params = new URLSearchParams([
        ['q', 'shirt'],
        ['replace_templates[sections/header.liquid]', 'content'],
        ['replace_extension_templates[blocks][blocks/hello.liquid]', 'content'],
        ['_method', 'POST'],
        ['sort_by', 'price'],
      ])
      const event = createH3Event('GET', `/products/1.json?${params.toString()}`)

      await proxyStorefrontRequest(event, ctx)

      expect(fetchMock).toHaveBeenCalledOnce()
      const [requestUrl] = fetchMock.mock.calls[0] as [URL, RequestInit]
      expect(requestUrl.searchParams.get('q')).toBe('shirt')
      expect(requestUrl.searchParams.get('sort_by')).toBe('price')
      expect(requestUrl.searchParams.has('replace_templates[sections/header.liquid]')).toBe(false)
      expect(requestUrl.searchParams.has('replace_extension_templates[blocks][blocks/hello.liquid]')).toBe(false)
      expect(requestUrl.searchParams.has('_method')).toBe(false)
    })

    test('omits reserved rendering parameters from urlencoded POST bodies and removes stale content-length', async () => {
      const formBody = new URLSearchParams([
        ['id', '12345'],
        ['quantity', '1'],
        ['replace_templates[sections/header.liquid]', 'content'],
        ['replace_extension_templates[blocks][blocks/hello.liquid]', 'content'],
        ['_method', 'GET'],
      ]).toString()
      const event = createH3Event(
        'POST',
        '/cart/add.js',
        {'content-type': 'application/x-www-form-urlencoded'},
        formBody,
      )

      await proxyStorefrontRequest(event, ctx)

      expect(fetchMock).toHaveBeenCalledOnce()
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers['content-length']).toBeUndefined()
      expect(headers['Content-Length']).toBeUndefined()

      const forwardedParams = new URLSearchParams(await new Response(init.body).text())
      expect(forwardedParams.get('id')).toBe('12345')
      expect(forwardedParams.get('quantity')).toBe('1')
      expect(forwardedParams.has('replace_templates[sections/header.liquid]')).toBe(false)
      expect(forwardedParams.has('replace_extension_templates[blocks][blocks/hello.liquid]')).toBe(false)
      expect(forwardedParams.has('_method')).toBe(false)
    })

    test('preserves _method=put in multipart/form-data POST /localization', async () => {
      const boundary = '----TestBoundary1234'
      const multipartBody = [
        `--${boundary}`,
        'Content-Disposition: form-data; name="_method"',
        '',
        'put',
        `--${boundary}`,
        'Content-Disposition: form-data; name="country_code"',
        '',
        'CA',
        `--${boundary}--`,
        '',
      ].join('\r\n')
      const event = createH3Event(
        'POST',
        '/localization',
        {'content-type': `multipart/form-data; boundary=${boundary}`},
        multipartBody,
      )

      const response = await proxyStorefrontRequest(event, ctx)

      expect(response.status).toBe(200)
      expect(fetchMock).toHaveBeenCalledOnce()
      const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
      const forwardedBody = await new Response(init.body).text()
      expect(forwardedBody).toContain('name="_method"')
      expect(forwardedBody).toContain('put')
      expect(forwardedBody).toContain('CA')
    })

    test.each(['put', 'delete'])(
      'preserves _method=%s in urlencoded POST /account/addresses/123',
      async (methodOverride) => {
        const formBody = new URLSearchParams([
          ['_method', methodOverride],
          ['address[city]', 'Ottawa'],
        ]).toString()
        const event = createH3Event(
          'POST',
          '/account/addresses/123',
          {'content-type': 'application/x-www-form-urlencoded'},
          formBody,
        )

        const response = await proxyStorefrontRequest(event, ctx)

        expect(response.status).toBe(200)
        expect(fetchMock).toHaveBeenCalledOnce()
        const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
        const forwardedParams = new URLSearchParams(await new Response(init.body).text())
        expect(forwardedParams.get('_method')).toBe(methodOverride)
        expect(forwardedParams.get('address[city]')).toBe('Ottawa')
      },
    )

    test.each([
      ['replace_templates[sections/header.liquid]', 'content'],
      ['_method', 'GET'],
    ])(
      'rejects multipart/form-data POST body carrying a reserved parameter with 400 without calling fetch (%s)',
      async (fieldName, value) => {
        const boundary = '----TestBoundary1234'
        const multipartBody = [
          `--${boundary}`,
          `Content-Disposition: form-data; name="${fieldName}"`,
          '',
          value,
          `--${boundary}--`,
          '',
        ].join('\r\n')
        const event = createH3Event(
          'POST',
          '/cart/add.js',
          {'content-type': `multipart/form-data; boundary=${boundary}`},
          multipartBody,
        )

        const response = await proxyStorefrontRequest(event, ctx)

        expect(response.status).toBe(400)
        expect(fetchMock).not.toHaveBeenCalled()
      },
    )

    test('rejects multipart/form-data POST /localization carrying _method=GET with 400 without calling fetch', async () => {
      const boundary = '----TestBoundary1234'
      const multipartBody = [
        `--${boundary}`,
        'Content-Disposition: form-data; name="_method"',
        '',
        'GET',
        `--${boundary}--`,
        '',
      ].join('\r\n')
      const event = createH3Event(
        'POST',
        '/localization',
        {'content-type': `multipart/form-data; boundary=${boundary}`},
        multipartBody,
      )

      const response = await proxyStorefrontRequest(event, ctx)

      expect(response.status).toBe(400)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    test('rejects compressed form POST body with 400 without calling fetch', async () => {
      const event = createH3Event(
        'POST',
        '/cart/add.js',
        {'content-type': 'application/x-www-form-urlencoded', 'content-encoding': 'gzip'},
        'id=1',
      )

      const response = await proxyStorefrontRequest(event, ctx)

      expect(response.status).toBe(400)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    test.each(['application/x-www-form-urlencoded,x', ','])(
      'omits reserved rendering parameters for form POST with content-type %s',
      async (contentType) => {
        const formBody = new URLSearchParams([
          ['id', '12345'],
          ['replace_templates[sections/header.liquid]', 'content'],
          ['_method', 'GET'],
        ]).toString()
        const event = createH3Event('POST', '/cart/add.js', {'content-type': contentType}, formBody)

        await proxyStorefrontRequest(event, ctx)

        expect(fetchMock).toHaveBeenCalledOnce()
        const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
        const forwardedParams = new URLSearchParams(await new Response(init.body).text())
        expect(forwardedParams.get('id')).toBe('12345')
        expect(forwardedParams.has('replace_templates[sections/header.liquid]')).toBe(false)
        expect(forwardedParams.has('_method')).toBe(false)
      },
    )

    test.each([
      ['semicolons in field values', 'note=Leave at door;ring bell'],
      ['non-UTF-8 percent-encoded bytes', 'name=caf%E9'],
    ])(
      'forwards urlencoded POST body unchanged when no reserved parameter is present (%s)',
      async (_label, rawBody) => {
        const event = createH3Event(
          'POST',
          '/cart/update.js',
          {'content-type': 'application/x-www-form-urlencoded', 'content-length': String(Buffer.byteLength(rawBody))},
          rawBody,
        )

        await proxyStorefrontRequest(event, ctx)

        expect(fetchMock).toHaveBeenCalledOnce()
        const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
        const forwardedBody = await new Response(init.body).text()
        expect(forwardedBody).toBe(rawBody)
      },
    )
  })
})
