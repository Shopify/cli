import {buildEventEnvelope} from './envelope.js'
import {buildCliCommandEvent, type CommandEventSource, type EventCollectorOnlyData} from './command-event.js'
import {type JsonMap} from '../../../common/json.js'

export const nonRandomUserId = '11111111-2222-3333-4444-55555555555566666666'
export const accountUserId = '0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0'

export function commandEventSource(
  publicData: Partial<CommandEventSource['public']> = {},
  sensitiveData: Partial<CommandEventSource['sensitive']> = {},
): CommandEventSource {
  return {
    public: {
      command: 'app dev',
      cmd_all_topic: 'app',
      cmd_all_exit: 'ok',
      time_start: Date.UTC(2026, 0, 1),
      time_end: Date.UTC(2026, 0, 1) + 1200,
      total_time: 1200,
      success: true,
      cli_version: '3.80.0',
      uname: 'darwin arm64',
      ruby_version: '',
      node_version: '22.12.0',
      is_employee: false,
      user_id: accountUserId,
      env_auth_method: 'device_auth',
      env_device_id: 'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3',
      env_shell: '/bin/zsh',
      env_plugin_installed_shopify: JSON.stringify(['@shopify/app', '@shopify/theme']),
      cmd_all_timing_active_ms: 900,
      cmd_all_timing_network_ms: 300,
      cmd_dev_tunnel_type: 'cloudflare',
      request_ids: ['request-1', 'request-2'],
      ...publicData,
    },
    sensitive: {
      args: '--path my-app',
      env_shopify_variables: JSON.stringify({SHOPIFY_CLI_AGENT_DETECTION: 'none'}),
      ...sensitiveData,
    },
  }
}

export interface Theme {
  [list: string]: unknown
}
interface SentEvent {
  payload: {theme_details?: Theme; [field: string]: unknown}
}

const sizeTestTime = Date.UTC(2026, 0, 1)
export const bytes = (value: string) => Buffer.byteLength(value, 'utf8')
export const sentEvent = (body: string) => (JSON.parse(body) as {events: SentEvent[]}).events[0]!
export const builtTheme = (source: CommandEventSource) => buildCliCommandEvent(source).theme_details as Theme
export const themeEvents = (count: number, name: (index: number) => string) =>
  Array.from({length: count}, (_, index) => ({name: name(index), timestamp: sizeTestTime + index}))
export const largeThemeEvents = () => themeEvents(1000, (index) => `timing:start:step-${index}:`.padEnd(128, '\u65E5'))
export const themeErrors = (count: number, messageLength: number) =>
  Array.from({length: count}, (_, index) => ({
    category: 'LIQUID',
    message: `Error ${index} `.padEnd(messageLength, 'x'),
    timestamp: sizeTestTime + index,
  }))
export const themeRetries = (count: number, operationLength: number) =>
  Array.from({length: count}, (_, index) => ({
    url: 'https://example.myshopify.com/admin/api/graphql.json',
    operation: `http-retry-${index}:`.padEnd(operationLength, 'x'),
    attempts: 2,
    timestamp: sizeTestTime + index,
  }))
export const themeTimings = (count: number) =>
  Array.from({length: count}, (_, index) => ({event: `theme-service:step-${index}`, duration: 100 + index}))
interface ThemeRecords {
  timings?: unknown[]
  errors?: unknown[]
  retries?: unknown[]
  events?: unknown[]
}
export const sizedThemeSource = (records: ThemeRecords, publicData: Partial<CommandEventSource['public']> = {}) =>
  commandEventSource({
    command: 'theme dev',
    cmd_all_topic: 'theme',
    cmd_theme_timings: JSON.stringify(records.timings ?? themeTimings(2)),
    cmd_theme_errors: JSON.stringify(records.errors ?? themeErrors(2, 40)),
    cmd_theme_retries: JSON.stringify(records.retries ?? themeRetries(2, 40)),
    cmd_theme_events: JSON.stringify(records.events ?? themeEvents(2, (index) => `timing:start:step-${index}`)),
    ...publicData,
  })
export const themeLists = ['events', 'retries', 'errors', 'timings'] as const
export const themeRecordBytes = (theme: Theme) =>
  themeLists.reduce((total, list) => total + (Array.isArray(theme[list]) ? bytes(JSON.stringify(theme[list])) : 0), 0)
