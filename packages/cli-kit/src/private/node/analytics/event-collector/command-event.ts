import {bool, isRecord, message, parseJson, text, textList, truncate, uint32, uint64} from './proto-json.js'
import {
  credentialPseudonymId,
  truncatedErrorMessage,
  urlOriginAndPath,
  uuidPattern,
  withheldErrorMessage,
} from './privacy.js'
import {themeDetail} from './theme.js'
import {MONORAIL_COMMAND_TOPIC, type Schemas} from '../../../../public/node/monorail.js'
import {JsonMap} from '../../../common/json.js'
import type {Sensitive} from '../../../../public/node/metadata.js'
import type {AuthMethod, UserIdKind} from '../../session.js'

type MonorailCommandPayload = Schemas[typeof MONORAIL_COMMAND_TOPIC]

/**
 * The command analytics payload. The Monorail write and the event collector write are both built from this payload, so
 * both writes describe the same command run.
 */
export interface CommandEventSource {
  public: MonorailCommandPayload['public'] & {
    cmd_all_exit?: string | null
    env_is_wsl?: boolean | null
    env_build_repository?: string | null
    request_ids?: string[]
  }
  sensitive: MonorailCommandPayload['sensitive']
  eventCollector?: EventCollectorOnlyData
}

/**
 * Data for the event collector only. The data travels with the command analytics payload but never goes to Monorail.
 */
export interface EventCollectorOnlyData {
  /** The random ID for the CLI installation, stored in the CLI's configuration file. */
  device_install_id?: string
  /** The ID of the account signed in to the CLI on the machine, if any. */
  logged_in_user_id?: string
  /** What the command analytics user ID identifies, if known. The kind and ID come from the same decision. */
  user_id_kind?: UserIdKind
  /** For a user ID of kind `credential`: the authentication method of the token variable the ID comes from. */
  credential_auth_method?: AuthMethod
  /** For a command that runs a GraphQL operation: the source and type of the operation, and the flags used. */
  graphql_execute?: Sensitive['graphqlExecute']
  /** `true` when the command's error messages can quote user data. The event then leaves the messages out. */
  withholds_error_message?: boolean
  /** The declared names of the flags that oclif parsed from the command line, without `--` and without values. */
  command_line_flags?: string[]
  /** The declared names of the flags that oclif applied from the environment file, without `--` and without values. */
  environment_file_flags?: string[]
}

const commandFamilies: {[topic: string]: string} = {
  app: 'COMMAND_FAMILY_APP',
  theme: 'COMMAND_FAMILY_THEME',
  store: 'COMMAND_FAMILY_STORE',
  hydrogen: 'COMMAND_FAMILY_HYDROGEN',
  auth: 'COMMAND_FAMILY_AUTH',
  doc: 'COMMAND_FAMILY_DOC',
  organization: 'COMMAND_FAMILY_ORGANIZATION',
  config: 'COMMAND_FAMILY_CONFIG',
}

const exitModes: {[exitMode: string]: string} = {
  ok: 'EXIT_MODE_OK',
  expected_error: 'EXIT_MODE_EXPECTED_ERROR',
  unexpected_error: 'EXIT_MODE_UNEXPECTED_ERROR',
}

const authMethods: {[authMethod: string]: string} = {
  none: 'AUTH_METHOD_NONE',
  device_auth: 'AUTH_METHOD_DEVICE_AUTH',
  partners_token: 'AUTH_METHOD_PARTNERS_TOKEN',
  service_account_token: 'AUTH_METHOD_SERVICE_ACCOUNT_TOKEN',
  theme_access_token: 'AUTH_METHOD_THEME_ACCESS_TOKEN',
  custom_app_token: 'AUTH_METHOD_CUSTOM_APP_TOKEN',
}

const tokenAuthMethods = new Set([
  'AUTH_METHOD_PARTNERS_TOKEN',
  'AUTH_METHOD_SERVICE_ACCOUNT_TOKEN',
  'AUTH_METHOD_THEME_ACCESS_TOKEN',
  'AUTH_METHOD_CUSTOM_APP_TOKEN',
])

