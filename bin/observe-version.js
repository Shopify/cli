// The release-line forms bin/update-observe.js writes into the CLI's Observe resources. They track a
// minor's whole line, X.Y.x, so its patches need no Observe update: only a new minor or major moves them.

const minorVersionPattern = /^(\d+)\.(\d+)\.0$/

// The SLI forms also make two changes that leave an SLI without them as it is. The SLOs no longer select commands
// by this job matcher, so the forms drop it and keep every other job matcher.
const staleJobFilter = {key: 'job', op: '=~', value: '@shopify/(app|store):.*'}
const staleJobMatcher = /job\s*=~\s*"@shopify\/\(app\|store\):\.\*"/.source
// The matcher with the comma that joins it to a neighbour, wherever it sits in a selector.
const staleJobMatcherInSelector = new RegExp(
  `${staleJobMatcher}\\s*,\\s*|\\s*,\\s*${staleJobMatcher}|${staleJobMatcher}`,
  'g',
)
const isStaleJobFilter = (filter) =>
  filter.key === staleJobFilter.key && filter.op === staleJobFilter.op && filter.value === staleJobFilter.value

// A traffic guard that multiplies, `ratio * on() (sum(rate(cli_commands_total{...}[w])) > n)`, keeps the rate's
// value, since a comparison without `bool` keeps its left side, so `1 - ratio * ...` counts errors a second rather
// than their share. The forms make it a filter, `and on()`, so the SLI is the ratio while the guard holds.
const multipliedTrafficGuard =
  /\*(\s*on\(\)\s*\(\s*sum\(rate\(cli_commands_total\{[^}]*\}\s*\[\w+\]\)\)\s*>\s*[\d.]+\s*\))/g

/**
 * The release line a minor or major version starts, or undefined for a patch or anything else.
 *
 * @param {string} version
 * @returns {{major: string, minor: string} | undefined}
 */
export function releaseLine(version) {
  const match = minorVersionPattern.exec(version)
  return match ? {major: match[1], minor: match[2]} : undefined
}

/**
 * Why update-observe takes no version but a minor or major, X.Y.0. A patch's line may still be pinned to one
 * version, from before the resources tracked lines, so the reason says how to move them onto the line.
 *
 * @param {string} version
 * @returns {string}
 */
export function versionRefusal(version) {
  const patch = /^(\d+)\.(\d+)\.\d+$/.exec(version)
  if (!patch) return `Version must be a minor or major release, X.Y.0 (got: ${version})`
  const lineStart = `${patch[1]}.${patch[2]}.0`
  return `${version} is a patch: the resources track the ${patch[1]}.${patch[2]} line, so it needs no update. Run this for a minor or major release, X.Y.0. If the resources still pin one version, run this once with --version=${lineStart}.`
}

/**
 * The PromQL regex that matches every version of a line: `[.]` keeps backslashes out of PromQL strings.
 *
 * @param {{major: string, minor: string}} line
 * @returns {string}
 */
export function lineRegex(line) {
  return `${line.major}[.]${line.minor}[.][0-9]+`
}

/**
 * A resource name with each version in it, such as `5.2.0`, `v4.9.4` or `5.1.x`, replaced by the line,
 * `5.2.x`, keeping a leading `v`.
 *
 * @param {string} name
 * @param {{major: string, minor: string}} line
 * @returns {string}
 */
export function lineName(name, line) {
  return name.replace(
    /(?<![\w.])(v?)\d+\.\d+\.(?:\d+|x|\*)(?![\w.])/g,
    (_version, prefix) => `${prefix}${line.major}.${line.minor}.x`,
  )
}

/**
 * A PromQL expression with each `cli_version` matcher, exact or a regex, matching the line instead. It also drops
 * the stale job matcher and makes a multiplied traffic guard a filter.
 *
 * @param {string} expression
 * @param {{major: string, minor: string}} line
 * @returns {string}
 */
export function lineExpression(expression, line) {
  return expression
    .replace(staleJobMatcherInSelector, '')
    .replace(multipliedTrafficGuard, 'and$1')
    .replace(/cli_version\s*=~?\s*"[^"]*"/g, `cli_version=~"${lineRegex(line)}"`)
}

/**
 * A histogram SLI's metric filters with the `cli_version` filter matching the line, and without the stale job
 * filter.
 *
 * @param {{key: string, op: string, value: string}[]} filters
 * @param {{major: string, minor: string}} line
 * @returns {{key: string, op: string, value: string}[]}
 */
export function lineHistogramFilters(filters, line) {
  return filters
    .filter((filter) => !isStaleJobFilter(filter))
    .map((filter) =>
      filter.key === 'cli_version' && ['=', '=~'].includes(filter.op)
        ? {...filter, op: '=~', value: lineRegex(line)}
        : filter,
    )
}

/**
 * An error filter, as alerts and error projects store it (JSON with nested filter groups), with the
 * filters on `column` matching every version that starts with the line, `5.2.`.
 *
 * @param {string} filterJson
 * @param {string} column
 * @param {{major: string, minor: string}} line
 * @returns {string}
 */
export function lineErrorFilters(filterJson, column, line) {
  const patchGroup = (group) => ({
    ...group,
    filters:
      group.filters?.map((filter) =>
        filter.column === column && ['=', 'starts-with'].includes(filter.op)
          ? {...filter, op: 'starts-with', value: `${line.major}.${line.minor}.`}
          : filter,
      ) ?? group.filters,
    filter_groups: group.filter_groups?.map(patchGroup) ?? group.filter_groups,
  })
  return JSON.stringify(patchGroup(JSON.parse(filterJson)))
}
