import {getStoreInfo} from './index.js'
import {storeInfoJsonOutputSchema} from './types.js'
import {StoreLookupStoreNotFoundError, fetchDestinationsContext} from '../../../utilities/store-lookup/destinations.js'
import {
  fetchOptionalOrganizationShop,
  fetchOrganizationShop,
} from '../../../utilities/store-lookup/organization-shop.js'
import {STORE_AUTH_APP_CLIENT_ID} from '../auth/config.js'
import {loadStoredStoreSession} from '../auth/session-lifecycle.js'
import {recordStoreFqdnMetadata} from '../attribution.js'
import {getPreviewStore, PreviewStoreRequestError} from '../create/preview/client.js'
import {clearStoredStoreAppSession, getCurrentStoredStoreAppSession} from '@shopify/cli-kit/node/store-auth-session'
import {AbortError, BugError} from '@shopify/cli-kit/node/error'
import {adminUrl} from '@shopify/cli-kit/node/api/admin'
import {graphqlRequest} from '@shopify/cli-kit/node/api/graphql'
import {setLastSeenUserId, isServiceAccountTokenSet} from '@shopify/cli-kit/node/session'
import {fetchOrganizations, type OrganizationWithDetails} from '@shopify/organizations'
import {beforeEach, describe, test, expect, vi} from 'vitest'
import type {OrganizationShopFields} from '../../../utilities/store-lookup/types.js'
import type {Store} from '../../../api/graphql/business-platform-organizations/generated/types.js'

vi.mock('../../../utilities/store-lookup/destinations.js', async () => {
  const actual = await vi.importActual<typeof import('../../../utilities/store-lookup/destinations.js')>(
    '../../../utilities/store-lookup/destinations.js',
  )
  return {
    ...actual,
    fetchDestinationsContext: vi.fn(),
  }
})
vi.mock('../../../utilities/store-lookup/organization-shop.js')
vi.mock('../auth/session-lifecycle.js')
vi.mock('@shopify/cli-kit/node/store-auth-session', async () => {
  const actual = await vi.importActual<typeof import('@shopify/cli-kit/node/store-auth-session')>(
    '@shopify/cli-kit/node/store-auth-session',
  )
  return {
    clearStoredStoreAppSession: vi.fn(),
    getCurrentStoredStoreAppSession: vi.fn(),
    storedSessionUserIdKind: actual.storedSessionUserIdKind,
  }
})
vi.mock('../attribution.js')
vi.mock('../create/preview/client.js', async () => {
  const actual = await vi.importActual<typeof import('../create/preview/client.js')>('../create/preview/client.js')
  return {
    ...actual,
    getPreviewStore: vi.fn(),
  }
})
vi.mock('@shopify/cli-kit/node/api/graphql')
vi.mock('@shopify/cli-kit/node/session')
vi.mock('@shopify/organizations', async () => {
  const actual = await vi.importActual<typeof import('@shopify/organizations')>('@shopify/organizations')
  return {
    ...actual,
    fetchOrganizations: vi.fn(),
  }
})
vi.mock('@shopify/cli-kit/node/api/admin', async () => {
  const actual = await vi.importActual<typeof import('@shopify/cli-kit/node/api/admin')>(
    '@shopify/cli-kit/node/api/admin',
  )
  return {
    ...actual,
    adminUrl: vi.fn(),
  }
})

const SHOP = 'shop.myshopify.com'
const STORED_SESSION = {
  store: SHOP,
  clientId: STORE_AUTH_APP_CLIENT_ID,
  userId: '42',
  accessToken: 'token',
  refreshToken: 'refresh-token',
  scopes: ['read_products'],
  acquiredAt: '2026-04-02T00:00:00.000Z',
}

function orgShop(overrides: Partial<OrganizationShopFields> = {}): OrganizationShopFields {
  return {
    shopifyShopId: '72193245184',
    name: 'My Shop (Org)',
    primaryDomain: `https://${SHOP}`,
    storeType: 'PRODUCTION',
    developerPreviewHandle: 'extended_variants',
    planName: 'professional',
    ownerName: 'Jane Doe',
    ownerEmail: 'jane@acme.com',
    ...overrides,
  }
}

