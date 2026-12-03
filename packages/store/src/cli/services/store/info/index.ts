import {classifyAdminApiError, throwIfStoredStoreAuthIsInvalid} from '../admin-errors.js'
import {recordStoreFqdnMetadata} from '../attribution.js'
import {throwStoredAuthInvalidError} from '../auth/recovery.js'
import {loadStoredStoreSession} from '../auth/session-lifecycle.js'
import {getPreviewStore, PreviewStoreRequestError} from '../create/preview/client.js'
import {planHandle} from '../plan.js'
import {storeTypeHandle} from '../store-type.js'
import {StoreLookupStoreNotFoundError, fetchDestinationsContext} from '../../../utilities/store-lookup/destinations.js'
import {
  fetchOptionalOrganizationShop,
  fetchOrganizationShop,
} from '../../../utilities/store-lookup/organization-shop.js'
import {
  clearStoredStoreAppSession,
  getCurrentStoredStoreAppSession,
  storedSessionUserIdKind,
} from '@shopify/cli-kit/node/store-auth-session'
import {AbortError} from '@shopify/cli-kit/node/error'
import {adminUrl} from '@shopify/cli-kit/node/api/admin'
import {graphqlRequest} from '@shopify/cli-kit/node/api/graphql'
import {compact} from '@shopify/cli-kit/common/object'
import {extractMyshopifyHandle} from '@shopify/cli-kit/common/url'
import {setLastSeenUserId, isServiceAccountTokenSet} from '@shopify/cli-kit/node/session'
import {outputDebug} from '@shopify/cli-kit/node/output'
import {fetchOrganizations, type Organization} from '@shopify/organizations'
import type {DestinationsContext, OrganizationShopFields} from '../../../utilities/store-lookup/types.js'
import type {StoreInfoResult, StoreInfoStoreOwner} from './types.js'
import type {StoredStoreAppSession} from '@shopify/cli-kit/node/store-auth-session'

interface GetStoreInfoOptions {
  store?: string
}

interface AdminStoreInfoResponse {
  shop?: {
    id?: string
    name?: string
    myshopifyDomain?: string
    email?: string
    shopOwnerName?: string
    plan?: {
      publicDisplayName?: string
      partnerDevelopment?: boolean
    }
  }
}

const StoreInfoAdminShopQuery = `#graphql
  query StoreInfoAdminShop {
    shop {
      id
      name
      myshopifyDomain
      email
      shopOwnerName
      plan {
        publicDisplayName
        partnerDevelopment
      }
    }
  }
`

export async function getStoreInfo(options: GetStoreInfoOptions): Promise<StoreInfoResult> {
  const store = options.store
  if (!store) {
    throw new AbortError(
      'No store specified.',
      'Pass the `myshopify.com` domain via the `--store` flag, e.g. `shopify store info --store shop.myshopify.com`.',
    )
  }

  // A service account token never uses logins saved on this machine: no preview store session, and no fallback to a
  // `shopify store auth` login when the Business Platform can't find the store.
  const storedSession = isServiceAccountTokenSet() ? undefined : getCurrentStoredStoreAppSession(store)

  if (isPreviewStoreSession(storedSession)) {
    await recordStoreFqdnMetadata(storedSession.store, true, storedSession.preview.shopId)
    setLastSeenUserId(storedSession.userId, storedSessionUserIdKind(storedSession))
    const previewStoreUrls = await fetchPreviewStoreUrls(storedSession)
    return buildPreviewStoreResult({
      store,
      previewSession: storedSession,
      previewStoreUrls,
    })
  }

  const hasStoredStoreAuth = Boolean(storedSession)

  try {
    return await getBusinessPlatformStoreInfo(store, {noPrompt: hasStoredStoreAuth})
  } catch (error) {
    if (!hasStoredStoreAuth || !isBusinessPlatformFallbackError(error)) {
      throw error
    }

    outputDebug(`BP store info lookup failed; falling back to stored store auth: ${errorMessage(error)}`)
    return getAdminStoreInfo(store)
  }
}

async function getAdminStoreInfo(store: string): Promise<StoreInfoResult> {
  const session = await loadStoredStoreSession(store)
  await recordStoreFqdnMetadata(session.store, true)
  setLastSeenUserId(session.userId, storedSessionUserIdKind(session))
  const shop = await fetchAdminShopInfo(session)

  return {...buildAdminResult({store: session.store, shop}), authScopes: session.scopes}
}