export const builtRecords = (list: (typeof themeLists)[number], records: unknown[]) =>
  records.map((record) => (builtTheme(sizedThemeSource({[list]: [record]})) as {[list: string]: unknown[]})[list]![0])

export const sampleCommands: {
  name: string
  family: string
  detail?: string
  public: Partial<CommandEventSource['public']>
  sensitive?: Partial<CommandEventSource['sensitive']>
  eventCollector?: EventCollectorOnlyData
}[] = [
  {
    name: 'app dev',
    family: 'COMMAND_FAMILY_APP',
    detail: 'app_dev_details',
    public: {
      cmd_dev_tunnel_type: 'cloudflare',
      cmd_dev_urls_updated: true,
      cmd_dev_graphiql_opened: false,
      app_extensions_count: 3,
      app_extensions_function_count: 1,
      app_extensions_theme_count: 0,
      app_extensions_ui_count: 2,
      app_extensions_breakdown: JSON.stringify({ui_extension: 2, function: 1}),
      app_web_backend_count: 1,
      app_web_frontend_count: 1,
      app_web_framework: 'remix',
      app_name_hash: 'f1d2d2f924e986ac86fdf7b36c94bcdf32beec15',
      app_path_hash: 'e242ed3bffccdf271b7fbaf34ed72d089537b42f',
      app_scopes: JSON.stringify(['read_products', 'write_orders']),
      api_key: 'test-api-key',
      project_type: 'node',
      cmd_app_linked_config_used: true,
      cmd_app_linked_config_source: 'cached',
      cmd_app_all_configs_clients: JSON.stringify({
        'shopify.app.toml': 'test-api-key',
        'shopify.app.staging.toml': 'test-staging-api-key',
      }),
      cmd_app_linked_config_name: 'shopify.app.toml',
    },
  },
  {
    name: 'app deploy',
    family: 'COMMAND_FAMILY_APP',
    detail: 'app_deploy_details',
    public: {
      cmd_deploy_flag_message_used: true,
      cmd_deploy_confirm_new_registrations: 1,
      cmd_deploy_confirm_updated_registrations: 2,
      cmd_deploy_confirm_removed_registrations: 0,
      cmd_deploy_confirm_time_to_complete_ms: 4500,
      cmd_deploy_include_config_used: true,
      cmd_deploy_config_modules_breakdown: JSON.stringify(['access_scopes', 'webhooks']),
      cmd_deploy_config_modules_updated: JSON.stringify(['webhooks']),
    },
  },
  {
    name: 'app generate extension',
    family: 'COMMAND_FAMILY_APP',
    detail: 'app_generate_extension_details',
    public: {
      cmd_scaffold_type: 'checkout_ui_extension',
      cmd_scaffold_type_category: 'ui',
      cmd_scaffold_type_owner: 'checkout',
      cmd_scaffold_type_gated: false,
      cmd_scaffold_template_flavor: 'react',
      cmd_scaffold_used_prompts_for_type: true,
    },
  },
  {
    name: 'app init',
    family: 'COMMAND_FAMILY_APP',
    detail: 'app_init_details',
    public: {cmd_create_app_template: 'reactRouter', cmd_create_app_template_url: 'https://example.com/template'},
  },
  {
    name: 'app config validate',
    family: 'COMMAND_FAMILY_APP',
    detail: 'app_config_validate_details',
    public: {
      cmd_all_topic: 'app config',
      cmd_app_validate_json: true,
      cmd_app_validate_valid: false,
      cmd_app_validate_issue_count: 2,
      cmd_app_validate_file_count: 4,
    },
  },
  {
    name: 'app security review',
    family: 'COMMAND_FAMILY_APP',
    detail: 'app_security_details',
    public: {cmd_all_topic: 'app security', num_security_findings: 3, num_security_findings_resolved: 1},
  },
  {
    name: 'theme dev',
    family: 'COMMAND_FAMILY_THEME',
    detail: 'theme_details',
    public: {
      store_domain: 'example.myshopify.com',
      cmd_theme_timings: JSON.stringify([{event: 'theme-service:upload', duration: 120}]),
      cmd_theme_errors: JSON.stringify([
        {category: 'NETWORK', message: 'Request failed with status 503', timestamp: 1767225600000},
      ]),
      cmd_theme_retries: JSON.stringify([
        {
          url: 'https://example.myshopify.com/admin/api/unstable/graphql.json',
          operation: 'http-retry-1:status:',
          attempts: 1,
          timestamp: 1767225600500,
        },
      ]),
      cmd_theme_events: JSON.stringify([
        {name: 'timing:start:theme-service:upload', timestamp: 1767225599880},
        {name: 'timing:end:theme-service:upload', timestamp: 1767225600000},
      ]),
    },
  },
  {
    name: 'store execute',
    family: 'COMMAND_FAMILY_STORE',
    detail: 'graphql_execute_details',
    public: {store_domain: 'example.myshopify.com', store_fqdn_validated: true, store_id: 7, business_platform_id: 42},
    eventCollector: {
      graphql_execute: {
        operation_type: 'query',
        query_source: 'inline',
        allow_mutations_flag_used: false,
        variables_used: true,
      },
      withholds_error_message: true,
    },
  },
  {
    name: 'store bulk execute',
    family: 'COMMAND_FAMILY_STORE',
    detail: 'graphql_execute_details',
    public: {cmd_all_topic: 'store bulk', store_domain: 'example.myshopify.com', store_fqdn_validated: true},
    eventCollector: {
      graphql_execute: {
        operation_type: 'mutation',
        query_source: 'file',
        allow_mutations_flag_used: true,
        variables_used: true,
      },
      withholds_error_message: true,
    },
  },
  {
    name: 'app execute',
    family: 'COMMAND_FAMILY_APP',
    detail: 'graphql_execute_details',
    public: {api_key: 'test-api-key', store_domain: 'example.myshopify.com'},
    eventCollector: {
      graphql_execute: {operation_type: 'query', query_source: 'file', variables_used: false},
      withholds_error_message: true,
    },
  },
  {
    name: 'app bulk execute',
    family: 'COMMAND_FAMILY_APP',
    detail: 'graphql_execute_details',
    public: {cmd_all_topic: 'app bulk', api_key: 'test-api-key', store_domain: 'example.myshopify.com'},
    eventCollector: {
      graphql_execute: {operation_type: 'unknown', query_source: 'inline', variables_used: true},
      withholds_error_message: true,
    },
  },
  {name: 'hydrogen dev', family: 'COMMAND_FAMILY_HYDROGEN', public: {project_type: 'node'}},
  {name: 'auth login', family: 'COMMAND_FAMILY_AUTH', public: {}},
  {
    name: 'doc fetch',
    family: 'COMMAND_FAMILY_DOC',
    detail: 'doc_fetch_details',
    public: {},
    sensitive: {args: '--url=https://example.com/docs/api/admin?version=1'},
  },
  {name: 'doc search', family: 'COMMAND_FAMILY_DOC', public: {}, sensitive: {args: 'webhooks'}},
  {name: 'organization list', family: 'COMMAND_FAMILY_ORGANIZATION', public: {}},
  {name: 'config autoupgrade on', family: 'COMMAND_FAMILY_CONFIG', public: {cmd_all_topic: 'config autoupgrade'}},
  {name: 'version', family: 'COMMAND_FAMILY_OTHER', public: {cmd_all_topic: undefined}},
  {
    name: 'create-app',
    family: 'COMMAND_FAMILY_OTHER',
    detail: 'app_init_details',
    public: {cmd_all_topic: undefined, cmd_create_app_template: 'reactRouter'},
  },
]

