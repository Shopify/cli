import {cacheRetrieve, cacheStore} from './conf-store.js'
import {
  cliNodeRangeCacheValue,
  getCachedCLINodeRange,
  getCachedCLIVersion,
  getCLINodeRangeCacheKey,
  getCLIUpgradeTargetCacheKey,
  getCLIVersionCacheKey,
  hasCachedCLINodeRange,
  resolveCLIRegistry,
  supportsRunningNode,
} from './cli-version-cache.js'
import {CLI_KIT_VERSION} from '../../public/common/version.js'
import {outputDebug} from '../../public/node/output.js'
import {maxSatisfying, satisfies, SemVer, valid} from 'semver'
import type {Response} from '../../public/node/http.js'

const failureBackoffMs = 5 * 60 * 1000
const requestTimeoutMs = 3000
const packageName = '@shopify/cli'
const currentMajorRange = `${new SemVer(CLI_KIT_VERSION).major}.x`

interface CLIVersions {
  latest?: string
  currentMajor?: string
  /** The Node range in the latest release's `engines`, when it declares one. */
  latestNodeRange?: string
}

interface ReleaseMetadata {
  version: string
  deprecated?: string
  engines?: {node?: string}
}

interface PackageMetadata {
  'dist-tags': {latest?: string}
  versions: Record<string, ReleaseMetadata>
}

const pendingLookups = new Map<string, Promise<CLIVersions>>()

export function getCachedCurrentMajorCLIVersion(): string | undefined {
  return getCachedCLIVersion(currentMajorRange)
}

/**
 * The Node range in the `engines` of the cached latest release, when the version lookup cached one for it.
 */
export function getCachedLatestCLINodeRange(): string | undefined {
  const latest = getCachedCLIVersion()
  return latest ? getCachedCLINodeRange(latest) : undefined
}

/**
 * Whether the version lookup cached the Node range of the cached latest release, including that it declares none, so
 * its `engines` can be checked against the running Node.
 */
export function hasCachedLatestCLINodeRange(): boolean {
  const latest = getCachedCLIVersion()
  return latest ? hasCachedCLINodeRange(latest) : false
}

export async function checkForCLIVersions({includeCurrentMajor = true, refresh = false} = {}): Promise<CLIVersions> {
  try {
    const registry = await resolveCLIRegistry()
    const lookupKey = getCLIUpgradeTargetCacheKey(registry, currentMajorRange)
    const pendingLookup = pendingLookups.get(lookupKey)
    if (pendingLookup) return pendingLookup

    const latest = getCachedCLIVersion(undefined, registry)
    const currentMajor = getCachedCLIVersion(currentMajorRange, registry)
    // A refresh, for a command about to install the result, skips the cache and the failure backoff. A latest version
    // that another lookup cached comes without its Node range, which a manual upgrade needs.
    if (!refresh && latest && hasCachedCLINodeRange(latest, registry) && (!includeCurrentMajor || currentMajor)) {
      return {latest, currentMajor, latestNodeRange: getCachedCLINodeRange(latest, registry)}
    }

    const failure = cacheRetrieve(`${lookupKey}-lookup-failure`)
    if (!refresh && failure && Date.now() - failure.timestamp < failureBackoffMs) return {}

    const lookup = fetchAndCacheVersions(registry)
      .catch(() => ({}))
      .finally(() => {
        pendingLookups.delete(lookupKey)
      })
    pendingLookups.set(lookupKey, lookup)
    return lookup
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    outputDebug('Skipping the CLI version lookup after a registry or cache failure.')
    return {}
  }
}

type RegistryFetch = (url: string, accept: string) => Promise<Response>