const detectionStates: {[state: string]: string} = {
  skipped: 'DETECTION_STATE_SKIPPED',
  detected: 'DETECTION_STATE_DETECTED',
  none: 'DETECTION_STATE_NONE',
  unusable_name: 'DETECTION_STATE_UNUSABLE_NAME',
  failed: 'DETECTION_STATE_FAILED',
}

/**
 * Builds the command event in ProtoJSON from the command analytics payload.
 *
 * @param source - The command analytics payload.
 * @returns The command event.
 */
export function buildCliCommandEvent(source: CommandEventSource): JsonMap {
  const data = source.public
  const commandFamily = commandFamilies[data.cmd_all_topic?.split(' ')[0] ?? ''] ?? 'COMMAND_FAMILY_OTHER'
  const authMethod = eventAuthMethod(source)
  const errorMessage = source.eventCollector?.withholds_error_message
    ? withheldErrorMessage(source.sensitive.error_message)
    : truncatedErrorMessage(source.sensitive.error_message)

  return {
    command_family: commandFamily,
    command: text(data.command, 128),
    command_topic: text(data.cmd_all_topic, 128),
    succeeded: data.success,
    exit_mode: exitModes[data.cmd_all_exit ?? ''] ?? 'EXIT_MODE_UNSPECIFIED',
    error_message: errorMessage,
    started_at: new Date(data.time_start).toISOString(),
    duration_ms: uint64(data.total_time),
    network_duration_ms: uint64(data.cmd_all_timing_network_ms),
    prompt_duration_ms: uint64(data.cmd_all_timing_prompts_ms),
    active_duration_ms: uint64(data.cmd_all_timing_active_ms),
    is_employee: data.is_employee,
    auth_method: authMethod,
    // The schema accepts a credential pseudonym only beside a token auth method.
    credential_pseudonym_id:
      source.eventCollector?.user_id_kind === 'credential' &&
      tokenAuthMethods.has(authMethod) &&
      data.user_id &&
      !uuidPattern.test(data.user_id)
        ? credentialPseudonymId(data.user_id)
        : undefined,
    api_key: text(data.api_key, 255),
    store_domain: text(data.store_domain, 255),
    store_domain_validated: bool(data.store_fqdn_validated),
    project_type: text(data.project_type, 32),
    last_graphql_request_id: text(data.cmd_all_last_graphql_request_id, 128),
    graphql_request_ids: textList(data.request_ids, 100, 128),
    runtime: runtime(data),
    environment: environment(data, source.sensitive),
    invocation: invocation(data),
    agent: agent(source.sensitive.env_shopify_variables),
    auto_upgrade: autoUpgrade(data),
    app_project: appProject(data),
    app_command: appCommand(data),
    flags: commandFlags(source.eventCollector),
    ...commandDetail(source, commandFamily),
  }
}

/**
 * Returns the auth method of the command event.
 *
 * A user ID of kind `credential` comes from a token variable, so the event reports the authentication method of that
 * token. The payload's `env_auth_method` can differ: with a cached login, it stays `device_auth` until a token exchange
 * succeeds, but the user ID comes from the token from the start of the command.
 *
 * @param source - The command analytics payload.
 * @returns The auth method, as the name of a value of the schema's `AuthMethod` enum.
 */
function eventAuthMethod(source: CommandEventSource): string {
  const eventCollector = source.eventCollector
  const method =
    eventCollector?.user_id_kind === 'credential' && eventCollector.credential_auth_method
      ? eventCollector.credential_auth_method
      : source.public.env_auth_method
  return authMethods[method ?? ''] ?? 'AUTH_METHOD_UNSPECIFIED'
}

export type PublicData = CommandEventSource['public']
type SensitiveData = CommandEventSource['sensitive']
interface DetailBranch {
  [field: string]: JsonMap
}

function runtime(data: PublicData): JsonMap {
  const [osPlatform, cpuArchitecture] = splitOnce(data.uname, ' ')
  return {
    cli_version: text(data.cli_version, 32),
    node_version: text(data.node_version, 32),
    os_platform: text(osPlatform, 32),
    cpu_architecture: text(cpuArchitecture, 32),
  }
}

