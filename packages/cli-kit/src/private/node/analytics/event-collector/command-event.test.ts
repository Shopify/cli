import {buildCliCommandEvent, type CommandEventSource, type EventCollectorOnlyData} from './command-event.js'
import {
  nonRandomUserId,
  accountUserId,
  commandEventSource,
  sampleCommands,
  sampleAuthMethods,
  sampleCommandSource,
  serializedPayload,
  overBoundsCommandSource,
} from './test-helpers.js'
import {Flags, Parser} from '@oclif/core'
import {describe, expect, test, vi} from 'vitest'

vi.mock('../../../../public/node/http.js')

describe('buildCliCommandEvent', () => {
  test('builds the event from the analytics payload', () => {
    // When
    const event = buildCliCommandEvent(commandEventSource())

    // Then
    expect(JSON.parse(JSON.stringify(event))).toEqual({
      command_family: 'COMMAND_FAMILY_APP',
      command: 'app dev',
      command_topic: 'app',
      succeeded: true,
      exit_mode: 'EXIT_MODE_OK',
      started_at: '2026-01-01T00:00:00.000Z',
      duration_ms: '1200',
      network_duration_ms: '300',
      active_duration_ms: '900',
      is_employee: false,
      auth_method: 'AUTH_METHOD_DEVICE_AUTH',
      graphql_request_ids: ['request-1', 'request-2'],
      runtime: {cli_version: '3.80.0', node_version: '22.12.0', os_platform: 'darwin', cpu_architecture: 'arm64'},
      environment: {shell: 'zsh', shopify_plugins: ['@shopify/app', '@shopify/theme']},
      agent: {detection_state: 'DETECTION_STATE_NONE'},
      app_dev_details: {tunnel_type: 'cloudflare'},
    })
  })

  test('keeps an empty error message on a failure', () => {
    // Given
    const source = commandEventSource({success: false, cmd_all_exit: 'expected_error'}, {error_message: ''})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.error_message).toBe('')
  })

  test('sends an active duration of 0 when the overlapping sub-timers exceed the total time', () => {
    // Given
    const source = commandEventSource({cmd_all_timing_active_ms: -250})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.active_duration_ms).toBe('0')
  })

  test('leaves the active duration out when the command did not record it', () => {
    // Given
    const source = commandEventSource({cmd_all_timing_active_ms: undefined})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(JSON.parse(JSON.stringify(event))).not.toHaveProperty('active_duration_ms')
  })

  test('sends the credential pseudonym only for a user ID of kind credential', () => {
    // Given
    const tokenSource: CommandEventSource = {
      ...commandEventSource({env_auth_method: 'partners_token', user_id: nonRandomUserId}),
      eventCollector: {user_id_kind: 'credential'},
    }
    const accountSource: CommandEventSource = {
      ...commandEventSource({env_auth_method: 'device_auth', user_id: accountUserId}),
      eventCollector: {user_id_kind: 'account'},
    }
    const unknownKindSource = commandEventSource({env_auth_method: 'partners_token', user_id: nonRandomUserId})

    // When
    const tokenEvent = buildCliCommandEvent(tokenSource)
    const accountEvent = buildCliCommandEvent(accountSource)
    const unknownKindEvent = buildCliCommandEvent(unknownKindSource)

    // Then
    expect(tokenEvent.credential_pseudonym_id).toBe('11111111-2222-3333-4444-555555555555')
    expect(accountEvent.credential_pseudonym_id).toBeUndefined()
    expect(unknownKindEvent.credential_pseudonym_id).toBeUndefined()
  })

  test('sends the token auth method and the credential pseudonym when a cached login sets the auth method', () => {
    // Given
    const source: CommandEventSource = {
      ...commandEventSource({env_auth_method: 'device_auth', user_id: nonRandomUserId, success: false}),
      eventCollector: {user_id_kind: 'credential', credential_auth_method: 'partners_token'},
    }

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.auth_method).toBe('AUTH_METHOD_PARTNERS_TOKEN')
    expect(event.credential_pseudonym_id).toBe('11111111-2222-3333-4444-555555555555')
  })

  test('sends no credential pseudonym beside an auth method that is not a token', () => {
    // Given
    const source: CommandEventSource = {
      ...commandEventSource({env_auth_method: 'device_auth', user_id: nonRandomUserId}),
      eventCollector: {user_id_kind: 'credential'},
    }

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.auth_method).toBe('AUTH_METHOD_DEVICE_AUTH')
    expect(event.credential_pseudonym_id).toBeUndefined()
  })

  test('reports the token auth method only for a user ID of kind credential', () => {
    // Given
    const source: CommandEventSource = {
      ...commandEventSource({env_auth_method: 'device_auth', user_id: accountUserId}),
      eventCollector: {user_id_kind: 'account', credential_auth_method: 'partners_token'},
    }

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.auth_method).toBe('AUTH_METHOD_DEVICE_AUTH')
  })

  test('sends only the path of a fetched documentation page', () => {
    // Given
    const source = commandEventSource(
      {command: 'doc fetch', cmd_all_topic: 'doc', cmd_dev_tunnel_type: undefined},
      {args: '--url https://example.com/docs/api?version=1#top'},
    )

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.command_family).toBe('COMMAND_FAMILY_DOC')
    expect(event.doc_fetch_details).toEqual({url_path: '/docs/api'})
  })

  test('drops a command detail that does not belong to the command family', () => {
    // Given
    const source = commandEventSource({command: 'theme dev', cmd_all_topic: 'theme'})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.command_family).toBe('COMMAND_FAMILY_THEME')
    expect(event.app_dev_details).toBeUndefined()
  })
})

