/* eslint-disable no-console, no-restricted-imports, no-await-in-loop */

/**
 * E2E Store Cleanup Utility
 *
 * Finds and deletes leftover E2E dev stores with bounded concurrency.
 * Stores are matched by the "e2e-w" prefix in their name (default).
 *
 * Usage:
 *   pnpm --filter e2e exec tsx scripts/cleanup-stores.ts              # Full: uninstall apps + delete stores
 *   pnpm --filter e2e exec tsx scripts/cleanup-stores.ts --list        # List stores with app counts
 *   pnpm --filter e2e exec tsx scripts/cleanup-stores.ts --delete      # Delete only stores with 0 apps installed
 *   pnpm --filter e2e exec tsx scripts/cleanup-stores.ts --force       # Delete stores via API, without checking installed apps
 *   pnpm --filter e2e exec tsx scripts/cleanup-stores.ts --headed      # Show browser window
 *   pnpm --filter e2e exec tsx scripts/cleanup-stores.ts --pattern X   # Match stores containing "X" (default: "e2e-w")
 *
 * Environment variables (loaded from packages/e2e/.env):
 *   E2E_ACCOUNT_EMAIL    — Shopify account email for login
 *   E2E_ACCOUNT_PASSWORD — Shopify account password
 *   E2E_TEST_ACCOUNT_ID, E2E_TEST_ACCOUNT_TOKEN_SECRET — test account, used instead of the email and
 *                          password when both are set
 *   E2E_ORG_ID           — Organization ID to scan for stores
 *   E2E_LOADTEST_HEADER  — Load-test bypass header name
 */

import {config} from 'dotenv'
import * as path from 'path'
import * as fs from 'fs'
import {fileURLToPath} from 'url'
import {chromium} from '@playwright/test'
import {BROWSER_TIMEOUT, CLI_TIMEOUT} from '../setup/constants.js'
import {deleteDevStoreWithCli, dismissDevConsole, isStoreAppsEmpty} from '../setup/store.js'
import {executables} from '../setup/env.js'
import {isProtectedStore, readPersistentStores} from '../setup/persistent-stores.js'
import {refreshIfPageError, trackMainFrameStatus} from '../setup/browser.js'
import {
  readTestAccountConfig,
  signInAsTestAccount,
  withoutTestAccountVariables,
  type TestAccountConfig,
} from '../setup/test-account.js'
import {completeLogin} from '../helpers/browser-login.js'
import {addLoadtestHeader} from '../helpers/loadtest-header.js'
import {DeleteAppDevelopmentStore} from '../../store/dist/cli/api/graphql/business-platform-organizations/generated/delete_app_development_store.js'
import {
  businessPlatformOrganizationsRequest,
  businessPlatformOrganizationsRequestDoc,
} from '../../cli-kit/dist/public/node/api/business-platform.js'
import {ensureAuthenticatedBusinessPlatform} from '../../cli-kit/dist/public/node/session.js'
import {extractHost} from '../../cli-kit/dist/public/common/url.js'
import {execa} from 'execa'
import type {CLIProcess} from '../setup/cli.js'
import type {Page} from '@playwright/test'

// Load .env from packages/e2e/ (not cwd) only if not already configured
const __dirname = path.dirname(fileURLToPath(import.meta.url))
if (
  !process.env.E2E_ACCOUNT_EMAIL ||
  !process.env.E2E_ACCOUNT_PASSWORD ||
  !process.env.E2E_ORG_ID ||
  !process.env.E2E_LOADTEST_HEADER
) {
  config({path: path.resolve(__dirname, '../.env')})
}

// ---------------------------------------------------------------------------
// Core cleanup logic
// ---------------------------------------------------------------------------

export type CleanupStoresMode = 'full' | 'list' | 'delete' | 'force'

type CleanupOutcome = 'deleted' | 'requested' | 'skipped' | 'failed'

const CLEANUP_WORKER_COUNT = 5
// Force mode is pure API calls (no browser pages), so it can run much wider.
const FORCE_DELETE_WORKER_COUNT = 20

const MODE_LABELS: Record<CleanupStoresMode, string> = {
  full: 'Uninstall apps + Request store deletion',
  list: 'List only',
  delete: 'Request deletion of empty stores only',
  force: 'Request deletion via API, without checking installed apps',
}

