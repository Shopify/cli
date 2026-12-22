import {BaseProcess, DevProcessFunction} from './types.js'
import {PreviewThemeAppExtensionsProcess, setupPreviewThemeAppExtensionsProcess} from './theme-app-extension.js'
import {PreviewableExtensionProcess, setupPreviewableExtensionsProcess} from './previewable-extension.js'
import {SendWebhookProcess, setupSendUninstallWebhookProcess} from './uninstall-webhook.js'
import {GraphiQLServerProcess, setupGraphiQLServerProcess} from './graphiql.js'
import {WebProcess, setupWebProcesses} from './web.js'
import {DevSessionProcess, setupDevSessionProcess} from './dev-session/dev-session-process.js'
import {AppLogsSubscribeProcess, setupAppLogsPollingProcess} from './app-logs-polling.js'
import {AppWatcherProcess, setupAppWatcherProcess} from './app-watcher-process.js'
import {DevSessionStatusManager} from './dev-session/dev-session-status-manager.js'
import {environmentVariableNames} from '../../../constants.js'
import {AppLinkedInterface, getAppScopes, WebType} from '../../../models/app/app.js'

import {OrganizationApp, appClientSecret} from '../../../models/organization.js'
import {DevOptions} from '../../dev.js'
import {LocalhostCert, getProxyingWebServer} from '../../../utilities/app/http-reverse-proxy.js'
import {buildAppURLForAdmin} from '../../../utilities/app/app-url.js'
import {ApplicationURLs} from '../urls.js'
import {DeveloperPlatformClient} from '../../../utilities/developer-platform-client.js'
import {AppEventWatcher} from '../app-events/app-event-watcher.js'
import {generateExtensionServerKey, redactExtensionServerKey} from '../extension.js'
import {reloadApp} from '../../../models/app/loader.js'
import {resolveGraphiQLKey} from '@shopify/cli-kit/node/graphiql/server'
import {getAvailableTCPPort} from '@shopify/cli-kit/node/tcp'
import {isTruthy} from '@shopify/cli-kit/node/context/utilities'
import {getEnvironmentVariables} from '@shopify/cli-kit/node/environment'
import {outputInfo, outputWarn} from '@shopify/cli-kit/node/output'
import {adminFqdn} from '@shopify/cli-kit/node/context/fqdn'

interface ProxyServerProcess extends BaseProcess<{
  port: number
  rules: {[key: string]: string}
  localhostCert?: LocalhostCert
  extensionServerKey: string
}> {
  type: 'proxy-server'
}

type DevProcessDefinition =
  | SendWebhookProcess
  | PreviewThemeAppExtensionsProcess
  | WebProcess
  | ProxyServerProcess
  | PreviewableExtensionProcess
  | GraphiQLServerProcess
  | DevSessionProcess
  | AppLogsSubscribeProcess
  | AppWatcherProcess

export type DevProcesses = DevProcessDefinition[]

interface DevNetworkOptions {
  proxyPort: number
  proxyUrl: string
  frontendPort: number
  backendPort: number
  currentUrls: ApplicationURLs
  reverseProxyCert?: LocalhostCert
}

export interface DevConfig {
  localApp: AppLinkedInterface
  remoteAppUpdated: boolean
  remoteApp: OrganizationApp
  developerPlatformClient: DeveloperPlatformClient
  storeFqdn: string
  storeId?: string
  commandOptions: DevOptions
  network: DevNetworkOptions
  partnerUrlsUpdated: boolean
  graphiqlPort: number
  graphiqlKey?: string
  /** The app's client secret, or undefined when dev doesn't need it or the App Management API didn't return it. */
  apiSecret: string | undefined
}

function warnAppLogsUnavailable(app: AppLinkedInterface): undefined {
  if (app.allExtensions.some((extension) => extension.isFunctionExtension)) {
    outputWarn("Function logs aren't streamed, because dev doesn't know the store's ID.")
  }
  return undefined
}

