/**
 * Version comparison for the launcher. The launcher runs before any command and must start fast, so it compares
 * versions itself instead of loading a semver library.
 */

/** A comparison operator and the version it compares with, such as `['>=', '22.20.0']`. */
export type VersionComparator = [operator: string, version: string]

interface ParsedVersion {
  numbers: [number, number, number]
  prerelease: string[]
}

const releaseVersionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const versionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

/**
 * Whether the value is a release version: three numbers and nothing else. Versions of installed copies of the CLI
 * name folders, so a version that passes this check is also safe as a path segment.
 *
 * @param value - The value to check.
 * @returns True when the value is a version such as `5.4.1`.
 */
export function isReleaseVersion(value: unknown): value is string {
  return typeof value === 'string' && releaseVersionPattern.test(value)
}

/**
 * The major version of a release version.
 *
 * @param version - A release version, such as `5.4.1`.
 * @returns The major version, such as `5`.
 */
export function majorVersion(version: string): number {
  return Number(version.split('.')[0])
}

/**
 * Compares two versions by semantic versioning precedence.
 *
 * @param left - A version, such as `22.20.0` or `23.0.0-0`.
 * @param right - Another version.
 * @returns A negative number when left is lower, 0 when both are equal, and a positive number when left is higher.
 * @throws Error when either value isn't a version.
 */
export function compareVersions(left: string, right: string): number {
  const parsedLeft = parseVersion(left)
  const parsedRight = parseVersion(right)
  for (let index = 0; index < 3; index++) {
    const difference = parsedLeft.numbers[index]! - parsedRight.numbers[index]!
    if (difference !== 0) return difference
  }
  return comparePrereleases(parsedLeft.prerelease, parsedRight.prerelease)
}

/**
 * Whether a version satisfies a range given as sets of comparators: it must satisfy every comparator of at least one
 * set. Installs store a release's Node range in this form, so the launcher needs no range parser.
 *
 * @param version - The version to check, such as the running Node's.
 * @param comparatorSets - The range, such as `[[['>=', '22.20.0'], ['<', '23.0.0-0']], [['>=', '24.5.0']]]`.
 * @returns True when the version is in the range. False for unknown operators or invalid versions.
 */
export function satisfiesComparatorSets(version: string, comparatorSets: VersionComparator[][]): boolean {
  return comparatorSets.some((comparators) =>
    comparators.every(([operator, comparedVersion]) => satisfiesComparator(version, operator, comparedVersion)),
  )
}

function satisfiesComparator(version: string, operator: string, comparedVersion: string): boolean {
  let comparison: number
  try {
    comparison = compareVersions(version, comparedVersion)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
  switch (operator) {
    case '':
    case '=':
      return comparison === 0
    case '>':
      return comparison > 0
    case '>=':
      return comparison >= 0
    case '<':
      return comparison < 0
    case '<=':
      return comparison <= 0
    default:
      return false
  }
}

function parseVersion(version: string): ParsedVersion {
  const match = versionPattern.exec(version)
  if (!match) throw new Error(`Invalid version: ${version}`)
  return {
    numbers: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] ? match[4].split('.') : [],
  }
}

function comparePrereleases(left: string[], right: string[]): number {
  // A version without a prerelease ranks above the same version with one.
  if (left.length === 0 || right.length === 0) return right.length - left.length
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const leftIdentifier = left[index]
    const rightIdentifier = right[index]
    if (leftIdentifier === undefined) return -1
    if (rightIdentifier === undefined) return 1
    const difference = compareIdentifiers(leftIdentifier, rightIdentifier)
    if (difference !== 0) return difference
  }
  return 0
}

function compareIdentifiers(left: string, right: string): number {
  const leftIsNumber = /^\d+$/.test(left)
  const rightIsNumber = /^\d+$/.test(right)
  if (leftIsNumber && rightIsNumber) return Number(left) - Number(right)
  // Numeric identifiers rank below alphanumeric ones.
  if (leftIsNumber) return -1
  if (rightIsNumber) return 1
  if (left === right) return 0
  return left < right ? -1 : 1
}