export interface CleanupStoresOptions {
  /** Cleanup mode (default: "full") */
  mode?: CleanupStoresMode
  /** Store name pattern to match (default: "e2e-w") */
  pattern?: string
  /** Show browser window */
  headed?: boolean
  /** Organization ID (default: from E2E_ORG_ID env) */
  orgId?: string
  /** Playwright browser storage state path (default: E2E_BROWSER_STATE_PATH or global-auth path) */
  storageStatePath?: string
}

function isAccountsShopifyUrl(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).hostname === 'accounts.shopify.com'
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

function defaultStorageStatePath(): string {
  const tmpBase = process.env.E2E_TEMP_DIR ?? path.resolve(__dirname, '../../../.e2e-tmp')
  return path.join(tmpBase, 'global-auth', 'browser-storage-state.json')
}

function existingStorageStatePath(candidate?: string): string | undefined {
  return [candidate, process.env.E2E_BROWSER_STATE_PATH, defaultStorageStatePath()].find(
    (storageStatePath): storageStatePath is string => Boolean(storageStatePath && fs.existsSync(storageStatePath)),
  )
}

const cleanupCli: Pick<CLIProcess, 'exec'> = {
  async exec(args, opts = {}) {
    const result = await execa('node', [executables.cli, ...args], {
      cwd: opts.cwd,
      env: {...withoutTestAccountVariables(process.env), ...opts.env},
      timeout: opts.timeout ?? CLI_TIMEOUT.store,
      reject: false,
    })
    return {
      stdout: result.stdout ?? '',
      stderr: result.stderr ?? '',
      exitCode: result.exitCode ?? 1,
    }
  },
}

export async function cleanupStores(opts: CleanupStoresOptions = {}): Promise<void> {
  const mode = opts.mode ?? 'full'
  const pattern = opts.pattern ?? 'e2e-w'
  const orgId = opts.orgId ?? (process.env.E2E_ORG_ID ?? '').trim()
  let email = process.env.E2E_ACCOUNT_EMAIL
  const password = process.env.E2E_ACCOUNT_PASSWORD
  const storageStatePath = existingStorageStatePath(opts.storageStatePath)
  const testAccountConfig = readTestAccountConfig()
  const protectedStores = readPersistentStores(process.env, false)

  console.log('')
  console.log(`[cleanup-stores] Mode:    ${MODE_LABELS[mode]}`)
  console.log(`[cleanup-stores] Org:     ${orgId || '(not set)'}`)
  console.log(`[cleanup-stores] Pattern: "${pattern}"`)
  console.log('')

  if (!storageStatePath && !testAccountConfig && (!email || !password)) {
    throw new Error(
      'E2E_ACCOUNT_EMAIL and E2E_ACCOUNT_PASSWORD, or the E2E_TEST_ACCOUNT_* variables, are required when no browser storage state is available',
    )
  }
  if (!orgId) {
    throw new Error('E2E_ORG_ID is required')
  }

  const browser = await chromium.launch({headless: !opts.headed})
  const context = await browser.newContext({
    ...(storageStatePath ? {storageState: storageStatePath} : {}),
  })
  await addLoadtestHeader(context)
  context.setDefaultTimeout(BROWSER_TIMEOUT.max)
  context.setDefaultNavigationTimeout(BROWSER_TIMEOUT.max)
  const page = await context.newPage()
  trackMainFrameStatus(page)

  const totalStart = Date.now()

  try {
    // Step 1: Reuse Playwright's global auth storage when available; otherwise log in directly.
    if (storageStatePath) {
      console.log('[cleanup-stores] Reusing browser storage state.')
    } else if (testAccountConfig) {
      console.log('[cleanup-stores] Signing in as the test account...')
      email = await signInAsTestAccount(context, testAccountConfig)
    } else if (email && password) {
      console.log('[cleanup-stores] Logging in...')
      await completeLogin(page, 'https://accounts.shopify.com/lookup', email, password)
      console.log('[cleanup-stores] Logged in successfully.')
    }

    // Step 2: Find matching stores. Prefer Business Platform API discovery because the Dev Dashboard
    // stores page is virtualized/lazy-loaded and its rendered HTML does not always include myshopify domains.
    const discoveredStores = await findStores(page, {pattern, orgId, email, password, testAccountConfig})
    const stores = discoveredStores.filter((store) => !isProtectedStore(store.fqdn, protectedStores))
    const protectedCount = discoveredStores.length - stores.length
    if (protectedCount > 0) console.log(`[cleanup-stores] Excluded ${protectedCount} persistent store(s).`)
    console.log(`[cleanup-stores] Found ${stores.length} store(s) matching pattern "${pattern}"`)
    console.log('')

    if (stores.length === 0) return

    if (mode === 'list') {
      // List mode: count apps for each store, then print summary
      for (const store of stores) {
        store.appCount = await countInstalledApps(page, store.fqdn)
      }
      for (let i = 0; i < stores.length; i++) {
        const store = stores[i]!
        console.log(`  ${i + 1}. ${store.name} (${store.appCount} app${store.appCount !== 1 ? 's' : ''} installed)`)
      }
      console.log('')
      return
    }

    // Step 3: Process stores in parallel — each worker handles one store at a time.
    // Force mode deletes via the Business Platform API directly (no app check, no CLI process, no
    // confirmation polling); other modes visit each store's admin in a browser page first.
    const outcomes =
      mode === 'force'
        ? await forceDeleteStoresInParallel({stores, orgId})
        : await cleanupStoresInParallel({dashboardPage: page, mode, stores, orgId})
    const stats: Record<CleanupOutcome, number> = {deleted: 0, requested: 0, skipped: 0, failed: 0}
    for (const outcome of outcomes) {
      stats[outcome]++
    }

    // Summary
    const parts = [`${stats.deleted} deletions confirmed`]
    if (stats.requested > 0) parts.push(`${stats.requested} deletion requests accepted (confirmation pending)`)
    if (stats.skipped > 0) parts.push(`${stats.skipped} skipped`)
    if (stats.failed > 0) parts.push(`${stats.failed} failed`)
    const totalElapsed = ((Date.now() - totalStart) / 1000).toFixed(1)
    console.log('')
    console.log(`[cleanup-stores] Complete: ${parts.join(', ')} (${totalElapsed}s total)`)
    if (stats.failed > 0) process.exitCode = 1
  } finally {
    await browser.close()
  }
}