export async function setupDevProcesses({
  localApp,
  remoteAppUpdated,
  developerPlatformClient,
  remoteApp,
  storeFqdn,
  storeId,
  commandOptions,
  network,
  graphiqlPort,
  graphiqlKey,
  apiSecret: resolvedApiSecret,
}: DevConfig): Promise<{
  processes: DevProcesses
  previewUrl: string
  graphiqlUrl: string | undefined
  devSessionStatusManager: DevSessionStatusManager
}> {
  const apiKey = remoteApp.apiKey
  const env = getEnvironmentVariables()
  const graphiqlEnabled = !isTruthy(env[environmentVariableNames.disableGraphiQLExplorer])

  // At this point, the toml file has changed, we need to reload the app before actually starting dev
  const reloadedApp = await reloadApp(localApp)

  // The reload can pick up webs that weren't there when dev resolved the secret, and they can't run without it.
  const apiSecret = resolvedApiSecret ?? (reloadedApp.webs.length > 0 ? await appClientSecret(remoteApp) : undefined)
  const shouldRenderGraphiQL = graphiqlEnabled && apiSecret !== undefined
  const appWatcher = new AppEventWatcher(reloadedApp, network.proxyUrl)

  const adminDomain = await adminFqdn()
  const appPreviewUrl = buildAppURLForAdmin(storeFqdn, apiKey, adminDomain)
  const previewURL = appPreviewUrl

  const resolvedGraphiqlKey =
    apiSecret === undefined ? undefined : resolveGraphiQLKey(graphiqlKey, apiSecret, storeFqdn)
  const graphiqlURL =
    shouldRenderGraphiQL && resolvedGraphiqlKey
      ? `http://localhost:${graphiqlPort}/graphiql?key=${encodeURIComponent(resolvedGraphiqlKey)}`
      : undefined

  // The UI extensions server and the dev session both name the server's URLs, so they share one key for the run.
  const extensionServerKey = generateExtensionServerKey()

  const appEmbedded = reloadedApp.configuration.embedded
  const hasExtensions = reloadedApp.nonConfigExtensions.length > 0
  const devSessionStatusManager = new DevSessionStatusManager({
    isReady: false,
    previewURL,
    graphiqlURL,
    appEmbedded,
    hasExtensions,
  })

  const processes = [
    ...(apiSecret === undefined
      ? []
      : await setupWebProcesses({
          webs: reloadedApp.webs,
          proxyUrl: network.proxyUrl,
          frontendPort: network.frontendPort,
          backendPort: network.backendPort,
          apiKey,
          apiSecret,
          scopes: getAppScopes(reloadedApp.configuration),
        })),
    shouldRenderGraphiQL && apiSecret !== undefined
      ? await setupGraphiQLServerProcess({
          appName: remoteApp.title,
          appUrl: appPreviewUrl,
          port: graphiqlPort,
          apiKey,
          apiSecret,
          key: resolvedGraphiqlKey,
          storeFqdn,
        })
      : undefined,
    await setupPreviewableExtensionsProcess({
      allExtensions: reloadedApp.realExtensions,
      storeFqdn,
      storeId,
      apiKey,
      subscriptionProductUrl: commandOptions.subscriptionProductUrl,
      checkoutCartUrl: commandOptions.checkoutCartUrl,
      proxyUrl: network.proxyUrl,
      extensionServerKey,
      appName: reloadedApp.name,
      appDotEnvFile: reloadedApp.dotenv,
      grantedScopes: remoteApp.grantedScopes,
      appId: remoteApp.id,
      appDirectory: reloadedApp.directory,
      appWatcher,
    }),
    await setupDevSessionProcess({
      app: reloadedApp,
      apiKey,
      developerPlatformClient,
      url: network.proxyUrl,
      extensionServerKey,
      appId: remoteApp.id,
      organizationId: remoteApp.organizationId,
      storeFqdn,
      appWatcher,
      appPreviewURL: appPreviewUrl,
      devSessionStatusManager,
      unsafeValidation: commandOptions.unsafeValidation,
    }),
    await setupPreviewThemeAppExtensionsProcess({
      remoteApp,
      localApp: reloadedApp,
      storeFqdn,
      theme: commandOptions.theme,
      themeExtensionPort: commandOptions.themeExtensionPort,
      storePassword: commandOptions.storePassword,
    }),
    apiSecret === undefined
      ? undefined
      : setupSendUninstallWebhookProcess({
          webs: reloadedApp.webs,
          backendPort: network.backendPort,
          frontendPort: network.frontendPort,
          organizationId: remoteApp.organizationId,
          developerPlatformClient,
          storeFqdn,
          apiSecret,
          remoteAppUpdated,
        }),
    storeId === undefined
      ? warnAppLogsUnavailable(reloadedApp)
      : await setupAppLogsPollingProcess({
          developerPlatformClient,
          subscription: {
            shopIds: [Number(storeId)],
            apiKey,
          },
          storeName: storeFqdn,
          organizationId: remoteApp.organizationId,
          localApp,
          appWatcher,
        }),
    await setupAppWatcherProcess({
      appWatcher,
    }),
  ].filter(stripUndefineds)

  // Add http server proxy & configure ports, for processes that need it
  const processesWithProxy = await setPortsAndAddProxyProcess(
    processes,
    network.proxyPort,
    extensionServerKey,
    network.reverseProxyCert,
  )

  return {
    processes: processesWithProxy,
    previewUrl: previewURL,
    graphiqlUrl: graphiqlURL,
    devSessionStatusManager,
  }
}

