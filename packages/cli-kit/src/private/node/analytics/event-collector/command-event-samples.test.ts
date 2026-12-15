import {type CommandEventSource, type EventCollectorOnlyData} from './command-event.js'
import {
  commandEventSource,
  nonRandomUserId,
  overBoundsCommandSource,
  sampleAuthMethods,
  sampleCommands,
  sampleCommandSource,
  serializedPayload,
  sizedThemeSource,
} from './test-helpers.js'
import {describe, expect, test} from 'vitest'

// The sample files hold the command events that the event collector write sends for the sources below. A check outside
// this repository validates the committed samples against the schema of the command event and its rules, so each file
// must match the current output of the write. After a change to the output, rewrite the files with
// `pnpm vitest run packages/cli-kit/src/private/node/analytics/event-collector/command-event-samples.test.ts -u`.
const samplesDirectory = '../../../../../test/fixtures/command-event-samples'

function sampleFile(sources: {[name: string]: CommandEventSource}): string {
  const payloads = Object.fromEntries(
    Object.entries(sources).map(([name, source]) => [name, serializedPayload(source)]),
  )
  return `${JSON.stringify(payloads, null, 2)}\n`
}

/**
 * Each sample command succeeds once and fails once. The authentication method rotates, so each method is in at least
 * two samples.
 *
 * @returns The sources of the command event samples, by sample name.
 */
function commandEventSamples(): {[name: string]: CommandEventSource} {
  const commandSamples = sampleCommands.flatMap((command, index): [string, CommandEventSource][] => {
    const auth = sampleAuthMethods[index % sampleAuthMethods.length]!
    const failureAuth = sampleAuthMethods[(index + 3) % sampleAuthMethods.length]!
    const exitMode = index % 2 === 0 ? 'expected_error' : 'unexpected_error'
    return [
      [`${command.name}, ${auth.enumName}`, sampleCommandSource(command, auth)],
      [
        `${command.name} fails with ${exitMode}, ${failureAuth.enumName}`,
        sampleCommandSource(
          command,
          failureAuth,
          {success: false, cmd_all_exit: exitMode},
          {error_message: 'Something went wrong'},
        ),
      ],
    ]
  })

  return Object.fromEntries([
    ...commandSamples,
    [
      'a failure with an empty error message',
      commandEventSource({success: false, cmd_all_exit: 'expected_error'}, {error_message: ''}),
    ],
    ['sub-timers that exceed the total time', commandEventSource({cmd_all_timing_active_ms: -250})],
    [
      'a cached login with a token variable, before a token exchange',
      {
        ...commandEventSource({env_auth_method: 'device_auth', user_id: nonRandomUserId}),
        eventCollector: {user_id_kind: 'credential', credential_auth_method: 'service_account_token'},
      },
    ],
    [
      'app dev with a custom tunnel',
      commandEventSource(
        {cmd_dev_tunnel_type: 'custom', cmd_dev_tunnel_custom_hash: '5d41402abc4b2a76b9719d911017c592'},
        {cmd_dev_tunnel_custom: 'https://my-tunnel.example.com/path?token=secret#frag'},
      ),
    ],
    [
      'theme push with flags from the command line and the environment file, and installed plugins',
      {
        ...commandEventSource(
          {command: 'theme push', cmd_all_topic: 'theme', cmd_dev_tunnel_type: undefined},
          {
            args: '--environment sample-environment --only templates/index.json --nodelete -f',
            cmd_all_environment_flags: JSON.stringify({
              store: 'sample-store.myshopify.com',
              password: 'sample-password',
              ignore: ['config/settings_data.json'],
            }),
            env_plugin_installed_all: JSON.stringify(['@shopify/cli', '@shopify/theme', 'sample-custom-plugin']),
          },
        ),
        eventCollector: {
          command_line_flags: ['environment', 'only', 'nodelete', 'force'],
          environment_file_flags: ['store', 'password', 'ignore'],
        },
      },
    ],
    ['every text and list over its limit', overBoundsCommandSource()],
  ])
}

/**
 * Theme commands also send the records that the theme runtime keeps. Each record value is at its limit in one sample
 * and over its limit in another.
 *
 * @returns The sources of the theme record samples, by sample name.
 */