async function cleanupStoresInParallel(opts: {
  dashboardPage: Page
  mode: CleanupStoresMode
  stores: StoreInfo[]
  orgId: string
}): Promise<CleanupOutcome[]> {
  const {dashboardPage, mode, stores, orgId} = opts
  const outcomes = new Array<CleanupOutcome>(stores.length)
  const workerCount = Math.min(CLEANUP_WORKER_COUNT, stores.length)
  let nextStoreIndex = 0

  const workers = await Promise.allSettled(
    Array.from({length: workerCount}, async (_, workerIndex) => {
      const workerPage = await dashboardPage.context().newPage()
      trackMainFrameStatus(workerPage)

      try {
        // eslint-disable-next-line no-constant-condition
        while (true) {
          const storeIndex = nextStoreIndex++
          if (storeIndex >= stores.length) break

          outcomes[storeIndex] = await cleanupStore({
            page: workerPage,
            mode,
            store: stores[storeIndex]!,
            orgId,
            workerNumber: workerIndex + 1,
            storeNumber: storeIndex + 1,
            foundCount: stores.length,
          })
        }
      } finally {
        await workerPage.close()
      }
    }),
  )

  const failures = workers.filter((worker): worker is PromiseRejectedResult => worker.status === 'rejected')
  if (failures.length > 0)
    throw new AggregateError(
      failures.map((worker) => worker.reason),
      'Store cleanup workers failed',
    )
  return outcomes
}

