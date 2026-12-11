import {
  ensureAuthenticated,
  getCredentialAuthMethod,
  getLastSeenAuthMethod,
  getLastSeenUserIdAfterAuth,
  getLastSeenUserIdWithKindAfterAuth,
  OAuthApplications,
  OAuthSession,
  setCommandSessionId,
  setLastSeenAuthMethod,
  setLastSeenUserIdAfterAuth,
} from './session.js'
import {
  exchangeAccessForApplicationTokens,
  exchangeCustomPartnerToken,
  refreshAccessToken,
  revokeRefreshToken,
  InvalidGrantError,
  InvalidRequestError,
} from './session/exchange.js'
import {allDefaultScopes} from './session/scopes.js'
import {
  store as storeAllSessions,
  storeSession as storeSessions,
  fetch as fetchSessions,
  remove as secureRemove,
  removeSession as removeFailedSession,
  withSessionStoreLock,
  type LockedSessionStore,
} from './session/store.js'
import {ApplicationToken, IdentityToken, Sessions} from './session/schema.js'
import {validateSession} from './session/validate.js'
import {applicationId} from './session/identity.js'
import {pollForDeviceAuthorization, requestDeviceAuthorization} from './session/device-authorization.js'
import {
  automationTokenAuthMethod,
  automationTokenVariable,
  automationTokenVariablesProblem,
} from './session/automation-token.js'
import {getCurrentSessionId, setCurrentSessionId} from './conf-store.js'
import * as fqdnModule from '../../public/node/context/fqdn.js'
import {themeToken} from '../../public/node/context/local.js'
import {partnersRequest} from '../../public/node/api/partners.js'
import {businessPlatformRequest} from '../../public/node/api/business-platform.js'
import {getAppAutomationToken} from '../../public/node/environment.js'
import {nonRandomUUID} from '../../public/node/crypto.js'
import {terminalSupportsPrompting} from '../../public/node/system.js'

import {vi, describe, expect, test, beforeEach} from 'vitest'

const futureDate = new Date(2022, 1, 1, 11)

const userId = '1234-5678'

const defaultApplications: OAuthApplications = {
  adminApi: {storeFqdn: 'mystore', scopes: []},
  partnersApi: {scopes: []},
  storefrontRendererApi: {scopes: []},
}

const validIdentityToken: IdentityToken = {
  accessToken: 'access_token',
  refreshToken: 'refresh_token',
  expiresAt: futureDate,
  scopes: ['scope', 'scope2'],
  userId,
}

const validTokens: OAuthSession = {
  admin: {token: 'admin_token', storeFqdn: 'mystore.myshopify.com'},
  storefront: 'storefront_token',
  partners: 'partners_token',
  userId,
}

const appTokens: Record<string, ApplicationToken> = {
  // Admin APIs includes domain in the key
  'mystore.myshopify.com-admin': {
    accessToken: 'admin_token',
    expiresAt: futureDate,
    scopes: ['scope', 'scope2'],
  },
  'storefront-renderer': {
    accessToken: 'storefront_token',
    expiresAt: futureDate,
    scopes: ['scope1'],
  },
  partners: {
    accessToken: 'partners_token',
    expiresAt: futureDate,
    scopes: ['scope2'],
  },
  'business-platform': {
    accessToken: 'business_platform_token',
    expiresAt: futureDate,
    scopes: ['scope3'],
  },
}

const partnersToken: ApplicationToken = {
  accessToken: 'custom_partners_token',
  expiresAt: futureDate,
  scopes: ['scope2'],
}

const fqdn = 'fqdn.com'

const validSessions: Sessions = {
  [fqdn]: {
    [userId]: {
      identity: validIdentityToken,
      applications: appTokens,
    },
  },
}

const invalidSessions: Sessions = {
  [fqdn]: {
    [userId]: {
      identity: validIdentityToken,
      applications: {},
    },
  },
}

vi.mock('../../public/node/context/local.js')
vi.mock('./session/identity')
vi.mock('./session/authorize')
vi.mock('./session/exchange')
vi.mock('./session/scopes')
vi.mock('./session/store')
vi.mock('./session/validate')
vi.mock('./session/automation-token')
vi.mock('../../public/node/api/partners.js')
vi.mock('../../public/node/api/business-platform.js')
vi.mock('../../store')
vi.mock('../../public/node/environment.js')
vi.mock('./session/device-authorization')
vi.mock('./conf-store')
vi.mock('../../public/node/system.js')