describe('the configuration files of an app', () => {
  test('lists each configuration file by name with its client ID, and marks the linked one', () => {
    // Given
    const source = commandEventSource({
      cmd_app_all_configs_clients: JSON.stringify({
        'shopify.app.toml': 'client-id-default',
        'shopify.app.staging.toml': 'client-id-staging',
        'shopify.app.production.toml': 'client-id-production',
      }),
      cmd_app_linked_config_name: 'shopify.app.staging.toml',
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.app_command).toEqual({
      available_config_count: 3,
      config_files: [
        {file_name: 'shopify.app.production.toml', client_id: 'client-id-production', linked: false},
        {file_name: 'shopify.app.staging.toml', client_id: 'client-id-staging', linked: true},
        {file_name: 'shopify.app.toml', client_id: 'client-id-default', linked: false},
      ],
    })
  })

  test('marks no file as linked when the command used no linked configuration', () => {
    // Given
    const source = commandEventSource({
      cmd_app_all_configs_clients: JSON.stringify({'shopify.app.toml': 'client-id-default'}),
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.app_command).toEqual({
      available_config_count: 1,
      config_files: [{file_name: 'shopify.app.toml', client_id: 'client-id-default', linked: false}],
    })
  })

  test('counts no configuration files and lists none for an app without any', () => {
    // Given
    const source = commandEventSource({cmd_app_all_configs_clients: JSON.stringify({})})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.app_command).toEqual({available_config_count: 0})
  })

  test.each([
    ['is not JSON', '{not json'],
    ['is a list', JSON.stringify(['shopify.app.toml'])],
    ['is a string', JSON.stringify('shopify.app.toml')],
    ['is null', 'null'],
  ])('sends neither the count nor the files when the recorded list %s', (_, configs) => {
    // Given
    const source = commandEventSource({cmd_app_all_configs_clients: configs, cmd_app_linked_config_used: true})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.app_command).toEqual({linked_config_used: true})
  })

  test('sends a file without a client ID when the recorded client ID is not text', () => {
    // Given
    const source = commandEventSource({
      cmd_app_all_configs_clients: JSON.stringify({'shopify.app.toml': 42, 'shopify.app.dev.toml': ''}),
      cmd_app_linked_config_name: 'shopify.app.toml',
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(JSON.parse(JSON.stringify(event.app_command))).toEqual({
      available_config_count: 2,
      config_files: [
        {file_name: 'shopify.app.dev.toml', linked: false},
        {file_name: 'shopify.app.toml', linked: true},
      ],
    })
  })

  test('keeps the first 1,000 files by name, and counts them all', () => {
    // Given
    const fileName = (index: number) => `shopify.app.${String(index).padStart(4, '0')}.toml`
    const configs = Object.fromEntries(
      Array.from({length: 1010}, (_, index) => [fileName(1009 - index), `client-id-${index}`]),
    )
    const source = commandEventSource({
      cmd_app_all_configs_clients: JSON.stringify(configs),
      cmd_app_linked_config_name: fileName(1005),
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    const appCommand = event.app_command as {
      available_config_count: number
      config_files: {file_name: string; linked: boolean}[]
    }
    expect(appCommand.available_config_count).toBe(1010)
    expect(appCommand.config_files).toHaveLength(1000)
    expect(appCommand.config_files[0]?.file_name).toBe(fileName(0))
    expect(appCommand.config_files[999]?.file_name).toBe(fileName(999))
    expect(appCommand.config_files.some((file) => file.linked)).toBe(false)
  })

  test('truncates file names and client IDs to the bounds of the schema, and still marks the linked file', () => {
    // Given
    const longName = `shopify.app.${'\u00e9'.repeat(200)}.toml`
    const source = commandEventSource({
      cmd_app_all_configs_clients: JSON.stringify({[longName]: '\u00e9'.repeat(100)}),
      cmd_app_linked_config_name: longName,
    })

    // When
    const event = buildCliCommandEvent(source)

    // Then
    const [file] = (event.app_command as {config_files: {file_name: string; client_id: string; linked: boolean}[]})
      .config_files
    expect([...file!.file_name]).toHaveLength(128)
    expect([...file!.client_id]).toHaveLength(64)
    expect(file!.linked).toBe(true)
  })
})

describe('the flags of a command', () => {
  const themePush = {command: 'theme push', cmd_all_topic: 'theme', cmd_dev_tunnel_type: undefined}
  const argv = (name: string) => ({name, source: 'FLAG_SOURCE_ARGV'})
  const environmentFile = (name: string) => ({name, source: 'FLAG_SOURCE_ENVIRONMENT_FILE'})
  const withFlags = (
    eventCollector: EventCollectorOnlyData,
    sensitiveData: Partial<CommandEventSource['sensitive']> = {},
  ): CommandEventSource => ({...commandEventSource(themePush, sensitiveData), eventCollector})

  test('sends the names of the flags that oclif parsed, command line flags first, and never a value', () => {
    // Given
    const source = withFlags(
      {command_line_flags: ['path', 'environment', 'force'], environment_file_flags: ['store', 'password', 'ignore']},
      {
        args: '--path ./sample-theme -e sample-environment -f',
        cmd_all_environment_flags: JSON.stringify({
          store: 'sample-store.myshopify.com',
          password: 'sample-password-value',
          ignore: ['templates/sample.json'],
        }),
      },
    )

    // When
    const payload = serializedPayload(source)

    // Then
    expect(payload.flags).toEqual([
      argv('--path'),
      argv('--environment'),
      argv('--force'),
      environmentFile('--store'),
      environmentFile('--password'),
      environmentFile('--ignore'),
    ])
    expect(JSON.stringify(payload)).not.toMatch(
      /sample-theme|sample-environment|sample-store|sample-password-value|templates/,
    )
  })

  test('never reads flag names from the command line or from the environment file', () => {
    // Given
    const source = commandEventSource(
      {command: 'store execute', cmd_all_topic: 'store', cmd_dev_tunnel_type: undefined},
      {
        args: '--query query { -x --name -- } --verbose --allow-mutations',
        cmd_all_environment_flags: JSON.stringify({store: 'sample-store.myshopify.com', 'sample-key': true}),
      },
    )

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.flags).toBeUndefined()
  })

  test('keeps the first 100 flags, and leaves out a name longer than the 64 characters that the schema allows', () => {
    // Given
    const longestName = 'a'.repeat(62)
    const tooLongName = 'b'.repeat(63)
    const names = Array.from({length: 120}, (_, index) => `flag-${index}`)
    const source = withFlags({command_line_flags: [tooLongName, longestName, ...names]})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.flags).toEqual([argv(`--${longestName}`), ...names.slice(0, 99).map((name) => argv(`--${name}`))])
  })

  test.each([
    ['no flag', {}],
    ['empty lists of flag names', {command_line_flags: [], environment_file_flags: []}],
    ['flag names that are not lists', {command_line_flags: 'path', environment_file_flags: {store: true}}],
    ['flag names that are not text', {command_line_flags: [1, null, ''], environment_file_flags: [true]}],
  ])('leaves the flags unset for a command with %s', (_, eventCollector) => {
    // Given
    const source = withFlags(eventCollector as EventCollectorOnlyData)

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.flags).toBeUndefined()
  })
})

describe('the installed plugins', () => {
  test('sends the names of all installed plugins', () => {
    // Given
    const plugins = ['@shopify/cli', '@shopify/theme', 'sample-custom-plugin']
    const source = commandEventSource({}, {env_plugin_installed_all: JSON.stringify(plugins)})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.environment).toEqual({
      shell: 'zsh',
      shopify_plugins: ['@shopify/app', '@shopify/theme'],
      installed_plugins: plugins,
    })
  })

  test('leaves out the names that are not valid npm package names', () => {
    // Given
    const longestName = 'a'.repeat(214)
    const plugins = [
      '@shopify/cli',
      'sample-custom-plugin',
      longestName,
      `${longestName}b`,
      'Sample Plugin',
      '/sample/path/plugin',
      '@sample-scope/',
      '.sample-plugin',
      42,
    ]
    const source = commandEventSource({}, {env_plugin_installed_all: JSON.stringify(plugins)})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.environment).toMatchObject({installed_plugins: ['@shopify/cli', 'sample-custom-plugin', longestName]})
  })

  test('leaves the installed plugins unset when it cannot read them', () => {
    // Given
    const source = commandEventSource({}, {env_plugin_installed_all: 'not JSON'})

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.environment).toEqual({shell: 'zsh', shopify_plugins: ['@shopify/app', '@shopify/theme']})
  })
})

