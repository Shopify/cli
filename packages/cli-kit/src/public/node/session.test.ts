import {
  ensureAuthenticatedAdmin,
  ensureAuthenticatedAdminAsApp,
  ensureAuthenticatedAppManagementAndBusinessPlatform,
  ensureAuthenticatedBusinessPlatform,
  ensureAuthenticatedPartners,
  ensureAuthenticatedStorefront,
  ensureAuthenticatedThemes,
  ensureNoServiceAccountToken,
  isServiceAccountTokenSet,
  findSessionIdByAlias,
  logout,
  setCurrentSessionAlias,
  setLastSeenUserId,
} from './session.js'

import {nonRandomUUID} from './crypto.js'
import {AbortError, shouldReportErrorAsUnexpected} from './error.js'
import {getAppAutomationToken, getIdentityTokenInformation} from './environment.js'
import {shopifyFetch} from './http.js'
import * as fqdnModule from './context/fqdn.js'
import {mockAndCaptureOutput} from './testing/output.js'
import {
  ensureAuthenticated,
  setCommandSessionId,
  setLastSeenAuthMethod,
  setLastSeenUserIdAfterAuth,
} from '../../private/node/session.js'
import * as sessionStore from '../../private/node/session/store.js'
import {automationTokenVariable} from '../../private/node/session/automation-token.js'
import {ApplicationToken, Session} from '../../private/node/session/schema.js'
import {
  exchangeCustomPartnerToken,
  exchangeAppAutomationTokenForAppManagementAccessToken,
  exchangeAppAutomationTokenForBusinessPlatformAccessToken,
  revokeRefreshToken,
} from '../../private/node/session/exchange.js'
import {resolvePermanentStoreFqdn} from '../../private/node/session/permanent-store-domain.js'

import {vi, describe, expect, test, afterEach} from 'vitest'

const futureDate = new Date(2022, 1, 1, 11)

const partnersToken: ApplicationToken = {
  accessToken: 'custom_partners_token',
  expiresAt: futureDate,
  scopes: ['scope2'],
}

vi.mock('../../private/node/session.js')
vi.mock('../../private/node/session/exchange.js')
vi.mock('../../private/node/session/store.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../private/node/session/store.js')>()
  return {
    fetch: vi.fn(),
    remove: vi.fn(),
    removeSession: vi.fn(),
    updateSession: vi.fn(),
    getSessionAlias: vi.fn(),
    setSessionAlias: vi.fn(),
    findSessionByAlias: vi.fn(),
    UnreadableSessionStoreError: actual.UnreadableSessionStoreError,
  }
})
vi.mock('../../private/node/session/automation-token.js')
vi.mock('../../private/node/session/permanent-store-domain.js')
vi.mock('./environment.js')
vi.mock('./http.js')

describe('store command analytics session helpers', () => {
  test('sets last seen user id through the public session helper', () => {
    setLastSeenUserId('store-user-id')

    expect(setLastSeenUserIdAfterAuth).toHaveBeenCalledWith('store-user-id', undefined)
  })

  test('passes what the user ID identifies through the public session helper', () => {
    setLastSeenUserId('42', 'store_admin_user')

    expect(setLastSeenUserIdAfterAuth).toHaveBeenCalledWith('42', 'store_admin_user')
  })
})

describe('ensureNoServiceAccountToken', () => {
  test('fails while SHOPIFY_SERVICE_ACCOUNT_TOKEN is set', () => {
    vi.mocked(automationTokenVariable).mockReturnValue('SHOPIFY_SERVICE_ACCOUNT_TOKEN')

    expect(() => ensureNoServiceAccountToken()).toThrow("This command can't use SHOPIFY_SERVICE_ACCOUNT_TOKEN.")
  })

  test.each([undefined, 'SHOPIFY_APP_AUTOMATION_TOKEN', 'SHOPIFY_CLI_PARTNERS_TOKEN'])(
    'does nothing when the automation token variable is %s',
    (variable) => {
      vi.mocked(automationTokenVariable).mockReturnValue(variable)

      expect(() => ensureNoServiceAccountToken()).not.toThrow()
    },
  )
})

