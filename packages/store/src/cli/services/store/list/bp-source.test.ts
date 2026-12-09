import {listBusinessPlatformStores} from './bp-source.js'
import {type ListAccessibleShopsQuery} from '../../../api/graphql/business-platform-organizations/generated/list_accessible_shops.js'
import {beforeEach, describe, expect, test, vi} from 'vitest'
import {businessPlatformOrganizationsRequestDoc} from '@shopify/cli-kit/node/api/business-platform'
import {mockAndCaptureOutput} from '@shopify/cli-kit/node/testing/output'
import {ensureAuthenticatedBusinessPlatform, isServiceAccountTokenSet} from '@shopify/cli-kit/node/session'
import {AbortError} from '@shopify/cli-kit/node/error'
import {type Organization} from '@shopify/organizations'

vi.mock('@shopify/cli-kit/node/api/business-platform')
vi.mock('@shopify/cli-kit/node/session')

const organization: Organization = {id: '1234', businessName: 'Acme'}

type AccessibleShops = NonNullable<NonNullable<ListAccessibleShopsQuery['organization']>['accessibleShops']>
type AccessibleShopNode = AccessibleShops['edges'][number]['node']

function accessibleShopNode(overrides: Partial<AccessibleShopNode> = {}): AccessibleShopNode {
  return {
    id: 'gid://shopify/Shop/1',
    shopifyShopId: '1',
    name: 'Acme Production',
    storeType: 'PRODUCTION',
    planName: 'shopify_plus',
    primaryDomain: 'acme.myshopify.com',
    url: null,
    createdAt: '2026-01-15T00:00:00Z',
    ...overrides,
  }
}

function shopConnection(shops: AccessibleShopNode[], hasNextPage = false): AccessibleShops {
  return {
    edges: shops.map((node) => ({node})),
    pageInfo: {hasNextPage},
  }
}

function shopPage({
  organizationId = '1234',
  shops = [accessibleShopNode()],
  hasNextPage = false,
  collaboratorShops,
}: {
  organizationId?: string
  shops?: AccessibleShopNode[]
  hasNextPage?: boolean
  collaboratorShops?: AccessibleShops
} = {}): ListAccessibleShopsQuery {
  return {
    organization: {
      id: organizationId,
      name: 'Ignored response org name',
      accessibleShops: shopConnection(shops, hasNextPage),
      ...(collaboratorShops ? {collaboratorShops} : {}),
    },
  }
}

function latestBusinessPlatformRequestOptions() {
  const [requestOptions] = vi.mocked(businessPlatformOrganizationsRequestDoc).mock.calls[0] ?? []
  if (!requestOptions) throw new Error('Expected a Business Platform request')
  return requestOptions
}

const activeStatusFilter = {field: 'STORE_STATUS', operator: 'EQUALS', value: 'active'}
const collaboratorStoreFilters = [
  activeStatusFilter,
  {field: 'STORE_TYPE', operator: 'EQUALS', value: 'collaborator'},
  {field: 'COLLABORATOR_RELATIONSHIP_STATUS', operator: 'EQUALS', value: 'active'},
]

