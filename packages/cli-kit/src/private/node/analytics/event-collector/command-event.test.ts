import {buildCliCommandEvent, type CommandEventSource} from './command-event.js'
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

describe('the GraphQL operation of a command', () => {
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
      eventCollector: {withholds_error_message: true},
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
      eventCollector: {withholds_error_message: true},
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
      [field('app_project', 'access_scopes'), 500, 128],
    ]
    for (const [list, maxItems, maxLength] of lists) {
      expect(list).toHaveLength(maxItems)
      expect((list as string[]).map(characters)).toEqual(Array(maxItems).fill(maxLength))
    }
  })
})