beforeEach(() => {
  vi.spyOn(fqdnModule, 'identityFqdn').mockResolvedValue(fqdn)
  vi.mocked(exchangeAccessForApplicationTokens).mockResolvedValue(appTokens)
  vi.mocked(refreshAccessToken).mockResolvedValue(validIdentityToken)
  vi.mocked(applicationId).mockImplementation((app) => app)
  vi.mocked(exchangeCustomPartnerToken).mockResolvedValue({
    accessToken: partnersToken.accessToken,
    userId: validIdentityToken.userId,
  })
  vi.mocked(partnersRequest).mockResolvedValue(undefined)
  vi.mocked(allDefaultScopes).mockImplementation((scopes) => scopes ?? [])
  vi.mocked(withSessionStoreLock).mockImplementation(async (operation) => {
    const store: LockedSessionStore = {
      fetch: () => fetchSessions(),
      store: (sessions) => storeAllSessions(sessions),
      storeSession: (fqdn, id, session) => storeSessions(fqdn, id, session),
      getCurrentSessionId,
      setCurrentSessionId,
      remove: () => secureRemove(),
      removeSession: (fqdn, id, session) => removeFailedSession(fqdn, id, session),
    }
    return operation(store)
  })
  setLastSeenUserIdAfterAuth(undefined as any, undefined)
  setLastSeenAuthMethod('none')
  setCommandSessionId(undefined)

  vi.mocked(requestDeviceAuthorization).mockResolvedValue({
    deviceCode: 'device_code',
    userCode: 'user_code',
    verificationUri: 'verification_uri',
    expiresIn: 3600,
    verificationUriComplete: 'verification_uri_complete',
    interval: 5,
  })
  vi.mocked(pollForDeviceAuthorization).mockResolvedValue(validIdentityToken)
  vi.mocked(terminalSupportsPrompting).mockReturnValue(true)
  vi.mocked(businessPlatformRequest).mockResolvedValue({
    currentUserAccount: {
      email: 'user@example.com',
    },
  })
})

describe('ensureAuthenticated with automation token variables', () => {
  test('fails before logging in when the automation token variables are invalid', async () => {
    // Given
    vi.mocked(automationTokenVariablesProblem).mockReturnValue({
      message: 'SHOPIFY_APP_AUTOMATION_TOKEN is set but empty.',
      tryMessage: 'Set it to an automation token, or unset it to log in with your Shopify account.',
    })

    // When
    const got = ensureAuthenticated(defaultApplications)

    // Then
    await expect(got).rejects.toThrow('SHOPIFY_APP_AUTOMATION_TOKEN is set but empty.')
    expect(fetchSessions).not.toHaveBeenCalled()
    expect(requestDeviceAuthorization).not.toHaveBeenCalled()
  })

  test('refuses to log in while the service account token is set', async () => {
    // Given
    vi.mocked(automationTokenVariable).mockReturnValue('SHOPIFY_SERVICE_ACCOUNT_TOKEN')

    // When
    const got = ensureAuthenticated(defaultApplications)

    // Then
    await expect(got).rejects.toThrow("This command can't use SHOPIFY_SERVICE_ACCOUNT_TOKEN.")
    expect(fetchSessions).not.toHaveBeenCalled()
    expect(requestDeviceAuthorization).not.toHaveBeenCalled()
  })
})

