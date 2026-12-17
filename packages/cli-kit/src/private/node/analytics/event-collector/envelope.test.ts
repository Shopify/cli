import {buildEventEnvelope, CLI_COMMAND_EVENT_TYPE_URL} from './envelope.js'
import {buildCliCommandEvent, type EventCollectorOnlyData} from './command-event.js'
import {
  nonRandomUserId,
  accountUserId,
  commandEventSource,
  sampleCommands,
  sampleAuthMethods,
  sampleCommandSource,
  serializedPayload,
} from './test-helpers.js'
import {describe, expect, test, vi} from 'vitest'

vi.mock('../../../../public/node/http.js')

const installId = '0f8fad5b-d9cb-469f-a165-70867728950e'

describe('buildEventEnvelope', () => {
  test('wraps the command event with the account, device, organization and shop', () => {
    // Given
    const source = {
      ...commandEventSource({business_platform_id: 42, store_id: 7}),
      eventCollector: {device_install_id: installId, user_id_kind: 'account' as const},
    }

    // When
    const envelope = JSON.parse(JSON.stringify(buildEventEnvelope(source)))

    // Then
    expect(envelope).toEqual({
      event_class: 'EVENT_CLASS_EVENT',
      source: 'EVENT_APP_SHOPIFY_CLI',
      data_originator: 'DATA_ORIGINATOR_SHOPIFY',
      user: {
        type: 'USER_TYPE_MERCHANT',
        is_shopify_employee_impersonation: false,
        identity_account: {uuid: accountUserId},
        device_install: {id: installId},
      },
      organization: {id: {lowid: '42'}},
      shop: {id: {lowid: '7'}},
      user_consents: [],
      payload: {'@type': CLI_COMMAND_EVENT_TYPE_URL, ...JSON.parse(JSON.stringify(buildCliCommandEvent(source)))},
    })
  })

  test.each(['credential', 'account', 'store_admin_user'] as const)(
    'never attributes a token pseudonym to an account when its kind reads %s',
    (kind) => {
      // Given
      const source = {
        ...commandEventSource({env_auth_method: 'theme_access_token', user_id: nonRandomUserId}),
        eventCollector: {logged_in_user_id: accountUserId, user_id_kind: kind},
      }

      // When
      const envelope = buildEventEnvelope(source)

      // Then
      expect(envelope.user).not.toHaveProperty('identity_account', expect.anything())
      expect(envelope.user).not.toHaveProperty('admin_user', expect.anything())
      expect(JSON.stringify(envelope)).not.toContain('normalized_uuid')
    },
  )

  test.each([false, true])(
    'sends the stored install ID as the device install, never the Monorail device ID (CI: %s)',
    (isCI) => {
      // Given
      const deviceId = 'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3'
      const source = {
        ...commandEventSource({env_ci: isCI, env_device_id: deviceId}),
        eventCollector: {device_install_id: installId},
      }

      // When
      const envelope = buildEventEnvelope(source)

      // Then
      expect(envelope.user).toHaveProperty('device_install', {id: installId})
      expect(JSON.stringify(envelope)).not.toContain(deviceId)
    },
  )

  test('sends no device install without a stored install ID', () => {
    // Given
    const source = {...commandEventSource(), eventCollector: {}}

    // When
    const envelope = buildEventEnvelope(source)

    // Then
    expect(envelope.user).not.toHaveProperty('device_install', expect.anything())
    expect(JSON.stringify(envelope)).not.toContain('a94a8fe5ccb19ba61c4c0873d391e987982fbbd3')
  })
})

const storeUserId = '73491055'

const sampleUserIds: {
  name: string
  userId: (auth: (typeof sampleAuthMethods)[number]) => string
  kind: (auth: (typeof sampleAuthMethods)[number]) => EventCollectorOnlyData['user_id_kind']
  loggedInUserId?: string
  identityAccount?: string
  adminUser?: string
}[] = [
  {name: 'a numeric ID', userId: () => storeUserId, kind: () => 'store_admin_user', adminUser: storeUserId},
  {name: 'an account UUID', userId: () => accountUserId, kind: () => 'account', identityAccount: accountUserId},
  {
    name: 'a numeric ID and an account UUID',
    userId: () => storeUserId,
    kind: () => 'store_admin_user',
    loggedInUserId: accountUserId,
    identityAccount: accountUserId,
    adminUser: storeUserId,
  },
  {
    name: 'no account',
    userId: (auth) => (auth.token ? nonRandomUserId : 'unknown'),
    kind: (auth) => (auth.token ? 'credential' : undefined),
    loggedInUserId: accountUserId,
  },
]