function adminShop(overrides: Record<string, unknown> = {}) {
  return {
    id: 'gid://shopify/Shop/72193245184',
    name: 'My Shop',
    myshopifyDomain: SHOP,
    email: 'jane@acme.com',
    shopOwnerName: 'Jane Doe',
    plan: {
      publicDisplayName: 'Grow',
      partnerDevelopment: false,
    },
    ...overrides,
  }
}

// Structural fake of graphql-request's `ClientError`; production matches on shape.
function makeClientErrorLike(status: number, message = 'GraphQL Error'): Error {
  const error = new Error(message) as Error & {response: {status: number; errors: {message: string}[]}}
  error.response = {status, errors: [{message}]}
  return error
}

function organizationWithDetails(overrides: Partial<OrganizationWithDetails> = {}): OrganizationWithDetails {
  return {
    id: '149572536',
    businessName: 'Acme Holdings',
    status: 'ACTIVE',
    shopCount: 2,
    url: 'https://admin.shopify.com/org/149572536',
    ...overrides,
  }
}

function mockStoredStoreAuth(): void {
  vi.mocked(getCurrentStoredStoreAppSession).mockReturnValue(STORED_SESSION)
}

function mockBusinessPlatformUnavailable(
  error: Error = new StoreLookupStoreNotFoundError(
    `Couldn't find a store with domain ${SHOP} for the current account.`,
  ),
): void {
  vi.mocked(fetchDestinationsContext).mockRejectedValue(error)
}

function mockStoreAuthFallback(): void {
  mockStoredStoreAuth()
  mockBusinessPlatformUnavailable()
}