function environment(data: PublicData, sensitive: SensitiveData): JsonMap | undefined {
  return message({
    is_ci: data.env_ci ?? undefined,
    ci_platform: text(data.env_ci_platform, 64),
    // A shell path can name the user's home directory.
    shell: text(data.env_shell?.split(/[/\\]/).pop(), 64),
    web_ide: text(data.env_web_ide, 64),
    cloud: text(data.env_cloud, 64),
    package_manager: text(data.env_package_manager, 32),
    install_package_manager: text(data.env_install_package_manager, 32),
    package_manager_workspaces: bool(data.env_package_manager_workspaces),
    is_global_install: bool(data.env_is_global),
    is_wsl: bool(data.env_is_wsl),
    build_repository: text(data.env_build_repository, 128),
    custom_plugin_installed: bool(data.env_plugin_installed_any_custom),
    shopify_plugins: textList(parseJson(data.env_plugin_installed_shopify), 50, 128),
    installed_plugins: installedPlugins(sensitive.env_plugin_installed_all),
  })
}

function invocation(data: PublicData): JsonMap | undefined {
  return message({
    launcher: text(data.cmd_all_launcher, 32),
    alias_used: text(data.cmd_all_alias_used, 128),
    plugin: text(data.cmd_all_plugin, 128),
    path_override_used: bool(data.cmd_all_path_override),
    path_override_hash: text(data.cmd_all_path_override_hash, 128),
    verbose_used: bool(data.cmd_all_verbose),
    force_used: bool(data.cmd_all_force),
  })
}

function agent(shopifyVariables: string | null | undefined): JsonMap | undefined {
  const variables = parseJson(shopifyVariables)
  if (!isRecord(variables)) return undefined
  const variable = (name: string) => {
    const value = variables[name]
    return typeof value === 'string' ? value : undefined
  }
  const info = packedTags(variable('SHOPIFY_CLI_AGENT_INFO'))
  const ids = packedTags(variable('SHOPIFY_CLI_AGENT_IDS'))

  return {
    invoked_by: text(variable('SHOPIFY_INVOKED_BY'), 128),
    agent_name: text(variable('SHOPIFY_CLI_AGENT') ?? info.n, 128),
    agent_version: text(variable('SHOPIFY_CLI_AGENT_VERSION') ?? info.v, 64),
    agent_provider: text(variable('SHOPIFY_CLI_AGENT_PROVIDER') ?? info.p, 128),
    agent_session_id: text(variable('SHOPIFY_CLI_AGENT_SESSION_ID') ?? ids.s, 128),
    agent_run_id: text(variable('SHOPIFY_CLI_AGENT_RUN_ID') ?? ids.r, 128),
    agent_instance_id: text(ids.i, 128),
    detection_state: detectionStates[variable('SHOPIFY_CLI_AGENT_DETECTION') ?? ''] ?? 'DETECTION_STATE_UNSPECIFIED',
  }
}

function autoUpgrade(data: PublicData): JsonMap | undefined {
  return message({
    enabled: bool(data.env_auto_upgrade_enabled),
    accepted: bool(data.env_auto_upgrade_accepted),
    skipped_reason: text(data.env_auto_upgrade_skipped_reason, 64),
    succeeded: bool(data.env_auto_upgrade_success),
  })
}

