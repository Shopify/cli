#!/usr/bin/env node

// Pauses automatic upgrades into a bad Shopify CLI release, or lifts that pause, by opening a pull
// request that changes the CLI's notifications feed.
//
// Automatic upgrades stay within a major and install its newest release. Right before one, the CLI
// fetches the feed and skips the upgrade when an `error` notification on the `autoupgrade` surface
// covers the CLI's own version. So pausing every release of the major below the bad one stops
// upgrades into it, while CLIs already on it still upgrade, and get the fix once it ships. A CLI
// keeps the release it means to upgrade to for up to a day, so the pause has to stay that long
// after the fix ships, or a CLI that looked earlier can still install the bad release.

import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual, parseArgs} from 'node:util'

import {compareStableVersions, isStableVersion} from './homebrew-utils.js'

const FEED_OWNER = 'Shopify'
const FEED_REPO = 'static-cdn-assets'
const FEED_PATH = 'static-24h/cli/notifications.json'
const FEED_URL = 'https://cdn.shopify.com/static/cli/notifications.json'
const NPM_PACKAGE_URL = 'https://registry.npmjs.org/@shopify%2fcli'
const ENTRY_INDENT = '    '
const PAUSE_PREFIX = 'pause-auto-upgrade-into-'

const USAGE = `Usage: pnpm stop-upgrades <version> [--resume] [--dry-run]

Opens a pull request that pauses automatic upgrades into a Shopify CLI release, such as 5.2.1.
  --resume   lift the pause, a day after a release with the fix is on npm
  --dry-run  print the new feed instead of opening a pull request`

/**
 * @param {string[]} args
 * @returns {{version: string, resume: boolean, dryRun: boolean}}
 */
export function parseOptions(args) {
  let parsed
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: {resume: {type: 'boolean', default: false}, 'dry-run': {type: 'boolean', default: false}},
    })
  } catch (error) {
    throw new Error(`${error.message}\n\n${USAGE}`)
  }
  if (parsed.positionals.length !== 1) throw new Error(USAGE)
  return {version: parsed.positionals[0], resume: parsed.values.resume, dryRun: parsed.values['dry-run']}
}

/**
 * The id of the notification that pauses automatic upgrades into a version.
 *
 * @param {string} version
 * @returns {string}
 */
export function pauseId(version) {
  return `${PAUSE_PREFIX}${version}`
}

/**
 * The ids of the pauses this script added for older releases of the version's major. A pause into
 * the version covers every CLI they cover, so it replaces them, and one `--resume` lifts it all.
 *
 * @param {string} feed - The feed file's content.
 * @param {string} version
 * @returns {string[]}
 */
export function earlierPauses(feed, version) {
  const major = version.split('.')[0]
  return JSON.parse(feed)
    .notifications.map(({id}) => id)
    .filter((id) => {
      const paused = id.startsWith(PAUSE_PREFIX) ? id.slice(PAUSE_PREFIX.length) : ''
      return isStableVersion(paused) && paused.split('.')[0] === major && compareStableVersions(paused, version) < 0
    })
}

/**
 * The notification that pauses automatic upgrades into a version: it covers every release of the
 * version's major below it.
 *
 * @param {string} version - The bad release, which must be the newest release of its major.
 * @param {string[]} publishedVersions - Every version of `@shopify/cli` on npm.
 * @returns {object}
 */
export function pauseNotification(version, publishedVersions) {
  if (!isStableVersion(version)) throw new Error(`${version} isn't a release version, such as 5.2.1.`)
  const major = version.split('.')[0]
  const releases = publishedVersions
    .filter((published) => isStableVersion(published) && published.split('.')[0] === major)
    .sort(compareStableVersions)
  if (!releases.includes(version)) throw new Error(`@shopify/cli ${version} isn't on npm.`)
  const newest = releases.at(-1)
  if (newest !== version) {
    throw new Error(
      `${version} isn't the newest ${major}.x release on npm: ${newest} is. Automatic upgrades install the newest release, so pause upgrades into ${newest} instead if it has the problem too.`,
    )
  }
  const previous = releases.at(-2)
  if (!previous) {
    throw new Error(`${version} is the first ${major}.x release, and automatic upgrades never move to a new major.`)
  }
  return {
    id: pauseId(version),
    message: `Automatic upgrades into ${version} are paused.`,
    type: 'error',
    frequency: 'always',
    ownerChannel: '#devtools-dev-experience',
    surface: 'autoupgrade',
    minVersion: `${major}.0.0`,
    maxVersion: previous,
  }
}

