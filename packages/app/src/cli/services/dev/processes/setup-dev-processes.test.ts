import {DevConfig, setupDevProcesses, startProxyServer} from './setup-dev-processes.js'
import {subscribeAndStartPolling} from './app-logs-polling.js'
import {sendWebhook} from './uninstall-webhook.js'
import {WebProcess, launchWebProcess} from './web.js'
import {PreviewableExtensionProcess, launchPreviewableExtensionProcess} from './previewable-extension.js'
import {launchGraphiQLServer} from './graphiql.js'
import {DevSessionProcess, pushUpdatesForDevSession} from './dev-session/dev-session-process.js'
import {runThemeAppExtensionsServer} from './theme-app-extension.js'
import {launchAppWatcher} from './app-watcher-process.js'
import {
  testAppWithConfig,
  testDeveloperPlatformClient,
  testTaxCalculationExtension,
  testThemeExtensions,
  testUIExtension,
  testFunctionExtension,
  testOrganizationApp,
  testAppLinked,
  testOrganization,
  testOrganizationStore,
  testProject,
} from '../../../models/app/app.test-data.js'
import {Web, WebType} from '../../../models/app/app.js'
import {DeveloperPlatformClient} from '../../../utilities/developer-platform-client.js'
import {AppEventWatcher} from '../app-events/app-event-watcher.js'
import * as loader from '../../../models/app/loader.js'
import {resolveGraphiQLKey} from '@shopify/cli-kit/node/graphiql/server'
import {describe, test, expect, beforeEach, vi} from 'vitest'
import {ensureAuthenticatedAdmin, ensureAuthenticatedStorefront} from '@shopify/cli-kit/node/session'
import {Config} from '@oclif/core'
import {getEnvironmentVariables} from '@shopify/cli-kit/node/environment'
import {isStorefrontPasswordProtected} from '@shopify/theme'
import {fetchTheme} from '@shopify/cli-kit/node/themes/api'
import {adminFqdn} from '@shopify/cli-kit/node/context/fqdn'
import {outputWarn} from '@shopify/cli-kit/node/output'

vi.mock('@shopify/cli-kit/node/session.js')
vi.mock('@shopify/cli-kit/node/output', async (importOriginal) => {
  const original = await importOriginal<typeof import('@shopify/cli-kit/node/output')>()
  return {...original, outputWarn: vi.fn()}
})
vi.mock('../fetch.js')
vi.mock('@shopify/cli-kit/node/environment')
vi.mock('@shopify/theme')
vi.mock('@shopify/cli-kit/node/themes/api')
vi.mock('@shopify/cli-kit/node/context/fqdn', async (importOriginal) => {
  const original = await importOriginal<typeof import('@shopify/cli-kit/node/context/fqdn')>()
  return {
    ...original,
    adminFqdn: vi.fn(),
  }
})

beforeEach(() => {
  // mocked for theme app extensions
  vi.mocked(ensureAuthenticatedAdmin).mockResolvedValue({
    storeFqdn: 'store.myshopify.io',
    token: 'admin-token',
  })
  vi.mocked(ensureAuthenticatedStorefront).mockResolvedValue('storefront-token')
  vi.mocked(getEnvironmentVariables).mockReturnValue({})
  vi.mocked(isStorefrontPasswordProtected).mockResolvedValue(false)
  vi.mocked(fetchTheme).mockResolvedValue({
    id: 1,
    name: 'Theme',
    createdAtRuntime: false,
    role: 'theme',
    processing: false,
  })
  vi.mocked(adminFqdn).mockResolvedValue('admin.shopify.com')
})

const appContextResult = {
  app: testAppLinked(),
  project: testProject(),
  remoteApp: testOrganizationApp(),
  developerPlatformClient: testDeveloperPlatformClient(),
  organization: testOrganization(),
  store: testOrganizationStore({}),
  specifications: [],
}