function appProject(data: PublicData): JsonMap | undefined {
  if (data.app_extensions_count === undefined || data.app_extensions_count === null) return undefined
  const breakdown = parseJson(data.app_extensions_breakdown)
  const extensionBreakdown = isRecord(breakdown)
    ? Object.keys(breakdown)
        .sort()
        .slice(0, 200)
        .map((type) => ({type: text(type, 128), count: uint32(breakdown[type])}))
    : undefined

  return {
    extension_count: uint32(data.app_extensions_count),
    function_extension_count: uint32(data.app_extensions_function_count),
    theme_extension_count: uint32(data.app_extensions_theme_count),
    ui_extension_count: uint32(data.app_extensions_ui_count),
    extensions_custom_layout: bool(data.app_extensions_custom_layout),
    function_extensions_custom_layout: bool(data.app_extensions_function_custom_layout),
    theme_extensions_custom_layout: bool(data.app_extensions_theme_custom_layout),
    ui_extensions_custom_layout: bool(data.app_extensions_ui_custom_layout),
    extension_breakdown: extensionBreakdown,
    web_backend_count: uint32(data.app_web_backend_count),
    web_frontend_count: uint32(data.app_web_frontend_count),
    web_custom_layout: bool(data.app_web_custom_layout),
    web_framework: text(data.app_web_framework, 64),
    name_hash: text(data.app_name_hash, 128),
    path_hash: text(data.app_path_hash, 128),
    access_scopes: textList(parseJson(data.app_scopes), 500, 128),
  }
}

function appCommand(data: PublicData): JsonMap | undefined {
  const configs = parseJson(data.cmd_app_all_configs_clients)
  return message({
    reset_used: bool(data.cmd_app_reset_used),
    dependency_installation_skipped: bool(data.cmd_app_dependency_installation_skipped),
    deployment_mode: text(data.cmd_app_deployment_mode, 32),
    api_key_deprecation_warning_displayed: bool(data.cmd_app_warning_api_key_deprecation_displayed),
    linked_config_used: bool(data.cmd_app_linked_config_used),
    linked_config_source: text(data.cmd_app_linked_config_source, 32),
    linked_config_git_tracked: bool(data.cmd_app_linked_config_git_tracked),
    linked_config_uses_cli_managed_urls: bool(data.cmd_app_linked_config_uses_cli_managed_urls),
    available_config_count: isRecord(configs) ? Object.keys(configs).length : undefined,
    extensions_binary_from_source: bool(data.cmd_extensions_binary_from_source),
    config_files: isRecord(configs) ? configFiles(configs, data.cmd_app_linked_config_name) : undefined,
  })
}

// The files are sorted by name, so the schema's limit of 1,000 files keeps the same files on every run.
function configFiles(
  configs: {[fileName: string]: unknown},
  linkedConfigName: string | null | undefined,
): JsonMap[] | undefined {
  const files = Object.entries(configs)
    .sort(([first], [second]) => compareCodeUnits(first, second))
    .slice(0, 1000)
    .map(([fileName, clientId]) => ({
      file_name: truncate(fileName, 128),
      client_id: typeof clientId === 'string' ? text(clientId, 64) : undefined,
      linked: fileName === linkedConfigName,
    }))
  return files.length > 0 ? files : undefined
}

// The name rules of npm for a new package: lowercase URL-safe characters, with an optional scope.
const npmPackageNamePattern = /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/

/**
 * Returns the names of the installed plugins that are valid npm package names, of up to 214 characters. A plugin's name
 * comes from its `package.json`, and a linked plugin's `package.json` can hold any text.
 *
 * @param value - The plugin names, as a JSON array.
 * @returns The first 100 valid names.
 */
function installedPlugins(value: string | null | undefined): string[] | undefined {
  const names = parseJson(value)
  if (!Array.isArray(names)) return undefined
  const packageNames = names.filter(
    (name): name is string => typeof name === 'string' && name.length <= 214 && npmPackageNamePattern.test(name),
  )
  return textList(packageNames, 100, 214)
}

/**
 * Returns the flags that the command received: the command line flags first, then the flags that the command applied
 * from its environment file. oclif parsed both, so each name is a flag that the command declares, and the event never
 * reads the command line or the environment file. The schema allows names of up to 64 characters, and a name that is
 * longer is left out, because a cut name names no flag.
 *
 * @param data - The data for the event collector only.
 * @returns The first 100 flags, in the order that the command received them.
 */
function commandFlags(data: EventCollectorOnlyData | undefined): JsonMap[] | undefined {
  const flags = [
    ...flagNames(data?.command_line_flags).map((name) => ({name, source: 'FLAG_SOURCE_ARGV'})),
    ...flagNames(data?.environment_file_flags).map((name) => ({name, source: 'FLAG_SOURCE_ENVIRONMENT_FILE'})),
  ].filter(({name}) => name.length <= 64)
  return flags.length > 0 ? flags.slice(0, 100) : undefined
}

