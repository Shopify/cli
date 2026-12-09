import {STORE_LIST_LIMIT} from './constants.js'
import {type StoreListEntry} from './types.js'
import {businessPlatformTokenRefreshHandler, organizationStoresRequestDoc} from '../business-platform.js'
import {planHandle} from '../plan.js'
import {storeTypeFilterValue, storeTypeHandle, type StoreTypeFilter} from '../store-type.js'
import {
  ListAccessibleShops,
  type ListAccessibleShopsQuery,
} from '../../../api/graphql/business-platform-organizations/generated/list_accessible_shops.js'
import {type ShopFilterInput} from '../../../api/graphql/business-platform-organizations/generated/types.js'
import {uniqBy} from '@shopify/cli-kit/common/array'
import {extractHost} from '@shopify/cli-kit/common/url'
import {type Organization} from '@shopify/organizations'

interface ListBusinessPlatformStoresOptions {
  token: string
  organization: Organization
  storeType?: StoreTypeFilter
  // Business Platform returns only the stores that match this search term.
  search?: string
  // Also lists the active stores that the organization can access as a collaborator, unless storeType narrows the
  // list to one type. `store list` leaves this off.
  includeCollaborators?: boolean
}

interface BusinessPlatformStoreListResult {
  entries: StoreListEntry[]
  // True when the selected organization had more stores than we return.
  hasMore: boolean
}

export async function listBusinessPlatformStores(
  options: ListBusinessPlatformStoresOptions,
): Promise<BusinessPlatformStoreListResult> {
  const {entries, hasMore} = await fetchOrganizationStores(options)
  const newestEntries = entries.sort(byCreatedAtDescending)

  // The owned and the collaborator pages together can have more stores than we can display.
  return {
    entries: newestEntries.slice(0, STORE_LIST_LIMIT),
    hasMore: hasMore || newestEntries.length > STORE_LIST_LIMIT,
  }
}

// Fetches one server-sorted page of the selected organization's newest stores. The page size is the
// maximum number of stores we can display, and hasMore reflects whether more stores exist beyond it.
// With includeCollaborators and no storeType, a second page has the stores that the organization can
// access as a collaborator, which Business Platform returns only for the collaborator store type, so
// that page uses the filters of that store type. A storeType leaves that page out: its stores aren't
// of the requested type, and for the collaborator type the first page already lists them.
async function fetchOrganizationStores({
  token,
  organization,
  storeType,
  search,
  includeCollaborators = false,
}: ListBusinessPlatformStoresOptions): Promise<{entries: StoreListEntry[]; hasMore: boolean}> {
  const unauthorizedHandler = businessPlatformTokenRefreshHandler()

  const result = await organizationStoresRequestDoc(organization, {
    query: ListAccessibleShops,
    token,
    variables: {
      first: STORE_LIST_LIMIT,
      filters: shopFilters(storeType),
      includeCollaborators: includeCollaborators && !storeType,
      collaboratorFilters: shopFilters('collaborator'),
      ...(search ? {search} : {}),
    },
    unauthorizedHandler,
  })

  const connections = [result.organization?.accessibleShops, result.organization?.collaboratorShops]
  const entries = connections.flatMap((connection) =>
    (connection?.edges ?? []).flatMap((edge) => toStoreListEntry(edge.node, organization) ?? []),
  )

  return {
    entries: uniqBy(entries, 'store'),
    hasMore: connections.some((connection) => connection?.pageInfo.hasNextPage ?? false),
  }
}

// Business Platform also returns the collaborator stores whose access is pending or expired unless the
// relationship status filter asks for the active ones.
function shopFilters(storeType: StoreTypeFilter | undefined): ShopFilterInput[] {
  const filters: ShopFilterInput[] = [{field: 'STORE_STATUS', operator: 'EQUALS', value: 'active'}]

  if (storeType) {
    filters.push({field: 'STORE_TYPE', operator: 'EQUALS', value: storeTypeFilterValue(storeType)})
  }

  if (storeType === 'collaborator') {
    filters.push({field: 'COLLABORATOR_RELATIONSHIP_STATUS', operator: 'EQUALS', value: 'active'})
  }

  return filters
}

type ShopNode = NonNullable<
  NonNullable<NonNullable<ListAccessibleShopsQuery['organization']>['accessibleShops']>['edges'][number]['node']
>

function toStoreListEntry(node: ShopNode, organization: Organization): StoreListEntry | undefined {
  const store = node.url ?? node.primaryDomain
  if (!store) return undefined

  return {
    // Build the Shop GID from the numeric shopifyShopId (matches `store info`'s admin GID).
    // Note: the node's `externalId`/`id` are encoded BP GIDs, not the bare shop id.
    ...(node.shopifyShopId ? {id: `gid://shopify/Shop/${node.shopifyShopId}`} : {}),
    // Canonicalize the host from the BP-returned URL/domain. Do not run it through the user-input
    // normalizer (normalizeStoreFqdn), which would append `.myshopify.com` to custom domains.
    store: extractHost(store) ?? store,
    ...(node.primaryDomain ? {primaryDomain: extractHost(node.primaryDomain) ?? node.primaryDomain} : {}),
    createdAt: typeof node.createdAt === 'string' ? node.createdAt : String(node.createdAt),
    organizationId: organization.id,
    organizationName: organization.businessName,
    name: node.name,
    type: storeTypeHandle(node.storeType),
    plan: planHandle(node.planName),
  }
}

function byCreatedAtDescending(left: StoreListEntry, right: StoreListEntry): number {
  if (left.createdAt === right.createdAt) return left.store.localeCompare(right.store)
  return right.createdAt.localeCompare(left.createdAt)
}
