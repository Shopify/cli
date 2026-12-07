const stableVersionPattern = /^\d+\.\d+\.\d+$/

/**
 * Whether a version is a stable release, such as 5.2.1, rather than a prerelease such as a nightly.
 *
 * @param {string} version
 * @returns {boolean}
 */
export function isStableVersion(version) {
  return stableVersionPattern.test(version)
}

/**
 * Whether a stable version is the newest stable release among the published versions.
 *
 * npm's `latest` dist-tag can't answer this, because every stable branch publishes with
 * `--tag latest`, so a patch to an older release line moves `latest` to itself.
 *
 * @param {string} version
 * @param {string[]} publishedVersions
 * @returns {boolean}
 */
export function isNewestStableVersion(version, publishedVersions) {
  return publishedVersions
    .filter(isStableVersion)
    .every((publishedVersion) => compareStableVersions(publishedVersion, version) <= 0)
}

/**
 * Orders two stable versions, comparing their parts as numbers.
 *
 * @param {string} left
 * @param {string} right
 * @returns {number} Negative when `left` is older, positive when it's newer, 0 when they're equal.
 */
export function compareStableVersions(left, right) {
  const leftParts = left.split('.').map(Number)
  const rightParts = right.split('.').map(Number)
  const differingIndex = leftParts.findIndex((part, index) => part !== rightParts[index])
  return differingIndex === -1 ? 0 : leftParts[differingIndex] - rightParts[differingIndex]
}
