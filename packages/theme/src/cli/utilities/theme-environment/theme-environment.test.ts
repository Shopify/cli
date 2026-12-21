import {DevServerContext} from './types.js'
import {setupDevServer} from './theme-environment.js'
import {render} from './storefront-renderer.js'
import {reconcileAndPollThemeEditorChanges} from './remote-theme-watcher.js'
import {hotReloadScriptId} from './hot-reload/server.js'
import {
  standardEventsInspectorScriptId,
  standardEventsRuntimeDevUrl,
  standardEventsRuntimeUrl,
} from './standard-events.js'
import {uploadTheme} from '../theme-uploader.js'
import {fakeThemeFileSystem} from '../theme-fs/theme-fs-mock-factory.js'
import {emptyThemeExtFileSystem} from '../theme-fs-empty.js'

import {DEVELOPMENT_THEME_ROLE} from '@shopify/cli-kit/node/themes/utils'
import {describe, expect, test, vi, beforeEach, afterEach} from 'vitest'
import {buildTheme} from '@shopify/cli-kit/node/themes/factories'
import {createEvent} from 'h3'
import * as output from '@shopify/cli-kit/node/output'
import {fetchChecksums} from '@shopify/cli-kit/node/themes/api'
import {getAvailableTCPPort, checkPortAvailability} from '@shopify/cli-kit/node/tcp'

import {IncomingMessage, ServerResponse} from 'node:http'
import {Socket} from 'node:net'

vi.mock('@shopify/cli-kit/node/themes/api', () => ({fetchChecksums: vi.fn(() => Promise.resolve([]))}))
vi.mock('./remote-theme-watcher.js')
vi.mock('./storefront-renderer.js')
vi.spyOn(output, 'outputDebug')

// Vitest is resetting this mock between tests due to a global config `mockReset: true`.
// For some reason we need to re-mock it here and in beforeEach:
vi.mock('../theme-uploader.js', async () => {
  return {
    uploadTheme: vi.fn(() => {
      return {
        workPromise: Promise.resolve(),
        uploadResults: new Map(),
        hasChanges: false,
        renderThemeSyncProgress: () => Promise.resolve(),
      }
    }),
  }
})
beforeEach(() => {
  vi.mocked(uploadTheme).mockImplementation(() => {
    return {
      workPromise: Promise.resolve(),
      uploadResults: new Map(),
      hasChanges: false,
      renderThemeSyncProgress: () => Promise.resolve(),
    }
  })
})