describe('isServiceAccountTokenSet', () => {
  test('is true while SHOPIFY_SERVICE_ACCOUNT_TOKEN is the selected variable', () => {
    vi.mocked(automationTokenVariable).mockReturnValue('SHOPIFY_SERVICE_ACCOUNT_TOKEN')

    expect(isServiceAccountTokenSet()).toBe(true)
  })

  test.each([undefined, 'SHOPIFY_APP_AUTOMATION_TOKEN', 'SHOPIFY_CLI_PARTNERS_TOKEN'])(
    'is false when the automation token variable is %s',
    (variable) => {
      vi.mocked(automationTokenVariable).mockReturnValue(variable)

      expect(isServiceAccountTokenSet()).toBe(false)
    },
  )
})

describe('findSessionIdByAlias', () => {
  test('returns the matching session ID without selecting it', async () => {
    // Given
    vi.mocked(sessionStore.findSessionByAlias).mockResolvedValueOnce('user-id')

    // When
    const got = await findSessionIdByAlias('work')

    // Then
    expect(got).toEqual('user-id')
    expect(sessionStore.findSessionByAlias).toHaveBeenCalledWith('work')
  })
})

describe('setCurrentSessionAlias', () => {
  test('selects a stored session by alias', async () => {
    // Given
    vi.mocked(sessionStore.findSessionByAlias).mockResolvedValueOnce('user-id')

    // When
    await setCurrentSessionAlias('work')

    // Then
    expect(sessionStore.findSessionByAlias).toHaveBeenCalledWith('work')
    expect(setCommandSessionId).toHaveBeenCalledWith('user-id')
  })

  test('clears the selected session when no alias is provided', async () => {
    // When
    await setCurrentSessionAlias(undefined)

    // Then
    expect(setCommandSessionId).toHaveBeenCalledWith(undefined)
  })

  test('throws when the alias is unknown', async () => {
    // Given
    vi.mocked(sessionStore.findSessionByAlias).mockResolvedValueOnce(undefined)

    // When/Then
    await expect(setCurrentSessionAlias('missing')).rejects.toThrow('No authenticated account found for alias')
  })
})

describe('ensureAuthenticatedStorefront', () => {
  test('returns only storefront token if success', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({storefront: 'storefront_token', userId: '1234-5678'})

    // When
    const got = await ensureAuthenticatedStorefront()

    // Then
    expect(got).toEqual('storefront_token')
    expect(setLastSeenAuthMethod).not.toBeCalled()
    expect(setLastSeenUserIdAfterAuth).not.toBeCalled()
  })

  test('returns the password if provided, and auth method is custom_app_token', async () => {
    // Given/When
    const got = await ensureAuthenticatedStorefront([], 'theme_access_password')

    // Then
    expect(got).toEqual('theme_access_password')
    expect(setLastSeenAuthMethod).toBeCalledWith('custom_app_token')
    expect(setLastSeenUserIdAfterAuth).toBeCalledWith(nonRandomUUID('theme_access_password'), 'credential')
  })

  test('returns the password if provided, and auth method is theme_access_token', async () => {
    // Given/When
    const got = await ensureAuthenticatedStorefront([], 'shptka_theme_access_password')

    // Then
    expect(got).toEqual('shptka_theme_access_password')
    expect(setLastSeenAuthMethod).toBeCalledWith('theme_access_token')
    expect(setLastSeenUserIdAfterAuth).toBeCalledWith(nonRandomUUID('shptka_theme_access_password'), 'credential')
  })

  test('throws error if there is no storefront token', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({partners: 'partners_token', userId: '1234-5678'})

    // When
    const got = ensureAuthenticatedStorefront()

    // Then
    await expect(got).rejects.toThrow(`No storefront token`)
  })
})