async function fetchAndCacheVersions(registry: string): Promise<CLIVersions> {
  const latestCacheKey = getCLIVersionCacheKey(registry)
  const currentMajorCacheKey = getCLIUpgradeTargetCacheKey(registry, currentMajorRange)
  const failureCacheKey = `${currentMajorCacheKey}-lookup-failure` as const
  try {
    const [{fetch}, {default: registryAuthToken}] = await Promise.all([
      import('../../public/node/http.js'),
      import('registry-auth-token'),
    ])
    const packageUrl = new URL(encodeURIComponent(packageName).replace(/^%40/, '@'), registry).href
    const auth = registryAuthToken(registry, {recursive: true})
    const fetchFromRegistry: RegistryFetch = (url, accept) => {
      const headers: Record<string, string> = {accept}
      if (auth) headers.authorization = `${auth.type} ${auth.token}`
      return fetch(
        url,
        // Registry credentials must never be copied to a redirect destination.
        {headers, redirect: 'error'},
        {
          useNetworkLevelRetry: false,
          useAbortSignal: true,
          timeoutMs: requestTimeoutMs,
        },
      )
    }

    const {latest, currentMajor, latestNodeRange} =
      (await versionsFromLatestRelease(fetchFromRegistry, packageUrl)) ??
      (await versionsFromPackageMetadata(fetchFromRegistry, packageUrl))
    cacheStore(latestCacheKey, latest)
    cacheStore(getCLINodeRangeCacheKey(registry), cliNodeRangeCacheValue(latest, latestNodeRange))
    cacheStore(currentMajorCacheKey, currentMajor)
    return {latest, currentMajor, latestNodeRange}
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    outputDebug('Skipping the CLI version lookup after a registry or cache failure.')
    cacheStore(failureCacheKey, '')
    return {}
  }
}

type FetchedCLIVersions = CLIVersions & {latest: string; currentMajor: string}

/**
 * Reads the manifest of the latest release, a few kilobytes, which is enough when that release is the upgrade target:
 * it's in the current major, isn't deprecated, and supports the running Node.
 *
 * @returns The versions, or undefined when the latest release isn't the upgrade target or the registry doesn't serve
 * its manifest.
 */
async function versionsFromLatestRelease(
  fetchFromRegistry: RegistryFetch,
  packageUrl: string,
): Promise<FetchedCLIVersions | undefined> {
  const response = await fetchFromRegistry(`${packageUrl}/latest`, 'application/json')
  if (!response.ok) return undefined
  const release = (await response.json()) as Partial<ReleaseMetadata>
  const version = release.version
  if (!version || !valid(version) || !satisfies(version, currentMajorRange)) return undefined
  if (release.deprecated || !supportsRunningNode(release.engines?.node)) return undefined
  return {latest: version, currentMajor: version, latestNodeRange: release.engines?.node}
}

/**
 * Reads the abbreviated metadata of every release, megabytes, to find the newest release in the current major that
 * isn't deprecated and supports the running Node.
 */
async function versionsFromPackageMetadata(
  fetchFromRegistry: RegistryFetch,
  packageUrl: string,
): Promise<FetchedCLIVersions> {
  const response = await fetchFromRegistry(
    packageUrl,
    'application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8, */*',
  )
  if (!response.ok) throw new Error('The npm registry request failed.')
  const metadata = (await response.json()) as PackageMetadata
  const latest = metadata['dist-tags'].latest
  if (!latest || !valid(latest) || !metadata.versions[latest]) {
    throw new Error('The npm registry did not return a stable latest CLI version.')
  }
  // A release whose engines exclude the running Node installs with a warning under npm and fails to install under
  // Yarn 1, so auto-upgrade leaves the CLI on the newest release that supports this Node.
  const eligibleVersions = Object.keys(metadata.versions).filter((version) => {
    const release = metadata.versions[version]
    return !release?.deprecated && supportsRunningNode(release?.engines?.node)
  })
  // The latest dist-tag gates rollout in its own major, so a rolled-back release is never selected.
  const eligibleRange = satisfies(latest, currentMajorRange) ? `${currentMajorRange} <=${latest}` : currentMajorRange
  const currentMajor = maxSatisfying(eligibleVersions, eligibleRange)
  if (!currentMajor) {
    throw new Error('The npm registry did not return a stable CLI version in the current major.')
  }
  return {latest, currentMajor, latestNodeRange: metadata.versions[latest]?.engines?.node}
}