async function getBusinessPlatformStoreInfo(
  store: string,
  options: {noPrompt?: boolean} = {},
): Promise<StoreInfoResult> {
  let destinationsCtx: DestinationsContext
  try {
    destinationsCtx = await fetchDestinationsContext({store, noPrompt: options.noPrompt})
  } catch (error) {
    if (!(error instanceof StoreLookupStoreNotFoundError)) throw error
    const fallback = await getOnlyOrganizationStoreInfo(store, options)
    if (!fallback) throw error
    return fallback
  }

  const orgShop = await safeFetchOrganizationShop(destinationsCtx, store, {noPrompt: options.noPrompt})

  return buildBusinessPlatformResult({store, destinationsCtx, orgShop})
}

// The destinations lookup only sees stores the account itself can open. A service account can open
// only the stores it created, so a store elsewhere in its organization is missing there even though
// the Organizations API, which lists every store the account may manage, knows it. When the account
// belongs to one organization, look the store up there before giving up.
async function getOnlyOrganizationStoreInfo(
  store: string,
  options: {noPrompt?: boolean},
): Promise<StoreInfoResult | undefined> {
  let organization: Organization
  try {
    const organizations = await fetchOrganizations()
    if (organizations.length !== 1) return undefined
    organization = organizations[0]!
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    outputDebug(`Could not list the account's organizations: ${errorMessage(error)}`)
    return undefined
  }

  let orgShop: OrganizationShopFields | undefined
  try {
    orgShop = await fetchOptionalOrganizationShop({store, organizationId: organization.id, noPrompt: options.noPrompt})
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    outputDebug(`BP Organizations shop lookup in ${organization.businessName} failed: ${errorMessage(error)}`)
    return undefined
  }
  if (!orgShop) return undefined

  outputDebug(`Found ${store} in ${organization.businessName}, the only organization the account belongs to.`)
  return buildBusinessPlatformResult({
    store,
    destinationsCtx: {owningOrg: {id: organization.id, name: organization.businessName}},
    orgShop,
  })
}

async function fetchAdminShopInfo(
  session: StoredStoreAppSession,
): Promise<NonNullable<AdminStoreInfoResponse['shop']>> {
  try {
    const response = await graphqlRequest<AdminStoreInfoResponse>({
      query: StoreInfoAdminShopQuery,
      api: 'Admin',
      url: adminUrl(session.store, 'unstable'),
      token: session.accessToken,
      responseOptions: {handleErrors: false},
    })

    if (!response.shop) {
      throw new AbortError(`Shopify did not return store information for ${session.store}.`)
    }

    return response.shop
  } catch (error) {
    throwIfStoredStoreAuthIsInvalid(error, session)

    const classified = classifyAdminApiError(error, session.store)
    if (classified) throw classified

    throw error
  }
}

type PreviewStoreSession = StoredStoreAppSession & {
  kind: 'preview'
  preview: NonNullable<StoredStoreAppSession['preview']>
}

function isPreviewStoreSession(session: StoredStoreAppSession | undefined): session is PreviewStoreSession {
  return session?.kind === 'preview' && session.preview !== undefined
}

interface PreviewStoreUrls {
  accessUrl: string
  saveUrl?: string
}

async function fetchPreviewStoreUrls(previewSession: PreviewStoreSession): Promise<PreviewStoreUrls> {
  try {
    const previewStore = await getPreviewStore({
      shopId: previewSession.preview.shopId,
      adminApiToken: previewSession.accessToken,
    })
    return {
      accessUrl: previewStore.accessUrl,
      ...(previewStore.claimUrl ? {saveUrl: previewStore.claimUrl} : {}),
    }
  } catch (error) {
    // The CLI does not receive a claim event. A 401/404 is the first signal that the preview
    // credential is invalid. Clear the session so the `store auth` command can run.
    if (error instanceof PreviewStoreRequestError && (error.status === 401 || error.status === 404)) {
      clearStoredStoreAppSession(previewSession.store, previewSession.userId)
      throwStoredAuthInvalidError(previewSession)
    }

    throw error
  }
}

async function safeFetchOrganizationShop(
  ctx: DestinationsContext,
  store: string,
  options: {noPrompt?: boolean} = {},
): Promise<OrganizationShopFields | undefined> {
  if (!ctx.owningOrg?.id) {
    // Without an org id we can't address the BP Organizations API, so the shop-level fields
    // (id, owner, type, feature preview) are unavailable. The destination already gives us a
    // usable baseline (display name, admin URL).
    outputDebug('Owning organization id is unknown; skipping BP Organizations shop lookup.')
    return undefined
  }
  try {
    return await fetchOrganizationShop({
      store,
      organizationId: ctx.owningOrg.id,
      organizationName: ctx.owningOrg.name,
      noPrompt: options.noPrompt,
    })
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    outputDebug(`BP Organizations shop lookup failed: ${error instanceof Error ? error.message : String(error)}`)
    return undefined
  }
}