/**
 * Adds a notification at the end of the feed, leaving the rest of the file as it is.
 *
 * @param {string} feed - The feed file's content.
 * @param {object} notification
 * @returns {string} The new content.
 */
export function addNotification(feed, notification) {
  const {notifications} = JSON.parse(feed)
  if (notifications.some(({id}) => id === notification.id)) {
    throw new Error(`The feed already has a notification with the id ${notification.id}.`)
  }
  const lastEntry = /\}(\s*\]\s*\}\s*)$/
  if (!lastEntry.test(feed)) throw new Error('The feed has no notification to add the pause after.')
  const updated = feed.replace(lastEntry, (_, closing) => `},\n${formatEntry(notification)}${closing}`)
  checkNotifications(updated, [...notifications, notification])
  return updated
}

/**
 * Removes a notification that {@link addNotification} added, leaving the rest of the file as it is.
 *
 * @param {string} feed - The feed file's content.
 * @param {string} id
 * @returns {string} The new content.
 */
export function removeNotification(feed, id) {
  const {notifications} = JSON.parse(feed)
  const notification = notifications.find((entry) => entry.id === id)
  if (!notification) throw new Error(`The feed has no notification with the id ${id}.`)
  const entryText = `,\n${formatEntry(notification)}`
  if (!feed.includes(entryText)) {
    throw new Error(
      `The notification ${id} isn't formatted the way this script adds it. Remove it from ${FEED_PATH} by hand.`,
    )
  }
  const updated = feed.replace(entryText, '')
  checkNotifications(
    updated,
    notifications.filter((entry) => entry !== notification),
  )
  return updated
}

/**
 * Reads every version of `@shopify/cli` from npm's registry itself, since a mirror of it can lag.
 *
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<string[]>}
 */
export async function publishedVersions(fetchImpl = fetch) {
  const response = await fetchImpl(NPM_PACKAGE_URL, {headers: {accept: 'application/vnd.npm.install-v1+json'}})
  if (!response.ok) throw new Error(`npm answered ${response.status} for ${NPM_PACKAGE_URL}.`)
  return Object.keys((await response.json()).versions)
}

/**
 * Opens the pull request that pauses automatic upgrades into a version, or lifts the pause.
 *
 * @param {{version: string, resume: boolean, dryRun: boolean}} options
 * @param {{octokit: object, readVersions?: () => Promise<string[]>, log?: (message: string) => void}} dependencies
 * @returns {Promise<void>}
 */
export async function stopUpgrades(
  {version, resume, dryRun},
  {octokit, readVersions = publishedVersions, log = console.log},
) {
  const {data} = await octokit.rest.repos.getContent({owner: FEED_OWNER, repo: FEED_REPO, path: FEED_PATH})
  const feed = Buffer.from(data.content, 'base64').toString('utf8')
  const paused = JSON.parse(feed).notifications.some(({id}) => id === pauseId(version))

  let change
  if (resume) {
    if (!paused) throw new Error(`The feed doesn't pause automatic upgrades into ${version}.`)
    change = {
      content: removeNotification(feed, pauseId(version)),
      title: `Resume automatic Shopify CLI upgrades paused for ${version}`,
      head: `cli-resume-upgrades-into-${version}`,
      body: resumeBody(version),
    }
  } else if (paused) {
    log(`The feed already pauses automatic upgrades into ${version}.`)
    return
  } else {
    const notification = pauseNotification(version, await readVersions())
    const replaced = earlierPauses(feed, version)
    const withoutReplaced = replaced.reduce((content, id) => removeNotification(content, id), feed)
    change = {
      content: addNotification(withoutReplaced, notification),
      title: `Pause automatic Shopify CLI upgrades into ${version}`,
      head: `cli-pause-upgrades-into-${version}`,
      body: pauseBody(notification, version, replaced),
    }
  }

  if (dryRun) {
    log(change.content)
    return
  }

  const response = await octokit.createPullRequest({
    owner: FEED_OWNER,
    repo: FEED_REPO,
    title: change.title,
    body: change.body,
    head: change.head,
    base: 'main',
    update: true,
    forceFork: false,
    changes: [{files: {[FEED_PATH]: change.content}, commit: change.title}],
    createWhenEmpty: false,
  })
  if (!response) {
    log('No changes detected, pull request not opened.')
    return
  }
  log(`Pull request: ${response.data.html_url}`)
  log(
    [
      'Next:',
      '1. Get it reviewed and merged. Merging it deploys the feed.',
      `2. The CDN caches the feed for up to a day: once the deploy finishes, purge ${FEED_URL} from it.`,
      `3. Check that ${FEED_URL} ${resume ? 'no longer has' : 'has'} the pause.`,
      resume
        ? `CLIs below ${version} then upgrade to the newest release at their next daily check.`
        : `4. Follow the release runbook for the rest. A day after a release with the fix is on npm, run \`pnpm stop-upgrades ${version} --resume\`: CLIs keep the release they mean to upgrade to for up to a day.`,
    ].join('\n'),
  )
}

