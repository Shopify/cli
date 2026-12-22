import {cacheRetrieve, cacheStore, isRecent} from './conf-store.js'
import {
  cachedCLIExcludesRunningNode,
  cliNodeRangeCacheValue,
  excludesRunningNode,
  getCachedCLINodeRange,
  getCachedCLIVersion,
  getCLINodeRangeCacheKey,
  getCLIUpgradeTargetCacheKey,
  getCLIVersionCacheKey,
  hasCachedCLINodeRange,
  resolveCLIRegistry,
  supportsRunningNode,
  validNodeRange,
} from './cli-version-cache.js'
import {cliRegistryFetch, type CLIRegistryFetch} from './cli-registry-fetch.js'
import {CLI_KIT_VERSION} from '../../public/common/version.js'
import {outputDebug} from '../../public/node/output.js'
import {maxSatisfying, satisfies, SemVer, valid} from 'semver'

const failureBackoffMs = 5 * 60 * 1000
const currentMajorRange = `${new SemVer(CLI_KIT_VERSION).major}.x`

interface CLIVersions {
  latest?: string
  currentMajor?: string
  /** The Node range in the latest release's `engines`, when it declares a valid one. */
  latestNodeRange?: string
  /**
   * Whether the Node range in the latest release's `engines`, valid or not, excludes the running Node, when it
   * declares one.
   */
  latestExcludesRunningNode?: boolean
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
 * Whether the cached latest release excludes the running Node, decided on the Node range it declares, printable or not,
 * when the version lookup cached one for it.
 */
export function cachedLatestCLIExcludesRunningNode(): boolean | undefined {
  const latest = getCachedCLIVersion()
  return latest ? cachedCLIExcludesRunningNode(latest) : undefined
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
      return {
        latest,
        currentMajor,
        latestNodeRange: getCachedCLINodeRange(latest, registry),
        latestExcludesRunningNode: cachedCLIExcludesRunningNode(latest, registry),
      }
    }

    const failure = cacheRetrieve(`${lookupKey}-lookup-failure`)
    if (!refresh && failure && isRecent(failure.timestamp, failureBackoffMs)) return {}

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

async function fetchAndCacheVersions(registry: string): Promise<CLIVersions> {
  const latestCacheKey = getCLIVersionCacheKey(registry)
  const currentMajorCacheKey = getCLIUpgradeTargetCacheKey(registry, currentMajorRange)
  const failureCacheKey = `${currentMajorCacheKey}-lookup-failure` as const
  try {
    const fetchFromRegistry = await cliRegistryFetch(registry)
    const versions =
      (await versionsFromLatestRelease(fetchFromRegistry)) ?? (await versionsFromPackageMetadata(fetchFromRegistry))
    const {latest, currentMajor, latestNodeRange: declaredNodeRange} = versions
    cacheStore(latestCacheKey, latest)
    cacheStore(getCLINodeRangeCacheKey(registry), cliNodeRangeCacheValue(latest, declaredNodeRange))
    cacheStore(currentMajorCacheKey, currentMajor)
    return {
      latest,
      currentMajor,
      latestNodeRange: validNodeRange(declaredNodeRange),
      latestExcludesRunningNode: excludesRunningNode(declaredNodeRange),
    }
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
async function versionsFromLatestRelease(fetchFromRegistry: CLIRegistryFetch): Promise<FetchedCLIVersions | undefined> {
  const response = await fetchFromRegistry('/latest', 'application/json')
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
async function versionsFromPackageMetadata(fetchFromRegistry: CLIRegistryFetch): Promise<FetchedCLIVersions> {
  const response = await fetchFromRegistry(
    '',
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