describe('ensureAuthenticated when previous session is invalid', () => {
  test('executes complete auth flow if there is no session', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_full_auth')
    vi.mocked(fetchSessions).mockResolvedValue(undefined)

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(exchangeAccessForApplicationTokens).toBeCalled()
    expect(refreshAccessToken).not.toBeCalled()
    expect(businessPlatformRequest).toHaveBeenCalled()
    expect(storeSessions).toHaveBeenCalledOnce()
    expect(got).toEqual(validTokens)

    // Verify the session was stored with email as alias
    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe('user@example.com')

    // The userID is cached in memory and the secureStore is not accessed again
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe('1234-5678')
    await expect(getLastSeenAuthMethod()).resolves.toEqual('device_auth')
    expect(fetchSessions).toHaveBeenCalledOnce()
    await expect(getLastSeenUserIdWithKindAfterAuth()).resolves.toEqual({id: '1234-5678', kind: 'account'})
  })

  test('throws an error if there is no session and prompting is disabled', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_full_auth')
    vi.mocked(fetchSessions).mockResolvedValue(invalidSessions)
    vi.mocked(getCurrentSessionId).mockReturnValue(undefined)

    // When
    await expect(ensureAuthenticated(defaultApplications, process.env, {noPrompt: true})).rejects.toThrow(
      `The currently available CLI credentials are invalid.

The CLI is currently unable to prompt for reauthentication.`,
    )
    expect(secureRemove).not.toHaveBeenCalled()
    expect(revokeRefreshToken).not.toHaveBeenCalled()

    // Then
    await expect(getLastSeenAuthMethod()).resolves.toEqual('none')

    // If there never was an auth event, the userId is 'unknown'
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe('unknown')
  })

  test('executes complete auth flow if session is for a different fqdn', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_full_auth')
    vi.mocked(fetchSessions).mockResolvedValue(invalidSessions)
    const expectedSessions = {
      ...invalidSessions,
      [fqdn]: {
        [userId]: {
          identity: {
            ...validIdentityToken,
            alias: 'user@example.com',
          },
          applications: appTokens,
        },
      },
    }

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(exchangeAccessForApplicationTokens).toBeCalled()
    expect(refreshAccessToken).not.toBeCalled()
    expect(storeSessions).toBeCalledWith(fqdn, userId, expectedSessions[fqdn][userId])
    expect(got).toEqual(validTokens)
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe('1234-5678')
    await expect(getLastSeenAuthMethod()).resolves.toEqual('device_auth')
    expect(fetchSessions).toHaveBeenCalledOnce()
  })

  test('falls back to userId as alias when email fetch fails', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_full_auth')
    vi.mocked(fetchSessions).mockResolvedValue(undefined)
    vi.mocked(businessPlatformRequest).mockRejectedValueOnce(new Error('API Error'))

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(exchangeAccessForApplicationTokens).toBeCalled()
    expect(businessPlatformRequest).toHaveBeenCalled()
    expect(storeSessions).toHaveBeenCalledOnce()

    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe(userId)

    expect(got).toEqual(validTokens)
  })

  test('falls back to userId when no business platform token available', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_full_auth')
    vi.mocked(fetchSessions).mockResolvedValue(undefined)
    const appTokensWithoutBusinessPlatform = {
      'mystore.myshopify.com-admin': appTokens['mystore.myshopify.com-admin']!,
      'storefront-renderer': appTokens['storefront-renderer']!,
      partners: appTokens.partners!,
    }
    vi.mocked(exchangeAccessForApplicationTokens).mockResolvedValueOnce(appTokensWithoutBusinessPlatform)

    // When
    await ensureAuthenticated(defaultApplications)

    // Then
    expect(businessPlatformRequest).not.toHaveBeenCalled()

    // Verify the session was stored with userId as alias (fallback)
    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe(userId)
  })

  test('executes complete auth flow if requesting additional scopes', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_full_auth')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(exchangeAccessForApplicationTokens).toBeCalled()
    expect(refreshAccessToken).not.toBeCalled()
    expect(businessPlatformRequest).toHaveBeenCalled()
    expect(storeSessions).toHaveBeenCalledOnce()

    // Verify the session was stored with email as alias
    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe('user@example.com')

    expect(got).toEqual(validTokens)
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe('1234-5678')
    await expect(getLastSeenAuthMethod()).resolves.toEqual('device_auth')
    expect(fetchSessions).toHaveBeenCalledOnce()
  })
})