/**
 * @param {object} notification
 * @returns {string}
 */
function formatEntry(notification) {
  return JSON.stringify(notification, null, 2)
    .split('\n')
    .map((line) => ENTRY_INDENT + line)
    .join('\n')
}

/**
 * @param {string} feed
 * @param {object[]} expected
 */
function checkNotifications(feed, expected) {
  if (!isDeepStrictEqual(JSON.parse(feed).notifications, expected)) {
    throw new Error(`Couldn't change ${FEED_PATH} without changing other notifications. Change it by hand.`)
  }
}

/**
 * @param {object} notification
 * @param {string} version
 * @param {string[]} replaced - The ids of the earlier pauses the new one replaces.
 * @returns {string}
 */
function pauseBody(notification, version, replaced) {
  const replacing = replaced.length
    ? ` It replaces ${replaced.map((id) => `\`${id}\``).join(' and ')}, which paused fewer of those versions.`
    : ''
  return [
    '### WHY are these changes introduced?',
    '',
    `Shopify CLI ${version} has a problem, so CLIs shouldn't upgrade themselves into it.`,
    '',
    '### WHAT is this pull request doing?',
    '',
    `Adds an \`error\` notification on the \`autoupgrade\` surface for CLI ${notification.minVersion} through ${notification.maxVersion}. Automatic upgrades install the newest release of the CLI's major, so those versions skip them, silently, and none of them upgrades into ${version}. CLIs on ${version} or later still upgrade, so they get the fix once it ships. Manual upgrades still work, and a CLI that can't fetch the feed upgrades as usual.${replacing}`,
    '',
    '### How to test your changes?',
    '',
    '1. From a checkout of this branch, serve the feed: `python3 -m http.server 8080 --bind 127.0.0.1`',
    '2. Run `SHOPIFY_CLI_NOTIFICATIONS_URL=http://127.0.0.1:8080/static-24h/cli/notifications.json shopify notifications list`, and find the pause with the surface `autoupgrade`.',
    '',
    '### After it merges',
    '',
    `Once the deploy finishes, purge ${FEED_URL} from the CDN cache, and check that the public feed has the pause. CLIs keep the release they mean to upgrade to for up to a day, so lift the pause a day after a release with the fix is on npm: run \`pnpm stop-upgrades ${version} --resume\` in the CLI's repository.`,
  ].join('\n')
}

/**
 * @param {string} version
 * @returns {string}
 */
function resumeBody(version) {
  return [
    '### WHY are these changes introduced?',
    '',
    `A release with the fix for Shopify CLI ${version} is on npm, so automatic upgrades can resume.`,
    '',
    '### WHAT is this pull request doing?',
    '',
    `Removes the \`${pauseId(version)}\` notification. CLIs it paused upgrade to the newest release of their major at their next daily check.`,
    '',
    '### After it merges',
    '',
    `Once the deploy finishes, purge ${FEED_URL} from the CDN cache, and check that the public feed no longer has the pause.`,
  ].join('\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const options = parseOptions(process.argv.slice(2))
    // Loaded here, so the tests, which pass their own client, run without the zone's dependencies.
    const {withOctokit} = await import('./github-utils.js')
    await withOctokit('shopify', (octokit) => stopUpgrades(options, {octokit}))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