describe('the GraphQL operation of a command', () => {
  function executeSource(
    graphqlExecute: unknown,
    publicData: Partial<CommandEventSource['public']> = {command: 'store execute', cmd_all_topic: 'store'},
  ): CommandEventSource {
    return {
      ...commandEventSource({cmd_dev_tunnel_type: undefined, ...publicData}),
      eventCollector: {graphql_execute: graphqlExecute as EventCollectorOnlyData['graphql_execute']},
    }
  }

  test.each([
    {
      recorded: {
        operation_type: 'query',
        query_source: 'inline',
        allow_mutations_flag_used: false,
        variables_used: false,
      },
      sent: {
        operation_type: 'OPERATION_TYPE_QUERY',
        query_source: 'QUERY_SOURCE_INLINE',
        allow_mutations_flag_used: false,
        variables_used: false,
      },
    },
    {
      recorded: {
        operation_type: 'mutation',
        query_source: 'file',
        allow_mutations_flag_used: true,
        variables_used: true,
      },
      sent: {
        operation_type: 'OPERATION_TYPE_MUTATION',
        query_source: 'QUERY_SOURCE_FILE',
        allow_mutations_flag_used: true,
        variables_used: true,
      },
    },
    {
      recorded: {operation_type: 'unknown', query_source: 'inline'},
      sent: {operation_type: 'OPERATION_TYPE_UNKNOWN', query_source: 'QUERY_SOURCE_INLINE'},
    },
  ])('sends $sent.operation_type from $sent.query_source', ({recorded, sent}) => {
    // When
    const event = buildCliCommandEvent(executeSource(recorded))

    // Then
    expect(JSON.parse(JSON.stringify(event.graphql_execute_details))).toEqual(sent)
  })

  test('leaves the mutations flag unset for a command that does not have it', () => {
    // When
    const event = buildCliCommandEvent(
      executeSource(
        {operation_type: 'query', query_source: 'file', variables_used: true},
        {command: 'app bulk execute', cmd_all_topic: 'app bulk'},
      ),
    )

    // Then
    expect(event.command_family).toBe('COMMAND_FAMILY_APP')
    expect(JSON.parse(JSON.stringify(event.graphql_execute_details))).toEqual({
      operation_type: 'OPERATION_TYPE_QUERY',
      query_source: 'QUERY_SOURCE_FILE',
      variables_used: true,
    })
  })

  test('is sent on an app execute command that also carries data of other app details', () => {
    // Given
    const source = executeSource(
      {operation_type: 'query', query_source: 'inline', variables_used: false},
      {
        command: 'app execute',
        cmd_all_topic: 'app',
        cmd_dev_tunnel_type: 'cloudflare',
        cmd_deploy_flag_message_used: true,
      },
    )

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(JSON.parse(JSON.stringify(event.graphql_execute_details))).toEqual({
      operation_type: 'OPERATION_TYPE_QUERY',
      query_source: 'QUERY_SOURCE_INLINE',
      variables_used: false,
    })
    expect(event.app_dev_details).toBeUndefined()
    expect(event.app_deploy_details).toBeUndefined()
  })

  test.each([
    {name: 'theme', publicData: {command: 'theme dev', cmd_all_topic: 'theme'}},
    {name: 'hydrogen', publicData: {command: 'hydrogen dev', cmd_all_topic: 'hydrogen'}},
    {name: 'other', publicData: {command: 'version', cmd_all_topic: undefined}},
  ])('is not sent on a $name command, whose family the schema does not allow it on', ({publicData}) => {
    // When
    const event = buildCliCommandEvent(executeSource({operation_type: 'query', query_source: 'inline'}, publicData))

    // Then
    expect(event.graphql_execute_details).toBeUndefined()
  })

  test('leaves out values it does not know, as a process of another version could record them', () => {
    // When
    const event = buildCliCommandEvent(
      executeSource({
        operation_type: 'subscription',
        query_source: 'standard-input',
        allow_mutations_flag_used: 'true',
        variables_used: true,
      }),
    )

    // Then
    expect(event.graphql_execute_details).toEqual({variables_used: true})
  })

  test.each([
    {name: 'nothing was recorded', recorded: undefined},
    {name: 'the record is not an object', recorded: 'query'},
    {name: 'no recorded value is usable', recorded: {operation_type: 'constructor', query_source: 'toString'}},
  ])('is not sent when $name', ({recorded}) => {
    // When
    const event = buildCliCommandEvent(executeSource(recorded))

    // Then
    expect(event.graphql_execute_details).toBeUndefined()
  })

  const variablesErrorMessage =
    'Invalid JSON in --variables flag: Unexpected token \'e\', "email=sample-user@example.com" is not valid JSON'
  const variablesValue = '{"email": "sample-user@example.com"}'

  test('withholds the error message of a failed command that withholds it, which can quote its variables', () => {
    // Given
    const source: CommandEventSource = {
      ...commandEventSource(
        {
          command: 'store execute',
          cmd_all_topic: 'store',
          cmd_dev_tunnel_type: undefined,
          success: false,
          cmd_all_exit: 'expected_error',
        },
        {error_message: variablesErrorMessage},
      ),
      eventCollector: {
        graphql_execute: {operation_type: 'query', query_source: 'inline', variables_used: true},
        withholds_error_message: true,
      },
    }

    // When
    const payload = serializedPayload(source)

    // Then
    expect(payload.error_message).toBe('')
    expect(JSON.stringify(payload)).not.toContain('sample-user@example.com')
    expect(source.sensitive.error_message).toBe(variablesErrorMessage)
  })

  test.each([
    {name: 'a withheld error message on a failure', success: false, errorMessage: 'Something went wrong', sent: ''},
    {
      name: 'an empty error message on a failure',
      success: false,
      errorMessage: '',
      sent: '',
    },
    {name: 'no error message on a success', success: true, errorMessage: undefined, sent: undefined},
  ])('keeps the presence of $name', ({success, errorMessage, sent}) => {
    // Given
    const source: CommandEventSource = {
      ...commandEventSource(
        {
          command: 'store execute',
          cmd_all_topic: 'store',
          cmd_dev_tunnel_type: undefined,
          success,
          cmd_all_exit: success ? 'ok' : 'expected_error',
        },
        {error_message: errorMessage},
      ),
      eventCollector: {
        graphql_execute: {operation_type: 'query', query_source: 'inline'},
        withholds_error_message: true,
      },
    }

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.error_message).toBe(sent)
  })

  test('withholds the error message of a command that fails while parsing its flags, before it records its operation', async () => {
    // Given
    // The parser rejects exclusive flags with an error that quotes the value of `--variables`.
    const parseError: unknown = await Parser.parse(['--variables', variablesValue, '--variable-file', 'vars.json'], {
      flags: {
        variables: Flags.string({exclusive: ['variable-file']}),
        'variable-file': Flags.string({exclusive: ['variables']}),
      },
    }).catch((error: unknown) => error)
    if (!(parseError instanceof Error)) throw new Error('The parser accepted exclusive flags')
    expect(parseError.message).toContain(variablesValue)
    const source: CommandEventSource = {
      ...commandEventSource(
        {
          command: 'store execute',
          cmd_all_topic: 'store',
          cmd_dev_tunnel_type: undefined,
          success: false,
          cmd_all_exit: 'expected_error',
        },
        {error_message: parseError.message},
      ),
      eventCollector: {withholds_error_message: true},
    }

    // When
    const payload = serializedPayload(source)

    // Then
    expect(payload.error_message).toBe('')
    expect(payload.graphql_execute_details).toBeUndefined()
    expect(JSON.stringify(payload)).not.toContain('sample-user@example.com')
  })

  test('keeps the error message of a failed command that does not withhold it, whatever its name', () => {
    // Given
    const source = commandEventSource(
      {
        command: 'store execute',
        cmd_all_topic: 'store',
        cmd_dev_tunnel_type: undefined,
        success: false,
        cmd_all_exit: 'expected_error',
      },
      {error_message: 'The store was not found'},
    )

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.error_message).toBe('The store was not found')
  })

  test('keeps the error message of a failed command that runs no GraphQL operation', () => {
    // Given
    const source = commandEventSource(
      {
        command: 'store info',
        cmd_all_topic: 'store',
        cmd_dev_tunnel_type: undefined,
        success: false,
        cmd_all_exit: 'expected_error',
      },
      {error_message: 'The store was not found'},
    )

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.error_message).toBe('The store was not found')
  })

  test('sends home directories in the error message of a command that runs no GraphQL operation unchanged', () => {
    // Given
    const errorMessage =
      "ENOENT: open '/Users/sample-user/theme/a.liquid', '/home/someone/theme' and 'C:\\Users\\Other Person\\theme'"
    const source = commandEventSource(
      {command: 'theme push', cmd_all_topic: 'theme', cmd_dev_tunnel_type: undefined, success: false},
      {error_message: errorMessage},
    )

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.error_message).toBe(errorMessage)
  })

  test('leaves the error message unset when a command that runs a GraphQL operation succeeds', () => {
    // Given
    const source = commandEventSource(
      {command: 'app execute', cmd_all_topic: 'app', cmd_dev_tunnel_type: undefined, success: true, cmd_all_exit: 'ok'},
      {error_message: undefined},
    )

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.error_message).toBeUndefined()
  })
})