describe('when existing session is valid', () => {
  test('does nothing', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('ok')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(exchangeAccessForApplicationTokens).not.toBeCalled()
    expect(refreshAccessToken).not.toBeCalled()
    expect(got).toEqual(validTokens)
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe('1234-5678')
    await expect(getLastSeenAuthMethod()).resolves.toEqual('device_auth')
    expect(fetchSessions).toHaveBeenCalledOnce()
  })

  test('reports the token pseudonym as a credential when an automation token variable is set', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('ok')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)
    vi.mocked(getAppAutomationToken).mockReturnValue('custom_cli_token')

    // When
    await ensureAuthenticated(defaultApplications)

    // Then
    await expect(getLastSeenUserIdWithKindAfterAuth()).resolves.toEqual({
      id: nonRandomUUID('custom_cli_token'),
      kind: 'credential',
    })
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe(nonRandomUUID('custom_cli_token'))
  })

  test('uses the command selected session without changing the current session ID', async () => {
    // Given
    const selectedUserId = 'selected-user-id'
    const sessions: Sessions = {
      [fqdn]: {
        [userId]: {
          identity: validIdentityToken,
          applications: {},
        },
        [selectedUserId]: {
          identity: {...validIdentityToken, userId: selectedUserId},
          applications: appTokens,
        },
      },
    }
    vi.mocked(validateSession).mockResolvedValueOnce('ok')
    vi.mocked(fetchSessions).mockResolvedValue(sessions)
    setCommandSessionId(selectedUserId)

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(getCurrentSessionId).not.toHaveBeenCalled()
    expect(validateSession).toHaveBeenCalledWith(expect.any(Array), expect.any(Object), sessions[fqdn]![selectedUserId])
    expect(got).toEqual({...validTokens, userId: selectedUserId})
  })

  test('overwrites partners token if provided with a custom CLI token', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('ok')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)
    vi.mocked(getAppAutomationToken).mockReturnValue('custom_cli_token')
    const expected = {...validTokens, partners: 'custom_partners_token'}

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(exchangeAccessForApplicationTokens).not.toBeCalled()
    expect(refreshAccessToken).not.toBeCalled()
    expect(got).toEqual(expected)
    // Env automation token takes precedence for getLastSeenUserIdAfterAuth (analytics identity).
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe(nonRandomUUID('custom_cli_token'))
    await expect(getLastSeenAuthMethod()).resolves.toEqual('partners_token')
    expect(fetchSessions).toHaveBeenCalledOnce()
  })

  test('refreshes token if forceRefresh is true', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('ok')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)

    // When
    const got = await ensureAuthenticated(defaultApplications, process.env, {forceRefresh: true})

    // Then
    expect(refreshAccessToken).toBeCalled()
    expect(exchangeAccessForApplicationTokens).toBeCalled()
    expect(storeSessions).toBeCalledWith(fqdn, userId, validSessions[fqdn]![userId])
    expect(got).toEqual(validTokens)
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe('1234-5678')
    await expect(getLastSeenAuthMethod()).resolves.toEqual('device_auth')
    expect(fetchSessions).toHaveBeenCalledTimes(2)
  })

  test('refreshes the command selected session without changing the current session ID', async () => {
    // Given
    const selectedUserId = 'selected-user-id'
    const sessions: Sessions = {
      [fqdn]: {
        [selectedUserId]: {
          identity: {...validIdentityToken, userId: selectedUserId},
          applications: appTokens,
        },
      },
    }
    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(sessions)
    vi.mocked(refreshAccessToken).mockResolvedValueOnce({...validIdentityToken, userId: selectedUserId})
    setCommandSessionId(selectedUserId)

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(refreshAccessToken).toHaveBeenCalled()
    expect(storeSessions).toHaveBeenCalledWith(fqdn, selectedUserId, sessions[fqdn]![selectedUserId])
    expect(setCurrentSessionId).not.toHaveBeenCalled()
    expect(got).toEqual({...validTokens, userId: selectedUserId})
  })

  test('preserves an account selection made while refreshing another session', async () => {
    // Given
    const otherUserId = 'other-user-id'
    const sessions: Sessions = {
      [fqdn]: {
        ...validSessions[fqdn],
        [otherUserId]: {
          identity: {...validIdentityToken, userId: otherUserId},
          applications: appTokens,
        },
      },
    }
    vi.mocked(getCurrentSessionId).mockReturnValue(userId)
    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(sessions)

    let lockCalls = 0
    vi.mocked(withSessionStoreLock).mockImplementation(async (operation) => {
      const store: LockedSessionStore = {
        fetch: () => fetchSessions(),
        store: (allSessions) => storeAllSessions(allSessions),
        storeSession: (fqdn, id, session) => storeSessions(fqdn, id, session),
        getCurrentSessionId,
        setCurrentSessionId,
        remove: () => secureRemove(),
        removeSession: (fqdn, id, session) => removeFailedSession(fqdn, id, session),
      }
      const result = await operation(store)
      if (++lockCalls === 1) vi.mocked(getCurrentSessionId).mockReturnValue(otherUserId)
      return result
    })

    // When
    await ensureAuthenticated(defaultApplications)

    // Then
    expect(setCurrentSessionId).not.toHaveBeenCalled()
    expect(getCurrentSessionId()).toBe(otherUserId)
  })

  test('uses a session refreshed by another process instead of refreshing a stale copy', async () => {
    // Given
    const latestSession = {
      ...validSessions[fqdn]![userId]!,
      identity: {
        ...validIdentityToken,
        accessToken: 'refreshed_identity_token',
        refreshToken: 'rotated_refresh_token',
        expiresAt: new Date(Date.now() + 60_000),
      },
      applications: {
        ...appTokens,
        'mystore.myshopify.com-admin': {
          ...appTokens['mystore.myshopify.com-admin']!,
          accessToken: 'refreshed_admin_token',
        },
      },
    }
    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh').mockResolvedValueOnce('ok')
    vi.mocked(fetchSessions)
      .mockResolvedValueOnce(validSessions)
      .mockResolvedValueOnce({[fqdn]: {[userId]: latestSession}})

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(refreshAccessToken).not.toHaveBeenCalled()
    expect(storeSessions).not.toHaveBeenCalled()
    expect(got.admin?.token).toBe('refreshed_admin_token')
  })
})

