import {type CommandEventSource} from './command-event.js'
import {
  commandEventSource,
  nonRandomUserId,
  overBoundsCommandSource,
  sampleAuthMethods,
  sampleCommands,
  sampleCommandSource,
  serializedPayload,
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
    ['every text and list over its limit', overBoundsCommandSource()],
  ])
}

describe('command event samples', () => {
  test('match the command events of the sample commands', async () => {
    await expect(sampleFile(commandEventSamples())).toMatchFileSnapshot(`${samplesDirectory}/command-event.json`)
  })
})
