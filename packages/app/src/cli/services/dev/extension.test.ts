import * as store from './extension/payload/store.js'
import * as server from './extension/server.js'
import * as websocket from './extension/websocket.js'
import {
  devUIExtensions,
  ExtensionDevOptions,
  generateExtensionServerKey,
  getDevConsoleUrl,
  getExtensionServerUrl,
  getWebSocketUrl,
  redactExtensionServerKey,
} from './extension.js'
import {ExtensionsEndpointPayload} from './extension/payload/models.js'
import {WebsocketConnection} from './extension/websocket/models.js'
import {AppEvent, AppEventWatcher, EventType} from './app-events/app-event-watcher.js'
import {testAppLinked, testUIExtension} from '../../models/app/app.test-data.js'
import {describe, test, vi, expect} from 'vitest'
import {isServiceAccountTokenSet} from '@shopify/cli-kit/node/session'
import {mockAndCaptureOutput} from '@shopify/cli-kit/node/testing/output'
import {Server} from 'http'

vi.mock('@shopify/cli-kit/node/session')

describe('devUIExtensions()', () => {
  const serverCloseSpy = vi.fn()
  const websocketCloseSpy = vi.fn()
  const bundlerCloseSpy = vi.fn()
  const app = testAppLinked()

  const options = {
    mock: 'options',
    url: 'https://mock.url',
    extensionServerKey: 'server-key',
    signal: {addEventListener: vi.fn()},
    stdout: process.stdout,
    stderr: process.stderr,
    checkoutCartUrl: 'mock/path/from/extensions',
    appWatcher: new AppEventWatcher(app, 'url', 'path'),
    extensions: [{type: 'ui_extension', devUUID: 'FOO', isPreviewable: true}],
  } as unknown as ExtensionDevOptions

  function spyOnEverything() {
    vi.spyOn(store, 'getExtensionsPayloadStoreRawPayload').mockResolvedValue({
      mock: 'payload',
    } as unknown as ExtensionsEndpointPayload)

    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    vi.spyOn(store, 'ExtensionsPayloadStore').mockImplementation(function () {
      return {
        mock: 'payload-store',
      } as unknown as store.ExtensionsPayloadStore
    } as any)
    vi.spyOn(server, 'setupHTTPServer').mockReturnValue({
      mock: 'http-server',
      close: serverCloseSpy,
    } as unknown as Server)
    vi.spyOn(websocket, 'setupWebsocketConnection').mockReturnValue({
      close: websocketCloseSpy,
    } as unknown as WebsocketConnection)
  }

  test('initializes the payload store', async () => {
    // GIVEN
    spyOnEverything()

    // WHEN
    await devUIExtensions(options)

    // THEN
    expect(store.ExtensionsPayloadStore).toHaveBeenCalledWith(
      {mock: 'payload'},
      {...options, websocketURL: 'wss://mock.url/extensions/server-key'},
      expect.any(Map),
    )
  })

  test('initializes the HTTP server', async () => {
    // GIVEN
    spyOnEverything()

    // WHEN
    await devUIExtensions(options)

    // THEN
    expect(server.setupHTTPServer).toHaveBeenCalledWith({
      devOptions: {...options, websocketURL: 'wss://mock.url/extensions/server-key'},
      payloadStore: expect.objectContaining({mock: 'payload-store'}),
      getExtensions: expect.any(Function),
    })
  })

  test('initializes the HTTP server with a getExtensions function that returns the extensions from the provided options', async () => {
    // GIVEN
    spyOnEverything()

    // WHEN
    await devUIExtensions(options)

    const {getExtensions} = vi.mocked(server.setupHTTPServer).mock.calls[0]![0]
    expect(getExtensions()).toStrictEqual(options.extensions)
  })

  test('initializes the websocket connection', async () => {
    // GIVEN
    spyOnEverything()

    // WHEN
    await devUIExtensions(options)

    // THEN
    expect(websocket.setupWebsocketConnection).toHaveBeenCalledWith({
      ...options,
      httpServer: expect.objectContaining({mock: 'http-server'}),
      payloadStore: expect.objectContaining({mock: 'payload-store'}),
      websocketURL: 'wss://mock.url/extensions/server-key',
    })
  })

  test('closes the http server, websocket and bundler when the process aborts', async () => {
    // GIVEN
    spyOnEverything()

    // WHEN
    await devUIExtensions(options)

    // THEN
    expect(options.signal.addEventListener).toHaveBeenCalledWith('abort', expect.any(Function))

    const firstCallToAbort = vi.mocked(options.signal.addEventListener).mock.calls[0]!
    const [_event, abortEventCallback] = firstCallToAbort as [string, () => void]

    abortEventCallback()

    expect(websocketCloseSpy).toHaveBeenCalledOnce()
    expect(serverCloseSpy).toHaveBeenCalledOnce()
  })

  test('updates the extensions returned by the getExtensions with new previewable extensions when the app is reloaded', async () => {
    // GIVEN
    spyOnEverything()

    // WHEN
    await devUIExtensions(options)

    const {getExtensions} = vi.mocked(server.setupHTTPServer).mock.calls[0]![0]
    expect(getExtensions()).toStrictEqual(options.extensions)

    const newUIExtension = {type: 'ui_extension', devUUID: 'BAR', isPreviewable: true}
    const newApp = {
      ...app,
      allExtensions: [newUIExtension, {type: 'function_extension', devUUID: 'FUNCTION', isPreviewable: false}],
    }
    options.appWatcher.emit('all', {app: newApp, appWasReloaded: true, extensionEvents: []})

    // THEN
    expect(getExtensions()).toStrictEqual([newUIExtension])
  })

  test('warns instead of stopping dev when a service account adds a checkout extension without a cart URL', async () => {
    // GIVEN
    spyOnEverything()
    vi.mocked(isServiceAccountTokenSet).mockReturnValue(true)
    const addExtension = vi.fn()
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    vi.spyOn(store, 'ExtensionsPayloadStore').mockImplementation(function () {
      return {addExtension} as unknown as store.ExtensionsPayloadStore
    } as any)
    const appWatcher = new AppEventWatcher(app, 'url', 'path')
    const onEvent = vi.spyOn(appWatcher, 'onEvent')
    const output = mockAndCaptureOutput()
    output.clear()
    const checkoutExtension = await testUIExtension({
      type: 'ui_extension',
      handle: 'checkout-extension',
      configuration: {
        name: 'checkout-extension',
        type: 'ui_extension',
        handle: 'checkout-extension',
        metafields: [],
        extension_points: [{target: 'purchase.checkout.block.render', module: './src/index.js'}],
      },
    })
    await devUIExtensions({...options, appWatcher, checkoutCartUrl: undefined, extensions: []})
    const eventHandler = onEvent.mock.calls[0]![0]

    // WHEN
    const appEvent: AppEvent = {
      app,
      extensionEvents: [{type: EventType.Created, extension: checkoutExtension}],
      path: '',
      startTime: [0, 0],
    }
    await eventHandler(appEvent)

    // THEN
    expect(addExtension).toHaveBeenCalledWith(checkoutExtension, 'path')
    expect(output.warn()).toContain("checkout-extension can't be previewed without a cart")
    expect(output.warn()).toContain('--checkout-cart-url')
  })
})