describe('when existing session is expired', () => {
  test('refreshes the tokens', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(refreshAccessToken).toBeCalled()
    expect(exchangeAccessForApplicationTokens).toBeCalled()
    expect(storeSessions).toBeCalledWith(fqdn, userId, validSessions[fqdn]![userId])
    expect(got).toEqual(validTokens)
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe('1234-5678')
    await expect(getLastSeenAuthMethod()).resolves.toEqual('device_auth')
    expect(fetchSessions).toHaveBeenCalledTimes(2)
  })

  test('attempts to refresh the token and executes a complete flow if identity returns an invalid grant error', async () => {
    // Given
    const tokenResponseError = new InvalidGrantError()

    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(tokenResponseError)

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(refreshAccessToken).toBeCalled()
    expect(exchangeAccessForApplicationTokens).toBeCalled()
    expect(businessPlatformRequest).toHaveBeenCalled()
    expect(storeSessions).toHaveBeenCalledOnce()

    // Verify the session was stored with email as alias
    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe('user@example.com')

    expect(got).toEqual(validTokens)
    await expect(getLastSeenUserIdAfterAuth()).resolves.toBe('1234-5678')
    await expect(getLastSeenAuthMethod()).resolves.toEqual('device_auth')
    expect(fetchSessions).toHaveBeenCalledTimes(2)
  })

  test('does not remove other sessions when a non-interactive refresh fails', async () => {
    // Given
    const otherUserId = 'another-user'
    const sessions: Sessions = {
      [fqdn]: {
        ...validSessions[fqdn],
        [otherUserId]: {
          identity: {...validIdentityToken, userId: otherUserId},
          applications: appTokens,
        },
      },
      'another.fqdn.com': validSessions[fqdn]!,
    }

    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(sessions)
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new InvalidGrantError())

    // When
    await expect(ensureAuthenticated(defaultApplications, process.env, {noPrompt: true})).rejects.toThrow(
      `The currently available CLI credentials are invalid.

The CLI is currently unable to prompt for reauthentication.`,
    )

    // Then
    expect(secureRemove).not.toHaveBeenCalled()
    expect(removeFailedSession).toHaveBeenCalledWith(fqdn, userId, validSessions[fqdn]![userId])
  })

  test('clears only the invalid session when token exchange returns an invalid request', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new InvalidRequestError())

    // When
    await expect(ensureAuthenticated(defaultApplications)).rejects.toMatchObject({
      message: '\nError validating auth session',
      tryMessage: "We've cleared the current session, please try again",
    })

    // Then
    expect(secureRemove).not.toHaveBeenCalled()
    expect(removeFailedSession).toHaveBeenCalledWith(fqdn, userId, validSessions[fqdn]![userId])
  })
})

describe('getLastSeenUserIdAfterAuth', () => {
  test('returns cached userId if available', async () => {
    // Given
    setLastSeenUserIdAfterAuth('cached-in-memory-user-id', 'account')

    // When
    const userId = await getLastSeenUserIdAfterAuth()

    // Then
    expect(userId).toBe('cached-in-memory-user-id')
    expect(fetchSessions).not.toHaveBeenCalled()
  })

  test('returns userId from local storage if not cached in memory', async () => {
    // Given
    vi.mocked(getCurrentSessionId).mockReturnValue('stored-user-id')

    // When
    const userId = await getLastSeenUserIdAfterAuth()

    // Then
    expect(userId).toBe('stored-user-id')
  })

  test('returns "unknown" if no userId is found', async () => {
    // Given
    vi.mocked(getCurrentSessionId).mockReturnValue(undefined)

    // When
    const userId = await getLastSeenUserIdAfterAuth()

    // Then
    expect(userId).toBe('unknown')
    expect(getCurrentSessionId).toHaveBeenCalled()
  })

  test('returns UUID based on theme token if present in environment', async () => {
    // Given
    vi.mocked(getCurrentSessionId).mockReturnValue(undefined)
    vi.mocked(themeToken).mockReturnValue('theme-token-123')
    // When
    const userId = await getLastSeenUserIdAfterAuth()

    // Then
    expect(userId).toBe(nonRandomUUID('theme-token-123'))
  })

  test('returns UUID based on partners token if present in environment', async () => {
    // Given
    vi.mocked(getCurrentSessionId).mockReturnValue(undefined)
    vi.mocked(getAppAutomationToken).mockReturnValue('partners-token-456')

    // When
    const userId = await getLastSeenUserIdAfterAuth()

    // Then
    expect(userId).not.toBe('unknown')
    expect(userId).toBe(nonRandomUUID('partners-token-456'))
  })
})