describe('ensureAuthenticatedAdmin', () => {
  test('returns only admin token if success', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({
      admin: {token: 'admin_token', storeFqdn: 'mystore.myshopify.com'},
      userId: '1234-5678',
    })

    // When
    const got = await ensureAuthenticatedAdmin('mystore')

    // Then
    expect(got).toEqual({token: 'admin_token', storeFqdn: 'mystore.myshopify.com'})
  })

  test('throws error if there is no token', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({partners: 'partners_token', userId: '1234-5678'})

    // When
    const got = ensureAuthenticatedAdmin('mystore')

    // Then
    await expect(got).rejects.toThrow(`No admin token`)
  })
})

describe('ensureAuthenticatedPartners', () => {
  test('returns only partners token if success', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({partners: 'partners_token', userId: '1234-5678'})

    // When
    const got = await ensureAuthenticatedPartners()

    // Then
    expect(got).toEqual({token: 'partners_token', userId: '1234-5678'})
  })

  test('throws error if there is no partners token', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({userId: '1234-5678'})

    // When
    const got = ensureAuthenticatedPartners()

    // Then
    await expect(got).rejects.toThrow(`No partners token`)
  })

  test('returns custom partners token if envvar is defined', async () => {
    // Given
    vi.mocked(exchangeCustomPartnerToken).mockResolvedValueOnce({
      accessToken: partnersToken.accessToken,
      userId: '575e2102-cb13-7bea-4631-ce3469eac491cdcba07d',
    })
    vi.mocked(getAppAutomationToken).mockReturnValue('custom_cli_token')

    // When
    const got = await ensureAuthenticatedPartners([])

    // Then
    expect(got).toEqual({token: 'custom_partners_token', userId: '575e2102-cb13-7bea-4631-ce3469eac491cdcba07d'})
    expect(ensureAuthenticated).not.toHaveBeenCalled()
  })
})

describe('ensureAuthenticatedTheme', () => {
  test('returns admin token when no password is provided', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({
      admin: {token: 'admin_token', storeFqdn: 'mystore.myshopify.com'},
      userId: '1234-5678',
    })

    // When
    const got = await ensureAuthenticatedThemes('mystore', undefined)

    // Then
    expect(got).toEqual({token: 'admin_token', storeFqdn: 'mystore.myshopify.com'})
    expect(setLastSeenAuthMethod).not.toBeCalled()
    expect(setLastSeenUserIdAfterAuth).not.toBeCalled()
  })

  test('passes additional auth options through to the shared authenticator', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({
      admin: {token: 'admin_token', storeFqdn: 'mystore.myshopify.com'},
      userId: '1234-5678',
    })

    // When
    const got = await ensureAuthenticatedThemes('mystore', undefined, [], {noPrompt: true})

    // Then
    expect(got).toEqual({token: 'admin_token', storeFqdn: 'mystore.myshopify.com'})
    expect(ensureAuthenticated).toHaveBeenCalledWith({adminApi: {scopes: [], storeFqdn: 'mystore'}}, process.env, {
      noPrompt: true,
    })
  })

  test('throws error if there is no token when no password is provided', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({userId: ''})

    // When
    const got = ensureAuthenticatedThemes('mystore', undefined)

    // Then
    await expect(got).rejects.toThrow(`No admin token`)
  })

  test('returns the password when is provided and custom_app_token', async () => {
    // When
    const got = await ensureAuthenticatedThemes('mystore.myshopify.com', 'password')

    // Then
    expect(got).toEqual({token: 'password', storeFqdn: 'mystore.myshopify.com'})
    expect(setLastSeenAuthMethod).toBeCalledWith('custom_app_token')
    expect(setLastSeenUserIdAfterAuth).toBeCalledWith(nonRandomUUID('password'), 'credential')
    expect(resolvePermanentStoreFqdn).not.toHaveBeenCalled()
  })

  test('returns the password when is provided and theme_access_token', async () => {
    // Given
    vi.mocked(resolvePermanentStoreFqdn).mockImplementation(async (store) => store)

    // When
    const got = await ensureAuthenticatedThemes('mystore.myshopify.com', 'shptka_password')

    // Then
    expect(got).toEqual({token: 'shptka_password', storeFqdn: 'mystore.myshopify.com'})
    expect(setLastSeenAuthMethod).toBeCalledWith('theme_access_token')
    expect(setLastSeenUserIdAfterAuth).toBeCalledWith(nonRandomUUID('shptka_password'), 'credential')
  })

  test("uses the store's permanent domain with a theme_access_token", async () => {
    // Given
    vi.mocked(resolvePermanentStoreFqdn).mockResolvedValueOnce('abc123-xy.myshopify.com')

    // When
    const got = await ensureAuthenticatedThemes('renamed-store.myshopify.com', 'shptka_password')

    // Then
    expect(resolvePermanentStoreFqdn).toHaveBeenCalledWith('renamed-store.myshopify.com')
    expect(got).toEqual({token: 'shptka_password', storeFqdn: 'abc123-xy.myshopify.com'})
  })

  // Synthetic passwords with a line break, an arrow-key escape sequence, the dots that hide a password, and letters
  // outside ASCII. An HTTP client refuses each one in a request header.
  test.each([
    'shptka_0000\n0000',
    '\u001b[Cshptka_00000000',
    '\u2022\u2022\u2022\u2022\u2022\u2022',
    'shptka_\u0160\u0172',
  ])('rejects a password with a character that a request header cannot carry (%j)', async (password) => {
    // When
    const error = await ensureAuthenticatedThemes('mystore.myshopify.com', password).catch((err: unknown) => err)

    // Then
    expect(error).toBeInstanceOf(AbortError)
    expect(shouldReportErrorAsUnexpected(error)).toBe(false)
    expect((error as AbortError).message).toBe(
      "The password for mystore.myshopify.com contains a character that isn't allowed.",
    )
    const {message, tryMessage, nextSteps} = error as AbortError
    expect(`${message} ${tryMessage} ${nextSteps}`).not.toContain(password)
    expect(setLastSeenAuthMethod).not.toHaveBeenCalled()
    expect(setLastSeenUserIdAfterAuth).not.toHaveBeenCalled()
    expect(resolvePermanentStoreFqdn).not.toHaveBeenCalled()
  })
})