export const sampleAuthMethods: {authMethod?: string; enumName: string; userId: string; token: boolean}[] = [
  {authMethod: 'none', enumName: 'AUTH_METHOD_NONE', userId: 'unknown', token: false},
  {authMethod: 'device_auth', enumName: 'AUTH_METHOD_DEVICE_AUTH', userId: accountUserId, token: false},
  {authMethod: 'partners_token', enumName: 'AUTH_METHOD_PARTNERS_TOKEN', userId: nonRandomUserId, token: true},
  {
    authMethod: 'service_account_token',
    enumName: 'AUTH_METHOD_SERVICE_ACCOUNT_TOKEN',
    userId: nonRandomUserId,
    token: true,
  },
  {authMethod: 'theme_access_token', enumName: 'AUTH_METHOD_THEME_ACCESS_TOKEN', userId: nonRandomUserId, token: true},
  {authMethod: 'custom_app_token', enumName: 'AUTH_METHOD_CUSTOM_APP_TOKEN', userId: nonRandomUserId, token: true},
  {authMethod: undefined, enumName: 'AUTH_METHOD_UNSPECIFIED', userId: 'unknown', token: false},
]

export function sampleCommandSource(
  command: (typeof sampleCommands)[number],
  auth: (typeof sampleAuthMethods)[number],
  overrides: Partial<CommandEventSource['public']> = {},
  sensitiveOverrides: Partial<CommandEventSource['sensitive']> = {},
): CommandEventSource {
  const source = commandEventSource(
    {
      command: command.name,
      cmd_all_topic: command.name.split(' ').length > 1 ? command.name.split(' ')[0] : undefined,
      cmd_dev_tunnel_type: undefined,
      env_auth_method: auth.authMethod,
      user_id: auth.userId,
      env_ci: false,
      env_package_manager: 'pnpm',
      env_is_global: true,
      env_auto_upgrade_enabled: true,
      cmd_all_launcher: 'pnpm',
      cmd_all_plugin: '@shopify/app',
      cmd_all_verbose: false,
      ...command.public,
      ...overrides,
    },
    {
      env_shopify_variables: JSON.stringify({
        SHOPIFY_CLI_AGENT_DETECTION: 'detected',
        SHOPIFY_CLI_AGENT_INFO: 'n:sample-agent|v:1.2.3|p:sample-provider',
        SHOPIFY_CLI_AGENT_IDS: 's:session-1|r:run-1|i:instance-1',
      }),
      env_plugin_installed_all: JSON.stringify(['@shopify/cli']),
      ...command.sensitive,
      ...sensitiveOverrides,
    },
  )
  const eventCollector = auth.token
    ? {
        user_id_kind: 'credential' as const,
        credential_auth_method: auth.authMethod as EventCollectorOnlyData['credential_auth_method'],
        ...command.eventCollector,
      }
    : command.eventCollector
  return eventCollector ? {...source, eventCollector} : source
}