describe('the template of a new app', () => {
  const appInitSource = (templateUrl: string) =>
    commandEventSource({
      command: 'app init',
      cmd_dev_tunnel_type: undefined,
      cmd_create_app_template: 'custom',
      cmd_create_app_template_url: templateUrl,
    })

  test('sends only the origin and path of the template URL', () => {
    // When
    const event = buildCliCommandEvent(appInitSource('https://user:secret@github.com/org/repo?ref=main#x'))

    // Then
    expect(event.app_init_details).toEqual({template: 'custom', template_url: 'https://github.com/org/repo'})
  })

  test.each([
    ['a repository shorthand', 'github:org/repo'],
    ['a value that is not a URL', 'org/repo'],
  ])('leaves out the template URL when it is %s', (_, templateUrl) => {
    // When
    const event = buildCliCommandEvent(appInitSource(templateUrl))

    // Then
    expect(event.app_init_details).toEqual({template: 'custom', template_url: undefined})
  })
})

describe('the tunnel of app dev', () => {
  test('sends only the origin and path of a custom tunnel URL', () => {
    // Given
    const source = commandEventSource(
      {cmd_dev_tunnel_type: 'custom', cmd_dev_tunnel_custom_hash: '5d41402abc4b2a76b9719d911017c592'},
      {cmd_dev_tunnel_custom: 'https://my-tunnel.example.com/path?token=secret#frag'},
    )

    // When
    const event = buildCliCommandEvent(source)

    // Then
    expect(event.app_dev_details).toEqual({
      tunnel_type: 'custom',
      custom_tunnel_hash: '5d41402abc4b2a76b9719d911017c592',
      custom_tunnel_url: 'https://my-tunnel.example.com/path',
    })
  })

  test('leaves the custom tunnel URL unset for another tunnel type', () => {
    // When
    const event = buildCliCommandEvent(commandEventSource({cmd_dev_tunnel_type: 'cloudflare'}))

    // Then
    expect(event.app_dev_details).toEqual({tunnel_type: 'cloudflare', custom_tunnel_url: undefined})
  })
})