describe('getStoreInfo', () => {
  beforeEach(() => {
    vi.mocked(getCurrentStoredStoreAppSession).mockReturnValue(undefined)
    vi.mocked(fetchDestinationsContext).mockResolvedValue({owningOrg: {name: 'Acme Holdings', id: '149572536'}})
    vi.mocked(fetchOrganizationShop).mockResolvedValue(orgShop())
    vi.mocked(fetchOptionalOrganizationShop).mockResolvedValue(undefined)
    // Two organizations by default, so the not-found fallback below has nothing to pick.
    vi.mocked(fetchOrganizations).mockResolvedValue([organizationWithDetails(), organizationWithDetails({id: '1'})])
    vi.mocked(loadStoredStoreSession).mockResolvedValue(STORED_SESSION)
    vi.mocked(adminUrl).mockReturnValue(`https://${SHOP}/admin/api/unstable/graphql.json`)
    vi.mocked(graphqlRequest).mockResolvedValue({shop: adminShop()})
  })

  test('throws AbortError when no store is provided', async () => {
    const err = await getStoreInfo({}).catch((error: unknown) => error)
    expect(err).toBeInstanceOf(AbortError)
    expect((err as AbortError).message).toContain('No store')
    expect(fetchDestinationsContext).not.toHaveBeenCalled()
    expect(loadStoredStoreSession).not.toHaveBeenCalled()
  })

  test('uses BP destinations and org-shop when there is no stored store auth session', async () => {
    const result = await getStoreInfo({store: SHOP})

    expect(getCurrentStoredStoreAppSession).toHaveBeenCalledWith(SHOP)
    expect(fetchDestinationsContext).toHaveBeenCalledWith({store: SHOP, noPrompt: false})
    expect(fetchOrganizationShop).toHaveBeenCalledWith({
      store: SHOP,
      organizationId: '149572536',
      organizationName: 'Acme Holdings',
      noPrompt: false,
    })
    expect(loadStoredStoreSession).not.toHaveBeenCalled()
    expect(graphqlRequest).not.toHaveBeenCalled()
    expect(getPreviewStore).not.toHaveBeenCalled()
    expect(result).toEqual({
      id: 'gid://shopify/Shop/72193245184',
      displayName: 'My Shop (Org)',
      subdomain: SHOP,
      organizationId: '149572536',
      organizationName: 'Acme Holdings',
      storeOwner: {name: 'Jane Doe', email: 'jane@acme.com'},
      type: 'production',
      plan: 'grow',
      featurePreview: 'extended_variants',
      adminUrl: 'https://admin.shopify.com/store/shop',
    })
    expect(storeInfoJsonOutputSchema.validate(result)).toEqual(result)
  })

  test('returns fresh access and save URLs for locally stored preview stores', async () => {
    vi.mocked(getCurrentStoredStoreAppSession).mockReturnValueOnce({
      store: SHOP,
      clientId: STORE_AUTH_APP_CLIENT_ID,
      userId: 'placeholder-uuid',
      accessToken: 'shpat_preview_token',
      scopes: [],
      acquiredAt: '2026-06-08T12:00:00.000Z',
      kind: 'preview',
      preview: {
        placeholderAccountUuid: 'placeholder-uuid',
        shopId: '123',
        name: 'Lavender Candles',
        country: 'US',
        createdAt: '2026-06-08T12:00:00.000Z',
        accessUrl: 'https://app.shopify.com/auth/preview-store?token=stale-access-token',
      },
    })
    vi.mocked(getPreviewStore).mockResolvedValueOnce({
      shop: {id: '123', name: 'Lavender Candles', domain: SHOP},
      accessUrl: 'https://app.shopify.com/auth/preview-store?token=fresh-access-token',
      claimUrl: 'https://admin.shopify.com/store-transfer/accept/claim-token',
    })

    const result = await getStoreInfo({store: SHOP})

    expect(fetchDestinationsContext).not.toHaveBeenCalled()
    expect(fetchOrganizationShop).not.toHaveBeenCalled()
    expect(recordStoreFqdnMetadata).toHaveBeenCalledWith(SHOP, true, '123')
    expect(setLastSeenUserId).toHaveBeenCalledWith('placeholder-uuid', 'account')
    expect(getPreviewStore).toHaveBeenCalledWith({
      shopId: '123',
      adminApiToken: 'shpat_preview_token',
    })
    expect(result).toEqual({
      id: 'gid://shopify/Shop/123',
      displayName: 'Lavender Candles',
      subdomain: SHOP,
      accessUrl: 'https://app.shopify.com/auth/preview-store?token=fresh-access-token',
      saveUrl: 'https://admin.shopify.com/store-transfer/accept/claim-token',
      type: 'preview',
      country: 'US',
      authScopes: [],
    })
    // The admin URL doesn't resolve for an unclaimed preview store, so it's deliberately omitted.
    expect(result.adminUrl).toBeUndefined()
    expect(getPreviewStore).toHaveBeenCalledOnce()
    expect(JSON.parse(storeInfoJsonOutputSchema.encode(result))).toEqual(result)
  })

  test.each([401, 404])(
    'clears the stale preview session and prompts re-auth when the preview store lookup returns %s',
    async (status) => {
      vi.mocked(getCurrentStoredStoreAppSession).mockReturnValueOnce({
        store: SHOP,
        clientId: STORE_AUTH_APP_CLIENT_ID,
        userId: 'placeholder-uuid',
        accessToken: 'shpat_preview_token',
        // Preview stores are preapproved for a large, fixed scope catalog; the re-auth message
        // should not dump the whole list back at the user (see the placeholder assertion below).
        scopes: ['read_products', 'write_products', 'read_themes'],
        acquiredAt: '2026-06-08T12:00:00.000Z',
        kind: 'preview',
        preview: {
          placeholderAccountUuid: 'placeholder-uuid',
          shopId: '123',
          name: 'Lavender Candles',
          createdAt: '2026-06-08T12:00:00.000Z',
          accessUrl: 'https://app.shopify.com/auth/preview-store?token=stale-access-token',
        },
      })
      vi.mocked(getPreviewStore).mockRejectedValueOnce(
        new PreviewStoreRequestError(status, `Preview store lookup failed with HTTP ${status}.`),
      )

      await expect(getStoreInfo({store: SHOP})).rejects.toMatchObject({
        message: `The preview store ${SHOP} has likely been claimed, so its stored authentication is no longer valid.`,
        nextSteps: [
          [
            'Run',
            {command: `shopify store auth --store ${SHOP} --scopes <comma-separated-scopes>`},
            'to re-authenticate',
          ],
        ],
      })
      expect(clearStoredStoreAppSession).toHaveBeenCalledWith(SHOP, 'placeholder-uuid')
    },
  )

  test('rethrows unrelated preview store lookup failures without clearing the session', async () => {
    vi.mocked(getCurrentStoredStoreAppSession).mockReturnValueOnce({
      store: SHOP,
      clientId: STORE_AUTH_APP_CLIENT_ID,
      userId: 'placeholder-uuid',
      accessToken: 'shpat_preview_token',
      scopes: ['read_products'],
      acquiredAt: '2026-06-08T12:00:00.000Z',
      kind: 'preview',
      preview: {
        placeholderAccountUuid: 'placeholder-uuid',
        shopId: '123',
        name: 'Lavender Candles',
        createdAt: '2026-06-08T12:00:00.000Z',
        accessUrl: 'https://app.shopify.com/auth/preview-store?token=stale-access-token',
      },
    })
    vi.mocked(getPreviewStore).mockRejectedValueOnce(
      new PreviewStoreRequestError(500, 'Preview store lookup failed with HTTP 500.'),
    )

    await expect(getStoreInfo({store: SHOP})).rejects.toThrow('Preview store lookup failed with HTTP 500.')
    expect(clearStoredStoreAppSession).not.toHaveBeenCalled()
  })

  test('surfaces cached Admin API scopes for locally stored preview stores', async () => {
    vi.mocked(getCurrentStoredStoreAppSession).mockReturnValueOnce({
      store: SHOP,
      clientId: STORE_AUTH_APP_CLIENT_ID,
      userId: 'placeholder-uuid',
      accessToken: 'shpat_preview_token',
      scopes: ['read_themes', 'write_themes'],
      acquiredAt: '2026-06-08T12:00:00.000Z',
      kind: 'preview',
      preview: {
        placeholderAccountUuid: 'placeholder-uuid',
        shopId: '123',
        name: 'Lavender Candles',
        createdAt: '2026-06-08T12:00:00.000Z',
        accessUrl: 'https://app.shopify.com/auth/preview-store?token=stale-access-token',
      },
    })
    vi.mocked(getPreviewStore).mockResolvedValueOnce({
      shop: {id: '123', name: 'Lavender Candles', domain: SHOP},
      accessUrl: 'https://app.shopify.com/auth/preview-store?token=fresh-access-token',
      claimUrl: 'https://admin.shopify.com/store-transfer/accept/claim-token',
    })

    const result = await getStoreInfo({store: SHOP})

    expect(result.authScopes).toEqual(['read_themes', 'write_themes'])
  })

  test('omits the save URL when the preview store lookup degrades the claim URL', async () => {
    vi.mocked(getCurrentStoredStoreAppSession).mockReturnValueOnce({
      store: SHOP,
      clientId: STORE_AUTH_APP_CLIENT_ID,
      userId: 'placeholder-uuid',
      accessToken: 'shpat_preview_token',
      scopes: [],
      acquiredAt: '2026-06-08T12:00:00.000Z',
      kind: 'preview',
      preview: {
        placeholderAccountUuid: 'placeholder-uuid',
        shopId: '123',
        name: 'Lavender Candles',
        createdAt: '2026-06-08T12:00:00.000Z',
        accessUrl: 'https://app.shopify.com/auth/preview-store?token=stale-access-token',
      },
    })
    vi.mocked(getPreviewStore).mockResolvedValueOnce({
      shop: {id: '123', name: 'Lavender Candles', domain: SHOP},
      accessUrl: 'https://app.shopify.com/auth/preview-store?token=fresh-access-token',
    })

    const result = await getStoreInfo({store: SHOP})

    expect(result).toEqual({
      id: 'gid://shopify/Shop/123',
      displayName: 'Lavender Candles',
      subdomain: SHOP,
      accessUrl: 'https://app.shopify.com/auth/preview-store?token=fresh-access-token',
      authScopes: [],
      type: 'preview',
    })
    expect(result.saveUrl).toBeUndefined()
    expect(result).not.toHaveProperty('country')
  })

  test('prefers BP when store auth exists and BP can resolve the store', async () => {
    mockStoredStoreAuth()

    const result = await getStoreInfo({store: SHOP})

    expect(fetchDestinationsContext).toHaveBeenCalledWith({store: SHOP, noPrompt: true})
    expect(fetchOrganizationShop).toHaveBeenCalledWith({
      store: SHOP,
      organizationId: '149572536',
      organizationName: 'Acme Holdings',
      noPrompt: true,
    })
    expect(loadStoredStoreSession).not.toHaveBeenCalled()
    expect(graphqlRequest).not.toHaveBeenCalled()
    expect(result).toEqual({
      id: 'gid://shopify/Shop/72193245184',
      displayName: 'My Shop (Org)',
      subdomain: SHOP,
      organizationId: '149572536',
      organizationName: 'Acme Holdings',
      storeOwner: {name: 'Jane Doe', email: 'jane@acme.com'},
      type: 'production',
      plan: 'grow',
      featurePreview: 'extended_variants',
      adminUrl: 'https://admin.shopify.com/store/shop',
    })
    expect(getPreviewStore).not.toHaveBeenCalled()
  })

  test('falls back to stored store auth when BP cannot resolve a store-auth store', async () => {
    mockStoreAuthFallback()

    const result = await getStoreInfo({store: SHOP})

    expect(fetchDestinationsContext).toHaveBeenCalledWith({store: SHOP, noPrompt: true})
    expect(fetchOrganizationShop).not.toHaveBeenCalled()
    expect(loadStoredStoreSession).toHaveBeenCalledWith(SHOP)
    expect(recordStoreFqdnMetadata).toHaveBeenCalledWith(SHOP, true)
    expect(setLastSeenUserId).toHaveBeenCalledWith('42', 'store_admin_user')
    expect(adminUrl).toHaveBeenCalledWith(SHOP, 'unstable')
    expect(graphqlRequest).toHaveBeenCalledWith({
      query: expect.stringContaining('query StoreInfoAdminShop'),
      api: 'Admin',
      url: `https://${SHOP}/admin/api/unstable/graphql.json`,
      token: 'token',
      responseOptions: {handleErrors: false},
    })
    expect(result).toEqual({
      id: 'gid://shopify/Shop/72193245184',
      displayName: 'My Shop',
      subdomain: SHOP,
      storeOwner: {name: 'Jane Doe', email: 'jane@acme.com'},
      plan: 'Grow',
      adminUrl: 'https://admin.shopify.com/store/shop',
      authScopes: ['read_products'],
    })
    expect(graphqlRequest).toHaveBeenCalledOnce()
    expect(JSON.parse(storeInfoJsonOutputSchema.encode(result))).toEqual(result)
  })

  test('falls back to stored store auth when BP auth would need to prompt', async () => {
    const noPromptError = new AbortError(`The currently available CLI credentials are invalid.

The CLI is currently unable to prompt for reauthentication.`)
    mockStoreAuthFallback()
    mockBusinessPlatformUnavailable(noPromptError)

    const result = await getStoreInfo({store: SHOP})

    expect(fetchDestinationsContext).toHaveBeenCalledWith({store: SHOP, noPrompt: true})
    expect(loadStoredStoreSession).toHaveBeenCalledWith(SHOP)
    expect(result.displayName).toBe('My Shop')
  })

  test('throws the BP error when BP cannot resolve a store and no store auth exists', async () => {
    mockBusinessPlatformUnavailable()

    await expect(getStoreInfo({store: SHOP})).rejects.toMatchObject({
      message: `Couldn't find a store with domain ${SHOP} for the current account.`,
    })
    expect(loadStoredStoreSession).not.toHaveBeenCalled()
  })

  test('finds the store through the only organization when the destinations lookup misses it', async () => {
    // A service account can open only the stores it created, so another store in its organization is
    // not among its destinations. The Organizations API still lists it.
    vi.mocked(isServiceAccountTokenSet).mockReturnValue(true)
    mockBusinessPlatformUnavailable()
    vi.mocked(fetchOrganizations).mockResolvedValue([organizationWithDetails()])
    vi.mocked(fetchOptionalOrganizationShop).mockResolvedValue(orgShop())

    const result = await getStoreInfo({store: SHOP})

    expect(fetchOptionalOrganizationShop).toHaveBeenCalledWith({
      store: SHOP,
      organizationId: '149572536',
      noPrompt: false,
    })
    expect(result).toMatchObject({
      id: 'gid://shopify/Shop/72193245184',
      displayName: 'My Shop (Org)',
      organizationId: '149572536',
      organizationName: 'Acme Holdings',
      type: 'production',
    })
    expect(storeInfoJsonOutputSchema.validate(result)).toEqual(result)
  })

  test('still reports the store as not found when the only organization does not list it either', async () => {
    mockBusinessPlatformUnavailable()
    vi.mocked(fetchOrganizations).mockResolvedValue([organizationWithDetails()])

    await expect(getStoreInfo({store: SHOP})).rejects.toMatchObject({
      message: `Couldn't find a store with domain ${SHOP} for the current account.`,
    })
  })

  test('still reports the store as not found when the organization lookup itself fails', async () => {
    mockBusinessPlatformUnavailable()
    vi.mocked(fetchOrganizations).mockResolvedValue([organizationWithDetails()])
    vi.mocked(fetchOptionalOrganizationShop).mockRejectedValue(new Error('401'))

    await expect(getStoreInfo({store: SHOP})).rejects.toMatchObject({
      message: `Couldn't find a store with domain ${SHOP} for the current account.`,
    })
  })

  test('rethrows unexpected BP errors instead of falling back to stored store auth', async () => {
    mockStoredStoreAuth()
    vi.mocked(fetchDestinationsContext).mockRejectedValue(new Error('upstream exploded'))

    await expect(getStoreInfo({store: SHOP})).rejects.toThrow('upstream exploded')
    expect(loadStoredStoreSession).not.toHaveBeenCalled()
  })

  test('ignores a stored preview session while the service account token is set', async () => {
    vi.mocked(isServiceAccountTokenSet).mockReturnValue(true)
    vi.mocked(getCurrentStoredStoreAppSession).mockReturnValue({
      ...STORED_SESSION,
      kind: 'preview',
      preview: {
        placeholderAccountUuid: 'placeholder-uuid',
        shopId: '123',
        name: 'Lavender Candles',
        country: 'US',
        createdAt: '2026-06-08T12:00:00.000Z',
        accessUrl: 'https://app.shopify.com/auth/preview-store?token=access-token',
      },
    })

    const result = await getStoreInfo({store: SHOP})

    expect(getCurrentStoredStoreAppSession).not.toHaveBeenCalled()
    expect(getPreviewStore).not.toHaveBeenCalled()
    expect(fetchDestinationsContext).toHaveBeenCalledWith({store: SHOP, noPrompt: false})
    expect(result.displayName).toBe('My Shop (Org)')
  })

  test('throws the BP error instead of falling back to stored store auth while the service account token is set', async () => {
    vi.mocked(isServiceAccountTokenSet).mockReturnValue(true)
    mockStoreAuthFallback()

    await expect(getStoreInfo({store: SHOP})).rejects.toMatchObject({
      message: `Couldn't find a store with domain ${SHOP} for the current account.`,
    })
    expect(getCurrentStoredStoreAppSession).not.toHaveBeenCalled()
    expect(loadStoredStoreSession).not.toHaveBeenCalled()
    expect(graphqlRequest).not.toHaveBeenCalled()
  })

  test('uses the refreshed session store returned by the stored-auth loader', async () => {
    mockStoreAuthFallback()
    vi.mocked(loadStoredStoreSession).mockResolvedValue({
      ...STORED_SESSION,
      store: 'permanent-shop.myshopify.com',
      accessToken: 'fresh-token',
    })
    vi.mocked(graphqlRequest).mockResolvedValue({
      shop: adminShop({myshopifyDomain: 'permanent-shop.myshopify.com'}),
    })

    const result = await getStoreInfo({store: SHOP})

    expect(recordStoreFqdnMetadata).toHaveBeenCalledWith('permanent-shop.myshopify.com', true)
    expect(adminUrl).toHaveBeenCalledWith('permanent-shop.myshopify.com', 'unstable')
    expect(graphqlRequest).toHaveBeenCalledWith(expect.objectContaining({token: 'fresh-token'}))
    expect(result.subdomain).toBe('permanent-shop.myshopify.com')
    expect(result.adminUrl).toBe('https://admin.shopify.com/store/permanent-shop')
  })

  test('derives the admin URL from the Admin myshopify domain for store-auth stores', async () => {
    mockStoreAuthFallback()
    vi.mocked(graphqlRequest).mockResolvedValue({
      shop: adminShop({myshopifyDomain: 'acme-widgets.myshopify.com'}),
    })

    const result = await getStoreInfo({store: SHOP})

    expect(result.subdomain).toBe('acme-widgets.myshopify.com')
    expect(result.adminUrl).toBe('https://admin.shopify.com/store/acme-widgets')
  })

  test('falls back to the stored session store when Admin omits myshopifyDomain', async () => {
    mockStoreAuthFallback()
    vi.mocked(graphqlRequest).mockResolvedValue({
      shop: adminShop({myshopifyDomain: undefined}),
    })

    const result = await getStoreInfo({store: SHOP})

    expect(result.subdomain).toBe(SHOP)
    expect(result.adminUrl).toBe('https://admin.shopify.com/store/shop')
  })

  test('maps the BP raw plan name to a public handle', async () => {
    vi.mocked(fetchOrganizationShop).mockResolvedValue(orgShop({planName: 'shopify_plus'}))

    const result = await getStoreInfo({store: SHOP})

    expect(result.plan).toBe('plus')
  })

  test('uses the Admin public plan display name for store-auth stores', async () => {
    mockStoreAuthFallback()

    const result = await getStoreInfo({store: SHOP})

    expect(result.plan).toBe('Grow')
  })

  test.each<[Store, string]>([
    ['APP_DEVELOPMENT', 'dev'],
    ['DEVELOPMENT', 'dev'],
    ['DEVELOPMENT_SUPERSET', 'dev'],
    ['PRODUCTION', 'production'],
    ['CLIENT_TRANSFER', 'client-transfer'],
    ['COLLABORATOR', 'collaborator'],
  ])('maps the BP %s store type to the `%s` handle', async (storeType, expected) => {
    vi.mocked(fetchOrganizationShop).mockResolvedValue(orgShop({storeType}))

    const result = await getStoreInfo({store: SHOP})

    expect(result.type).toBe(expected)
  })

  test('marks type as dev when the Admin plan identifies a partner development store', async () => {
    mockStoreAuthFallback()
    vi.mocked(graphqlRequest).mockResolvedValue({
      shop: adminShop({plan: {publicDisplayName: 'Development', partnerDevelopment: true}}),
    })

    const result = await getStoreInfo({store: SHOP})

    expect(result.type).toBe('dev')
    expect(result.plan).toBe('Development')
  })

  test('omits type when the Admin plan does not identify a development store', async () => {
    mockStoreAuthFallback()

    const result = await getStoreInfo({store: SHOP})

    expect(result.type).toBeUndefined()
  })

  test('omits storeOwner when neither Admin name nor email is present', async () => {
    mockStoreAuthFallback()
    vi.mocked(graphqlRequest).mockResolvedValue({
      shop: adminShop({shopOwnerName: undefined, email: undefined}),
    })

    const result = await getStoreInfo({store: SHOP})

    expect(result.storeOwner).toBeUndefined()
  })

  test('omits storeOwner when neither BP name nor email is present', async () => {
    vi.mocked(fetchOrganizationShop).mockResolvedValue(orgShop({ownerName: undefined, ownerEmail: undefined}))

    const result = await getStoreInfo({store: SHOP})

    expect(result.storeOwner).toBeUndefined()
  })

  test('omits org-sourced fields when the owning org is unknown in the BP path', async () => {
    vi.mocked(fetchDestinationsContext).mockResolvedValue({})

    const result = await getStoreInfo({store: SHOP})

    expect(fetchOrganizationShop).not.toHaveBeenCalled()
    expect(result).toEqual({
      subdomain: SHOP,
      adminUrl: 'https://admin.shopify.com/store/shop',
    })
  })

  test('omits org-sourced fields without throwing when the BP org-shop lookup fails', async () => {
    vi.mocked(fetchOrganizationShop).mockRejectedValue(new Error('5xx'))

    const result = await getStoreInfo({store: SHOP})

    expect(result).toEqual({
      subdomain: SHOP,
      organizationId: '149572536',
      organizationName: 'Acme Holdings',
      adminUrl: 'https://admin.shopify.com/store/shop',
    })
  })

  test('throws when Shopify does not return Admin shop info', async () => {
    mockStoreAuthFallback()
    vi.mocked(graphqlRequest).mockResolvedValue({shop: undefined})

    await expect(getStoreInfo({store: SHOP})).rejects.toThrow(`Shopify did not return store information for ${SHOP}.`)
  })

  test('clears stored auth and throws a re-auth error on Admin 401', async () => {
    mockStoreAuthFallback()
    vi.mocked(graphqlRequest).mockRejectedValue(makeClientErrorLike(401, 'Unauthorized'))

    await expect(getStoreInfo({store: SHOP})).rejects.toMatchObject({
      message: `Stored app authentication for ${SHOP} is no longer valid.`,
      nextSteps: [
        ['Run', {command: `shopify store auth --store ${SHOP} --scopes read_products`}, 'to re-authenticate'],
      ],
    })
    expect(clearStoredStoreAppSession).toHaveBeenCalledWith(SHOP, '42')
  })

  test('clears a likely claimed preview session that 401s against Admin', async () => {
    mockStoreAuthFallback()
    vi.mocked(loadStoredStoreSession).mockResolvedValue({
      ...STORED_SESSION,
      userId: 'placeholder-uuid',
      kind: 'preview',
      scopes: ['read_products', 'write_products', 'read_themes'],
    })
    vi.mocked(graphqlRequest).mockRejectedValue(makeClientErrorLike(401, 'Unauthorized'))

    await expect(getStoreInfo({store: SHOP})).rejects.toMatchObject({
      message: `The preview store ${SHOP} has likely been claimed, so its stored authentication is no longer valid.`,
      nextSteps: [
        [
          'Run',
          {command: `shopify store auth --store ${SHOP} --scopes <comma-separated-scopes>`},
          'to re-authenticate',
        ],
      ],
    })
    expect(clearStoredStoreAppSession).toHaveBeenCalledWith(SHOP, 'placeholder-uuid')
  })

  test('also treats Admin 404 as a stored-auth-no-longer-valid signal', async () => {
    mockStoreAuthFallback()
    vi.mocked(graphqlRequest).mockRejectedValue(makeClientErrorLike(404, 'Not Found'))

    await expect(getStoreInfo({store: SHOP})).rejects.toMatchObject({
      message: `Stored app authentication for ${SHOP} is no longer valid.`,
    })
    expect(clearStoredStoreAppSession).toHaveBeenCalledWith(SHOP, '42')
  })

  test('maps unavailable Admin stores to a user-facing AbortError', async () => {
    mockStoreAuthFallback()
    vi.mocked(graphqlRequest).mockRejectedValue(makeClientErrorLike(402, 'Unavailable Shop'))

    let captured: AbortError | undefined
    await getStoreInfo({store: SHOP}).catch((error) => {
      captured = error as AbortError
    })

    expect(captured).toBeInstanceOf(AbortError)
    expect(captured).not.toBeInstanceOf(BugError)
    expect(captured?.message).toBe(`The store ${SHOP} is currently unavailable.`)
    expect(clearStoredStoreAppSession).not.toHaveBeenCalled()
  })

  test('rethrows unrelated Admin API errors', async () => {
    mockStoreAuthFallback()
    vi.mocked(graphqlRequest).mockRejectedValue(new Error('upstream exploded'))

    await expect(getStoreInfo({store: SHOP})).rejects.toThrow('upstream exploded')
    expect(clearStoredStoreAppSession).not.toHaveBeenCalled()
  })
})