function flagNames(names: unknown): string[] {
  if (!Array.isArray(names)) return []
  return names.filter((name): name is string => typeof name === 'string' && name.length > 0).map((name) => `--${name}`)
}

// The schema allows only one command detail, which must match the command family. The function returns the first
// detail in the list that has data. The GraphQL execute detail comes first, because only the execute commands record
// it, and an app execute command can also have data for the app details after it.
function commandDetail(source: CommandEventSource, commandFamily: string): DetailBranch {
  const data = source.public
  const isApp = commandFamily === 'COMMAND_FAMILY_APP'
  const branches: [boolean, string, JsonMap | undefined][] = [
    [isApp || commandFamily === 'COMMAND_FAMILY_STORE', 'graphql_execute_details', graphqlExecuteDetail(source)],
    [isApp, 'app_dev_details', appDevDetail(source)],
    [isApp, 'app_deploy_details', appDeployDetail(data)],
    [isApp, 'app_generate_extension_details', appGenerateExtensionDetail(data)],
    [isApp || commandFamily === 'COMMAND_FAMILY_OTHER', 'app_init_details', appInitDetail(data)],
    [isApp, 'app_config_validate_details', appConfigValidateDetail(data)],
    [isApp, 'app_security_details', appSecurityDetail(data)],
    [commandFamily === 'COMMAND_FAMILY_THEME', 'theme_details', themeDetail(data)],
    [commandFamily === 'COMMAND_FAMILY_DOC', 'doc_fetch_details', docFetchDetail(source)],
  ]
  const branch = branches.find(([allowed, , detail]) => allowed && detail !== undefined)
  return branch?.[2] ? {[branch[1]]: branch[2]} : {}
}

function appDevDetail(source: CommandEventSource): JsonMap | undefined {
  const data = source.public
  return message({
    tunnel_type: text(data.cmd_dev_tunnel_type, 32),
    custom_tunnel_hash: text(data.cmd_dev_tunnel_custom_hash, 128),
    urls_updated: bool(data.cmd_dev_urls_updated),
    preview_url_opened: bool(data.cmd_dev_preview_url_opened),
    graphiql_opened: bool(data.cmd_dev_graphiql_opened),
    dev_preview_toggle_used: bool(data.cmd_dev_dev_preview_toggle_used),
    // Send only the origin and path because tunnel URLs can contain tokens in the query string.
    custom_tunnel_url: urlOriginAndPath(source.sensitive.cmd_dev_tunnel_custom),
  })
}

function appDeployDetail(data: PublicData): JsonMap | undefined {
  return message({
    message_flag_used: bool(data.cmd_deploy_flag_message_used),
    version_flag_used: bool(data.cmd_deploy_flag_version_used),
    source_url_flag_used: bool(data.cmd_deploy_flag_source_url_used),
    new_registrations: uint32(data.cmd_deploy_confirm_new_registrations),
    updated_registrations: uint32(data.cmd_deploy_confirm_updated_registrations),
    removed_registrations: uint32(data.cmd_deploy_confirm_removed_registrations),
    deploy_confirm_cancelled: bool(data.cmd_deploy_confirm_cancelled),
    confirm_duration_ms: uint64(data.cmd_deploy_confirm_time_to_complete_ms),
    upgrade_to_unified_prompt_displayed: bool(data.cmd_deploy_prompt_upgrade_to_unified_displayed),
    upgrade_to_unified_prompt_response: text(data.cmd_deploy_prompt_upgrade_to_unified_response, 32),
    confirm_include_config_used: bool(data.cmd_deploy_confirm_include_config_used),
    include_config_used: bool(data.cmd_deploy_include_config_used),
    config_sections: textList(parseJson(data.cmd_deploy_config_modules_breakdown), 200, 128),
    config_sections_updated: textList(parseJson(data.cmd_deploy_config_modules_updated), 200, 128),
    config_sections_added: textList(parseJson(data.cmd_deploy_config_modules_added), 200, 128),
    config_sections_deleted: textList(parseJson(data.cmd_deploy_config_modules_deleted), 200, 128),
    release_confirm_cancelled: bool(data.cmd_release_confirm_cancelled),
  })
}