describe('listBusinessPlatformStores', () => {
  beforeEach(() => {
    mockAndCaptureOutput().clear()
  })

  test('fetches only the active stores that the resolved organization owns by default', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage())

    const result = await listBusinessPlatformStores({token: 'bp-token', organization})

    expect(result).toEqual({
      entries: [
        {
          id: 'gid://shopify/Shop/1',
          store: 'acme.myshopify.com',
          primaryDomain: 'acme.myshopify.com',
          createdAt: '2026-01-15T00:00:00Z',
          organizationId: '1234',
          organizationName: 'Acme',
          name: 'Acme Production',
          type: 'production',
          plan: 'plus',
        },
      ],
      hasMore: false,
    })
    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        token: 'bp-token',
        organizationId: '1234',
        variables: {
          first: 250,
          filters: [activeStatusFilter],
          includeCollaborators: false,
          collaboratorFilters: collaboratorStoreFilters,
        },
      }),
    )
    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledOnce()
  })

  test('preserves a custom primary domain separately from the store URL', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({shops: [accessibleShopNode({url: 'https://acme.myshopify.com', primaryDomain: 'https://acme.com'})]}),
    )

    const result = await listBusinessPlatformStores({token: 'bp-token', organization})

    expect(result.entries[0]).toMatchObject({store: 'acme.myshopify.com', primaryDomain: 'acme.com'})
    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledOnce()
  })

  test('omits an unavailable primary domain', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({shops: [accessibleShopNode({url: 'https://acme.myshopify.com', primaryDomain: null})]}),
    )

    const result = await listBusinessPlatformStores({token: 'bp-token', organization})

    expect(result.entries[0]?.store).toBe('acme.myshopify.com')
    expect(result.entries[0]).not.toHaveProperty('primaryDomain')
  })

  test('narrows the query to a single store type when one is requested', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage())

    await listBusinessPlatformStores({token: 'bp-token', organization, storeType: 'client-transfer'})

    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: {
          first: 250,
          filters: [activeStatusFilter, {field: 'STORE_TYPE', operator: 'EQUALS', value: 'client_transfer'}],
          includeCollaborators: false,
          collaboratorFilters: collaboratorStoreFilters,
        },
      }),
    )
  })

  // `dev` covers both BP dev store types, and `development_superset` is BP's alias for the pair, so
  // the filter stays a single query rather than one request per underlying type.
  test('filters dev stores with the development superset alias', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage())

    await listBusinessPlatformStores({token: 'bp-token', organization, storeType: 'dev'})

    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledTimes(1)
    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: {
          first: 250,
          filters: [activeStatusFilter, {field: 'STORE_TYPE', operator: 'EQUALS', value: 'development_superset'}],
          includeCollaborators: false,
          collaboratorFilters: collaboratorStoreFilters,
        },
      }),
    )
  })

  test('asks only for the collaborator stores with active access for the collaborator store type', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage())

    await listBusinessPlatformStores({token: 'bp-token', organization, storeType: 'collaborator'})

    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: {
          first: 250,
          filters: [
            activeStatusFilter,
            {field: 'STORE_TYPE', operator: 'EQUALS', value: 'collaborator'},
            {field: 'COLLABORATOR_RELATIONSHIP_STATUS', operator: 'EQUALS', value: 'active'},
          ],
          includeCollaborators: false,
          collaboratorFilters: collaboratorStoreFilters,
        },
      }),
    )
  })

  test('uses the selected organization name instead of the response organization name', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({organizationId: '5678', shops: [accessibleShopNode({primaryDomain: 'beta.myshopify.com'})]}),
    )

    const result = await listBusinessPlatformStores({
      token: 'bp-token',
      organization: {id: '5678', businessName: 'Beta'},
    })

    expect(result.entries[0]?.organizationName).toBe('Beta')
  })

  test('skips accessible shops that have no URL or primary domain', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({shops: [accessibleShopNode({primaryDomain: null, url: null, name: 'Missing Domain Shop'})]}),
    )

    const result = await listBusinessPlatformStores({token: 'bp-token', organization})

    expect(result).toEqual({entries: [], hasMore: false})
  })

  test('omits the plan for an unrecognized plan name', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({shops: [accessibleShopNode({planName: 'some_new_plan'})]}),
    )

    const result = await listBusinessPlatformStores({token: 'bp-token', organization})

    expect(result.entries[0]?.plan).toBeUndefined()
  })

  test('fetches a single bounded page for the selected organization and orders newest first', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({
        shops: [
          accessibleShopNode({
            shopifyShopId: '1',
            name: 'Older Shop',
            storeType: 'PRODUCTION',
            primaryDomain: 'older.myshopify.com',
            createdAt: '2025-01-01T00:00:00Z',
          }),
          accessibleShopNode({
            id: 'gid://shopify/Shop/2',
            shopifyShopId: '2',
            name: 'Newer Shop',
            storeType: 'DEVELOPMENT',
            primaryDomain: 'newer.myshopify.com',
            createdAt: '2026-05-01T00:00:00Z',
          }),
        ],
      }),
    )

    const result = await listBusinessPlatformStores({token: 'bp-token', organization})

    expect(result.entries.map((entry) => entry.store)).toEqual(['newer.myshopify.com', 'older.myshopify.com'])
    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledTimes(1)
    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: {
          first: 250,
          filters: [activeStatusFilter],
          includeCollaborators: false,
          collaboratorFilters: collaboratorStoreFilters,
        },
      }),
    )
  })

  test('sorts stores with matching created dates by store host', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({
        shops: [
          accessibleShopNode({
            id: 'gid://shopify/Shop/2',
            shopifyShopId: '2',
            name: 'B Shop',
            storeType: 'DEVELOPMENT',
            primaryDomain: 'b-shop.myshopify.com',
            createdAt: '2026-05-01T00:00:00Z',
          }),
          accessibleShopNode({
            shopifyShopId: '1',
            name: 'A Shop',
            storeType: 'DEVELOPMENT',
            primaryDomain: 'a-shop.myshopify.com',
            createdAt: '2026-05-01T00:00:00Z',
          }),
        ],
      }),
    )

    const result = await listBusinessPlatformStores({token: 'bp-token', organization})

    expect(result.entries.map((entry) => entry.store)).toEqual(['a-shop.myshopify.com', 'b-shop.myshopify.com'])
  })

  test('asks for the collaborator stores when the caller includes them', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage())

    await listBusinessPlatformStores({token: 'bp-token', organization, includeCollaborators: true, search: 'outlet'})

    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: {
          first: 250,
          filters: [activeStatusFilter],
          includeCollaborators: true,
          collaboratorFilters: collaboratorStoreFilters,
          search: 'outlet',
        },
      }),
    )
  })

  test('adds the collaborator stores without duplicates and orders all stores newest first', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({
        shops: [
          accessibleShopNode({primaryDomain: 'owned.myshopify.com', createdAt: '2026-02-01T00:00:00Z'}),
          accessibleShopNode({primaryDomain: 'shared.myshopify.com', createdAt: '2025-06-01T00:00:00Z'}),
        ],
        collaboratorShops: shopConnection([
          accessibleShopNode({
            name: 'Client Shop',
            storeType: 'COLLABORATOR',
            primaryDomain: 'client.myshopify.com',
            createdAt: '2026-03-01T00:00:00Z',
          }),
          accessibleShopNode({primaryDomain: 'shared.myshopify.com', createdAt: '2025-06-01T00:00:00Z'}),
        ]),
      }),
    )

    const result = await listBusinessPlatformStores({token: 'bp-token', organization, includeCollaborators: true})

    expect(result.entries.map((entry) => entry.store)).toEqual([
      'client.myshopify.com',
      'owned.myshopify.com',
      'shared.myshopify.com',
    ])
    expect(result.entries[0]).toMatchObject({name: 'Client Shop', type: 'collaborator'})
    expect(result.hasMore).toBe(false)
  })

  test('reports hasMore when the collaborator stores have more than the fetched page', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({collaboratorShops: shopConnection([], true)}),
    )

    const result = await listBusinessPlatformStores({token: 'bp-token', organization, includeCollaborators: true})

    expect(result.hasMore).toBe(true)
  })

  test('keeps the 250 newest stores when the owned and collaborator stores together have more', async () => {
    const ownedShops = Array.from({length: 250}, (_, index) =>
      accessibleShopNode({
        primaryDomain: `owned-${index}.myshopify.com`,
        createdAt: new Date(Date.UTC(2025, 0, 1, 0, index)).toISOString(),
      }),
    )
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(
      shopPage({
        shops: ownedShops,
        collaboratorShops: shopConnection([
          accessibleShopNode({
            storeType: 'COLLABORATOR',
            primaryDomain: 'client.myshopify.com',
            createdAt: '2026-03-01T00:00:00.000Z',
          }),
        ]),
      }),
    )

    const result = await listBusinessPlatformStores({token: 'bp-token', organization, includeCollaborators: true})
    const stores = result.entries.map((entry) => entry.store)

    expect(stores).toHaveLength(250)
    expect(stores[0]).toBe('client.myshopify.com')
    expect(stores[1]).toBe('owned-249.myshopify.com')
    expect(stores.at(-1)).toBe('owned-1.myshopify.com')
    expect(stores).not.toContain('owned-0.myshopify.com')
    expect(result.hasMore).toBe(true)
  })

  test.each([
    ['dev', [activeStatusFilter, {field: 'STORE_TYPE', operator: 'EQUALS', value: 'development_superset'}]],
    ['collaborator', collaboratorStoreFilters],
  ] as const)('leaves out the collaborator stores when the store type is %s', async (storeType, filters) => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage())

    await listBusinessPlatformStores({token: 'bp-token', organization, storeType, includeCollaborators: true})

    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: {
          first: 250,
          filters,
          includeCollaborators: false,
          collaboratorFilters: collaboratorStoreFilters,
        },
      }),
    )
  })

  test('filters the included collaborator stores the same way as the collaborator store type', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage())

    await listBusinessPlatformStores({token: 'bp-token', organization, storeType: 'collaborator'})
    await listBusinessPlatformStores({token: 'bp-token', organization, includeCollaborators: true})

    const [storeTypeRequest, includeCollaboratorsRequest] = vi
      .mocked(businessPlatformOrganizationsRequestDoc)
      .mock.calls.map(([requestOptions]) => requestOptions)
    expect(includeCollaboratorsRequest?.variables?.collaboratorFilters).toEqual(storeTypeRequest?.variables?.filters)
  })

  test('sends the search term to Business Platform', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage())

    await listBusinessPlatformStores({token: 'bp-token', organization, search: 'outlet'})

    expect(businessPlatformOrganizationsRequestDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: {
          first: 250,
          filters: [activeStatusFilter],
          includeCollaborators: false,
          collaboratorFilters: collaboratorStoreFilters,
          search: 'outlet',
        },
      }),
    )
  })

  test('reports hasMore when the selected organization has more stores than the fetched page', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage({hasNextPage: true}))

    const result = await listBusinessPlatformStores({token: 'bp-token', organization})

    expect(result.hasMore).toBe(true)
  })

  test('raises the underlying error when the selected organization listing fails', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockRejectedValue(
      new AbortError('Access denied for accessibleShops'),
    )

    await expect(listBusinessPlatformStores({token: 'bp-token', organization})).rejects.toThrow(
      'Access denied for accessibleShops',
    )
  })

  test('refreshes the Business Platform token when the store request is unauthorized', async () => {
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockResolvedValue(shopPage())
    vi.mocked(ensureAuthenticatedBusinessPlatform).mockResolvedValue('refreshed-token')

    await listBusinessPlatformStores({token: 'bp-token', organization})

    const requestOptions = latestBusinessPlatformRequestOptions()
    await requestOptions.unauthorizedHandler.handler()

    expect(ensureAuthenticatedBusinessPlatform).toHaveBeenCalledWith([], {
      noPrompt: undefined,
      allowAutomationToken: true,
    })
  })

  test('explains the missing dev store access when the Organizations API refuses a service account', async () => {
    vi.mocked(isServiceAccountTokenSet).mockReturnValue(true)
    vi.mocked(businessPlatformOrganizationsRequestDoc).mockRejectedValue(
      Object.assign(new Error('The Business Platform GraphQL API responded unsuccessfully with the HTTP status 401.'), {
        statusCode: 401,
      }),
    )

    await expect(listBusinessPlatformStores({token: 'bp-token', organization})).rejects.toThrow(
      "This service account can't manage dev stores in Acme.",
    )
  })
})