describe('ensureAuthenticatedBusinessPlatform', () => {
  test('returns only business-platform token if success', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({businessPlatform: 'business_platform', userId: '1234-5678'})

    // When
    const got = await ensureAuthenticatedBusinessPlatform()

    // Then
    expect(got).toEqual('business_platform')
  })

  test('passes additional auth options through to the shared authenticator', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({businessPlatform: 'business_platform', userId: '1234-5678'})

    // When
    await ensureAuthenticatedBusinessPlatform([], {noPrompt: true})

    // Then
    expect(ensureAuthenticated).toHaveBeenCalledWith({businessPlatformApi: {scopes: []}}, process.env, {noPrompt: true})
  })

  test('throws error if there is no business_platform token', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({partners: 'partners_token', userId: '1234-5678'})

    // When
    const got = ensureAuthenticatedBusinessPlatform()

    // Then
    await expect(got).rejects.toThrow(`No business-platform token`)
  })

  test('exchanges the automation token with no fixed scopes when the caller allows one', async () => {
    // Given
    vi.mocked(getAppAutomationToken).mockReturnValue('custom_cli_token')
    vi.mocked(exchangeAppAutomationTokenForBusinessPlatformAccessToken).mockResolvedValueOnce({
      accessToken: 'business-platform-token',
      userId: '575e2102-cb13-7bea-4631-ce3469eac491cdcba07d',
    })

    // When
    const got = await ensureAuthenticatedBusinessPlatform([], {noPrompt: true, allowAutomationToken: true})

    // Then
    expect(got).toEqual('business-platform-token')
    expect(exchangeAppAutomationTokenForBusinessPlatformAccessToken).toHaveBeenCalledWith('custom_cli_token', [])
    expect(exchangeAppAutomationTokenForAppManagementAccessToken).not.toHaveBeenCalled()
    expect(ensureAuthenticated).not.toHaveBeenCalled()
  })

  test('uses the logged-in session when the caller allows a token but none is set', async () => {
    // Given
    vi.mocked(getAppAutomationToken).mockReturnValue(undefined)
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({businessPlatform: 'business_platform', userId: '1234-5678'})

    // When
    const got = await ensureAuthenticatedBusinessPlatform([], {noPrompt: true, allowAutomationToken: true})

    // Then
    expect(got).toEqual('business_platform')
    expect(ensureAuthenticated).toHaveBeenCalledWith({businessPlatformApi: {scopes: []}}, process.env, {noPrompt: true})
    expect(exchangeAppAutomationTokenForBusinessPlatformAccessToken).not.toHaveBeenCalled()
  })

  test('ignores the automation token when the caller does not allow one', async () => {
    // Given
    vi.mocked(getAppAutomationToken).mockReturnValue('custom_cli_token')
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({businessPlatform: 'business_platform', userId: '1234-5678'})

    // When
    const got = await ensureAuthenticatedBusinessPlatform()

    // Then
    expect(got).toEqual('business_platform')
    expect(exchangeAppAutomationTokenForBusinessPlatformAccessToken).not.toHaveBeenCalled()
  })
})

