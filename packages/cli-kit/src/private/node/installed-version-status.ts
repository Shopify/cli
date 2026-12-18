import {cacheRetrieve, cacheStore, PackageVersionKey} from './conf-store.js'
import {getCachedCLIVersion, resolveCLIRegistry} from './cli-version-cache.js'
import {CLI_KIT_VERSION} from '../../public/common/version.js'
import {hashString} from '../../public/node/crypto.js'
import {outputDebug} from '../../public/node/output.js'
import {lt as semverLt, SemVer} from 'semver'

const cacheExpiryMs = 24 * 60 * 60 * 1000
const failureBackoffMs = 5 * 60 * 1000
const requestTimeoutMs = 3000
const packageName = '@shopify/cli'
// Prerun resolves the registry. Postrun must not read npm configuration or start a lookup.
let currentRegistry: string | undefined

function deprecatedCacheKey(registry: string): PackageVersionKey {
  return `npm-package-${packageName}@${CLI_KIT_VERSION}:deprecated:registry:${hashString(registry)}`
}

/**
 * Looks up in the registry whether the running version of the CLI is deprecated, and caches the answer for 24 hours.
 * Fails silently, and waits five minutes after a failure before looking it up again.
 */
export async function checkInstalledVersionStatus(): Promise<void> {
  try {
    const registry = await resolveCLIRegistry()
    currentRegistry = registry
    const cacheKey = deprecatedCacheKey(registry)
    const failureCacheKey = `${cacheKey}-lookup-failure` as const
    if (cachedStatus(cacheKey) !== undefined) return
    const failure = cacheRetrieve(failureCacheKey)
    if (failure && Date.now() - failure.timestamp < failureBackoffMs) return
    if (!mayHaveNewerReleaseInCurrentMajor(registry)) return

    try {
      cacheStore(cacheKey, (await fetchIsDeprecated(registry)) ? '1' : '')
      // eslint-disable-next-line no-catch-all/no-catch-all
    } catch {
      outputDebug('Skipping the installed CLI version status lookup after a registry failure.')
      cacheStore(failureCacheKey, '')
    }
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    outputDebug('Skipping the installed CLI version status lookup after a registry or cache failure.')
  }
}

/**
 * Whether the running version of the CLI is deprecated, from a fresh cached lookup.
 *
 * @returns The cached status, or undefined when nothing fresh is cached.
 */
export function getCachedInstalledVersionDeprecated(): boolean | undefined {
  if (!currentRegistry) return undefined
  return cachedStatus(deprecatedCacheKey(currentRegistry))
}

function cachedStatus(cacheKey: PackageVersionKey): boolean | undefined {
  const cached = cacheRetrieve(cacheKey)
  if (!cached || Date.now() - cached.timestamp >= cacheExpiryMs) return undefined
  return cached.value === '1'
}

/**
 * Only the reminder about a newer release in the current major needs the status, so a fresh cached latest release
 * that is a new major, or isn't newer, rules out the request.
 */
function mayHaveNewerReleaseInCurrentMajor(registry: string): boolean {
  const latest = getCachedCLIVersion(undefined, registry)
  if (!latest) return true
  return semverLt(CLI_KIT_VERSION, latest) && new SemVer(latest).major === new SemVer(CLI_KIT_VERSION).major
}

async function fetchIsDeprecated(registry: string): Promise<boolean> {
  const [{fetch}, {default: registryAuthToken}] = await Promise.all([
    import('../../public/node/http.js'),
    import('registry-auth-token'),
  ])
  const packageUrl = new URL(encodeURIComponent(packageName).replace(/^%40/, '@'), registry).href
  const auth = registryAuthToken(registry, {recursive: true})
  const headers: Record<string, string> = {accept: 'application/json'}
  if (auth) headers.authorization = `${auth.type} ${auth.token}`
  const response = await fetch(
    `${packageUrl}/${CLI_KIT_VERSION}`,
    // Registry credentials must never be copied to a redirect destination.
    {headers, redirect: 'error'},
    {useNetworkLevelRetry: false, useAbortSignal: true, timeoutMs: requestTimeoutMs},
  )
  if (!response.ok) throw new Error('The npm registry request failed.')
  const release = (await response.json()) as {deprecated?: unknown}
  return typeof release.deprecated === 'string' && release.deprecated !== ''
}
