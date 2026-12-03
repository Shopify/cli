import {getLastSeenUserIdWithKindAfterAuth, setLastSeenUserIdAfterAuth, type UserIdKind} from './session.js'
import {nonRandomUUID} from '../../public/node/crypto.js'
import {afterEach, describe, expect, test, vi} from 'vitest'

const tokenVariables = [
  'SHOPIFY_SERVICE_ACCOUNT_TOKEN',
  'SHOPIFY_APP_AUTOMATION_TOKEN',
  'SHOPIFY_CLI_PARTNERS_TOKEN',
  'SHOPIFY_CLI_THEME_TOKEN',
]

afterEach(() => {
  vi.unstubAllEnvs()
  setLastSeenUserIdAfterAuth(undefined as any, undefined)
})

const recordedIds: {[kind in UserIdKind]?: string} = {
  account: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
  store_admin_user: '42',
}

describe('getLastSeenUserIdWithKindAfterAuth with a token variable set', () => {
  test.each<[string, UserIdKind]>([
    ['SHOPIFY_APP_AUTOMATION_TOKEN', 'account'],
    ['SHOPIFY_CLI_PARTNERS_TOKEN', 'account'],
    ['SHOPIFY_APP_AUTOMATION_TOKEN', 'store_admin_user'],
    ['SHOPIFY_CLI_PARTNERS_TOKEN', 'store_admin_user'],
    ['SHOPIFY_CLI_THEME_TOKEN', 'store_admin_user'],
  ])('reports the pseudonym of %s as a credential over an ID recorded as %s', async (variable, kind) => {
    // Given
    for (const name of tokenVariables) vi.stubEnv(name, undefined)
    vi.stubEnv(variable, 'token-value')
    setLastSeenUserIdAfterAuth(recordedIds[kind]!, kind)

    // When
    const user = await getLastSeenUserIdWithKindAfterAuth()

    // Then
    expect(user).toEqual({id: nonRandomUUID('token-value'), kind: 'credential'})
  })
})
