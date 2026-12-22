import {cacheRetrieve, isRecent, PackageVersionKey} from './conf-store.js'
import {hashString} from '../../public/node/crypto.js'
import {satisfies, valid, validRange} from 'semver'

const cacheExpiryMs = 24 * 60 * 60 * 1000
// Prerun resolves the source. Postrun must not read npm configuration or start a lookup.
let currentRegistry: string | undefined

export async function resolveCLIRegistry(): Promise<string> {
  try {
    const {default: registryUrl} = await import('registry-url')
    const registry = new URL(registryUrl('@shopify'))
    registry.username = ''
    registry.password = ''
    registry.search = ''
    registry.hash = ''
    if (!registry.pathname.endsWith('/')) registry.pathname += '/'
    currentRegistry = registry.href
    return currentRegistry
  } catch (error) {
    currentRegistry = undefined
    throw error
  }
}

export function getCLIVersionCacheKey(registry: string, versionRange?: string): PackageVersionKey {
  return `npm-package-@shopify/cli${versionRange ? `@${versionRange}` : ''}:registry:${hashString(registry)}`
}

/**
 * The cache key for the upgrade target in `versionRange`: the newest release there whose `engines` admit the running
 * Node. It names the running Node, because a target picked under one Node can exclude another, and older CLIs cache a
 * target picked without that check under the same key without it.
 */
export function getCLIUpgradeTargetCacheKey(registry: string, versionRange: string): PackageVersionKey {
  return `${getCLIVersionCacheKey(registry, versionRange)}:node:${process.version}`
}

export function getCLINodeRangeCacheKey(registry: string): PackageVersionKey {
  return `${getCLIVersionCacheKey(registry)}:node`
}

export function getPublicCLIVersionCacheKey(registry: string, versionRange?: string): PackageVersionKey {
  const latestCacheKey = getCLIVersionCacheKey(registry)
  // Generic range results are not vetted for deprecation and must not feed auto-upgrades.
  return versionRange ? `${latestCacheKey}:range:${versionRange}` : latestCacheKey
}

/**
 * A fresh cached version: the latest release, or, with a range, the upgrade target in it for the running Node.
 */
export function getCachedCLIVersion(versionRange?: string, registry = currentRegistry): string | undefined {
  if (!registry) return undefined
  const cacheKey = versionRange ? getCLIUpgradeTargetCacheKey(registry, versionRange) : getCLIVersionCacheKey(registry)
  const cached = cacheRetrieve(cacheKey)
  if (
    cached &&
    valid(cached.value) &&
    (!versionRange || satisfies(cached.value, versionRange)) &&
    isRecent(cached.timestamp, cacheExpiryMs)
  ) {
    return cached.value
  }
  return undefined
}

/**
 * The latest release, when a lookup cached it at or after a time, such as the start of a lookup that the caller just
 * made. Unlike an entry cached before, it's what the registry answered then.
 *
 * @param since - The time, in milliseconds since the epoch.
 * @param registry - The registry, which defaults to the one that the last version lookup resolved.
 * @returns The version, or undefined when no lookup cached it since then.
 */
export function getCLIVersionCachedSince(since: number, registry = currentRegistry): string | undefined {
  if (!registry) return undefined
  const cached = cacheRetrieve(getCLIVersionCacheKey(registry))
  return cached && valid(cached.value) && cached.timestamp >= since ? cached.value : undefined
}

/**
 * The cache entry for the Node range in a release's `engines`. It names the release, because other lookups refresh
 * the latest version on their own and must not inherit another release's range. It holds the range as declared, valid
 * or not, so that a cached lookup decides whether the release supports the running Node as a fresh one does.
 *
 * @param version - The release the range belongs to.
 * @param nodeRange - Its `engines.node`, if it declares one.
 * @returns The value to cache under {@link getCLINodeRangeCacheKey}.
 */
export function cliNodeRangeCacheValue(version: string, nodeRange: string | undefined): string {
  return `${version} ${nodeRange ?? ''}`
}

/**
 * The Node range in the `engines` of `version`, from a fresh entry the version lookup cached for that release.
 * Undefined when the release declares none, when it declares a range that isn't valid, or when nothing fresh is cached
 * for it.
 */
export function getCachedCLINodeRange(version: string, registry = currentRegistry): string | undefined {
  const nodeRange = cachedCLINodeRangeEntry(version, registry)
  return nodeRange === '' ? undefined : validNodeRange(nodeRange)
}

/**
 * Whether `version` excludes the running Node, from a fresh entry the version lookup cached for that release, as
 * {@link excludesRunningNode} decides. Undefined when the release declares no Node range, or when nothing fresh is
 * cached for it.
 */
export function cachedCLIExcludesRunningNode(version: string, registry = currentRegistry): boolean | undefined {
  const nodeRange = cachedCLINodeRangeEntry(version, registry)
  return excludesRunningNode(nodeRange === '' ? undefined : nodeRange)
}

/**
 * Whether the version lookup cached a fresh entry for the Node range of `version`, including one saying it declares
 * none. Other lookups, such as older CLIs', cache a latest version without it.
 */
export function hasCachedCLINodeRange(version: string, registry = currentRegistry): boolean {
  return cachedCLINodeRangeEntry(version, registry) !== undefined
}

function cachedCLINodeRangeEntry(version: string, registry: string | undefined): string | undefined {
  if (!registry) return undefined
  const cached = cacheRetrieve(getCLINodeRangeCacheKey(registry))
  if (!cached || !isRecent(cached.timestamp, cacheExpiryMs)) return undefined
  const separator = cached.value.indexOf(' ')
  if (separator === -1 || cached.value.slice(0, separator) !== version) return undefined
  return cached.value.slice(separator + 1)
}

/**
 * Whether a release whose `engines.node` is `nodeRange` supports the running Node. A release that declares no range
 * supports it.
 */
export function supportsRunningNode(nodeRange: string | undefined): boolean {
  return nodeRange === undefined || satisfies(process.version, nodeRange, {includePrerelease: true})
}

/**
 * Whether a release whose `engines.node` is `nodeRange` excludes the running Node. Like the choice of upgrade target,
 * it goes by the range as declared, even one that isn't valid to print: semver satisfies no Node with a range it can't
 * parse.
 *
 * @param nodeRange - A release's `engines.node`, as the registry served it.
 * @returns Whether it excludes the running Node, or undefined when the release declares no range.
 */
export function excludesRunningNode(nodeRange: string | undefined): boolean | undefined {
  return nodeRange === undefined ? undefined : !supportsRunningNode(nodeRange)
}

/**
 * The Node range in a release's `engines`, if it's a valid semver range. Notices print the range, and the registry can
 * serve any text in its place, so a range with control characters or line or paragraph separators, which semver reads
 * as spaces, isn't valid either.
 *
 * @param nodeRange - A release's `engines.node`, as the registry served it.
 * @returns The range, or undefined when it isn't valid, to leave it out of what's printed.
 */
export function validNodeRange(nodeRange: unknown): string | undefined {
  if (typeof nodeRange !== 'string' || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(nodeRange)) return undefined
  return validRange(nodeRange) === null ? undefined : nodeRange
}