describe('getLastSeenUserIdWithKindAfterAuth', () => {
  test('returns the ID recorded after authentication with the kind recorded with it', async () => {
    // Given
    setLastSeenUserIdAfterAuth('42', 'store_admin_user')

    // When
    const user = await getLastSeenUserIdWithKindAfterAuth()

    // Then
    expect(user).toEqual({id: '42', kind: 'store_admin_user'})
  })

  test('returns no kind for an ID recorded with no kind', async () => {
    // Given
    setLastSeenUserIdAfterAuth('42', undefined)

    // When
    const user = await getLastSeenUserIdWithKindAfterAuth()

    // Then
    expect(user).toEqual({id: '42', kind: undefined})
  })

  test('returns the theme token pseudonym as a credential over a recorded store user ID', async () => {
    // Given
    setLastSeenUserIdAfterAuth('42', 'store_admin_user')
    vi.mocked(themeToken).mockReturnValue('theme-token-123')

    // When
    const user = await getLastSeenUserIdWithKindAfterAuth()

    // Then
    expect(user).toEqual({id: nonRandomUUID('theme-token-123'), kind: 'credential'})
  })

  test('returns the automation token pseudonym as a credential over a recorded account ID', async () => {
    // Given
    setLastSeenUserIdAfterAuth('cached-in-memory-user-id', 'account')
    vi.mocked(getAppAutomationToken).mockReturnValue('partners-token-456')

    // When
    const user = await getLastSeenUserIdWithKindAfterAuth()

    // Then
    expect(user).toEqual({id: nonRandomUUID('partners-token-456'), kind: 'credential'})
  })

  test('returns the persisted session ID as an account when no ID was recorded', async () => {
    // Given
    setLastSeenUserIdAfterAuth(undefined as any, undefined)
    vi.mocked(getCurrentSessionId).mockReturnValue('stored-user-id')

    // When
    const user = await getLastSeenUserIdWithKindAfterAuth()

    // Then
    expect(user).toEqual({id: 'stored-user-id', kind: 'account'})
  })

  test('returns "unknown" with no kind when no ID applies', async () => {
    // Given
    setLastSeenUserIdAfterAuth(undefined as any, undefined)
    vi.mocked(getCurrentSessionId).mockReturnValue(undefined)

    // When
    const user = await getLastSeenUserIdWithKindAfterAuth()

    // Then
    expect(user).toEqual({id: 'unknown', kind: undefined})
  })
})

