import {
  renderGraphiQLPage,
  RenderGraphiQLPageOptions,
  renderUnauthorizedPage,
  RenderUnauthorizedPageOptions,
} from './templates.js'
import {describe, expect, test} from 'vitest'

describe('renderGraphiQLPage', () => {
  test('escapes HTML-significant characters and JS line separators in inline scripts', () => {
    const html = renderGraphiQLPage({
      apiVersion: '2024-10',
      apiVersions: ['2024-10'],
      key: 'k',
      storeFqdn: 'store.myshopify.com',
      query: '</script>&\u2028\u2029',
    })

    const match = /^\s*query: (.*),$/m.exec(html)
    expect(match?.[1]).toBe('"\\u003c/script\\u003e\\u0026\\u2028\\u2029"')
    expect(JSON.parse(match![1]!)).toBe('</script>&\u2028\u2029')
  })

  test('renders store and app pills as links only for safe URLs', () => {
    const safeOptions: RenderGraphiQLPageOptions = {
      apiVersion: '2024-10',
      apiVersions: ['2024-10', 'unstable'],
      appName: 'My App',
      appUrl: 'https://example.com/app',
      key: 'k',
      storeFqdn: 'store.myshopify.com',
    }
    const safeHtml = renderGraphiQLPage(safeOptions)
    expect(safeHtml).toContain('href="https://store.myshopify.com/admin"')
    expect(safeHtml).toContain('href="https://example.com/app"')

    const unsafeOptions: RenderGraphiQLPageOptions = {
      apiVersion: '2024-10',
      apiVersions: ['2024-10', 'unstable'],
      appName: 'My App',
      appUrl: 'ftp://example.com/app',
      key: 'k',
      storeFqdn: 'custom.example/path@store',
    }
    const unsafeHtml = renderGraphiQLPage(unsafeOptions)
    expect(unsafeHtml).not.toContain('href="https://custom.example')
    expect(unsafeHtml).not.toContain('ftp://example.com/app')
    expect(unsafeHtml).toContain('custom.example/path@store')
    expect(unsafeHtml).toContain('My App')
  })
})

describe('renderUnauthorizedPage', () => {
  test('builds keyed relative paths and strips non-http(s) preview URLs', () => {
    const options: RenderUnauthorizedPageOptions = {
      hasAppContext: true,
      key: 'my key',
      previewUrl: 'data:text/plain,hello',
      storeFqdn: 'store.myshopify.com',
    }
    const html = renderUnauthorizedPage(options)

    expect(html).toContain('href="/graphiql?key=my%20key"')
    expect(html).toContain('const statusEndpointPath = "/graphiql/status?key=my%20key"')
    expect(html).toContain('const previewUrl = null')
    expect(html).not.toContain('data:text/plain')
  })
})