async function cleanupStore(opts: {
  page: Page
  mode: CleanupStoresMode
  store: StoreInfo
  orgId: string
  workerNumber: number
  storeNumber: number
  foundCount: number
}): Promise<CleanupOutcome> {
  const {page, mode, store, orgId, workerNumber, storeNumber, foundCount} = opts
  const tag = `[cleanup-stores] [worker ${workerNumber}] [${storeNumber}/${foundCount}] ${store.name}`
  const storeStart = Date.now()
  let outcome: CleanupOutcome = 'failed'

  console.log(`${tag}: Starting`)

  try {
    const storeSlug = store.fqdn.replace('.myshopify.com', '')

    // Navigate to apps settings page once
    await page.goto(`https://admin.shopify.com/store/${storeSlug}/settings/apps`, {
      waitUntil: 'domcontentloaded',
    })
    await page.waitForTimeout(BROWSER_TIMEOUT.long)
    await dismissDevConsole(page)

    // Wait for page to settle: either the empty state or at least one app menu button
    const emptyState = page.locator('text=Add apps to your store')
    const firstMenuBtn = page.locator('.Polaris-Layout__Section button[aria-label="More actions"]').first()
    await Promise.race([
      emptyState.waitFor({state: 'visible', timeout: BROWSER_TIMEOUT.max}).catch(() => {}),
      firstMenuBtn.waitFor({state: 'visible', timeout: BROWSER_TIMEOUT.max}).catch(() => {}),
    ])

    // Gate: confirm zero apps before attempting delete.
    let safeToDelete = false
    if (await isStoreAppsEmpty(page)) {
      console.log(`${tag}: No apps installed (empty state confirmed)`)
      safeToDelete = true
    } else {
      const appMenuButtons = await page.locator('.Polaris-Layout__Section button[aria-label="More actions"]').all()
      console.log(`${tag}: ${appMenuButtons.length || '?'} app(s) installed`)

      if (mode === 'delete') {
        console.log(`${tag}: Skipped (still has apps)`)
        outcome = 'skipped'
      } else {
        // Full mode: uninstall all apps, then re-gate.
        console.log(`${tag}: Uninstalling apps...`)
        await uninstallAllAppsFromStore(page, tag)
        if (await isStoreAppsEmpty(page)) {
          console.log(`${tag}: Apps uninstalled (empty state confirmed)`)
          safeToDelete = true
        } else {
          console.warn(`${tag}: Apps may still be installed (empty state not confirmed) — skipping delete`)
          outcome = 'skipped'
        }
      }
    }

    if (safeToDelete) {
      console.log(`${tag}: Deleting store...`)
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const confirmed = await deleteDevStoreWithCli({cli: cleanupCli, storeFqdn: store.fqdn, orgId})
          console.log(`${tag}: ${confirmed ? 'Deletion confirmed' : 'Deletion requested; confirmation is pending'}`)
          outcome = confirmed ? 'deleted' : 'requested'
          break
          // eslint-disable-next-line no-catch-all/no-catch-all
        } catch (err) {
          console.log(`${tag}: (${attempt}/3) deletion failed: ${err instanceof Error ? err.message : err}`)
        }
      }
      if (outcome === 'failed') {
        console.warn(`${tag}: Failed after 3 attempts`)
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.warn(`${tag}: Failed: ${msg}`)
    outcome = 'failed'
  }

  const storeElapsed = ((Date.now() - storeStart) / 1000).toFixed(1)
  console.log(`${tag}: ${outcome} (${storeElapsed}s)`)
  return outcome
}

/**
 * Force mode: request deletion for every store through the Business Platform API.
 *
 * This skips the per-store admin visit, the app check, the CLI subprocess, and the CLI's
 * deletion-confirmation polling — deletions are requested and left to complete asynchronously.
 * Stores that still have apps installed will leave those apps undeletable in the Dev Dashboard
 * until their install records clear.
 */
async function forceDeleteStoresInParallel(opts: {stores: StoreInfo[]; orgId: string}): Promise<CleanupOutcome[]> {
  const {stores, orgId} = opts
  const token = await ensureAuthenticatedBusinessPlatform([], {noPrompt: true})
  const outcomes = new Array<CleanupOutcome>(stores.length)
  const workerCount = Math.min(FORCE_DELETE_WORKER_COUNT, stores.length)
  let nextStoreIndex = 0

  const workers = await Promise.allSettled(
    Array.from({length: workerCount}, async (_, workerIndex) => {
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const storeIndex = nextStoreIndex++
        if (storeIndex >= stores.length) break

        outcomes[storeIndex] = await forceDeleteStore({
          store: stores[storeIndex]!,
          orgId,
          token,
          workerNumber: workerIndex + 1,
          storeNumber: storeIndex + 1,
          foundCount: stores.length,
        })
      }
    }),
  )

  const failures = workers.filter((worker): worker is PromiseRejectedResult => worker.status === 'rejected')
  if (failures.length > 0)
    throw new AggregateError(
      failures.map((worker) => worker.reason),
      'Store cleanup workers failed',
    )
  return outcomes
}