describe('setLastSeenUserIdAfterAuth', () => {
  beforeEach(() => {
    // Reset the userId before each test
    setLastSeenUserIdAfterAuth(undefined as any, undefined)
  })

  test('sets the userId correctly', async () => {
    // Given
    const testUserId = 'test-user-id-123'

    // When
    setLastSeenUserIdAfterAuth(testUserId, 'account')

    // Then
    const retrievedUserId = await getLastSeenUserIdAfterAuth()
    expect(retrievedUserId).toBe(testUserId)
  })

  test('overwrites existing userId when called multiple times', async () => {
    // Given
    const firstUserId = 'first-user-id'
    const secondUserId = 'second-user-id'

    // When
    setLastSeenUserIdAfterAuth(firstUserId, 'account')
    let retrievedUserId = await getLastSeenUserIdAfterAuth()
    expect(retrievedUserId).toBe(firstUserId)

    setLastSeenUserIdAfterAuth(secondUserId, 'account')
    retrievedUserId = await getLastSeenUserIdAfterAuth()

    // Then
    expect(retrievedUserId).toBe(secondUserId)
  })

  test('handles empty string userId', async () => {
    // Given
    const emptyUserId = ''

    // When
    setLastSeenUserIdAfterAuth(emptyUserId, 'account')

    // Then
    const retrievedUserId = await getLastSeenUserIdAfterAuth()
    // Empty string is falsy, so it falls back to 'unknown'
    expect(retrievedUserId).toBe('unknown')
  })

  test('handles undefined userId', async () => {
    // Given & When
    setLastSeenUserIdAfterAuth(undefined as any, undefined)

    // Then
    const retrievedUserId = await getLastSeenUserIdAfterAuth()
    // Undefined is falsy, so it falls back to 'unknown'
    expect(retrievedUserId).toBe('unknown')
  })

  test('persists userId across multiple getLastSeenUserIdAfterAuth calls', async () => {
    // Given
    const testUserId = 'persistent-user-id'
    setLastSeenUserIdAfterAuth(testUserId, 'account')

    // When - Call getLastSeenUserIdAfterAuth multiple times
    const firstCall = await getLastSeenUserIdAfterAuth()
    const secondCall = await getLastSeenUserIdAfterAuth()
    const thirdCall = await getLastSeenUserIdAfterAuth()

    // Then - All calls should return the same userId and fetchSessions should not be called
    expect(firstCall).toBe(testUserId)
    expect(secondCall).toBe(testUserId)
    expect(thirdCall).toBe(testUserId)
    expect(fetchSessions).not.toHaveBeenCalled()
  })
})

describe('getLastSeenAuthMethod', () => {
  beforeEach(() => {
    vi.mocked(getCurrentSessionId).mockReturnValue(undefined)
    vi.mocked(getAppAutomationToken).mockReturnValue(undefined)
    vi.mocked(themeToken).mockReturnValue(undefined)
    setLastSeenAuthMethod('none')
  })

  test('returns the existing authMethod if set', async () => {
    // Given
    setLastSeenAuthMethod('device_auth')

    // When
    const method = await getLastSeenAuthMethod()

    // Then
    expect(method).toBe('device_auth')
    expect(getCurrentSessionId).not.toHaveBeenCalled()
  })

  test('returns device_auth if there is a cached session', async () => {
    // Given
    vi.mocked(getCurrentSessionId).mockReturnValue('stored-user-id')

    // When
    const method = await getLastSeenAuthMethod()

    // Then
    expect(method).toBe('device_auth')
    expect(getCurrentSessionId).toHaveBeenCalledOnce()
  })

  test('returns partners_token if there is a partners token in the environment', async () => {
    // Given
    vi.mocked(getAppAutomationToken).mockReturnValue('partners-token-456')
    vi.mocked(automationTokenAuthMethod).mockReturnValue('partners_token')

    // When
    const method = await getLastSeenAuthMethod()

    // Then
    expect(method).toBe('partners_token')
    expect(getCurrentSessionId).toHaveBeenCalledOnce()
  })

  test('returns service_account_token if the service account token is in the environment', async () => {
    // Given
    vi.mocked(getAppAutomationToken).mockReturnValue('service-account-token-789')
    vi.mocked(automationTokenAuthMethod).mockReturnValue('service_account_token')

    // When
    const method = await getLastSeenAuthMethod()

    // Then
    expect(method).toBe('service_account_token')
  })

  test('returns custom_app_token if there is a theme token in the environment and doesnt start with shptka_', async () => {
    // Given
    vi.mocked(themeToken).mockReturnValue('theme-token-123')

    // When
    const method = await getLastSeenAuthMethod()

    // Then
    expect(method).toBe('custom_app_token')
    expect(getCurrentSessionId).toHaveBeenCalledOnce()
  })

  test('returns theme_access_token if there is a theme token in the environment and starts with shptka_', async () => {
    // Given
    vi.mocked(themeToken).mockReturnValue('shptka_theme-token-123')

    // When
    const method = await getLastSeenAuthMethod()

    // Then
    expect(method).toBe('theme_access_token')
    expect(getCurrentSessionId).toHaveBeenCalledOnce()
  })

  test('returns none if no auth method is detected', async () => {
    // When
    const method = await getLastSeenAuthMethod()

    // Then
    expect(method).toBe('none')
    expect(getCurrentSessionId).toHaveBeenCalledOnce()
  })
})