function themeRecordSamples(): {[name: string]: CommandEventSource} {
  const time = 1767225600000
  const records = (extraLength: number) => {
    const text = (start: string, length: number) => start.padEnd(length + extraLength, 'x')
    return sizedThemeSource({
      timings: [{event: text('theme-service:', 64), duration: 120}],
      errors: [{category: 'LIQUID', message: text('Liquid syntax error: ', 200), timestamp: time}],
      retries: [
        {
          url: text('https://example.myshopify.com/admin/api/', 2048),
          operation: text('http-retry-1:status:', 1024),
          attempts: 2,
          timestamp: time,
        },
      ],
      events: [{name: text('timing:start:', 128), timestamp: time}],
    })
  }
  const categories = [
    'LIQUID',
    'THEME_CHECK',
    'NETWORK',
    'FILE_SYSTEM',
    'AUTHENTICATION',
    'VALIDATION',
    'PERMISSION',
    'RATE_LIMIT',
    'JSON',
    'UNKNOWN',
  ]

  return {
    'theme dev with one record of each kind': sizedThemeSource({
      timings: [{event: 'theme-service:upload', duration: 1250}],
      errors: [{category: 'LIQUID', message: 'Unknown tag "render2"', timestamp: time}],
      retries: [
        {
          url: 'https://example.myshopify.com/admin/api/graphql.json',
          operation: 'http-retry-2:status:',
          attempts: 2,
          timestamp: time + 1000,
        },
        {
          url: 'https://example.myshopify.com/admin/api/graphql.json',
          operation: 'network-retry:socket hang up',
          attempts: 1,
        },
      ],
      events: [
        {name: 'timing:start:theme-service:upload', timestamp: time - 1250},
        {name: 'timing:end:theme-service:upload', timestamp: time},
        {name: 'error:liquid', timestamp: time},
        {name: 'retry:http-retry:attempt:2', timestamp: time + 1000},
      ],
    }),
    'theme dev with an error of each category': sizedThemeSource({
      errors: categories.map((category, index) => ({category, message: `${category} failed`, timestamp: time + index})),
    }),
    'theme dev with every record value at its limit': records(0),
    'theme dev with every record value over its limit': records(10),
    'theme dev with records that it cannot use': sizedThemeSource({
      timings: [{duration: 10}, 'theme-service:upload', {event: 'theme-service:sync', duration: 'fast'}],
      errors: [{timestamp: time}, {message: 'No category'}, null],
      retries: [{attempts: 3}, {url: 'https://example.com/', attempts: -1, timestamp: Number.MAX_SAFE_INTEGER}],
      events: [{name: ''}, {name: 'theme-command:start', timestamp: '2026-01-01'}, 42],
    }),
  }
}

/**
 * App commands also send the configuration files of the app, and the execute commands send the GraphQL operation that
 * they run. Each configuration file value is at its limit in one sample and over its limit in another.
 *
 * @returns The sources of the GraphQL execute and app configuration file samples, by sample name.
 */
function graphqlExecuteAndConfigFileSamples(): {[name: string]: CommandEventSource} {
  const configFiles = (extraLength: number) => {
    const fileName = `${'shopify.app.'.padEnd(128 - '.toml'.length + extraLength, 'x')}.toml`
    return commandEventSource({
      cmd_app_all_configs_clients: JSON.stringify({
        [fileName]: 'client-id-'.padEnd(64 + extraLength, 'x'),
        'shopify.app.toml': 'client-id-default',
      }),
      cmd_app_linked_config_name: fileName,
    })
  }
  const execute = (
    command: string,
    topic: string,
    graphqlExecute: EventCollectorOnlyData['graphql_execute'],
    publicData: Partial<CommandEventSource['public']> = {},
  ): CommandEventSource => ({
    ...commandEventSource({command, cmd_all_topic: topic, cmd_dev_tunnel_type: undefined, ...publicData}),
    eventCollector: {graphql_execute: graphqlExecute, withholds_error_message: true},
  })

  return {
    'app dev with every configuration file value at its limit': configFiles(0),
    'app dev with every configuration file value over its limit': configFiles(10),
    'app dev with client IDs that it cannot use': commandEventSource({
      cmd_app_all_configs_clients: JSON.stringify({'shopify.app.toml': 42, 'shopify.app.dev.toml': ''}),
      cmd_app_linked_config_name: 'shopify.app.toml',
    }),
    'app dev with no configuration files': commandEventSource({cmd_app_all_configs_clients: JSON.stringify({})}),
    'store execute with an operation that it cannot classify': execute('store execute', 'store', {
      operation_type: 'subscription',
      query_source: 'standard-input',
      variables_used: true,
    } as unknown as EventCollectorOnlyData['graphql_execute']),
    'app execute that also has data of other app details': execute(
      'app execute',
      'app',
      {operation_type: 'mutation', query_source: 'inline', variables_used: false},
      {cmd_dev_tunnel_type: 'cloudflare', cmd_deploy_flag_message_used: true},
    ),
  }
}

describe('command event samples', () => {
  test('match the command events of the sample commands', async () => {
    await expect(sampleFile(commandEventSamples())).toMatchFileSnapshot(`${samplesDirectory}/command-event.json`)
  })

  test('match the command events of the theme record samples', async () => {
    await expect(sampleFile(themeRecordSamples())).toMatchFileSnapshot(`${samplesDirectory}/theme.json`)
  })

  test('match the command events of the GraphQL execute and app configuration file samples', async () => {
    await expect(sampleFile(graphqlExecuteAndConfigFileSamples())).toMatchFileSnapshot(
      `${samplesDirectory}/graphql-execute-and-config-files.json`,
    )
  })
})