describe('ensureAuthenticatedAppManagementAndBusinessPlatform', () => {
  test('returns app management and business platform tokens if success', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({
      appManagement: 'app_management_token',
      businessPlatform: 'business_platform_token',
      userId: '1234-5678',
    })

    // When
    const got = await ensureAuthenticatedAppManagementAndBusinessPlatform()

    // Then
    expect(got).toEqual({
      appManagementToken: 'app_management_token',
      businessPlatformToken: 'business_platform_token',
      userId: '1234-5678',
    })
  })

  test('throws error if there are no tokens', async () => {
    // Given
    vi.mocked(ensureAuthenticated).mockResolvedValueOnce({userId: '1234-5678'})

    // When
    const got = ensureAuthenticatedAppManagementAndBusinessPlatform()

    // Then
    await expect(got).rejects.toThrow('No App Management or Business Platform token found after ensuring authenticated')
  })

  test('returns app management and business platform tokens if CLI token envvar is defined', async () => {
    // Given
    vi.mocked(getAppAutomationToken).mockReturnValue('custom_cli_token')
    vi.mocked(exchangeAppAutomationTokenForAppManagementAccessToken).mockResolvedValueOnce({
      accessToken: 'app-management-token',
      userId: '575e2102-cb13-7bea-4631-ce3469eac491cdcba07d',
    })
    vi.mocked(exchangeAppAutomationTokenForBusinessPlatformAccessToken).mockResolvedValueOnce({
      accessToken: 'business-platform-token',
      userId: '575e2102-cb13-7bea-4631-ce3469eac491cdcba07d',
    })

    // When
    const got = await ensureAuthenticatedAppManagementAndBusinessPlatform()

    // Then
    expect(got).toEqual({
      appManagementToken: 'app-management-token',
      userId: '575e2102-cb13-7bea-4631-ce3469eac491cdcba07d',
      businessPlatformToken: 'business-platform-token',
    })
    // No fixed scopes, so a service account with Dev store management gets the scope that store lookups need.
    expect(exchangeAppAutomationTokenForBusinessPlatformAccessToken).toHaveBeenCalledWith('custom_cli_token', [])
    expect(ensureAuthenticated).not.toHaveBeenCalled()
  })
})

