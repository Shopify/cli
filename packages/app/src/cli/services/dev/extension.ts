/* eslint-disable no-await-in-loop */
import {setupWebsocketConnection} from './extension/websocket.js'
import {setupHTTPServer} from './extension/server.js'
import {
  ExtensionsPayloadStore,
  ExtensionsPayloadStoreOptions,
  getExtensionsPayloadStoreRawPayload,
} from './extension/payload/store.js'
import {AppEvent, AppEventWatcher, EventType} from './app-events/app-event-watcher.js'
import {buildCartURLIfNeeded} from './extension/utilities.js'
import {ExtensionInstance} from '../../models/extensions/extension-instance.js'
import {AbortSignal} from '@shopify/cli-kit/node/abort'
import {outputDebug, outputWarn} from '@shopify/cli-kit/node/output'
import {isServiceAccountTokenSet} from '@shopify/cli-kit/node/session'
import {DotEnvFile} from '@shopify/cli-kit/node/dot-env'
import {randomHex} from '@shopify/cli-kit/node/crypto'
import {Writable} from 'stream'

export interface ExtensionDevOptions {
  /**
   * Standard output stream to send the output through.
   */
  stdout: Writable
  /**
   * Standard error stream to send the error output through.
   */
  stderr: Writable

  /**
   * Signal to abort the build process.
   */
  signal: AbortSignal

  /**
   * Overrides the default build directory.
   */
  buildDirectory?: string

  /**
   * All real extensions in the app, including non-previewable ones (e.g., admin config).
   * Previewable extensions are filtered internally for the UI payload.
   */
  extensions: ExtensionInstance[]

  /**
   * The ID of the app that contains the extension.
   */
  id?: string

  /**
   * The name of the app containing the extensions.
   */
  appName: string

  /**
   * Location of the app code.
   */
  appDirectory: string

  /**
   * File based environment variables for the app
   */
  appDotEnvFile?: DotEnvFile

  /**
   * The app identifier
   */
  apiKey: string

  /**
   * URL where the extension is locally served from. It's usually the tunnel URL
   */
  url: string

  /**
   * The secret path segment that every route of the UI extensions server sits under.
   * Dev generates a new one for each run with `generateExtensionServerKey`.
   */
  extensionServerKey: string

  /**
   * The port where the extension is hosted.
   * It's usually the tunnel port
   */
  port: number

  /**
   * The store where the extension wants to be previewed
   */
  storeFqdn: string

  /**
   * Id of the store where the extension wants to be previewed. Unknown when a service account runs dev.
   */
  storeId?: string

  /**
   * List of granted approval scopes belonging to the parent app
   */
  grantedScopes: string[]

  /**
   * Product variant ID, used for UI extensions targeting Checkout
   * If that extension is present, this is mandatory
   */
  checkoutCartUrl?: string

  /**
   * Subscription product URL, used for subscription_ui_extensions
   * If not provided the first product in the store will be used
   */
  subscriptionProductUrl?: string

  /**
   * Fixed version for the Dev Server's manifest.
   * This is exposed in the JSON payload for clients connecting to the Dev Server
   */
  manifestVersion: string

  /**
   * The app watcher that emits events when the app is updated
   */
  appWatcher: AppEventWatcher
}