describe('getCredentialAuthMethod', () => {
  beforeEach(() => {
    vi.mocked(getCurrentSessionId).mockReturnValue(undefined)
    vi.mocked(getAppAutomationToken).mockReturnValue(undefined)
    vi.mocked(themeToken).mockReturnValue(undefined)
  })

  test('returns the automation token method over a cached session', () => {
    // Given
    vi.mocked(getCurrentSessionId).mockReturnValue('stored-user-id')
    vi.mocked(getAppAutomationToken).mockReturnValue('service-account-token-789')
    vi.mocked(automationTokenAuthMethod).mockReturnValue('service_account_token')

    // When
    const method = getCredentialAuthMethod()

    // Then
    expect(method).toBe('service_account_token')
  })

  test('returns the automation token method over a theme token', () => {
    // Given
    vi.mocked(getAppAutomationToken).mockReturnValue('partners-token-456')
    vi.mocked(automationTokenAuthMethod).mockReturnValue('partners_token')
    vi.mocked(themeToken).mockReturnValue('shptka_theme-token-123')

    // When
    const method = getCredentialAuthMethod()

    // Then
    expect(method).toBe('partners_token')
  })

  test('returns theme_access_token for a Theme Access password and custom_app_token for another password', () => {
    // Given
    vi.mocked(themeToken).mockReturnValueOnce('shptka_theme-token-123').mockReturnValueOnce('theme-token-123')

    // When
    const themeAccessMethod = getCredentialAuthMethod()
    const customAppMethod = getCredentialAuthMethod()

    // Then
    expect(themeAccessMethod).toBe('theme_access_token')
    expect(customAppMethod).toBe('custom_app_token')
  })

  test('returns undefined when no token variable is set', () => {
    // When
    const method = getCredentialAuthMethod()

    // Then
    expect(method).toBeUndefined()
  })
})

describe('ensureAuthenticated email fetch functionality', () => {
  test('fetches and sets email as alias during full auth flow', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_full_auth')
    vi.mocked(fetchSessions).mockResolvedValue(undefined)
    vi.mocked(businessPlatformRequest).mockResolvedValueOnce({
      currentUserAccount: {
        email: 'work@example.com',
      },
    })

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe('work@example.com')
    expect(got).toEqual(validTokens)
  })

  test('preserves existing alias when no alias provided', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(storeSessions).toBeCalledWith(fqdn, userId, validSessions[fqdn]![userId])
    expect(got).toEqual(validTokens)
  })

  test('preserves existing alias during refresh token flow', async () => {
    // Given
    const sessionsWithAlias: Sessions = {
      [fqdn]: {
        [userId]: {
          identity: {...validIdentityToken, alias: 'user@example.com'},
          applications: appTokens,
        },
      },
    }
    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(sessionsWithAlias)

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    expect(businessPlatformRequest).not.toHaveBeenCalled()
    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe('user@example.com')
    expect(got).toEqual(validTokens)
  })

  test('fetches email during token refresh error fallback', async () => {
    // Given
    const tokenResponseError = new InvalidGrantError()
    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(validSessions)
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(tokenResponseError)
    vi.mocked(businessPlatformRequest).mockResolvedValueOnce({
      currentUserAccount: {
        email: 'fallback@example.com',
      },
    })

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe('fallback@example.com')
    expect(got).toEqual(validTokens)
  })

  test('preserves existing alias during token refresh error fallback when email fetch fails', async () => {
    // Given
    const sessionsWithAlias: Sessions = {
      [fqdn]: {
        [userId]: {
          identity: {...validIdentityToken, alias: 'my-custom-alias'},
          applications: {},
        },
      },
    }
    const tokenResponseError = new InvalidGrantError()
    vi.mocked(validateSession).mockResolvedValueOnce('needs_refresh')
    vi.mocked(fetchSessions).mockResolvedValue(sessionsWithAlias)
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(tokenResponseError)
    vi.mocked(businessPlatformRequest).mockRejectedValueOnce(new Error('API Error'))

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe('my-custom-alias')
    expect(got).toEqual(validTokens)
  })

  test('falls back to userId as alias when email is not available', async () => {
    // Given
    vi.mocked(validateSession).mockResolvedValueOnce('needs_full_auth')
    vi.mocked(fetchSessions).mockResolvedValue(undefined)
    vi.mocked(businessPlatformRequest).mockResolvedValueOnce({
      currentUserAccount: {
        email: null,
      },
    })

    // When
    const got = await ensureAuthenticated(defaultApplications)

    // Then
    const storedSession = vi.mocked(storeSessions).mock.calls[0]![2]
    expect(storedSession.identity.alias).toBe(userId)
    expect(got).toEqual(validTokens)
  })
})