describe('ensureAuthenticatedAdminAsApp', () => {
  test('returns admin token if success', async () => {
    // Given
    vi.mocked(shopifyFetch).mockResolvedValueOnce({
      status: 200,
      text: async () => JSON.stringify({access_token: 'app_access_token'}),
    } as any)

    // When
    const got = await ensureAuthenticatedAdminAsApp('mystore.myshopify.com', 'client123', 'secret456')

    // Then
    expect(got).toEqual({token: 'app_access_token', storeFqdn: 'mystore.myshopify.com'})
  })

  test('throws error if app is not installed', async () => {
    // Given
    vi.mocked(shopifyFetch).mockResolvedValueOnce({
      status: 400,
      text: async () => 'error: app_not_installed',
    } as any)

    // When
    const got = ensureAuthenticatedAdminAsApp('mystore.myshopify.com', 'client123', 'secret456')

    // Then
    await expect(got).rejects.toThrow(/App is not installed/)
  })

  test('throws error on other 400 errors', async () => {
    // Given
    vi.mocked(shopifyFetch).mockResolvedValueOnce({
      status: 400,
      statusText: 'Bad Request',
      text: async () => 'invalid credentials',
    } as any)

    // When
    const got = ensureAuthenticatedAdminAsApp('mystore.myshopify.com', 'client123', 'secret456')

    // Then
    await expect(got).rejects.toThrow('Failed to get access token for app client123 on store mystore.myshopify.com')
  })

  test('normalizes the store before sending the client secret', async () => {
    // Given
    vi.mocked(shopifyFetch).mockResolvedValueOnce({
      status: 200,
      text: async () => JSON.stringify({access_token: 'app_access_token'}),
    } as any)

    // When
    const got = await ensureAuthenticatedAdminAsApp('mystore', 'client123', 'secret456')

    // Then
    expect(shopifyFetch).toHaveBeenCalledWith(
      'https://mystore.myshopify.com/admin/oauth/access_token',
      expect.anything(),
      'slow-request',
    )
    expect(got).toEqual({token: 'app_access_token', storeFqdn: 'mystore.myshopify.com'})
  })

  test('only sends the client secret to a Shopify store domain', async () => {
    // Given
    vi.mocked(shopifyFetch).mockResolvedValueOnce({
      status: 200,
      text: async () => JSON.stringify({access_token: 'app_access_token'}),
    } as any)

    // When
    await ensureAuthenticatedAdminAsApp('evil.attacker.test', 'client123', 'secret456')

    // Then
    expect(shopifyFetch).toHaveBeenCalledWith(
      'https://evil.attacker.test.myshopify.com/admin/oauth/access_token',
      expect.anything(),
      'slow-request',
    )
  })

  test.each(['evil.attacker.test:8443', 'mystore.myshopify.com:8443', 'user@mystore.myshopify.com'])(
    'rejects %s without sending the client secret',
    async (store) => {
      // When
      const got = ensureAuthenticatedAdminAsApp(store, 'client123', 'secret456')

      // Then
      await expect(got).rejects.toThrow(`Invalid store value: ${store}`)
      expect(shopifyFetch).not.toHaveBeenCalled()
    },
  )
})