async function forceDeleteStore(opts: {
  store: StoreInfo
  orgId: string
  token: string
  workerNumber: number
  storeNumber: number
  foundCount: number
}): Promise<CleanupOutcome> {
  const {store, orgId, token, workerNumber, storeNumber, foundCount} = opts
  const tag = `[cleanup-stores] [worker ${workerNumber}] [${storeNumber}/${foundCount}] ${store.name}`
  const storeStart = Date.now()
  let outcome: CleanupOutcome = 'failed'

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const result = await businessPlatformOrganizationsRequestDoc({
        query: DeleteAppDevelopmentStore,
        token,
        organizationId: orgId,
        variables: {storeFqdn: store.fqdn},
        unauthorizedHandler: {
          type: 'token_refresh',
          handler: async () => ({token: await ensureAuthenticatedBusinessPlatform([], {noPrompt: true})}),
        },
      })

      const deletion = result.deleteAppDevelopmentStore
      if (!deletion) throw new Error('Unexpected empty response from deleteAppDevelopmentStore')
      const userErrors = deletion.userErrors ?? []
      if (userErrors.length > 0) throw new Error(userErrors.map((error) => error.message).join(', '))
      if (deletion.success !== true) throw new Error('Deletion was not accepted')

      outcome = 'requested'
      break
      // eslint-disable-next-line no-catch-all/no-catch-all
    } catch (err) {
      console.log(`${tag}: (${attempt}/3) deletion failed: ${err instanceof Error ? err.message : err}`)
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, BROWSER_TIMEOUT.medium))
    }
  }

  const storeElapsed = ((Date.now() - storeStart) / 1000).toFixed(1)
  const summary = outcome === 'requested' ? 'Deletion requested' : 'Failed after 3 attempts'
  console.log(`${tag}: ${summary} (${storeElapsed}s)`)
  return outcome
}

// ---------------------------------------------------------------------------
// Discovery and browser helpers
// ---------------------------------------------------------------------------

interface StoreInfo {
  name: string
  fqdn: string
  appCount: number
}

interface FindStoresOptions {
  pattern: string
  orgId: string
  email?: string
  password?: string
  testAccountConfig?: TestAccountConfig
}