describe('serialized command events', () => {
  const cases = sampleCommands.flatMap((command) => sampleAuthMethods.map((auth) => ({command, auth})))

  test.each(cases)('$command.name with $auth.enumName', ({command, auth}) => {
    // When
    const payload = serializedPayload(sampleCommandSource(command, auth))

    // Then
    expect(payload['@type']).toBe('type.googleapis.com/shopify.apps.cli.CliCommandEvent')
    expect(payload.command_family).toBe(command.family)
    expect(payload.auth_method).toBe(auth.enumName)
    expect(payload.credential_pseudonym_id).toBe(auth.token ? '11111111-2222-3333-4444-555555555555' : undefined)
    const details = Object.keys(payload).filter((field) => field.endsWith('_details'))
    expect(details).toEqual(command.detail ? [command.detail] : [])
  })

  test.each(sampleCommands)('$name sends its failure', (command) => {
    for (const [index, exitMode] of ['expected_error', 'unexpected_error'].entries()) {
      // Given
      const auth = sampleAuthMethods[index + 1]!
      const source = sampleCommandSource(
        command,
        auth,
        {success: false, cmd_all_exit: exitMode},
        {error_message: 'Something went wrong'},
      )

      // When
      const payload = serializedPayload(source)

      // Then
      expect(payload.succeeded).toBe(false)
      expect(payload.error_message).toBe(command.eventCollector?.withholds_error_message ? '' : 'Something went wrong')
    }
  })

  test('cuts every text and list to the limit of its field', () => {
    // When
    const payload = serializedPayload(overBoundsCommandSource())

    // Then
    const characters = (value: unknown) => [...(value as string)].length
    const field = (parent: string, name: string) => (payload[parent] as {[field: string]: unknown})[name]
    expect(characters(payload.command)).toBe(128)
    expect(characters(payload.command_topic)).toBe(128)
    expect(characters(payload.api_key)).toBe(255)
    expect(characters(payload.store_domain)).toBe(255)
    expect(characters(payload.project_type)).toBe(32)
    expect(characters(payload.last_graphql_request_id)).toBe(128)
    expect(characters(payload.error_message)).toBe(4096)
    expect(characters(field('runtime', 'os_platform'))).toBe(32)
    expect(characters(field('runtime', 'cpu_architecture'))).toBe(32)
    expect(characters(field('environment', 'shell'))).toBe(64)
    expect(characters(field('app_dev_details', 'tunnel_type'))).toBe(32)
    expect(characters(field('app_dev_details', 'custom_tunnel_url'))).toBe(2048)
    const lists: [unknown, number, number][] = [
      [payload.graphql_request_ids, 100, 128],
      [field('environment', 'shopify_plugins'), 50, 128],
      [field('environment', 'installed_plugins'), 100, 214],
      [field('app_project', 'access_scopes'), 500, 128],
    ]
    for (const [list, maxItems, maxLength] of lists) {
      expect(list).toHaveLength(maxItems)
      expect((list as string[]).map(characters)).toEqual(Array(maxItems).fill(maxLength))
    }
    expect(payload.flags).toHaveLength(100)
    expect((payload.flags as {name: string}[]).every(({name}) => characters(name) <= 64)).toBe(true)
  })
})
