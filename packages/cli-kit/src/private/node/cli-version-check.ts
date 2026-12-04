import {cacheRetrieve, cacheStore} from './conf-store.js'
import {
  cliNodeRangeCacheValue,
  getCachedCLINodeRange,
  getCachedCLIVersion,
  getCLINodeRangeCacheKey,
  getCLIVersionCacheKey,
  resolveCLIRegistry,
  supportsRunningNode,
} from './cli-version-cache.js'
import {CLI_KIT_VERSION} from '../../public/common/version.js'
import {outputDebug} from '../../public/node/output.js'
import {maxSatisfying, satisfies, SemVer, valid} from 'semver'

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

interface PackageMetadata {
  'dist-tags': {latest?: string}
  versions: Record<string, {version: string; deprecated?: string; engines?: {node?: string}}>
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

export async function checkForCLIVersions({includeCurrentMajor = true} = {}): Promise<CLIVersions> {
  try {
    const registry = await resolveCLIRegistry()
    const lookupKey = getCLIVersionCacheKey(registry, currentMajorRange)
    const pendingLookup = pendingLookups.get(lookupKey)
    if (pendingLookup) return pendingLookup

    const latest = getCachedCLIVersion(undefined, registry)
    const currentMajor = getCachedCLIVersion(currentMajorRange, registry)
    if (latest && (!includeCurrentMajor || currentMajor)) {
      return {latest, currentMajor, latestNodeRange: getCachedCLINodeRange(latest, registry)}
    }

    const failure = cacheRetrieve(`${lookupKey}-lookup-failure`)
    if (failure && Date.now() - failure.timestamp < failureBackoffMs) return {}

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
  const currentMajorCacheKey = getCLIVersionCacheKey(registry, currentMajorRange)
  const failureCacheKey = `${currentMajorCacheKey}-lookup-failure` as const
  try {
    const [{fetch}, {default: registryAuthToken}] = await Promise.all([
      import('../../public/node/http.js'),
      import('registry-auth-token'),
    ])
    const url = new URL(encodeURIComponent(packageName).replace(/^%40/, '@'), registry)
    const auth = registryAuthToken(registry, {recursive: true})
    const headers: Record<string, string> = {
      accept: 'application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8, */*',
    }
    if (auth) headers.authorization = `${auth.type} ${auth.token}`

    const response = await fetch(
      url.href,
      // Registry credentials must never be copied to a redirect destination.
      {headers, redirect: 'error'},
      {
        useNetworkLevelRetry: false,
        useAbortSignal: true,
        timeoutMs: requestTimeoutMs,
      },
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
    const latestNodeRange = metadata.versions[latest]?.engines?.node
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