const stripUndefineds = <T>(process: T | undefined | false): process is T => {
  return process !== undefined && process !== false
}

async function setPortsAndAddProxyProcess(
  processes: DevProcesses,
  proxyPort: number,
  extensionServerKey: string,
  reverseProxyCert?: LocalhostCert,
): Promise<DevProcesses> {
  // Convert processes that use proxying to have a port number and register their mapping rules
  const processesAndRules = await Promise.all(
    processes.map(async (process) => {
      const rules: {[key: string]: string} = {}

      if (process.type === 'web' && process.options.roles.includes(WebType.Frontend)) {
        const targetPort = process.options.portFromConfig ?? process.options.port
        rules.default = `http://localhost:${targetPort}`
        const hmrServer = process.options.hmrServerOptions
        if (hmrServer) {
          rules.websocket = `http://localhost:${hmrServer.port}`
          hmrServer.httpPaths.forEach((path) => (rules[path] = `http://localhost:${hmrServer.port}`))
        }
        process.options.port = targetPort
      } else if (process.type === 'previewable-extension') {
        const targetPort = await getAvailableTCPPort()
        rules[process.options.pathPrefix] = `http://localhost:${targetPort}`
        process.options.port = targetPort
      }

      return {process, rules}
    }),
  )

  const newProcesses = processesAndRules.map(({process}) => process)
  const allRules = processesAndRules.map(({rules}) => rules).reduce((acc, rules) => ({...acc, ...rules}), {})

  if (Object.keys(allRules).length > 0) {
    newProcesses.push({
      type: 'proxy-server',
      prefix: 'proxy',
      function: startProxyServer,
      options: {
        port: proxyPort,
        rules: allRules,
        localhostCert: reverseProxyCert,
        extensionServerKey,
      },
    })
  }

  return newProcesses
}

export const startProxyServer: DevProcessFunction<{
  port: number
  rules: {[key: string]: string}
  localhostCert?: LocalhostCert
  extensionServerKey: string
}> = async ({abortSignal, stdout}, {port, rules, localhostCert, extensionServerKey}) => {
  // The UI extensions server's paths carry its key, so the proxy's warnings mask it.
  const {server} = await getProxyingWebServer(rules, abortSignal, localhostCert, stdout, (path) =>
    redactExtensionServerKey(path, extensionServerKey),
  )
  outputInfo(
    `Proxy server started on port ${port} ${localhostCert ? `with certificate ${localhostCert.certPath}` : ''}`,
    stdout,
  )
  await server.listen(port, 'localhost')
}