function appGenerateExtensionDetail(data: PublicData): JsonMap | undefined {
  return message({
    extension_type: text(data.cmd_scaffold_type, 128),
    type_category: text(data.cmd_scaffold_type_category, 64),
    type_owner: text(data.cmd_scaffold_type_owner, 64),
    type_gated: bool(data.cmd_scaffold_type_gated),
    required_auth: bool(data.cmd_scaffold_required_auth),
    template_flavor: text(data.cmd_scaffold_template_flavor, 64),
    template_custom: bool(data.cmd_scaffold_template_custom),
    used_prompts_for_type: bool(data.cmd_scaffold_used_prompts_for_type),
  })
}

function appInitDetail(data: PublicData): JsonMap | undefined {
  return message({
    template: text(data.cmd_create_app_template, 128),
    template_url: urlOriginAndPath(data.cmd_create_app_template_url),
  })
}

function appConfigValidateDetail(data: PublicData): JsonMap | undefined {
  return message({
    json_output: bool(data.cmd_app_validate_json),
    valid: bool(data.cmd_app_validate_valid),
    issue_count: uint32(data.cmd_app_validate_issue_count),
    file_count: uint32(data.cmd_app_validate_file_count),
  })
}

function appSecurityDetail(data: PublicData): JsonMap | undefined {
  return message({
    findings_count: uint32(data.num_security_findings),
    resolved_findings_count: uint32(data.num_security_findings_resolved),
  })
}

function docFetchDetail(source: CommandEventSource): JsonMap | undefined {
  if (source.public.command !== 'doc fetch') return undefined
  const args = source.sensitive.args.split(' ')
  const flagIndex = args.findIndex((arg) => arg === '--url' || arg.startsWith('--url='))
  if (flagIndex === -1) return undefined
  const flag = args[flagIndex] ?? ''
  const value = flag === '--url' ? args[flagIndex + 1] : flag.slice('--url='.length)
  if (!value || !URL.canParse(value)) return undefined
  return message({url_path: text(new URL(value).pathname, 1024)})
}

const operationTypes = new Map([
  ['query', 'OPERATION_TYPE_QUERY'],
  ['mutation', 'OPERATION_TYPE_MUTATION'],
  ['unknown', 'OPERATION_TYPE_UNKNOWN'],
])

const querySources = new Map([
  ['inline', 'QUERY_SOURCE_INLINE'],
  ['file', 'QUERY_SOURCE_FILE'],
])

function graphqlExecuteDetail(source: CommandEventSource): JsonMap | undefined {
  const detail: unknown = source.eventCollector?.graphql_execute
  if (!isRecord(detail)) return undefined
  return message({
    operation_type: typeof detail.operation_type === 'string' ? operationTypes.get(detail.operation_type) : undefined,
    query_source: typeof detail.query_source === 'string' ? querySources.get(detail.query_source) : undefined,
    allow_mutations_flag_used:
      typeof detail.allow_mutations_flag_used === 'boolean' ? detail.allow_mutations_flag_used : undefined,
    variables_used: typeof detail.variables_used === 'boolean' ? detail.variables_used : undefined,
  })
}

// Compares UTF-16 code units. A locale-aware comparison can order text differently on different machines.
function compareCodeUnits(first: string, second: string): number {
  if (first === second) return 0
  return first < second ? -1 : 1
}

function splitOnce(value: string, separator: string): [string, string | undefined] {
  const index = value.indexOf(separator)
  return index === -1 ? [value, undefined] : [value.slice(0, index), value.slice(index + separator.length)]
}

// Agent tags use `key:value` pairs separated by `|`.
function packedTags(value: string | undefined): {[tag: string]: string} {
  const tags: {[tag: string]: string} = {}
  for (const pair of value?.split('|') ?? []) {
    const [key, tagValue] = splitOnce(pair, ':')
    if (key && tagValue) tags[key] = tagValue
  }
  return tags
}
