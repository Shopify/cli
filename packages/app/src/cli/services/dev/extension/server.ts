import {
  corsMiddleware,
  getExtensionAssetMiddleware,
  getExtensionPayloadMiddleware,
  getExtensionPointMiddleware,
  getExtensionsPayloadMiddleware,
  getLogMiddleware,
  getRedirectToExtensionsMiddleware,
  noCacheMiddleware,
} from './server/middlewares.js'
import {ExtensionsPayloadStore, ExtensionsPayloadStoreOptions} from './payload/store.js'
import {ExtensionInstance} from '../../../models/extensions/extension-instance.js'
import {getDevConsolePath, getExtensionServerPath} from '../extension.js'
import {createApp, createRouter, toNodeListener} from 'h3'
import {createServer} from 'http'

interface SetupHTTPServerOptions {
  devOptions: ExtensionsPayloadStoreOptions
  payloadStore: ExtensionsPayloadStore
  getExtensions: () => ExtensionInstance[]
}

export function setupHTTPServer(options: SetupHTTPServerOptions) {
  const httpApp = createApp()
  const httpRouter = createRouter()

  // Every route sits under the run's key, and other paths answer 404.
  const root = getExtensionServerPath(options.devOptions.extensionServerKey)

  httpApp.use(getLogMiddleware(options))
  httpApp.use(corsMiddleware)
  httpApp.use(noCacheMiddleware)
  httpRouter.use(getDevConsolePath(options.devOptions.extensionServerKey), getRedirectToExtensionsMiddleware(options))
  httpRouter.use(`${root}/:extensionId`, getExtensionPayloadMiddleware(options))
  httpRouter.use(`${root}/:extensionId/`, getExtensionPayloadMiddleware(options))
  httpRouter.use(`${root}/:extensionId/:extensionPointTarget`, getExtensionPointMiddleware(options))
  httpRouter.use(`${root}/:extensionId/assets/**:assetPath`, getExtensionAssetMiddleware(options))
  httpRouter.use(root, getExtensionsPayloadMiddleware(options))
  httpRouter.use(`${root}/`, getExtensionsPayloadMiddleware(options))

  httpApp.use(httpRouter)

  const httpServer = createServer(toNodeListener(httpApp))
  httpServer.listen(options.devOptions.port, 'localhost')
  return httpServer
}