async function findStores(page: Page, opts: FindStoresOptions): Promise<StoreInfo[]> {
  try {
    return await findStoresWithBusinessPlatformApi(opts.pattern, opts.orgId)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (err) {
    console.warn(
      `[cleanup-stores] API discovery failed, falling back to Dev Dashboard UI: ${err instanceof Error ? err.message : err}`,
    )
  }

  return findStoresOnDashboard(page, opts)
}

// Local paginated variant of the app package's ListAppDevStores query, which fetches a single
// page of the server's default size. Selects only the fields toStoreInfo reads.
const ListAppDevStoresPaginated = `
  query ListAppDevStoresPaginated($searchTerm: String, $first: Int, $after: String) {
    organization {
      accessibleShops(
        filters: [
          {field: STORE_TYPE, operator: EQUALS, value: "app_development"}
          {field: STORE_STATUS, operator: EQUALS, value: "ACTIVE"}
        ]
        search: $searchTerm
        first: $first
        after: $after
      ) {
        edges {
          node {
            name
            shortName
            primaryDomain
            url
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`

interface AppDevStoreNode {
  name?: string | null
  shortName?: string | null
  primaryDomain?: string | null
  url?: string | null
}

interface ListAppDevStoresPaginatedResult {
  organization?: {
    accessibleShops?: {
      edges: {node: AppDevStoreNode}[]
      pageInfo: {hasNextPage: boolean; endCursor?: string | null}
    } | null
  } | null
}

const STORE_DISCOVERY_PAGE_SIZE = 100
const STORE_DISCOVERY_MAX_PAGES = 50

/** Find app development stores matching a name pattern using Business Platform GraphQL. */
async function findStoresWithBusinessPlatformApi(namePattern: string, orgId: string): Promise<StoreInfo[]> {
  console.log('[cleanup-stores] Discovering stores via Business Platform API...')

  const token = await ensureAuthenticatedBusinessPlatform([], {noPrompt: true})
  const seen = new Set<string>()
  const stores: StoreInfo[] = []
  let after: string | undefined

  for (let pageNumber = 1; pageNumber <= STORE_DISCOVERY_MAX_PAGES; pageNumber++) {
    const result = await businessPlatformOrganizationsRequest<ListAppDevStoresPaginatedResult>({
      query: ListAppDevStoresPaginated,
      token,
      organizationId: orgId,
      variables: {searchTerm: namePattern, first: STORE_DISCOVERY_PAGE_SIZE, ...(after ? {after} : {})},
      unauthorizedHandler: {
        type: 'token_refresh',
        handler: async () => ({token: await ensureAuthenticatedBusinessPlatform([], {noPrompt: true})}),
      },
    })

    const accessibleShops = result.organization?.accessibleShops
    if (!accessibleShops) throw new Error('Store discovery returned no organization or shop list')

    for (const edge of accessibleShops.edges) {
      const store = toStoreInfo(edge.node, namePattern)
      if (!store || seen.has(store.fqdn)) continue
      seen.add(store.fqdn)
      stores.push(store)
    }

    const {hasNextPage, endCursor} = accessibleShops.pageInfo
    if (!hasNextPage) return stores
    if (!endCursor || endCursor === after) throw new Error('Store discovery returned an invalid pagination cursor')
    after = endCursor
    console.log(`[cleanup-stores]   ...${stores.length} stores after ${pageNumber} page(s)`)
  }

  throw new Error(`Store discovery exceeded ${STORE_DISCOVERY_MAX_PAGES} pages for pattern "${namePattern}"`)
}

function toStoreInfo(node: AppDevStoreNode, namePattern: string): StoreInfo | undefined {
  const fqdn =
    normalizeStoreFqdn(node.primaryDomain) ??
    normalizeStoreFqdn(node.url) ??
    normalizeStoreFqdn(node.shortName) ??
    normalizeStoreFqdn(node.name)
  if (!fqdn) return undefined

  const searchable = [node.name, node.shortName, node.primaryDomain, node.url, fqdn].filter(Boolean).join(' ')
  if (!searchable.toLowerCase().includes(namePattern.toLowerCase())) return undefined

  return {name: fqdn.replace('.myshopify.com', ''), fqdn, appCount: 0}
}

function normalizeStoreFqdn(rawValue?: string | null): string | undefined {
  if (!rawValue) return undefined

  const host = extractHost(rawValue) ?? rawValue.replace(/^https?:\/\//, '').split('/')[0]
  const normalizedHost = host?.trim().toLowerCase()
  if (!normalizedHost) return undefined
  if (normalizedHost.endsWith('.myshopify.com')) return normalizedHost
  if (/^[a-z0-9][a-z0-9-]*$/.test(normalizedHost)) return `${normalizedHost}.myshopify.com`
  return undefined
}

/**
 * Find stores matching a name pattern on the stores page (dev dashboard).
 *
 * The stores page lazy-loads rows as you scroll — each scroll-to-bottom triggers another batch to render.
 * Keep scrolling until the row count has been stable for several consecutive passes, then scrape all FQDNs from the final HTML.
 */
async function findStoresOnDashboard(page: Page, opts: FindStoresOptions): Promise<StoreInfo[]> {
  const {pattern: namePattern, orgId, password, testAccountConfig} = opts
  let {email} = opts

  console.log('[cleanup-stores] Navigating to stores page...')
  await page.goto(`https://dev.shopify.com/dashboard/${orgId}/stores`, {waitUntil: 'domcontentloaded'})
  if (isAccountsShopifyUrl(page.url()) && testAccountConfig) {
    console.log('[cleanup-stores] Browser storage state was not accepted; signing in as the test account...')
    email = await signInAsTestAccount(page.context(), testAccountConfig)
    await page.goto(`https://dev.shopify.com/dashboard/${orgId}/stores`, {waitUntil: 'domcontentloaded'})
  } else if (isAccountsShopifyUrl(page.url()) && email && password) {
    console.log('[cleanup-stores] Browser storage state was not accepted; logging in...')
    await completeLogin(page, page.url(), email, password)
    await page.goto(`https://dev.shopify.com/dashboard/${orgId}/stores`, {waitUntil: 'domcontentloaded'})
  }
  await page.waitForTimeout(BROWSER_TIMEOUT.medium)

  // Handle account picker
  const accountButton = email ? page.locator(`text=${email}`).first() : undefined
  if (accountButton && (await accountButton.isVisible({timeout: BROWSER_TIMEOUT.long}).catch(() => false))) {
    await accountButton.click()
    await page.waitForTimeout(BROWSER_TIMEOUT.medium)
  }

  // Recover from transient 500/502 before parsing.
  await refreshIfPageError(page)

  // Wait for initial rows to render — `<tbody id="stores-tbody">` holds every loaded row
  await page.locator('#stores-tbody tr').first().waitFor({state: 'attached', timeout: BROWSER_TIMEOUT.max})
  await page.waitForTimeout(BROWSER_TIMEOUT.medium)

  // Scroll until row count stops growing.
  // Short wait per scroll while actively loading,
  // longer wait once we hit a plateau (lazy-loader may need a beat to catch up).
  const MAX_IDLE_ROUNDS = 3
  const MAX_SCROLLS = 200
  let lastCount = 0
  let idleRounds = 0
  for (let i = 0; i < MAX_SCROLLS; i++) {
    await page.evaluate(() => {
      const rows = document.querySelectorAll('#stores-tbody tr')
      const last = rows[rows.length - 1]
      if (last) last.scrollIntoView({block: 'end'})
      window.scrollTo(0, document.body.scrollHeight)
    })
    await page.waitForTimeout(idleRounds > 0 ? BROWSER_TIMEOUT.long : BROWSER_TIMEOUT.short)

    const count = await page.locator('#stores-tbody tr').count()
    if (count > lastCount) {
      console.log(`[cleanup-stores]   ...loaded ${count} stores`)
      lastCount = count
      idleRounds = 0
    } else {
      idleRounds++
      if (idleRounds >= MAX_IDLE_ROUNDS) break
    }
  }

  // Parse FQDNs from full HTML (href attrs + visible text), dedupe, filter by pattern
  const bodyHtml = await page.content()
  const seen = new Set<string>()
  const stores: StoreInfo[] = []

  const fqdnRegex = /([\w-]+)\.myshopify\.com/g
  let match = fqdnRegex.exec(bodyHtml)
  while (match) {
    const slug = match[1]!
    const fqdn = `${slug}.myshopify.com`
    if (!seen.has(fqdn) && slug.toLowerCase().includes(namePattern.toLowerCase())) {
      seen.add(fqdn)
      stores.push({name: slug, fqdn, appCount: 0})
    }
    match = fqdnRegex.exec(bodyHtml)
  }

  return stores
}

/** Count installed apps on a store (used by --list mode only). Handles pagination on store admin settings/apps page. */
async function countInstalledApps(page: Page, storeFqdn: string): Promise<number> {
  const storeSlug = storeFqdn.replace('.myshopify.com', '')
  await page.goto(`https://admin.shopify.com/store/${storeSlug}/settings/apps`, {
    waitUntil: 'domcontentloaded',
  })
  await page.waitForTimeout(BROWSER_TIMEOUT.long)
  await dismissDevConsole(page)

  // Wait for page to settle: either the empty state or at least one app menu button should appear
  const emptyState = page.locator('text=Add apps to your store')
  const firstMenuBtn = page.locator('.Polaris-Layout__Section button[aria-label="More actions"]').first()
  await Promise.race([
    emptyState.waitFor({state: 'visible', timeout: BROWSER_TIMEOUT.max}).catch(() => {}),
    firstMenuBtn.waitFor({state: 'visible', timeout: BROWSER_TIMEOUT.max}).catch(() => {}),
  ])

  // Check empty state after page has settled
  if (await isStoreAppsEmpty(page)) return 0

  let total = 0
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const appMenuButtons = await page.locator('.Polaris-Layout__Section button[aria-label="More actions"]').all()
    total += appMenuButtons.length

    const nextBtn = page.locator('button#nextURL')
    if (!(await nextBtn.isVisible({timeout: BROWSER_TIMEOUT.short}).catch(() => false))) break
    const isNextDisabled = await nextBtn
      .evaluate((el) => el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled'))
      .catch(() => true)
    if (isNextDisabled) break

    await nextBtn.click()
    await page.waitForTimeout(BROWSER_TIMEOUT.long)
    await dismissDevConsole(page)
  }

  return total
}

/**
 * Uninstall every app from the store's admin settings/apps page.
 * Caller must have already navigated to /settings/apps and dismissed Dev Console.
 */
async function uninstallAllAppsFromStore(page: Page, tag: string): Promise<void> {
  // Uninstall apps one at a time using the ⋯ "More actions" menu buttons.
  // The admin paginates installed apps, so after clearing the current page
  // we check for a "Next" button and continue on subsequent pages.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    // Uninstall all apps visible on the current page
    let consecutiveSkips = 0
    // eslint-disable-next-line no-constant-condition
    while (true) {
      // Primary termination: store is empty (all apps uninstalled).
      if (await isStoreAppsEmpty(page)) break

      // Backstop: no menu button at current position — remaining apps are all "stuck"
      // (Uninstall option never appeared). Give up; outer caller will log a skip.
      const menuBtn = page.locator('.Polaris-Layout__Section button[aria-label="More actions"]').nth(consecutiveSkips)
      if (!(await menuBtn.isVisible({timeout: BROWSER_TIMEOUT.medium}).catch(() => false))) break

      // Get the app name from the list item container
      const appName = await menuBtn
        .evaluate((el) => {
          const row = el.closest('div[role="listitem"]')
          if (!row) return 'unknown'
          // The app name is in a <span> inside the clickable <a> link
          const link = row.querySelector('a span')
          return link?.textContent?.trim() || 'unknown'
        })
        .catch(() => 'unknown')

      await menuBtn.click()
      await page.waitForTimeout(BROWSER_TIMEOUT.short)

      const uninstallOpt = page.locator('text=Uninstall').last()
      if (!(await uninstallOpt.isVisible({timeout: BROWSER_TIMEOUT.medium}).catch(() => false))) {
        // Close the menu and skip this app — try the next one in the list
        await page.keyboard.press('Escape')
        await page.waitForTimeout(BROWSER_TIMEOUT.short)
        consecutiveSkips++
        continue
      }
      await uninstallOpt.click()
      await page.waitForTimeout(BROWSER_TIMEOUT.medium)

      const confirmBtn = page.locator('button:has-text("Uninstall"), button:has-text("Confirm")').last()
      if (await confirmBtn.isVisible({timeout: BROWSER_TIMEOUT.medium}).catch(() => false)) {
        await confirmBtn.click()
        await page.waitForTimeout(BROWSER_TIMEOUT.medium)
        consecutiveSkips = 0
        console.log(`${tag}: Uninstalled ${appName}`)
      } else {
        // Confirm never appeared — skip this app to avoid infinite loop
        console.log(`${tag}: Uninstall confirm not found for ${appName}, skipping`)
        consecutiveSkips++
      }

      // Reload to refresh the list
      await page.reload({waitUntil: 'domcontentloaded'})
      await page.waitForTimeout(BROWSER_TIMEOUT.long)
      await dismissDevConsole(page)
    }

    // Check for pagination — if there's a next page, navigate to it
    const nextBtn = page.locator('button#nextURL')
    if (!(await nextBtn.isVisible({timeout: BROWSER_TIMEOUT.short}).catch(() => false))) break
    const isNextDisabled = await nextBtn
      .evaluate((el) => el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled'))
      .catch(() => true)
    if (isNextDisabled) break

    await nextBtn.click()
    await page.waitForTimeout(BROWSER_TIMEOUT.long)
    await dismissDevConsole(page)
  }
}

// ---------------------------------------------------------------------------
// CLI entry point
// ---------------------------------------------------------------------------

async function main() {
  const args = process.argv.slice(2)
  const headed = args.includes('--headed')
  const patternIdx = args.indexOf('--pattern')
  let pattern: string | undefined
  if (patternIdx !== -1) {
    const nextArg = args[patternIdx + 1]
    if (!nextArg || nextArg.startsWith('--')) {
      console.error('[cleanup-stores] --pattern requires a value')
      process.exitCode = 1
      return
    }
    pattern = nextArg
  }

  let mode: CleanupStoresMode = 'full'
  if (args.includes('--list')) mode = 'list'
  else if (args.includes('--delete')) mode = 'delete'
  else if (args.includes('--force')) mode = 'force'

  await cleanupStores({mode, pattern, headed})
}

const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url)
if (isDirectRun) {
  main().catch((err) => {
    console.error('[cleanup-stores] Fatal error:', err)
    process.exitCode = 1
  })
}