function isBusinessPlatformFallbackError(error: unknown): boolean {
  return error instanceof StoreLookupStoreNotFoundError || isNoPromptAuthenticationError(error)
}

function isNoPromptAuthenticationError(error: unknown): boolean {
  return error instanceof AbortError && error.message.includes('unable to prompt for reauthentication')
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

interface BuildAdminResultArgs {
  store: string
  shop: NonNullable<AdminStoreInfoResponse['shop']>
}

function buildAdminResult(args: BuildAdminResultArgs): StoreInfoResult {
  const {store, shop} = args
  const subdomain = shop.myshopifyDomain ?? store

  const fields: Partial<StoreInfoResult> = {
    id: shop.id,
    displayName: shop.name,
    storeOwner: buildAdminStoreOwner(shop),
    type: shop.plan?.partnerDevelopment ? 'dev' : undefined,
    plan: shop.plan?.publicDisplayName,
    adminUrl: buildAdminUrl(extractMyshopifyHandle(subdomain)),
  }

  return {...compact(fields), subdomain} as StoreInfoResult
}

interface BuildBusinessPlatformResultArgs {
  store: string
  destinationsCtx: DestinationsContext
  orgShop: OrganizationShopFields | undefined
}

function buildBusinessPlatformResult(args: BuildBusinessPlatformResultArgs): StoreInfoResult {
  const {store, destinationsCtx, orgShop} = args

  const fields: Partial<StoreInfoResult> = {
    id: buildShopGid(orgShop?.shopifyShopId),
    displayName: orgShop?.name,
    organizationId: destinationsCtx.owningOrg?.id,
    organizationName: destinationsCtx.owningOrg?.name,
    storeOwner: buildBusinessPlatformStoreOwner(orgShop),
    type: storeTypeHandle(orgShop?.storeType),
    plan: planHandle(orgShop?.planName),
    featurePreview: orgShop?.developerPreviewHandle,
    adminUrl: buildAdminUrl(extractMyshopifyHandle(store)),
  }

  return {...compact(fields), subdomain: store} as StoreInfoResult
}

function buildPreviewStoreResult(args: {
  store: string
  previewSession: PreviewStoreSession
  previewStoreUrls: PreviewStoreUrls
}): StoreInfoResult {
  const {store, previewSession, previewStoreUrls} = args
  // The admin URL is intentionally omitted: it doesn't resolve for an unclaimed preview store yet.
  const fields: Partial<StoreInfoResult> = {
    id: buildShopGid(previewSession.preview.shopId),
    displayName: previewSession.preview.name,
    type: 'preview',
    country: previewSession.preview.country,
    accessUrl: previewStoreUrls.accessUrl,
    saveUrl: previewStoreUrls.saveUrl,
  }

  // `authScopes` is always present for preview stores (even when empty) so consumers can rely on the
  // key to learn which Admin API scopes are preapproved. There's no way to grant more scopes later.
  return {...compact(fields), subdomain: store, authScopes: previewSession.scopes} as StoreInfoResult
}

// The BP `ShopifyShopID` scalar is the bare numeric id; the admin GID is derived locally.
function buildShopGid(shopifyShopId: string | undefined): string | undefined {
  if (!shopifyShopId) return undefined
  return `gid://shopify/Shop/${shopifyShopId}`
}

function buildAdminStoreOwner(shop: NonNullable<AdminStoreInfoResponse['shop']>): StoreInfoStoreOwner | undefined {
  const owner = compact({name: shop.shopOwnerName, email: shop.email}) as StoreInfoStoreOwner
  return Object.keys(owner).length > 0 ? owner : undefined
}

function buildBusinessPlatformStoreOwner(orgShop: OrganizationShopFields | undefined): StoreInfoStoreOwner | undefined {
  if (!orgShop) return undefined
  const owner = compact({name: orgShop.ownerName, email: orgShop.ownerEmail}) as StoreInfoStoreOwner
  return Object.keys(owner).length > 0 ? owner : undefined
}

function buildAdminUrl(handle: string | undefined): string | undefined {
  if (!handle) return undefined
  return `https://admin.shopify.com/store/${encodeURIComponent(handle)}`
}