describe('generateExtensionServerKey()', () => {
  test('returns 32 random hex characters', () => {
    const key = generateExtensionServerKey()

    expect(key).toMatch(/^[0-9a-f]{32}$/)
    expect(generateExtensionServerKey()).not.toBe(key)
  })
})

describe('extension server URLs', () => {
  test('put every URL under the server key', () => {
    expect(getExtensionServerUrl('https://my-tunnel.example.com', 'server-key')).toBe(
      'https://my-tunnel.example.com/extensions/server-key',
    )
    expect(getWebSocketUrl('https://my-tunnel.example.com', 'server-key')).toBe(
      'wss://my-tunnel.example.com/extensions/server-key',
    )
    expect(getDevConsoleUrl('https://my-tunnel.example.com', 'server-key')).toBe(
      'https://my-tunnel.example.com/extensions/dev-console/server-key',
    )
  })
})

describe('redactExtensionServerKey()', () => {
  test('replaces each copy of the key', () => {
    const message = 'GET /extensions/server-key/123 then wss://mock.url/extensions/server-key'

    expect(redactExtensionServerKey(message, 'server-key')).toBe(
      'GET /extensions/*****/123 then wss://mock.url/extensions/*****',
    )
  })

  test('keeps the message when the key is empty', () => {
    expect(redactExtensionServerKey('GET /extensions', '')).toBe('GET /extensions')
  })
})