describe('setupDevServer', () => {
  const decoder = new TextDecoder()

  const createH3Event = (options: {url: string; headers?: Record<string, string>; method?: string}) => {
    const req = new IncomingMessage(new Socket())
    if (options.method) req.method = options.method
    req.url = options.url
    if (options.headers) req.headers = options.headers
    const res = new ServerResponse(req)
    return createEvent(req, res)
  }

  const dispatchEvent = async (
    server: ReturnType<typeof setupDevServer>,
    url: string,
    headers?: Record<string, string>,
    method?: string,
  ): Promise<{res: ServerResponse; status: number; body: string | Buffer}> => {
    const event = createH3Event({url, headers, method})
    const {res} = event.node
    let body = ''
    const resWrite = res.write.bind(res)
    res.write = (chunk) => {
      body ??= ''
      body += decoder.decode(chunk)
      return resWrite(chunk)
    }
    const resEnd = res.end.bind(res)
    res.end = (content) => {
      if (!body) body = content ?? ''
      return resEnd(content)
    }

    await server.dispatchEvent(event)

    if (!body && '_data' in res) {
      // eslint-disable-next-line require-atomic-updates
      body = await new Response(res._data as ReadableStream).text()
    }

    return {res, status: res.statusCode, body}
  }

  const developmentTheme = buildTheme({id: 1, name: 'Theme', role: DEVELOPMENT_THEME_ROLE})!
  const localFiles = new Map([
    ['templates/asset.json', {checksum: '1', key: 'templates/asset.json'}],
    [
      'assets/file1.css',
      {
        checksum: '1',
        key: 'assets/file1.css',
        value: '.some-class { background: url("https://cdn.shopify.com/path/to/assets/file2.css") }',
      },
    ],
    [
      'assets/file2.css',
      {
        checksum: '2',
        key: 'assets/file2.css',
        value: '.another-class {}',
      },
    ],
    [
      'assets/file3.css.liquid',
      {
        checksum: '3',
        key: 'assets/file3.css.liquid',
        value: '.some-class {}',
      },
    ],
    [
      'assets/file-with-nbsp.js',
      {
        checksum: '1',
        key: 'assets/file-with-nbsp.js',
        // Contains a non-breaking space
        value: 'const x = "Hello\u00A0World";',
      },
    ],
    [
      'assets/file-standard-events.js',
      {
        checksum: '1',
        key: 'assets/file-standard-events.js',
        value: `window.__standardEventsRuntime__ = "${standardEventsRuntimeUrl}";`,
      },
    ],
  ])

  const localThemeFileSystem = fakeThemeFileSystem('tmp', localFiles)
  const localThemeExtensionFileSystem = emptyThemeExtFileSystem()
  const defaultServerContext: DevServerContext = {
    session: {
      storefrontToken: 'shptka_test_token_123',
      token: '',
      storeFqdn: 'my-store.myshopify.com',
      sessionCookies: {_shopify_essential: 'test-cookie-value'},
    },
    lastRequestedPath: '',
    localThemeFileSystem,
    localThemeExtensionFileSystem,
    directory: 'tmp',
    type: 'theme',
    options: {
      ignore: ['assets/*.json'],
      only: ['templates/*.liquid'],
      noDelete: true,
      host: '127.0.0.1',
      port: 9292,
      liveReload: 'hot-reload',
      standardEventsDevBundle: false,
      standardEventsInspector: false,
      open: false,
      themeEditorSync: false,
      errorOverlay: 'default',
    },
  }

  const targetQuerystring = '_fd=0&pb=0'
  const referer = `https://${defaultServerContext.session.storeFqdn}`

  afterEach(() => {
    localThemeFileSystem.uploadErrors.clear()
    localThemeFileSystem.unsyncedFileKeys.clear()
  })

  test('closes the listening server and releases its port when the dev session stops', async () => {
    const controller = new AbortController()
    const port = await getAvailableTCPPort()
    const server = setupDevServer(developmentTheme, {
      ...defaultServerContext,
      signal: controller.signal,
      options: {...defaultServerContext.options, host: 'localhost', port},
    })
    try {
      await server.workPromise
      await server.serverStart()
      await expect(checkPortAvailability(port)).resolves.toBe(false)
      controller.abort()
    } finally {
      controller.abort()
      await server.serverStop()
    }
    await expect(checkPortAvailability(port)).resolves.toBe(true)
  })

  test('should upload the development theme to remote', async () => {
    // Given
    const context: DevServerContext = {
      ...defaultServerContext,
    }

    // When
    await setupDevServer(developmentTheme, context).workPromise

    // Then
    expect(uploadTheme).toHaveBeenCalledWith(developmentTheme, context.session, [], context.localThemeFileSystem, {
      nodelete: true,
      deferPartialWork: true,
      backgroundWorkCatch: expect.any(Function),
    })
  })

  test('should initialize theme editor sync if themeEditorSync flag is passed', async () => {
    // Given
    const filters = {
      ignore: ['assets/*.json'],
      only: ['templates/*.liquid'],
    }
    const context: DevServerContext = {
      ...defaultServerContext,
      options: {
        ...defaultServerContext.options,
        themeEditorSync: true,
        ...filters,
      },
    }
    vi.mocked(reconcileAndPollThemeEditorChanges).mockResolvedValue({
      updatedRemoteChecksumsPromise: Promise.resolve([]),
      workPromise: Promise.resolve(),
      pollingPromise: Promise.resolve(),
    })

    // When
    await setupDevServer(developmentTheme, context).workPromise

    // Then
    expect(reconcileAndPollThemeEditorChanges).toHaveBeenCalledWith(
      developmentTheme,
      context.session,
      [],
      context.localThemeFileSystem,
      {noDelete: true, ...filters, reconciliationStrategy: undefined},
      expect.anything(),
    )
    // This is the best way I could think of verifying the rejectBackgroundJob
    // Verify the rejectBackgroundJob callback is a function accepting one argument
    const callArgs = vi.mocked(reconcileAndPollThemeEditorChanges).mock.calls[0]
    const rejectCallback = callArgs?.[5]
    expect(rejectCallback).toBeTypeOf('function')
    // Reject callbacks take 1 argument: the rejection reason
    expect(rejectCallback).toHaveLength(1)
  })

  test('should skip deletion of remote files if noDelete flag is passed', async () => {
    // Given
    const context = {
      ...defaultServerContext,
      options: {...defaultServerContext.options, noDelete: true},
    }

    // When
    await setupDevServer(developmentTheme, context).workPromise

    // Then
    expect(uploadTheme).toHaveBeenCalledWith(developmentTheme, context.session, [], context.localThemeFileSystem, {
      nodelete: true,
      deferPartialWork: true,
      backgroundWorkCatch: expect.any(Function),
    })
  })

  test('should catch errors from fetchChecksums and reject backgroundJobPromise', async () => {
    // Given
    const context: DevServerContext = {
      ...defaultServerContext,
    }
    const expectedError = new Error('Failed to fetch checksums from API')

    vi.mocked(fetchChecksums).mockRejectedValueOnce(expectedError)

    // When
    const {backgroundJobPromise} = setupDevServer(developmentTheme, context)

    // Then
    await expect(backgroundJobPromise).rejects.toThrow('Failed to fetch checksums from API')
  })

  describe('DNS rebinding protection', () => {
    const context = {...defaultServerContext}
    const server = setupDevServer(developmentTheme, context)

    test.each([
      ['localhost:9292', 'localhost variant'],
      ['127.0.0.1:9292', 'IPv4 loopback'],
      ['[::1]:9292', 'IPv6 loopback'],
      ['LOCALHOST:9292', 'case insensitive'],
      ['localhost.:9292', 'trailing dot with port'],
    ])('accepts %s (%s)', async (host) => {
      const response = await dispatchEvent(server, '/wpm@something', {host})
      expect(response.status).not.toBe(400)
      expect(response.status).toBe(204)
    })

    test.each([
      ['attacker.com:9292', 'attacker domain'],
      ['poc.mzero.cloud:9292', 'DNS rebinding domain'],
      ['localhost:1234', 'wrong port'],
    ])('rejects %s (%s)', async (host) => {
      const response = await dispatchEvent(server, '/', {host})
      expect(response.status).toBe(400)
    })

    test('accepts requests when --host flag is uppercase (LOCALHOST)', async () => {
      const uppercaseHostContext = {
        ...defaultServerContext,
        options: {...defaultServerContext.options, host: 'LOCALHOST'},
      }
      const uppercaseServer = setupDevServer(developmentTheme, uppercaseHostContext)
      const response = await dispatchEvent(uppercaseServer, '/wpm@something', {host: 'localhost:9292'})
      expect(response.status).not.toBe(400)
      expect(response.status).toBe(204)
    })
  })

  describe('request handling', async () => {
    const context = {...defaultServerContext}
    const server = setupDevServer(developmentTheme, context)

    const html = String.raw
    const defaultHost = `${context.options.host}:${context.options.port}`

    test('mocks known endpoints', async () => {
      await expect(dispatchEvent(server, '/wpm@something', {host: defaultHost})).resolves.toHaveProperty('status', 204)
      await expect(dispatchEvent(server, '/.well-known/shopify/monorail', {host: defaultHost})).resolves.toHaveProperty(
        'status',
        204,
      )
      expect(vi.mocked(render)).not.toHaveBeenCalled()
    })

    test('CORS allows the theme editor (Online Store Editor) origin so hot reload works in the editor', async () => {
      const {status, res} = await dispatchEvent(server, '/assets/file2.css', {
        host: defaultHost,
        origin: 'https://online-store-web.shopifyapps.com',
        'sec-fetch-site': 'cross-site',
      })
      expect(status).toBe(200)
      expect(res.getHeader('access-control-allow-origin')).toEqual('https://online-store-web.shopifyapps.com')
    })

    test('CORS allows the storefront origin', async () => {
      const origin = `https://${defaultServerContext.session.storeFqdn}`
      const {res} = await dispatchEvent(server, '/assets/file2.css', {host: defaultHost, origin})
      expect(res.getHeader('access-control-allow-origin')).toEqual(origin)
    })

    test.each(['https://untrusted.example', 'null'])(
      'rejects requests with an untrusted Origin header (%s) with 403 and no CORS header',
      async (origin) => {
        const {status, res} = await dispatchEvent(server, '/assets/file2.css', {
          host: defaultHost,
          origin,
        })
        expect(status).toBe(403)
        expect(res.getHeader('access-control-allow-origin')).toBeUndefined()
      },
    )

    test('rejects requests with Sec-Fetch-Site: cross-site and no Origin header with 403 without calling render', async () => {
      vi.mocked(render).mockResolvedValueOnce(new Response('<html></html>', {status: 200}))

      const {status} = await dispatchEvent(server, '/', {
        host: defaultHost,
        'sec-fetch-site': 'cross-site',
      })

      expect(status).toBe(403)
      expect(vi.mocked(render)).not.toHaveBeenCalled()
    })

    test.each(['none', 'same-origin'])(
      'allows direct local navigation with Sec-Fetch-Site: %s and no Origin header',
      async (secFetchSite) => {
        const {status} = await dispatchEvent(server, '/assets/file2.css', {
          host: defaultHost,
          'sec-fetch-site': secFetchSite,
        })

        expect(status).toBe(200)
      },
    )

    test('allows same-origin requests from http://localhost:9292 when server host is 127.0.0.1:9292', async () => {
      const {status, res} = await dispatchEvent(server, '/assets/file2.css', {
        host: 'localhost:9292',
        origin: 'http://localhost:9292',
        'sec-fetch-site': 'same-origin',
      })

      expect(status).toBe(200)
      expect(res.getHeader('access-control-allow-origin')).toBe('http://localhost:9292')
    })

    test('allows same-origin POST /localization from trailing-dot localhost alias http://localhost.:9292', async () => {
      const fetchStub = vi.fn(async () => new Response('OK', {status: 200}))
      vi.stubGlobal('fetch', fetchStub)

      try {
        const {status, res} = await dispatchEvent(
          server,
          '/localization',
          {
            host: 'localhost.:9292',
            origin: 'http://localhost.:9292',
            'sec-fetch-site': 'same-origin',
          },
          'POST',
        )

        expect(status).toBe(200)
        expect(res.getHeader('access-control-allow-origin')).toBe('http://localhost.:9292')
        expect(fetchStub).toHaveBeenCalledOnce()
      } finally {
        vi.unstubAllGlobals()
      }
    })

    test('CORS does not set headers on direct navigation without an Origin header', async () => {
      const {res} = await dispatchEvent(server, '/assets/file2.css', {host: defaultHost})
      expect(res.getHeader('access-control-allow-origin')).toBeUndefined()
    })

    test.each([
      ['POST', '/admin/settings'],
      ['GET', '/admin'],
    ])('returns 403 for %s %s without calling render or fetch', async (method, path) => {
      const fetchStub = vi.fn(async () => new Response('OK', {status: 200}))
      vi.stubGlobal('fetch', fetchStub)
      vi.mocked(render).mockResolvedValueOnce(new Response('<html></html>', {status: 200}))

      try {
        const {status} = await dispatchEvent(server, path, {host: defaultHost}, method)

        expect(status).toBe(403)
        expect(vi.mocked(render)).not.toHaveBeenCalled()
        expect(fetchStub).not.toHaveBeenCalled()
      } finally {
        vi.unstubAllGlobals()
      }
    })

    test('serves proxied local assets', async () => {
      const eventPromise = dispatchEvent(server, '/cdn/somepathhere/assets/file1.css', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()

      expect(vi.mocked(render)).not.toHaveBeenCalled()

      const {res, body} = await eventPromise
      expect(res.getHeader('content-type')).toEqual('text/css')
      // The URL is proxied:
      expect(body.toString()).toMatchInlineSnapshot(
        `".some-class { background: url("/cdn/path/to/assets/file2.css") }"`,
      )
    })

    test('serves local assets from the root in a backward compatible way', async () => {
      // Also serves assets from the root, similar to what the old server did:
      const eventPromise = dispatchEvent(server, '/assets/file2.css', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()

      expect(vi.mocked(render)).not.toHaveBeenCalled()

      const {res, body} = await eventPromise
      expect(res.getHeader('content-type')).toEqual('text/css')
      expect(body.toString()).toMatchInlineSnapshot(`".another-class {}"`)
    })

    test('handles non-breaking spaces in files correctly', async () => {
      const eventPromise = dispatchEvent(server, '/assets/file-with-nbsp.js', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()

      const {res, body} = await eventPromise
      expect(res.getHeader('content-type')).toEqual('application/javascript')

      const bodyString = body.toString()
      const bodyBuffer = Buffer.from(bodyString)
      expect(bodyString).toEqual('const x = "Hello\u00A0World";')

      // Ensure content-length contains the real length:
      expect(bodyString.length).toEqual(24)
      expect(bodyBuffer.length).toEqual(25)
      expect(res.getHeader('content-length')).toEqual(25)
    })

    test('rewrites standard events runtime URLs in served local JS assets when enabled', async () => {
      const standardEventsContext: DevServerContext = {
        ...defaultServerContext,
        options: {
          ...defaultServerContext.options,
          standardEventsDevBundle: true,
        },
      }
      const standardEventsServer = setupDevServer(developmentTheme, standardEventsContext)

      const {res, body} = await dispatchEvent(standardEventsServer, '/assets/file-standard-events.js', {
        host: defaultHost,
      })

      expect(res.getHeader('content-type')).toEqual('application/javascript')
      expect(body.toString()).toContain(standardEventsRuntimeDevUrl)
      expect(body.toString()).not.toContain(standardEventsRuntimeUrl)
    })

    test('serves compiled_assets/styles.css by aggregating liquid stylesheets in a fault tolerant way', async () => {
      const sectionFile = {
        key: 'sections/test-section.liquid',
        checksum: 'section1',
        value: `<div class="section">
          {% schema %}
          {
            "name": "Test Section"
          }
          {% endschema %}

          {% stylesheet %}
          .test-section {
            color: red;
          }
          {% endstylesheet %}
        </div>`,
      }

      const brokenSectionFile = {
        key: 'sections/test-broken-section.liquid',
        checksum: 'section1',
        value: `<div class="section">
          <% broken liquid %>

          {% stylesheet %}
          .test-broken-section {
            color: blue;
          }
          {% endstylesheet %}

          <% broken liquid %>
        </div>`,
      }

      const blockFile = {
        key: 'blocks/test-block.liquid',
        checksum: 'block1',
        value: `<div class="block">
          {% schema %}
          {
            "name": "Test Block"
          }
          {% endschema %}

          {% stylesheet %}
          .test-block {
            background: blue;
          }
          {% endstylesheet %}
        </div>`,
      }

      const snippetFile = {
        key: 'snippets/test-snippet.liquid',
        checksum: 'snippet1',
        value: `<div class="snippet">
          {% stylesheet %}
          .test-snippet {
            border: 1px solid green;
          }
          {% endstylesheet %}
        </div>`,
      }

      // Add the test files to the filesystem
      localThemeFileSystem.files.set(sectionFile.key, sectionFile)
      localThemeFileSystem.files.set(brokenSectionFile.key, brokenSectionFile)
      localThemeFileSystem.files.set(blockFile.key, blockFile)
      localThemeFileSystem.files.set(snippetFile.key, snippetFile)

      // Request the compiled CSS
      const response = await dispatchEvent(server, '/compiled_assets/styles.css', {host: defaultHost})

      // Just verify the content-type is set correctly
      expect(response.res.getHeader('content-type')).toEqual('text/css')

      const css = response.body.toString()
      expect(css).toContain('.test-section')
      expect(css).toContain('color: red')
      expect(css).toContain('.test-block')
      expect(css).toContain('background: blue')
      expect(css).toContain('.test-snippet')
      expect(css).toContain('border: 1px solid green')
    })

    test('serves compiled_assets/block-scripts.js by aggregating liquid javascript from block files', async () => {
      const blockFile1 = {
        key: 'blocks/test-block.liquid',
        checksum: 'block1',
        value: `
          <div class="block">
            {% javascript %}
              console.log('This is block script');
            {% endjavascript %}
          </div>`,
      }
      const blockFile2 = {
        key: 'blocks/another-block.liquid',
        checksum: 'block2',
        value: `
          <div class="another-block">
            {% javascript %}
              console.log('This is another block script');
            {% endjavascript %}
          </div>`,
      }
      const blockFile3 = {
        key: 'blocks/no-js-block.liquid',
        checksum: 'block3',
        value: `
          <div class="no-js-block">
            <p>This block has no JavaScript</p>
          </div>`,
      }

      localThemeFileSystem.files.set(blockFile1.key, blockFile1)
      localThemeFileSystem.files.set(blockFile2.key, blockFile2)
      localThemeFileSystem.files.set(blockFile3.key, blockFile3)

      const eventPromise = dispatchEvent(server, '/cdn/somepath/compiled_assets/block-scripts.js', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()

      const {res, body} = await eventPromise
      const keepIndent = ''

      expect(res.getHeader('content-type')).toEqual('text/javascript')
      expect(body.toString()).toMatchInlineSnapshot(`
        "
              /*** GENERATED LOCALLY ***/

              (function () {
                var __blocks__ = {};

                (function () {
                  var element = document.getElementById("blocks-script");
                  var attribute = element ? element.getAttribute("data-blocks") : "";
                  var blocks = attribute.split(",").filter(Boolean);

                  for (var i = 0; i < blocks.length; i++) {
                    __blocks__[blocks[i]] = true;
                  }
                })();

                (function () {
                  if (!__blocks__["another-block"] && !Shopify.designMode) return;
                  try {
                    /* blocks/another-block.liquid */

                      console.log('This is another block script');
                  } catch (e) {
                    console.error(e);
                  }
                })();

                (function () {
                  if (!__blocks__["test-block"] && !Shopify.designMode) return;
                  try {
                    /* blocks/test-block.liquid */

                      console.log('This is block script');
                  } catch (e) {
                    console.error(e);
                  }
                })();
        })();"
      `)
    })

    test('serves compiled_assets/snippet-scripts.js by aggregating liquid javascript from snippet files', async () => {
      const snippetFile1 = {
        key: 'snippets/test-snippet.liquid',
        checksum: 'snippet1',
        value: `
          <div class="snippet">
            {% javascript %}
              console.log('This is snippet script');
            {% endjavascript %}
          </div>`,
      }
      const snippetFile2 = {
        key: 'snippets/another-snippet.liquid',
        checksum: 'snippet2',
        value: `
          <div class="another-snippet">
            {% javascript %}
              console.log('This is another snippet script');
            {% endjavascript %}
          </div>`,
      }
      const snippetFile3 = {
        key: 'snippets/no-js-snippet.liquid',
        checksum: 'snippet3',
        value: `
          <div class="no-js-snippet">
            <p>This snippet has no JavaScript</p>
          </div>`,
      }

      localThemeFileSystem.files.set(snippetFile1.key, snippetFile1)
      localThemeFileSystem.files.set(snippetFile2.key, snippetFile2)
      localThemeFileSystem.files.set(snippetFile3.key, snippetFile3)

      const eventPromise = dispatchEvent(server, '/cdn/somepath/compiled_assets/snippet-scripts.js', {
        host: defaultHost,
      })
      await expect(eventPromise).resolves.not.toThrow()

      const {res, body} = await eventPromise
      const keepIndent = ''

      expect(res.getHeader('content-type')).toEqual('text/javascript')
      expect(body.toString()).toMatchInlineSnapshot(`
        "
              /*** GENERATED LOCALLY ***/

              (function () {
                var __snippets__ = {};

                (function () {
                  var element = document.getElementById("snippets-script");
                  var attribute = element ? element.getAttribute("data-snippets") : "";
                  var snippets = attribute.split(",").filter(Boolean);

                  for (var i = 0; i < snippets.length; i++) {
                    __snippets__[snippets[i]] = true;
                  }
                })();

                (function () {
                  if (!__snippets__["another-snippet"] && !Shopify.designMode) return;
                  try {
                    /* snippets/another-snippet.liquid */

                      console.log('This is another snippet script');
                  } catch (e) {
                    console.error(e);
                  }
                })();

                (function () {
                  if (!__snippets__["test-snippet"] && !Shopify.designMode) return;
                  try {
                    /* snippets/test-snippet.liquid */

                      console.log('This is snippet script');
                  } catch (e) {
                    console.error(e);
                  }
                })();
        })();"
      `)
    })

    test('serves compiled_assets/scripts.js by aggregating liquid javascript from section files', async () => {
      const sectionFile1 = {
        key: 'sections/test-section.liquid',
        checksum: 'section1',
        value: `
          <div class="section">
            {% javascript %}
              console.log('This is section script');
            {% endjavascript %}
          </div>`,
      }
      const sectionFile2 = {
        key: 'sections/another-section.liquid',
        checksum: 'section2',
        value: `
          <div class="another-section">
            {% javascript %}
              console.log('This is another section script');
            {% endjavascript %}
          </div>`,
      }
      const sectionFile3 = {
        key: 'sections/no-js-section.liquid',
        checksum: 'section3',
        value: `
          <div class="no-js-section">
            <p>This section has no JavaScript</p>
          </div>`,
      }

      localThemeFileSystem.files.set(sectionFile1.key, sectionFile1)
      localThemeFileSystem.files.set(sectionFile2.key, sectionFile2)
      localThemeFileSystem.files.set(sectionFile3.key, sectionFile3)
      const eventPromise = dispatchEvent(server, '/cdn/somepath/compiled_assets/scripts.js', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()

      const {res, body} = await eventPromise
      const keepIndent = ''

      expect(res.getHeader('content-type')).toEqual('text/javascript')
      expect(body.toString()).toMatchInlineSnapshot(`
        "
              /*** GENERATED LOCALLY ***/

              (function () {
                var __sections__ = {};

                (function () {
                  var element = document.getElementById("sections-script");
                  var attribute = element ? element.getAttribute("data-sections") : "";
                  var sections = attribute.split(",").filter(Boolean);

                  for (var i = 0; i < sections.length; i++) {
                    __sections__[sections[i]] = true;
                  }
                })();

                (function () {
                  if (!__sections__["another-section"] && !Shopify.designMode) return;
                  try {
                    /* sections/another-section.liquid */

                      console.log('This is another section script');
                  } catch (e) {
                    console.error(e);
                  }
                })();

                (function () {
                  if (!__sections__["test-section"] && !Shopify.designMode) return;
                  try {
                    /* sections/test-section.liquid */

                      console.log('This is section script');
                  } catch (e) {
                    console.error(e);
                  }
                })();
        })();"
      `)
    })

    test('serves compiled_assets scripts with correct content-length when content contains multi-byte characters', async () => {
      const snippetFile = {
        key: 'snippets/multibyte-snippet.liquid',
        checksum: 'multibyte1',
        value: `
          <div class="snippet">
            {% javascript %}
              // ...not full cart — derive count from response
              console.log("Hey, hey, heeeey!")
            {% endjavascript %}
          </div>`,
      }

      localThemeFileSystem.files.set(snippetFile.key, snippetFile)

      const {res, body} = await dispatchEvent(server, '/cdn/somepath/compiled_assets/snippet-scripts.js', {
        host: defaultHost,
      })

      const bodyString = body.toString()
      const bodyByteLength = Buffer.byteLength(bodyString)

      // The dash (—) is 3 bytes in UTF-8 but only 1 character.
      // content-length must reflect the byte length, not the character count.
      expect(bodyByteLength).toBeGreaterThan(bodyString.length)
      expect(res.getHeader('content-length')).toBe(bodyByteLength)
    })

    test('forwards unknown compiled_assets requests to SFR', async () => {
      const fetchStub = vi.fn(async () => new Response())
      vi.stubGlobal('fetch', fetchStub)

      // Request a compiled asset that doesn't exist
      await dispatchEvent(server, '/compiled_assets/nonexistent.js', {host: defaultHost})

      // Should fall back to proxy
      expect(fetchStub).toHaveBeenCalledOnce()
      expect(fetchStub).toHaveBeenLastCalledWith(
        new URL(
          `https://${defaultServerContext.session.storeFqdn}/compiled_assets/nonexistent.js?${targetQuerystring}`,
        ),
        expect.any(Object),
      )
    })

    test('renders HTML', async () => {
      vi.mocked(render).mockResolvedValueOnce(
        new Response(
          html`<html>
          <head>
            <link href="https://cdn.shopify.com/path/to/assets/file1.css"></link>
          </head>
          <body></body>
        </html>`,
          {
            headers: {
              Link: '<https://cdn.shopify.com/path/to/assets/file1.css>; as="style"; rel="preload"',
              'Content-Type': 'text/html',
            },
          },
        ),
      )

      const eventPromise = dispatchEvent(server, '/', {host: defaultHost, accept: 'text/html'})
      await expect(eventPromise).resolves.not.toThrow()

      const {res, body} = await eventPromise
      expect(res.getHeader('content-type')).toEqual('text/html; charset=utf-8')
      expect(res.getHeader('link')).toMatch('</cdn/path/to/assets/file1.css>')
      expect(body).toMatch('link href="/cdn/path/to/assets/file1.css"')
    })

    test('proxies other requests to SFR', async () => {
      const fetchStub = vi.fn(
        async () =>
          new Response('mocked', {
            headers: {'proxy-authorization': 'true', 'content-type': 'application/javascript'},
          }),
      )

      vi.stubGlobal('fetch', fetchStub)

      // --- Unknown endpoint:
      const eventPromise = dispatchEvent(server, '/path/to/something-else.js', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()
      expect(vi.mocked(render)).not.toHaveBeenCalled()

      expect(fetchStub).toHaveBeenCalledOnce()
      expect(fetchStub).toHaveBeenLastCalledWith(
        new URL(`https://${defaultServerContext.session.storeFqdn}/path/to/something-else.js?${targetQuerystring}`),
        expect.objectContaining({
          method: 'GET',
          redirect: 'manual',
          headers: expect.objectContaining({
            referer,
            'User-Agent': expect.stringContaining('Shopify CLI'),
            Authorization: expect.stringContaining('Bearer'),
          }),
        }),
      )

      const {res, body} = await eventPromise
      expect(body).toEqual('mocked')
      // Clears headers:
      expect(res.getHeader('proxy-authorization')).toBeFalsy()
      expect(res.getHeader('content-type')).toEqual('application/javascript')

      // --- Unknown assets:
      fetchStub.mockClear()
      await expect(
        dispatchEvent(server, '/cdn/somepathhere/assets/file42.css', {host: defaultHost}),
      ).resolves.not.toThrow()
      expect(fetchStub).toHaveBeenCalledOnce()
      expect(fetchStub).toHaveBeenLastCalledWith(
        new URL(
          `https://${defaultServerContext.session.storeFqdn}/cdn/somepathhere/assets/file42.css?${targetQuerystring}`,
        ),
        expect.objectContaining({
          method: 'GET',
          redirect: 'manual',
          headers: expect.objectContaining({
            referer,
            'User-Agent': expect.stringContaining('Shopify CLI'),
            Authorization: expect.stringContaining('Bearer'),
          }),
        }),
      )
    })

    test('proxies .css.liquid assets with injected CDN', async () => {
      const fetchStub = vi.fn(
        async () =>
          new Response(
            `.some-class {
              font-family: "My Font";
              src: url(//${defaultServerContext.session.storeFqdn}/cdn/shop/t/img/assets/font.woff2);
            }`,
            {headers: {'content-type': 'text/css'}},
          ),
      )

      vi.stubGlobal('fetch', fetchStub)

      const eventPromise = dispatchEvent(server, '/cdn/shop/t/img/assets/file3.css', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()
      expect(vi.mocked(render)).not.toHaveBeenCalled()

      const {body} = await eventPromise
      expect(body).toMatch(`src: url(/cdn/shop/t/img/assets/font.woff2)`)
    })

    test('proxies .js.liquid assets replacing the error query string', async () => {
      const fetchStub = vi.fn(async () => new Response())
      vi.stubGlobal('fetch', fetchStub)
      vi.useFakeTimers()
      const now = Date.now()

      const pathname = '/cdn/shop/t/img/assets/file4.js'
      const eventPromise = dispatchEvent(server, `${pathname}?1234`, {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()
      expect(vi.mocked(render)).not.toHaveBeenCalled()

      expect(fetchStub).toHaveBeenCalledWith(
        new URL(`https://${defaultServerContext.session.storeFqdn}${pathname}?v=${now}&${targetQuerystring}`),
        expect.any(Object),
      )
    })

    test('falls back to proxying if a rendering request fails with 4xx status', async () => {
      const fetchStub = vi.fn()
      vi.stubGlobal('fetch', fetchStub)
      fetchStub.mockResolvedValueOnce(new Response(null, {status: 302}))
      vi.mocked(render).mockResolvedValueOnce(new Response(null, {status: 401}))

      const eventPromise = dispatchEvent(server, '/non-renderable-path', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()
      expect(vi.mocked(render)).toHaveBeenCalled()

      expect(fetchStub).toHaveBeenCalledOnce()
      expect(fetchStub).toHaveBeenLastCalledWith(
        new URL(`https://${defaultServerContext.session.storeFqdn}/non-renderable-path?${targetQuerystring}`),
        expect.objectContaining({
          method: 'GET',
          redirect: 'manual',
          headers: expect.objectContaining({
            referer,
            'User-Agent': expect.stringContaining('Shopify CLI'),
            Authorization: expect.stringContaining('Bearer'),
          }),
        }),
      )

      await expect(eventPromise).resolves.toHaveProperty('status', 302)
    })

    test('patches HTML proxy fallback responses with standard events when enabled', async () => {
      const standardEventsContext: DevServerContext = {
        ...defaultServerContext,
        options: {
          ...defaultServerContext.options,
          standardEventsDevBundle: true,
          standardEventsInspector: true,
        },
      }
      const standardEventsServer = setupDevServer(developmentTheme, standardEventsContext)

      const fetchStub = vi.fn()
      vi.stubGlobal('fetch', fetchStub)
      fetchStub.mockResolvedValueOnce(
        new Response(`<html><head><script src="${standardEventsRuntimeUrl}"></script></head><body></body></html>`, {
          status: 200,
          headers: {'content-type': 'text/html; charset=utf-8'},
        }),
      )
      vi.mocked(render).mockResolvedValueOnce(new Response(null, {status: 401}))

      const {body, status} = await dispatchEvent(standardEventsServer, '/non-renderable-path', {host: defaultHost})

      expect(status).toBe(200)
      expect(body).toMatch(standardEventsInspectorScriptId)
      expect(body).toMatch(standardEventsRuntimeDevUrl)
      expect(body).not.toMatch(standardEventsRuntimeUrl)
    })

    test('forwards rendering error after proxy failure', async () => {
      const fetchStub = vi.fn()
      vi.stubGlobal('fetch', fetchStub)
      fetchStub.mockResolvedValueOnce(new Response(null, {status: 404}))
      vi.mocked(render).mockResolvedValueOnce(new Response(null, {status: 401}))

      const eventPromise = dispatchEvent(server, '/non-renderable-path', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()
      expect(vi.mocked(render)).toHaveBeenCalled()

      expect(fetchStub).toHaveBeenCalledOnce()
      expect(fetchStub).toHaveBeenLastCalledWith(
        new URL(`https://${defaultServerContext.session.storeFqdn}/non-renderable-path?${targetQuerystring}`),
        expect.objectContaining({
          method: 'GET',
          redirect: 'manual',
          headers: expect.objectContaining({
            referer,
            'User-Agent': expect.stringContaining('Shopify CLI'),
            Authorization: expect.stringContaining('Bearer'),
          }),
        }),
      )

      await expect(eventPromise).resolves.toHaveProperty('status', 401)
    })

    test('skips proxy for known rendering requests like Section Rendering API', async () => {
      const fetchStub = vi.fn()
      vi.stubGlobal('fetch', fetchStub)
      fetchStub.mockResolvedValueOnce(new Response(null, {status: 200}))
      vi.mocked(render).mockResolvedValue(new Response(null, {status: 404}))

      await expect(
        dispatchEvent(server, '/non-renderable-path?sections=xyz', {host: defaultHost}),
      ).resolves.toHaveProperty('status', 404)
      await expect(
        dispatchEvent(server, '/non-renderable-path?section_id=xyz', {host: defaultHost}),
      ).resolves.toHaveProperty('status', 404)
      await expect(
        dispatchEvent(server, '/non-renderable-path?app_block_id=xyz', {host: defaultHost}),
      ).resolves.toHaveProperty('status', 404)

      expect(vi.mocked(render)).toHaveBeenCalledTimes(3)
      expect(fetchStub).not.toHaveBeenCalled()

      await expect(
        dispatchEvent(server, '/non-renderable-path?unknown=xyz', {host: defaultHost}),
      ).resolves.toHaveProperty('status', 200)
      expect(fetchStub).toHaveBeenCalledOnce()
    })

    test('only handles compiled assets for theme context, not theme-extension context', async () => {
      // Given
      const fetchStub = vi.fn(async () => new Response('mocked compiled asset', {status: 200}))
      const themeExtensionContext = {
        ...defaultServerContext,
        type: 'theme-extension' as const,
      }
      const themeExtServer = setupDevServer(developmentTheme, themeExtensionContext)

      vi.stubGlobal('fetch', fetchStub)

      // When
      const event = createH3Event({url: '/compiled_assets/styles.css', headers: {host: defaultHost}})
      await themeExtServer.dispatchEvent(event)

      // Then
      expect(fetchStub).toHaveBeenCalledOnce()
      expect(fetchStub).toHaveBeenCalledWith(
        new URL(`https://${defaultServerContext.session.storeFqdn}/compiled_assets/styles.css?${targetQuerystring}`),
        expect.objectContaining({
          method: 'GET',
          redirect: 'manual',
          headers: expect.objectContaining({
            referer,
            'User-Agent': expect.stringContaining('Shopify CLI'),
          }),
        }),
      )

      // Reset for comparison with theme context
      fetchStub.mockClear()

      // When requesting the same compiled asset with theme context
      const themeEvent = createH3Event({url: '/compiled_assets/styles.css', headers: {host: defaultHost}})
      await server.dispatchEvent(themeEvent)

      // Then it should handle it locally, not proxy
      expect(fetchStub).not.toHaveBeenCalled()
    })

    test('renders error page on network errors with hot reload script injected', async () => {
      const fetchStub = vi.fn()
      vi.stubGlobal('fetch', fetchStub)
      vi.mocked(render).mockRejectedValueOnce(new Error('Network error'))

      const eventPromise = dispatchEvent(server, '/', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()
      expect(vi.mocked(render)).toHaveBeenCalled()

      const {res, body} = await eventPromise
      expect(res.getHeader('content-type')).toEqual('text/html; charset=utf-8')
      expect(body).toMatch(/<title>Failed to render storefront with status 502/i)
      expect(body).toMatch(hotReloadScriptId)
    })

    test('renders error page with the standard events inspector when enabled', async () => {
      const standardEventsContext: DevServerContext = {
        ...defaultServerContext,
        options: {
          ...defaultServerContext.options,
          standardEventsInspector: true,
        },
      }
      const standardEventsServer = setupDevServer(developmentTheme, standardEventsContext)

      vi.mocked(render).mockRejectedValueOnce(new Error('Network error'))

      const {res, body} = await dispatchEvent(standardEventsServer, '/', {host: defaultHost})

      expect(res.getHeader('content-type')).toEqual('text/html; charset=utf-8')
      expect(body).toMatch(standardEventsInspectorScriptId)
      expect(body).toMatch(hotReloadScriptId)
    })

    test('renders error page on upload errors with hot reload script injected', async () => {
      const fetchStub = vi.fn()
      vi.stubGlobal('fetch', fetchStub)
      localThemeFileSystem.uploadErrors.set('templates/asset.json', ['Error 1', 'Error 2'])

      const eventPromise = dispatchEvent(server, '/', {host: defaultHost})
      await expect(eventPromise).resolves.not.toThrow()
      expect(vi.mocked(render)).not.toHaveBeenCalled()

      const {res, body} = await eventPromise
      expect(res.getHeader('content-type')).toEqual('text/html; charset=utf-8')
      expect(body).toMatch(/<title>Failed to Upload Theme Files/i)
      expect(body).toMatch(/Error 1/)
      expect(body).toMatch(/Error 2/)
      expect(body).toMatch(hotReloadScriptId)
    })
  })
})