describe('setup-dev-processes', () => {
  function setupDevProcessesForApp({webs, apiSecret}: {webs: Web[]; apiSecret: string | undefined}) {
    const developerPlatformClient = testDeveloperPlatformClient()
    const localApp = testAppWithConfig({config: {}, app: {webs}})
    vi.spyOn(loader, 'reloadApp').mockResolvedValue(localApp)

    return setupDevProcesses({
      localApp,
      commandOptions: {
        ...appContextResult,
        directory: '',
        update: false,
        commandConfig: new Config({root: ''}),
        skipDependenciesInstallation: false,
        tunnel: {mode: 'auto'},
      },
      network: {
        proxyUrl: 'https://example.com/proxy',
        proxyPort: 444,
        backendPort: 111,
        frontendPort: 222,
        currentUrls: {applicationUrl: 'https://example.com/application', redirectUrlWhitelist: []},
      },
      remoteApp: testOrganizationApp({apiSecretKeys: [], developerPlatformClient}),
      remoteAppUpdated: true,
      storeFqdn: 'store.myshopify.io',
      storeId: '123456789',
      developerPlatformClient,
      partnerUrlsUpdated: false,
      graphiqlPort: 1234,
      apiSecret,
    })
  }

  test('runs an extension-only app without web processes or GraphiQL when there is no client secret', async () => {
    // When
    const {processes, graphiqlUrl} = await setupDevProcessesForApp({webs: [], apiSecret: undefined})

    // Then
    const types = processes.map((process) => process.type)
    expect(types).toContain('dev-session')
    expect(types).not.toContain('web')
    expect(types).not.toContain('graphiql')
    expect(types).not.toContain('send-webhook')
    expect(graphiqlUrl).toBeUndefined()
  })

  test('gives web processes and GraphiQL the client secret fetched on demand', async () => {
    // Given
    const webs: Web[] = [{directory: 'web', configuration: {roles: [WebType.Backend], commands: {dev: 'npm run dev'}}}]

    // When
    const {processes, graphiqlUrl} = await setupDevProcessesForApp({webs, apiSecret: 'fetched-secret'})

    // Then
    expect(processes.find((process) => process.type === 'web')).toMatchObject({
      options: {apiSecret: 'fetched-secret'},
    })
    expect(processes.find((process) => process.type === 'graphiql')).toMatchObject({
      options: {apiSecret: 'fetched-secret'},
    })
    expect(graphiqlUrl).toBeDefined()
  })

  test('can create a process list', async () => {
    const developerPlatformClient: DeveloperPlatformClient = testDeveloperPlatformClient()
    const storeFqdn = 'store.myshopify.io'
    const storeId = '123456789'
    const remoteAppUpdated = true
    const graphiqlPort = 1234
    const commandOptions: DevConfig['commandOptions'] = {
      ...appContextResult,
      subscriptionProductUrl: '/products/999999',
      checkoutCartUrl: '/cart/999999:1',
      theme: '1',
      directory: '',
      update: false,
      commandConfig: new Config({root: ''}),
      skipDependenciesInstallation: false,
      tunnel: {mode: 'auto'},
    }
    const network: DevConfig['network'] = {
      proxyUrl: 'https://example.com/proxy',
      proxyPort: 444,
      backendPort: 111,
      frontendPort: 222,
      reverseProxyCert: {
        cert: 'cert',
        key: 'key',
        certPath: 'localhost.pem',
      },
      currentUrls: {
        applicationUrl: 'https://example.com/application',
        redirectUrlWhitelist: ['https://example.com/redirect'],
      },
    }
    const previewable = await testUIExtension({type: 'checkout_ui_extension'})
    const draftable = await testTaxCalculationExtension()
    const theme = await testThemeExtensions()
    const localApp = testAppWithConfig({
      config: {},
      app: {
        webs: [
          {
            directory: 'web',
            configuration: {
              roles: [WebType.Backend, WebType.Frontend],
              commands: {dev: 'npm exec remix dev'},
              webhooks_path: '/webhooks',
              hmr_server: {
                http_paths: ['/ping'],
              },
            },
          },
        ],
        allExtensions: [previewable, draftable, theme],
      },
    })
    vi.spyOn(loader, 'reloadApp').mockResolvedValue(localApp)

    const remoteApp: DevConfig['remoteApp'] = {
      apiKey: 'api-key',
      apiSecretKeys: [{secret: 'api-secret'}],
      id: '1234',
      title: 'App',
      organizationId: '5678',
      grantedScopes: [],
      flags: [],
      developerPlatformClient,
    }

    const graphiqlKey = 'somekey'

    const res = await setupDevProcesses({
      localApp,
      commandOptions,
      network,
      remoteApp,
      apiSecret: 'api-secret',
      remoteAppUpdated,
      storeFqdn,
      storeId,
      developerPlatformClient,
      partnerUrlsUpdated: true,
      graphiqlPort,
      graphiqlKey,
    })

    expect(res.previewUrl).toBe('https://admin.shopify.com/store/store/apps/api-key?dev-console=show')
    expect(res.processes[0]).toMatchObject({
      type: 'web',
      prefix: 'web-backend-frontend',
      function: launchWebProcess,
      options: {
        apiKey: 'api-key',
        apiSecret: 'api-secret',
        backendPort: 111,
        devCommand: 'npm exec remix dev',
        directory: 'web',
        frontendServerPort: 222,
        hmrServerOptions: {
          port: expect.any(Number),
          httpPaths: ['/ping'],
        },
        port: expect.any(Number),
        hostname: 'https://example.com/proxy',
        scopes: 'read_products',
      },
    })
    expect(res.processes[1]).toMatchObject({
      type: 'graphiql',
      function: launchGraphiQLServer,
      prefix: 'graphiql',
      options: {
        appName: 'App',
        apiKey: 'api-key',
        apiSecret: 'api-secret',
        port: expect.any(Number),
        appUrl: 'https://admin.shopify.com/store/store/apps/api-key?dev-console=show',
        key: 'somekey',
        storeFqdn: 'store.myshopify.io',
      },
    })
    expect(res.processes[2]).toMatchObject({
      type: 'previewable-extension',
      function: launchPreviewableExtensionProcess,
      prefix: 'extensions',
      options: {
        apiKey: 'api-key',
        allExtensions: expect.arrayContaining([previewable]),
        storeFqdn,
        proxyUrl: 'https://example.com/proxy',
        port: expect.any(Number),
        pathPrefix: '/extensions',
        appDirectory: '/tmp/project',
        appName: 'App',
        subscriptionProductUrl: '/products/999999',
        cartUrl: '/cart/999999:1',
        grantedScopes: [],
        appId: '1234',
      },
    })
    const extensionsProcess = res.processes.find(
      (process) => process.type === 'previewable-extension',
    ) as PreviewableExtensionProcess
    const devSessionProcess = res.processes.find((process) => process.type === 'dev-session') as DevSessionProcess
    expect(extensionsProcess.options.extensionServerKey).toMatch(/^[0-9a-f]{32}$/)
    expect(devSessionProcess.options.extensionServerKey).toBe(extensionsProcess.options.extensionServerKey)
    const themeProcess = res.processes.find((process) => process.type === 'theme-app-extensions')
    expect(themeProcess).toMatchObject({
      type: 'theme-app-extensions',
      prefix: 'theme-extensions',
      function: runThemeAppExtensionsServer,
      options: {
        theme: {
          id: 1,
          name: 'Theme',
          createdAtRuntime: false,
          role: 'theme',
          processing: false,
        },
        adminSession: {
          storeFqdn: 'store.myshopify.io',
          token: 'admin-token',
        },
        themeExtensionDirectory: './my-extension',
        themeExtensionPort: 9293,
      },
    })
    const sendWebhookProcess = res.processes.find((process) => process.type === 'send-webhook')
    expect(sendWebhookProcess).toMatchObject({
      type: 'send-webhook',
      prefix: 'webhooks',
      function: sendWebhook,
      options: {
        apiSecret: 'api-secret',
        deliveryPort: 111,
        storeFqdn: 'store.myshopify.io',
        developerPlatformClient,
        webhooksPath: '/webhooks',
      },
    })

    const appWatcherProcess = res.processes.find((process) => process.type === 'app-watcher')
    expect(appWatcherProcess).toMatchObject({
      type: 'app-watcher',
      prefix: 'app-preview',
      function: launchAppWatcher,
      options: {
        appWatcher: expect.any(AppEventWatcher),
      },
    })

    // Check the ports & rule mapping
    const webPort = (res.processes[0] as WebProcess).options.port
    const hmrPort = (res.processes[0] as WebProcess).options.hmrServerOptions?.port
    const previewExtensionPort = (res.processes[2] as PreviewableExtensionProcess).options.port

    const proxyServerProcess = res.processes.find((process) => process.type === 'proxy-server')
    expect(proxyServerProcess).toMatchObject({
      type: 'proxy-server',
      prefix: 'proxy',
      function: startProxyServer,
      options: {
        port: 444,
        localhostCert: {
          cert: 'cert',
          key: 'key',
        },
        extensionServerKey: extensionsProcess.options.extensionServerKey,
        rules: {
          '/extensions': `http://localhost:${previewExtensionPort}`,
          '/ping': `http://localhost:${hmrPort}`,
          default: `http://localhost:${webPort}`,
          websocket: `http://localhost:${hmrPort}`,
        },
      },
    })
  })

  test('auto-derives a graphiql key when none is provided', async () => {
    const developerPlatformClient: DeveloperPlatformClient = testDeveloperPlatformClient()
    const storeFqdn = 'store.myshopify.io'
    const storeId = '123456789'
    const remoteAppUpdated = true
    const graphiqlPort = 1234
    const commandOptions: DevConfig['commandOptions'] = {
      ...appContextResult,
      directory: '',
      update: false,
      commandConfig: new Config({root: ''}),
      skipDependenciesInstallation: false,
      subscriptionProductUrl: '/products/999999',
      checkoutCartUrl: '/cart/999999:1',
      tunnel: {mode: 'auto'},
    }
    const network: DevConfig['network'] = {
      proxyUrl: 'https://example.com/proxy',
      proxyPort: 444,
      backendPort: 111,
      frontendPort: 222,
      currentUrls: {
        applicationUrl: 'https://example.com/application',
        redirectUrlWhitelist: ['https://example.com/redirect'],
      },
    }
    const localApp = testAppWithConfig({config: {}})
    vi.spyOn(loader, 'reloadApp').mockResolvedValue(localApp)

    const remoteApp: DevConfig['remoteApp'] = {
      apiKey: 'api-key',
      apiSecretKeys: [{secret: 'api-secret'}],
      id: '1234',
      title: 'App',
      organizationId: '5678',
      grantedScopes: [],
      flags: [],
      developerPlatformClient,
    }

    // No graphiqlKey provided — should auto-derive one
    const res = await setupDevProcesses({
      localApp,
      commandOptions,
      network,
      remoteApp,
      apiSecret: 'api-secret',
      remoteAppUpdated,
      storeFqdn,
      storeId,
      developerPlatformClient,
      partnerUrlsUpdated: true,
      graphiqlPort,
    })

    const expectedKey = resolveGraphiQLKey(undefined, 'api-secret', storeFqdn)

    // The graphiql process should use the resolved key
    const graphiqlProcess = res.processes.find((process) => process.type === 'graphiql')
    expect(graphiqlProcess).toBeDefined()
    expect((graphiqlProcess!.options as {key: string}).key).toBe(expectedKey)

    // The graphiql URL should include the resolved key
    expect(res.graphiqlUrl).toBe(`http://localhost:${graphiqlPort}/graphiql?key=${encodeURIComponent(expectedKey)}`)
  })

  test.each([false, true])('process list includes dev-session with unsafeValidation=%s', async (unsafeValidation) => {
    const developerPlatformClient: DeveloperPlatformClient = testDeveloperPlatformClient()
    const storeFqdn = 'store.myshopify.io'
    const storeId = '123456789'
    const remoteAppUpdated = true
    const graphiqlPort = 1234
    const commandOptions: DevConfig['commandOptions'] = {
      ...appContextResult,
      directory: '',
      update: false,
      unsafeValidation,
      commandConfig: new Config({root: ''}),
      skipDependenciesInstallation: false,
      tunnel: {mode: 'auto'},
    }
    const network: DevConfig['network'] = {
      proxyUrl: 'https://example.com/proxy',
      proxyPort: 444,
      backendPort: 111,
      frontendPort: 222,
      currentUrls: {
        applicationUrl: 'https://example.com/application',
        redirectUrlWhitelist: ['https://example.com/redirect'],
      },
    }
    const localApp = testAppWithConfig()
    vi.spyOn(loader, 'reloadApp').mockResolvedValue(localApp)

    const remoteApp: DevConfig['remoteApp'] = {
      apiKey: 'api-key',
      apiSecretKeys: [{secret: 'api-secret'}],
      id: '1234',
      title: 'App',
      organizationId: '5678',
      grantedScopes: [],
      flags: [],
      developerPlatformClient,
    }

    const res = await setupDevProcesses({
      localApp,
      commandOptions,
      network,
      remoteApp,
      apiSecret: 'api-secret',
      remoteAppUpdated,
      storeFqdn,
      storeId,
      developerPlatformClient,
      partnerUrlsUpdated: true,
      graphiqlPort,
      graphiqlKey: 'somekey',
    })

    expect(res.processes[3]).toMatchObject({
      type: 'dev-session',
      prefix: 'app-preview',
      function: pushUpdatesForDevSession,
      options: {
        app: localApp,
        apiKey: 'api-key',
        developerPlatformClient,
        url: 'https://example.com/proxy',
        appId: '1234',
        organizationId: '5678',
        storeFqdn: 'store.myshopify.io',
        unsafeValidation,
      },
    })
  })

  test('process list includes app polling when envVar is enabled and functions are available', async () => {
    vi.mocked(getEnvironmentVariables).mockReturnValue({SHOPIFY_CLI_ENABLE_APP_LOG_POLLING: '1'})

    const developerPlatformClient: DeveloperPlatformClient = testDeveloperPlatformClient()
    const storeFqdn = 'store.myshopify.io'
    const storeId = '123456789'
    const remoteAppUpdated = true
    const graphiqlPort = 1234
    const commandOptions: DevConfig['commandOptions'] = {
      ...appContextResult,
      subscriptionProductUrl: '/products/999999',
      checkoutCartUrl: '/cart/999999:1',
      theme: '1',
      directory: '',
      update: false,
      commandConfig: new Config({root: ''}),
      skipDependenciesInstallation: false,
      tunnel: {mode: 'auto'},
    }
    const network: DevConfig['network'] = {
      proxyUrl: 'https://example.com/proxy',
      proxyPort: 444,
      backendPort: 111,
      frontendPort: 222,
      currentUrls: {
        applicationUrl: 'https://example.com/application',
        redirectUrlWhitelist: ['https://example.com/redirect'],
      },
    }
    const functionExtension = await testFunctionExtension()
    const previewable = await testUIExtension({type: 'checkout_ui_extension'})
    const draftable = await testTaxCalculationExtension()
    const theme = await testThemeExtensions()
    const localApp = testAppWithConfig({
      config: {},
      app: {
        webs: [
          {
            directory: 'web',
            configuration: {
              roles: [WebType.Backend, WebType.Frontend],
              commands: {dev: 'npm exec remix dev'},
              webhooks_path: '/webhooks',
              hmr_server: {
                http_paths: ['/ping'],
              },
            },
          },
        ],
        allExtensions: [previewable, draftable, theme, functionExtension],
      },
    })
    vi.spyOn(loader, 'reloadApp').mockResolvedValue(localApp)

    const remoteApp: DevConfig['remoteApp'] = {
      apiKey: 'api-key',
      apiSecretKeys: [{secret: 'api-secret'}],
      id: '1234',
      title: 'App',
      organizationId: '5678',
      grantedScopes: [],
      flags: [],
      developerPlatformClient,
    }

    const graphiqlKey = 'somekey'

    const res = await setupDevProcesses({
      localApp,
      commandOptions,
      network,
      remoteApp,
      apiSecret: 'api-secret',
      remoteAppUpdated,
      storeFqdn,
      storeId,
      developerPlatformClient,
      partnerUrlsUpdated: true,
      graphiqlPort,
      graphiqlKey,
    })

    const appLogsProcess = res.processes.find((process) => process.type === 'app-logs-subscribe')
    expect(appLogsProcess).toMatchObject({
      type: 'app-logs-subscribe',
      prefix: 'app-logs',
      function: subscribeAndStartPolling,
      options: {
        developerPlatformClient,
        appLogsSubscribeVariables: {
          shopIds: [123456789],
          apiKey: 'api-key',
        },
        appWatcher: expect.any(AppEventWatcher),
      },
    })
  })

  test('process list skips app polling when the store has no ID, as with a service account', async () => {
    vi.mocked(getEnvironmentVariables).mockReturnValue({SHOPIFY_CLI_ENABLE_APP_LOG_POLLING: '1'})

    const developerPlatformClient: DeveloperPlatformClient = testDeveloperPlatformClient()
    const storeFqdn = 'store.myshopify.io'
    const storeId = undefined
    const remoteAppUpdated = true
    const graphiqlPort = 1234
    const commandOptions: DevConfig['commandOptions'] = {
      ...appContextResult,
      subscriptionProductUrl: '/products/999999',
      checkoutCartUrl: '/cart/999999:1',
      theme: '1',
      directory: '',
      update: false,
      commandConfig: new Config({root: ''}),
      skipDependenciesInstallation: false,
      tunnel: {mode: 'auto'},
    }
    const network: DevConfig['network'] = {
      proxyUrl: 'https://example.com/proxy',
      proxyPort: 444,
      backendPort: 111,
      frontendPort: 222,
      currentUrls: {
        applicationUrl: 'https://example.com/application',
        redirectUrlWhitelist: ['https://example.com/redirect'],
      },
    }
    const functionExtension = await testFunctionExtension()
    const previewable = await testUIExtension({type: 'checkout_ui_extension'})
    const draftable = await testTaxCalculationExtension()
    const theme = await testThemeExtensions()
    const localApp = testAppWithConfig({
      config: {},
      app: {
        webs: [
          {
            directory: 'web',
            configuration: {
              roles: [WebType.Backend, WebType.Frontend],
              commands: {dev: 'npm exec remix dev'},
              webhooks_path: '/webhooks',
              hmr_server: {
                http_paths: ['/ping'],
              },
            },
          },
        ],
        allExtensions: [previewable, draftable, theme, functionExtension],
      },
    })
    vi.spyOn(loader, 'reloadApp').mockResolvedValue(localApp)

    const remoteApp: DevConfig['remoteApp'] = {
      apiKey: 'api-key',
      apiSecretKeys: [{secret: 'api-secret'}],
      id: '1234',
      title: 'App',
      organizationId: '5678',
      grantedScopes: [],
      flags: [],
      developerPlatformClient,
    }

    const graphiqlKey = 'somekey'

    const res = await setupDevProcesses({
      localApp,
      commandOptions,
      network,
      remoteApp,
      apiSecret: 'api-secret',
      remoteAppUpdated,
      storeFqdn,
      storeId,
      developerPlatformClient,
      partnerUrlsUpdated: true,
      graphiqlPort,
      graphiqlKey,
    })

    const appLogsProcess = res.processes.find((process) => process.type === 'app-logs-subscribe')
    expect(appLogsProcess).toBeUndefined()
    expect(outputWarn).toHaveBeenCalledWith("Function logs aren't streamed, because dev doesn't know the store's ID.")
  })

  test('process list skips app polling when envVar is enabled but no functions are registered on the app', async () => {
    vi.mocked(getEnvironmentVariables).mockReturnValue({SHOPIFY_CLI_ENABLE_APP_LOG_POLLING: '1'})

    const developerPlatformClient: DeveloperPlatformClient = testDeveloperPlatformClient()
    const storeFqdn = 'store.myshopify.io'
    const storeId = '123456789'
    const remoteAppUpdated = true
    const graphiqlPort = 1234
    const commandOptions: DevConfig['commandOptions'] = {
      ...appContextResult,
      subscriptionProductUrl: '/products/999999',
      checkoutCartUrl: '/cart/999999:1',
      theme: '1',
      directory: '',
      update: false,
      commandConfig: new Config({root: ''}),
      skipDependenciesInstallation: false,
      tunnel: {mode: 'auto'},
    }
    const network: DevConfig['network'] = {
      proxyUrl: 'https://example.com/proxy',
      proxyPort: 444,
      backendPort: 111,
      frontendPort: 222,
      currentUrls: {
        applicationUrl: 'https://example.com/application',
        redirectUrlWhitelist: ['https://example.com/redirect'],
      },
    }

    const previewable = await testUIExtension({type: 'checkout_ui_extension'})
    const draftable = await testTaxCalculationExtension()
    const theme = await testThemeExtensions()
    const localApp = testAppWithConfig({
      config: {},
      app: {
        webs: [
          {
            directory: 'web',
            configuration: {
              roles: [WebType.Backend, WebType.Frontend],
              commands: {dev: 'npm exec remix dev'},
              webhooks_path: '/webhooks',
              hmr_server: {
                http_paths: ['/ping'],
              },
            },
          },
        ],
        allExtensions: [previewable, draftable, theme],
      },
    })

    vi.spyOn(loader, 'reloadApp').mockResolvedValue(localApp)

    const remoteApp: DevConfig['remoteApp'] = {
      apiKey: 'api-key',
      apiSecretKeys: [{secret: 'api-secret'}],
      id: '1234',
      title: 'App',
      organizationId: '5678',
      grantedScopes: [],
      flags: [],
      developerPlatformClient,
    }

    const graphiqlKey = 'somekey'

    const res = await setupDevProcesses({
      localApp,
      commandOptions,
      network,
      remoteApp,
      apiSecret: 'api-secret',
      remoteAppUpdated,
      storeFqdn,
      storeId,
      developerPlatformClient,
      partnerUrlsUpdated: true,
      graphiqlPort,
      graphiqlKey,
    })

    const logsProcess = res.processes.find((process) => process.type === 'app-logs-subscribe')
    expect(logsProcess).not.toBeUndefined()
    expect(logsProcess?.options).toHaveProperty('localApp')
    expect(logsProcess?.options).toHaveProperty('appWatcher')
  })
})