describe('logout', () => {
  afterEach(() => {
    mockAndCaptureOutput().clear()
  })

  function sessionWithRefreshToken(refreshToken: string, userId: string): Session {
    return {
      identity: {accessToken: `access-${userId}`, refreshToken, expiresAt: futureDate, scopes: [], userId},
      applications: {},
    }
  }

  test('revokes every stored refresh token for the current Identity host before removing local data', async () => {
    // Given
    vi.spyOn(fqdnModule, 'identityFqdn').mockResolvedValue('fqdn.com')
    vi.mocked(sessionStore.fetch).mockResolvedValue({
      'fqdn.com': {
        'user-1': sessionWithRefreshToken('refresh-1', 'user-1'),
        'user-2': sessionWithRefreshToken('refresh-2', 'user-2'),
      },
      'other.fqdn.com': {
        'user-other': sessionWithRefreshToken('refresh-other', 'user-other'),
      },
    })
    vi.mocked(revokeRefreshToken).mockResolvedValue(true)
    const output = mockAndCaptureOutput()

    // When
    await logout()

    // Then
    expect(revokeRefreshToken).toHaveBeenCalledTimes(2)
    expect(revokeRefreshToken).toHaveBeenCalledWith('refresh-1')
    expect(revokeRefreshToken).toHaveBeenCalledWith('refresh-2')
    expect(revokeRefreshToken).not.toHaveBeenCalledWith('refresh-other')
    expect(sessionStore.remove).toHaveBeenCalledOnce()
    const removeOrder = vi.mocked(sessionStore.remove).mock.invocationCallOrder[0]!
    for (const revokeOrder of vi.mocked(revokeRefreshToken).mock.invocationCallOrder) {
      expect(removeOrder).toBeGreaterThan(revokeOrder)
    }
    expect(output.debug()).not.toContain("Couldn't revoke your CLI tokens at Shopify")
    expect(output.warn()).toBe('')
  })

  test('removes local data and logs the failure once at debug level when revocation fails', async () => {
    // Given
    vi.spyOn(fqdnModule, 'identityFqdn').mockResolvedValue('fqdn.com')
    vi.mocked(sessionStore.fetch).mockResolvedValue({
      'fqdn.com': {
        'user-1': sessionWithRefreshToken('refresh-1', 'user-1'),
        'user-2': sessionWithRefreshToken('refresh-2', 'user-2'),
      },
    })
    vi.mocked(revokeRefreshToken).mockResolvedValue(false)
    const output = mockAndCaptureOutput()

    // When
    await logout()

    // Then
    expect(sessionStore.remove).toHaveBeenCalledOnce()
    expect(output.debug().split("Couldn't revoke your CLI tokens at Shopify").length - 1).toBe(1)
    expect(output.debug()).not.toContain('refresh-')
    expect(output.warn()).toBe('')
  })

  test('removes local data when reading sessions throws', async () => {
    // Given
    vi.spyOn(fqdnModule, 'identityFqdn').mockResolvedValue('fqdn.com')
    vi.mocked(sessionStore.fetch).mockRejectedValue(new Error('boom'))

    // When
    const got = logout()

    // Then
    await expect(got).rejects.toThrow('boom')
    expect(sessionStore.remove).toHaveBeenCalledOnce()
  })

  test('does not revoke the refresh token supplied through the environment', async () => {
    // Given
    vi.spyOn(fqdnModule, 'identityFqdn').mockResolvedValue('fqdn.com')
    vi.mocked(sessionStore.fetch).mockResolvedValue({
      'fqdn.com': {
        'user-env': sessionWithRefreshToken('refresh-env', 'user-env'),
        'user-1': sessionWithRefreshToken('refresh-1', 'user-1'),
      },
    })
    vi.mocked(getIdentityTokenInformation).mockReturnValue({accessToken: 'a', refreshToken: 'refresh-env', userId: 'u'})
    vi.mocked(revokeRefreshToken).mockResolvedValue(true)

    // When
    await logout()

    // Then
    expect(revokeRefreshToken).toHaveBeenCalledOnce()
    expect(revokeRefreshToken).toHaveBeenCalledWith('refresh-1')
    expect(sessionStore.remove).toHaveBeenCalledOnce()
  })

  test('clears an unreadable session store without throwing', async () => {
    // Given
    vi.spyOn(fqdnModule, 'identityFqdn').mockResolvedValue('fqdn.com')
    vi.mocked(sessionStore.fetch).mockRejectedValue(new sessionStore.UnreadableSessionStoreError())

    // When
    await logout()

    // Then
    expect(revokeRefreshToken).not.toHaveBeenCalled()
    expect(sessionStore.remove).toHaveBeenCalledOnce()
  })

  test('makes no revocation request when there are no stored sessions', async () => {
    // Given
    vi.spyOn(fqdnModule, 'identityFqdn').mockResolvedValue('fqdn.com')
    vi.mocked(sessionStore.fetch).mockResolvedValue(undefined)
    const output = mockAndCaptureOutput()

    // When
    await logout()

    // Then
    expect(revokeRefreshToken).not.toHaveBeenCalled()
    expect(sessionStore.remove).toHaveBeenCalledOnce()
    expect(output.debug()).not.toContain("Couldn't revoke your CLI tokens at Shopify")
    expect(output.warn()).toBe('')
  })
})
