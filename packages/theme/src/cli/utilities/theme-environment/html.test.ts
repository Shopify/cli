import {getHtmlHandler} from './html.js'
import {render} from './storefront-renderer.js'
import {DevServerContext} from './types.js'
import {emptyThemeExtFileSystem, emptyThemeFileSystem} from '../theme-fs-empty.js'
import {createEvent} from 'h3'
import {describe, expect, test, vi} from 'vitest'
import {Theme} from '@shopify/cli-kit/node/themes/types'

import {IncomingMessage, ServerResponse} from 'node:http'
import {Socket} from 'node:net'

vi.mock('./storefront-renderer.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./storefront-renderer.js')>()),
  render: vi.fn(),
}))
vi.mock('./hot-reload/error-page.js')
vi.mock('./hot-reload/server.js')
vi.mock('../theme-ext-environment/theme-ext-server.js')

function createH3Event(method = 'GET', path = '/', headers = {}) {
  const req = new IncomingMessage(new Socket())
  const res = new ServerResponse(req)

  req.method = method
  req.url = path
  req.headers = headers

  return createEvent(req, res)
}

describe('getHtmlHandler', async () => {
  const theme = {id: '123'} as unknown as Theme
  const session = {
    storeFqdn: 'test.myshopify.com',
    refresh: vi.fn().mockResolvedValue(undefined),
  }
  const ctx = {
    session,
    options: {},
    localThemeExtensionFileSystem: emptyThemeExtFileSystem(),
    localThemeFileSystem: emptyThemeFileSystem(),
    lastRequestedPath: '',
  } as unknown as DevServerContext

  test('sets lastRequestedPath when Sec-Fetch-Mode is navigate', async () => {
    const handler = getHtmlHandler(theme, ctx)

    expect(ctx.lastRequestedPath).toStrictEqual('')

    const event = createH3Event('GET', '/search?q=foo&options%5Bprefix%5D=last', {'sec-fetch-mode': 'navigate'})

    vi.mocked(render).mockResolvedValueOnce(
      new Response('', {
        status: 200,
        headers: {
          'x-request-id': 'test-request-id',
        },
      }),
    )

    await handler(event)

    expect(ctx.lastRequestedPath).toStrictEqual('/search?q=foo&options%5Bprefix%5D=last')
  })

  test('does not update lastRequestedPath when Sec-Fetch-Mode is not navigate', async () => {
    const handler = getHtmlHandler(theme, ctx)
    ctx.lastRequestedPath = '/previous-page'

    const event = createH3Event('GET', '/search/suggest?q=foo&resources[type]=product', {'sec-fetch-mode': 'cors'})

    vi.mocked(render).mockResolvedValueOnce(
      new Response('', {
        status: 200,
        headers: {'x-request-id': 'test-request-id'},
      }),
    )

    await handler(event)

    expect(ctx.lastRequestedPath).toStrictEqual('/previous-page')
  })

  test('forwards the navigation fetch metadata and the redirect to another site from the exit page', async () => {
    // Given
    const handler = getHtmlHandler(theme, ctx)
    const event = createH3Event('GET', '/url?q=https%3A%2F%2Fexample.com%2F&trigger=click', {
      accept: 'text/html',
      'sec-fetch-mode': 'navigate',
      'sec-fetch-site': 'same-origin',
    })

    vi.mocked(render).mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: {Location: 'https://example.com/', 'x-request-id': 'test-request-id'},
      }),
    )

    // When
    const response = await handler(event)

    // Then
    expect(render).toHaveBeenCalledWith(
      ctx.session,
      expect.objectContaining({
        method: 'GET',
        path: '/url',
        query: [
          ['q', 'https://example.com/'],
          ['trigger', 'click'],
        ],
        headers: expect.objectContaining({'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'same-origin'}),
      }),
    )
    expect(response.status).toBe(302)
    expect(response.headers.get('Location')).toBe('https://example.com/')
  })

  test('turns a redirect to another host into a local path outside the exit page', async () => {
    // Given
    const handler = getHtmlHandler(theme, ctx)
    const event = createH3Event('GET', '/products/new', {accept: 'text/html', 'sec-fetch-mode': 'navigate'})

    vi.mocked(render).mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: {Location: 'https://mystore.fr/products/new', 'x-request-id': 'test-request-id'},
      }),
    )

    // When
    const response = await handler(event)

    // Then
    expect(response.status).toBe(302)
    expect(response.headers.get('Location')).toBe('/products/new')
  })

  test('the development server session recovers when a theme id mismatch occurs', async () => {
    // Given
    const handler = getHtmlHandler(theme, ctx)
    const event = createH3Event('GET', '/?__sfr_test=true&_ab=0&_fd=0&_sc=1')

    vi.mocked(render).mockResolvedValueOnce(
      new Response(
        `<script>
          var Shopify = Shopify || {};
          Shopify.theme = {"name":"Development","id":456,"role":"development"};
        </script>`,

        {
          status: 200,
          headers: {
            'x-request-id': 'test-request-id',
          },
        },
      ),
    )

    // When
    const firstResponse = await handler(event)

    // Then
    expect(firstResponse.status).toBe(302)
    expect(firstResponse.headers.get('Location')).toBe('/?_ab=0&_fd=0&_sc=1')
    expect(ctx.session.refresh).toHaveBeenCalled()
  })

  test('the development server aborts when max theme id mismatch retries is reached', async () => {
    // Given
    const handler = getHtmlHandler(theme, ctx)
    const event = createH3Event('GET', '/')
    const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)

    vi.mocked(render).mockImplementation(async () => {
      return new Response(
        `<script>
          var Shopify = Shopify || {};
          Shopify.theme = {"name":"Development","id":456,"role":"development"};
        </script>`,
        {
          status: 200,
          headers: {
            'x-request-id': 'test-request-id',
          },
        },
      )
    })

    // When
    const tooManyRedirects = Array.from({length: 6}, () => handler(event))
    await Promise.all(tooManyRedirects)

    // Then
    expect(mockExit).toHaveBeenCalledWith(1)
    expect(ctx.session.refresh).toHaveBeenCalledTimes(6)
    mockExit.mockRestore()
  })

  test('strips reserved query parameters before calling render while keeping normal storefront parameters', async () => {
    // Given
    const handler = getHtmlHandler(theme, ctx)
    const params = new URLSearchParams([
      ['q', 'shirt'],
      ['replace_templates[sections/header.liquid]', 'content'],
      ['replace_extension_templates[blocks][blocks/hello.liquid]', 'content'],
      ['_method', 'POST'],
      ['sort_by', 'price'],
    ])
    const event = createH3Event('GET', `/search?${params.toString()}`)

    vi.mocked(render).mockResolvedValueOnce(
      new Response('<html></html>', {
        status: 200,
        headers: {'x-request-id': 'test-request-id'},
      }),
    )

    // When
    await handler(event)

    // Then
    expect(render).toHaveBeenCalledWith(
      ctx.session,
      expect.objectContaining({
        method: 'GET',
        path: '/search',
        query: [
          ['q', 'shirt'],
          ['sort_by', 'price'],
        ],
      }),
    )
  })

  test.each(['/admin', '/fr/admin'])('returns 403 Forbidden without calling render for %s', async (path) => {
    // Given
    const handler = getHtmlHandler(theme, ctx)
    const event = createH3Event('GET', path)

    vi.mocked(render).mockResolvedValueOnce(
      new Response('<html></html>', {
        status: 200,
        headers: {'x-request-id': 'test-request-id'},
      }),
    )

    // When
    const response = await handler(event)

    // Then
    expect(response.status).toBe(403)
    expect(render).not.toHaveBeenCalled()
  })
})