/**
 * An app dev failure in which every text and list is longer than the event allows.
 *
 * @returns The command analytics payload.
 */
export function overBoundsCommandSource(): CommandEventSource {
  const long = (length: number) => 'x'.repeat(length + 10)
  const source = sampleCommandSource(
    sampleCommands[0]!,
    sampleAuthMethods[1]!,
    {
      command: `app ${long(128)}`,
      cmd_all_topic: `app ${long(128)}`,
      api_key: long(255),
      store_domain: long(255),
      project_type: long(32),
      cmd_all_last_graphql_request_id: long(128),
      request_ids: Array.from({length: 120}, () => long(128)),
      uname: `${long(32)} ${long(32)}`,
      env_shell: long(64),
      env_plugin_installed_shopify: JSON.stringify(Array.from({length: 60}, () => long(128))),
      app_scopes: JSON.stringify(Array.from({length: 510}, (_, index) => `${long(128)}${index}`)),
      cmd_dev_tunnel_type: long(32),
      success: false,
      cmd_all_exit: 'unexpected_error',
    },
    {
      error_message: '\u00e9'.repeat(5000),
      cmd_dev_tunnel_custom: `https://example.com/${long(2048)}`,
      env_plugin_installed_all: JSON.stringify([
        long(214),
        ...Array.from({length: 110}, (_, index) => `${String(index).padStart(3, '0')}${'x'.repeat(211)}`),
      ]),
    },
  )
  const commandLineFlags = [long(64), ...Array.from({length: 110}, (_, index) => `flag-${index}`)]
  return {...source, eventCollector: {...source.eventCollector, command_line_flags: commandLineFlags}}
}

/**
 * Serializes the command event of a command, as the event collector write sends it.
 *
 * @param source - The command analytics payload.
 * @returns The payload of the event envelope in ProtoJSON, with its `@type`.
 */
export function serializedPayload(source: CommandEventSource): JsonMap {
  const envelope = JSON.parse(JSON.stringify(buildEventEnvelope(source))) as {payload: JsonMap}
  return envelope.payload
}