describe('the accounts of the event', () => {
  const cases = sampleAuthMethods.flatMap((auth) => sampleUserIds.map((ids) => ({auth, ids})))

  test.each(cases)('$ids.name with $auth.enumName', ({auth, ids}) => {
    // Given
    const userId = ids.userId(auth)
    const source = {
      ...sampleCommandSource(sampleCommands.find((command) => command.name === 'store execute')!, auth, {
        user_id: userId,
      }),
      eventCollector: {
        device_install_id: installId,
        logged_in_user_id: ids.loggedInUserId,
        user_id_kind: ids.kind(auth),
      },
    }

    // When
    const envelope = JSON.parse(JSON.stringify(buildEventEnvelope(source)))
    const payload = serializedPayload(source)

    // Then
    expect(envelope.user).toEqual({
      type: 'USER_TYPE_MERCHANT',
      is_shopify_employee_impersonation: false,
      ...(ids.identityAccount ? {identity_account: {uuid: ids.identityAccount}} : {}),
      ...(ids.adminUser ? {admin_user: {id: {lowid: ids.adminUser}}} : {}),
      device_install: {id: installId},
    })
    const isPseudonym = auth.token && userId === nonRandomUserId
    expect(payload.credential_pseudonym_id).toBe(isPseudonym ? '11111111-2222-3333-4444-555555555555' : undefined)
    const serialized = JSON.stringify(envelope)
    expect(serialized).not.toContain('normalized_uuid')
    expect(serialized).not.toContain('partner_id')
  })

  test('never attributes the shop ID of a preview store to a store user', () => {
    // Given
    const source = {
      ...commandEventSource({command: 'store create preview', cmd_all_topic: 'store', user_id: '7', store_id: 7}),
      eventCollector: {logged_in_user_id: accountUserId, user_id_kind: 'preview_store_shop' as const},
    }

    // When
    const envelope = buildEventEnvelope(source)

    // Then
    expect(envelope.user).not.toHaveProperty('admin_user', expect.anything())
    expect(envelope.user).toHaveProperty('identity_account', {uuid: accountUserId})
    expect(envelope.shop).toEqual({id: {lowid: '7'}})
  })

  test.each(['store execute', 'store bulk execute'])(
    'never attributes the shop ID of a preview store to a store user when %s reuses its saved session',
    (command) => {
      // Given
      const source = {
        ...commandEventSource({command, cmd_all_topic: 'store', user_id: '7'}),
        eventCollector: {logged_in_user_id: accountUserId, user_id_kind: 'preview_store_shop' as const},
      }

      // When
      const envelope = buildEventEnvelope(source)

      // Then
      expect(envelope.user).not.toHaveProperty('admin_user', expect.anything())
      expect(envelope.user).toHaveProperty('identity_account', {uuid: accountUserId})
      expect(JSON.stringify(envelope)).not.toContain('preview_store_shop')
    },
  )

  test('attributes a numeric ID to no user when its kind was not recorded', () => {
    // Given
    const source = {...commandEventSource({user_id: storeUserId}), eventCollector: {logged_in_user_id: accountUserId}}

    // When
    const envelope = buildEventEnvelope(source)

    // Then
    expect(envelope.user).not.toHaveProperty('admin_user', expect.anything())
    expect(envelope.user).not.toHaveProperty('identity_account', expect.anything())
  })

  test('never puts a numeric ID in the account UUID, even when its kind reads account', () => {
    // Given
    const source = {...commandEventSource({user_id: storeUserId}), eventCollector: {user_id_kind: 'account' as const}}

    // When
    const envelope = buildEventEnvelope(source)

    // Then
    expect(envelope.user).not.toHaveProperty('admin_user', expect.anything())
    expect(envelope.user).not.toHaveProperty('identity_account', expect.anything())
  })

  test('attributes a user ID with no recorded kind to the account logged in to the CLI when it is that account', () => {
    // Given
    const source = {...commandEventSource({user_id: accountUserId}), eventCollector: {logged_in_user_id: accountUserId}}

    // When
    const envelope = buildEventEnvelope(source)

    // Then
    expect(envelope.user).toHaveProperty('identity_account', {uuid: accountUserId})
    expect(envelope.user).not.toHaveProperty('admin_user', expect.anything())
  })

  test.each([
    ['a leading zero', '0123'],
    ['zero', '0'],
    ['more than 64 bits', '18446744073709551616'],
    ['a sign', '-12'],
    ['a decimal point', '12.5'],
    ['letters', '12ab'],
  ])('ignores a store admin user ID with %s', (_, userId) => {
    // Given
    const source = {
      ...commandEventSource({user_id: userId}),
      eventCollector: {logged_in_user_id: accountUserId, user_id_kind: 'store_admin_user' as const},
    }

    // When
    const envelope = buildEventEnvelope(source)

    // Then
    expect(envelope.user).not.toHaveProperty('admin_user', expect.anything())
    expect(envelope.user).not.toHaveProperty('identity_account', expect.anything())
  })

  test('accepts the largest 64-bit numeric user ID', () => {
    // Given
    const source = {
      ...commandEventSource({user_id: '18446744073709551615'}),
      eventCollector: {user_id_kind: 'store_admin_user' as const},
    }

    // When
    const envelope = buildEventEnvelope(source)

    // Then
    expect(envelope.user).toHaveProperty('admin_user', {id: {lowid: '18446744073709551615'}})
  })

  test('ignores a logged-in user ID that is not an account UUID', () => {
    // Given
    const source = {
      ...commandEventSource({user_id: storeUserId}),
      eventCollector: {logged_in_user_id: nonRandomUserId, user_id_kind: 'store_admin_user' as const},
    }

    // When
    const envelope = buildEventEnvelope(source)

    // Then
    expect(envelope.user).toHaveProperty('admin_user', {id: {lowid: storeUserId}})
    expect(envelope.user).not.toHaveProperty('identity_account', expect.anything())
  })
})
