import {mountThemeExtensionFileSystem} from './theme-ext-fs.js'
import {type CrawlerSignatureHeaders, DevServerContext} from '../theme-environment/types.js'
import {getHtmlHandler} from '../theme-environment/html.js'
import {getAssetsHandler} from '../theme-environment/local-assets.js'
import {getProxyHandler} from '../theme-environment/proxy.js'
import {getHotReloadHandler, triggerHotReload} from '../theme-environment/hot-reload/server.js'
import {
  createAllowedOriginsSet,
  createHostValidationHandler,
  createOriginValidationHandler,
} from '../theme-environment/host-validation.js'
import {emptyThemeFileSystem} from '../theme-fs-empty.js'
import {initializeDevServerSession} from '../theme-environment/dev-server-session.js'
import {createApp, toNodeListener} from 'h3'

import {AdminSession} from '@shopify/cli-kit/node/session'

import {createServer} from 'node:http'

import type {Theme, ThemeFSEventPayload} from '@shopify/cli-kit/node/themes/types'

interface DevelopmentServerInstance {
  close: () => Promise<void>
}

export interface DevExtensionServerContext {
  adminSession: AdminSession
  themeExtensionPort: number
  themeExtensionDirectory: string
  storefrontPassword?: string
  crawlerSignatureHeaders?: CrawlerSignatureHeaders
}

export async function initializeDevelopmentExtensionServer(theme: Theme, devExt: DevExtensionServerContext) {
  const ctx = await contextDevServerContext(theme, devExt)

  await setupInMemoryTemplateWatcher(theme, ctx)

  return createDevelopmentExtensionServer(theme, ctx)
}

export function createDevelopmentExtensionServer(theme: Theme, ctx: DevServerContext) {
  const app = createApp()
  const allowedOrigins = createAllowedOriginsSet(ctx.options.host, ctx.options.port, ctx.session.storeFqdn)

  app.use(createHostValidationHandler(ctx.options.host, ctx.options.port))
  app.use(createOriginValidationHandler(allowedOrigins))
  app.use(getHotReloadHandler(theme, ctx))
  app.use(getAssetsHandler(theme, ctx))
  app.use(getProxyHandler(theme, ctx))
  app.use(getHtmlHandler(theme, ctx))

  const server = createServer(toNodeListener(app))

  return {
    dispatch: app.handler.bind(app),
    start: async (): Promise<DevelopmentServerInstance> => {
      return new Promise((resolve) =>
        server.listen({port: ctx.options.port, host: ctx.options.host}, () =>
          resolve({
            close: async () => {
              await Promise.all([
                new Promise((resolve) => {
                  server.closeAllConnections()
                  server.close(resolve)
                }),
              ])
            },
          }),
        ),
      )
    },
  }
}

async function contextDevServerContext(
  theme: Theme,
  extensionContext: DevExtensionServerContext,
): Promise<DevServerContext> {
  const {
    adminSession,
    storefrontPassword,
    themeExtensionPort,
    themeExtensionDirectory: directory,
    crawlerSignatureHeaders,
  } = extensionContext

  const host = '127.0.0.1'
  const port = themeExtensionPort ?? 9293
  const localThemeFileSystem = emptyThemeFileSystem()
  const localThemeExtensionFileSystem = mountThemeExtensionFileSystem(directory)
  await localThemeExtensionFileSystem.ready()

  const session = await initializeDevServerSession(
    theme.id.toString(),
    adminSession,
    undefined,
    storefrontPassword,
    crawlerSignatureHeaders,
  )

  return {
    session,
    localThemeFileSystem,
    localThemeExtensionFileSystem,
    directory,
    type: 'theme-extension',
    lastRequestedPath: '',
    options: {
      themeEditorSync: false,
      noDelete: false,
      ignore: [],
      only: [],
      host,
      port,
      liveReload: 'hot-reload',
      standardEventsDevBundle: false,
      standardEventsInspector: false,
      open: false,
      errorOverlay: 'default',
    },
  }
}

export async function setupInMemoryTemplateWatcher(theme: Theme, ctx: DevServerContext) {
  const fileSystem = ctx.localThemeExtensionFileSystem

  const handleFileUpdate = ({fileKey, onContent, onSync}: ThemeFSEventPayload) => {
    onContent(() => {
      triggerHotReload(theme, ctx, onSync, {type: 'update', key: fileKey, payload: {isThemeExtension: true}})
    })
  }

  fileSystem.addEventListener('add', handleFileUpdate)
  fileSystem.addEventListener('change', handleFileUpdate)

  return fileSystem.ready().then(async () => {
    return fileSystem.startWatcher()
  })
}

export function getExtensionInMemoryTemplates(ctx: DevServerContext) {
  const replaceExtTemplates: Record<string, string> = {}
  const fileSystem = ctx.localThemeExtensionFileSystem

  for (const key of fileSystem.unsyncedFileKeys) {
    const file = fileSystem.files.get(key)
    const content = file?.value ?? file?.attachment

    if (content) {
      replaceExtTemplates[key] = content
    }
  }

  return replaceExtTemplates
}