export async function devUIExtensions(options: ExtensionDevOptions): Promise<void> {
  const payloadOptions: ExtensionsPayloadStoreOptions = {
    ...options,
    websocketURL: getWebSocketUrl(options.url, options.extensionServerKey),
  }

  // NOTE: Always use `payloadOptions`, never `options` directly. This way we can mutate `payloadOptions` without
  // affecting the original `options` object and we only need to care about `payloadOptions` in this function.

  const bundlePath = payloadOptions.appWatcher.buildOutputPath
  const assetResolvers = new Map()
  const payloadStoreRawPayload = await getExtensionsPayloadStoreRawPayload(payloadOptions, bundlePath, assetResolvers)
  const payloadStore = new ExtensionsPayloadStore(payloadStoreRawPayload, payloadOptions, assetResolvers)
  let extensions = payloadOptions.extensions.filter((ext) => ext.isPreviewable)

  const getExtensions = () => {
    return extensions
  }

  outputDebug(`Setting up the UI extensions HTTP server...`, payloadOptions.stdout)
  const httpServer = setupHTTPServer({
    devOptions: payloadOptions,
    payloadStore,
    getExtensions,
  })

  outputDebug(`Setting up the UI extensions Websocket server...`, payloadOptions.stdout)
  const websocketConnection = setupWebsocketConnection({...payloadOptions, httpServer, payloadStore})
  outputDebug(`Setting up the UI extensions bundler and file watching...`, payloadOptions.stdout)

  const eventHandler = async ({appWasReloaded, app, extensionEvents}: AppEvent) => {
    if (appWasReloaded) {
      extensions = app.allExtensions.filter((ext) => ext.isPreviewable)
    }

    for (const event of extensionEvents) {
      if (!event.extension.isPreviewable) continue
      const status = event.buildResult?.status === 'ok' ? 'success' : 'error'

      const error =
        event.buildResult?.status === 'error'
          ? {message: event.buildResult.error, file: event.buildResult.file}
          : undefined

      switch (event.type) {
        case EventType.Created:
          payloadOptions.extensions.push(event.extension)
          if (!payloadOptions.checkoutCartUrl && isServiceAccountTokenSet()) {
            // A service account can't look up a product for the cart, and stopping here would end the dev session.
            if (event.extension.shouldFetchCartUrl()) {
              outputWarn(
                `${event.extension.localIdentifier} can't be previewed without a cart. Restart dev with --checkout-cart-url, in the format "/cart/{productVariantID}:{productQuantity}".`,
                payloadOptions.stderr,
              )
            }
          } else if (!payloadOptions.checkoutCartUrl) {
            const cartUrl = await buildCartURLIfNeeded(payloadOptions.extensions, payloadOptions.storeFqdn)
            // eslint-disable-next-line require-atomic-updates
            payloadOptions.checkoutCartUrl = cartUrl
          }
          await payloadStore.addExtension(event.extension, bundlePath)
          break
        case EventType.Updated:
          await payloadStore.updateExtension(event.extension, payloadOptions, bundlePath, {status, error})
          break
        case EventType.Deleted:
          payloadOptions.extensions = payloadOptions.extensions.filter((ext) => ext.devUUID !== event.extension.devUUID)
          await payloadStore.deleteExtension(event.extension)
          break
      }
    }
  }

  payloadOptions.appWatcher.onEvent(eventHandler).onStart(eventHandler)

  payloadOptions.signal.addEventListener('abort', () => {
    outputDebug('Closing the UI extensions dev server...')
    websocketConnection.close()
    httpServer.close()
  })
}

/**
 * Generates the secret path segment of the UI extensions server.
 * Dev makes a new one for each run, and the server answers only requests under it.
 *
 * @returns 32 random hex characters.
 */
export function generateExtensionServerKey(): string {
  return randomHex(16)
}

/**
 * Replaces each copy of the UI extensions server's key in a message, so that debug output doesn't carry it.
 *
 * @param message - The message to redact.
 * @param extensionServerKey - The secret path segment of the server.
 * @returns The message, with `*****` in place of the key.
 */
export function redactExtensionServerKey(message: string, extensionServerKey: string): string {
  if (!extensionServerKey) return message
  return message.split(extensionServerKey).join('*****')
}

/**
 * The path that every route of the UI extensions server sits under.
 *
 * @param extensionServerKey - The secret path segment of the server.
 * @returns The path, such as `/extensions/<key>`.
 */
export function getExtensionServerPath(extensionServerKey: string): string {
  return `/extensions/${extensionServerKey}`
}

/**
 * The URL that clients fetch the UI extensions payload from.
 *
 * @param url - The URL where the server is reachable, usually the tunnel URL.
 * @param extensionServerKey - The secret path segment of the server.
 * @returns The URL, such as `https://<host>/extensions/<key>`.
 */
export function getExtensionServerUrl(url: string, extensionServerKey: string): string {
  return new URL(getExtensionServerPath(extensionServerKey), url).toString()
}

/**
 * The path of the dev console page. Admin derives the same path from the WebSocket URL,
 * by inserting `/dev-console` after `/extensions`.
 *
 * @param extensionServerKey - The secret path segment of the server.
 * @returns The path, such as `/extensions/dev-console/<key>`.
 */
export function getDevConsolePath(extensionServerKey: string): string {
  return `/extensions/dev-console/${extensionServerKey}`
}

/**
 * The URL of the dev console page.
 *
 * @param url - The URL where the server is reachable, usually the tunnel URL.
 * @param extensionServerKey - The secret path segment of the server.
 * @returns The URL, such as `https://<host>/extensions/dev-console/<key>`.
 */
export function getDevConsoleUrl(url: string, extensionServerKey: string): string {
  return new URL(getDevConsolePath(extensionServerKey), url).toString()
}

export function getWebSocketUrl(url: string, extensionServerKey: string) {
  const websocketURL = new URL(getExtensionServerUrl(url, extensionServerKey))
  websocketURL.protocol = 'wss:'

  return websocketURL.toString()
}
