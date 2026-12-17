import assert from 'node:assert/strict'
import {test} from 'node:test'

import {
  addNotification,
  earlierPauses,
  parseOptions,
  pauseNotification,
  publishedVersions,
  removeNotification,
  stopUpgrades,
} from './stop-upgrades.js'

const published = [
  '4.9.5',
  '4.9.6',
  '5.0.0',
  '5.0.1',
  '5.0.2',
  '5.1.0',
  '5.2.0',
  '5.2.1',
  '0.0.0-nightly-20261203061628',
  '5.3.0-pre.1',
]

// Shaped like the live feed: the post-release script indents the release notes it appends further
// than the older entries.
const feed = `{
  "notifications": [
    {
      "id": "pause-v4-auto-upgrade",
      "message": "Automatic upgrades temporarily paused.",
      "type": "error",
      "frequency": "always",
      "ownerChannel": "#devtools-dev-experience",
      "surface": "autoupgrade",
      "minVersion": "4.0.0",
      "maxVersion": "4.9.5"
    },
      {
        "id": "release-notes-5.2.0",
        "type": "info",
        "title": "Release notes for 5.2.0",
        "frequency": "once",
        "message": "Release highlights",
        "minVersion": "5.2.0",
        "maxVersion": "5.2.0",
        "ownerChannel": "#devtools-dev-experience"
      }
  ]
}
`

function fakeOctokit(content) {
  const pullRequests = []
  return {
    pullRequests,
    rest: {
      repos: {
        getContent: async (request) => {
          assert.deepEqual(request, {
            owner: 'Shopify',
            repo: 'static-cdn-assets',
            path: 'static-24h/cli/notifications.json',
          })
          return {data: {content: Buffer.from(content).toString('base64')}}
        },
      },
    },
    createPullRequest: async (request) => {
      pullRequests.push(request)
      return {data: {html_url: 'https://github.com/Shopify/static-cdn-assets/pull/1'}}
    },
  }
}

test('pauses every release of the major below the bad one', () => {
  assert.deepEqual(pauseNotification('5.2.1', published), {
    id: 'pause-auto-upgrade-into-5.2.1',
    message: 'Automatic upgrades into 5.2.1 are paused.',
    type: 'error',
    frequency: 'always',
    ownerChannel: '#devtools-dev-experience',
    surface: 'autoupgrade',
    minVersion: '5.0.0',
    maxVersion: '5.2.0',
  })
})

test('pauses upgrades into a minor for the previous minor and older', () => {
  const notification = pauseNotification('5.10.0', [...published, '5.9.0', '5.9.3', '5.10.0'])
  assert.equal(notification.minVersion, '5.0.0')
  assert.equal(notification.maxVersion, '5.9.3')
})

test('pauses upgrades into the newest release of an older major', () => {
  const notification = pauseNotification('4.9.6', published)
  assert.equal(notification.minVersion, '4.0.0')
  assert.equal(notification.maxVersion, '4.9.5')
})

test("refuses a release that isn't the newest of its major", () => {
  assert.throws(() => pauseNotification('5.2.0', published), /5\.2\.0 isn't the newest 5\.x release on npm: 5\.2\.1 is/)
})

test("refuses a version that isn't on npm, a prerelease and the first release of a major", () => {
  assert.throws(() => pauseNotification('5.2.2', published), /@shopify\/cli 5\.2\.2 isn't on npm/)
  assert.throws(() => pauseNotification('5.3.0-pre.1', published), /isn't a release version/)
  assert.throws(() => pauseNotification('6.0.0', [...published, '6.0.0']), /first 6\.x release/)
})

test('adds the pause after the last notification and leaves the rest of the feed as it was', () => {
  const notification = pauseNotification('5.2.1', published)
  const updated = addNotification(feed, notification)

  assert.deepEqual(JSON.parse(updated).notifications, [...JSON.parse(feed).notifications, notification])
  const lastEntryEnd = feed.lastIndexOf('}', feed.lastIndexOf(']')) + 1
  assert.equal(updated.slice(0, lastEntryEnd), feed.slice(0, lastEntryEnd))
  assert.ok(updated.slice(lastEntryEnd).startsWith(',\n    {\n      "id": "pause-auto-upgrade-into-5.2.1",\n'))
  assert.ok(updated.endsWith('"maxVersion": "5.2.0"\n    }\n  ]\n}\n'))
})

test('refuses to add a notification the feed already has', () => {
  const notification = pauseNotification('5.2.1', published)
  assert.throws(() => addNotification(addNotification(feed, notification), notification), /already has/)
})

test('removing the pause gives back the feed it was added to, byte for byte', () => {
  const notification = pauseNotification('5.2.1', published)
  assert.equal(removeNotification(addNotification(feed, notification), notification.id), feed)
})

test('removes only the pause it names', () => {
  const first = pauseNotification('5.2.1', published)
  const second = pauseNotification('4.9.6', published)
  const both = addNotification(addNotification(feed, first), second)
  assert.equal(removeNotification(both, first.id), addNotification(feed, second))
})

test("refuses to remove a notification the feed doesn't have, or one it didn't format", () => {
  assert.throws(() => removeNotification(feed, 'pause-auto-upgrade-into-5.2.1'), /no notification with the id/)
  assert.throws(() => removeNotification(feed, 'pause-v4-auto-upgrade'), /by hand/)
})

test('reads the published versions from npm', async () => {
  const requests = []
  const versions = await publishedVersions(async (url, init) => {
    requests.push([url, init])
    return {ok: true, json: async () => ({versions: {'5.2.0': {}, '5.2.1': {deprecated: 'broken'}}})}
  })
  assert.deepEqual(versions, ['5.2.0', '5.2.1'])
  assert.deepEqual(requests, [
    ['https://registry.npmjs.org/@shopify%2fcli', {headers: {accept: 'application/vnd.npm.install-v1+json'}}],
  ])
  await assert.rejects(
    publishedVersions(async () => ({ok: false, status: 503})),
    /npm answered 503/,
  )
})

test('opens a pull request that pauses upgrades into the version', async () => {
  const octokit = fakeOctokit(feed)
  const logs = []
  await stopUpgrades(
    {version: '5.2.1', resume: false, dryRun: false},
    {octokit, readVersions: async () => published, log: (message) => logs.push(message)},
  )

  assert.equal(octokit.pullRequests.length, 1)
  const [pullRequest] = octokit.pullRequests
  assert.equal(pullRequest.owner, 'Shopify')
  assert.equal(pullRequest.repo, 'static-cdn-assets')
  assert.equal(pullRequest.base, 'main')
  assert.equal(pullRequest.head, 'cli-pause-upgrades-into-5.2.1')
  assert.equal(pullRequest.title, 'Pause automatic Shopify CLI upgrades into 5.2.1')
  assert.match(pullRequest.body, /for CLI 5\.0\.0 through 5\.2\.0/)
  assert.deepEqual(pullRequest.changes, [
    {
      files: {'static-24h/cli/notifications.json': addNotification(feed, pauseNotification('5.2.1', published))},
      commit: 'Pause automatic Shopify CLI upgrades into 5.2.1',
    },
  ])
  assert.doesNotMatch(pullRequest.body, /It replaces/)
  assert.equal(logs[0], 'Pull request: https://github.com/Shopify/static-cdn-assets/pull/1')
  assert.match(logs[1], /purge https:\/\/cdn\.shopify\.com\/static\/cli\/notifications\.json/)
  assert.match(logs[1], /A day after a release with the fix is on npm, run `pnpm stop-upgrades 5\.2\.1 --resume`/)
})

test("finds the script's pauses into older releases of the same major", () => {
  const before = ['5.0.0', '5.1.0', '5.2.0']
  const paused = addNotification(
    addNotification(feed, pauseNotification('4.9.6', published)),
    pauseNotification('5.2.0', before),
  )
  assert.deepEqual(earlierPauses(paused, '5.2.1'), ['pause-auto-upgrade-into-5.2.0'])
  assert.deepEqual(earlierPauses(paused, '5.2.0'), [])
  assert.deepEqual(earlierPauses(feed, '4.9.6'), [])
})

test('a pause into a later release replaces the earlier pause of the same major', async () => {
  const pausedInto520 = addNotification(feed, pauseNotification('5.2.0', ['5.0.0', '5.1.0', '5.2.0']))
  const octokit = fakeOctokit(pausedInto520)
  await stopUpgrades(
    {version: '5.2.1', resume: false, dryRun: false},
    {octokit, readVersions: async () => published, log: () => {}},
  )

  const [pullRequest] = octokit.pullRequests
  assert.equal(
    pullRequest.changes[0].files['static-24h/cli/notifications.json'],
    addNotification(feed, pauseNotification('5.2.1', published)),
  )
  assert.match(pullRequest.body, /It replaces `pause-auto-upgrade-into-5\.2\.0`/)
})

test('opens a pull request that lifts the pause', async () => {
  const paused = addNotification(feed, pauseNotification('5.2.1', published))
  const octokit = fakeOctokit(paused)
  await stopUpgrades(
    {version: '5.2.1', resume: true, dryRun: false},
    {
      octokit,
      readVersions: async () => assert.fail('resuming needs no npm versions'),
      log: () => {},
    },
  )

  const [pullRequest] = octokit.pullRequests
  assert.equal(pullRequest.head, 'cli-resume-upgrades-into-5.2.1')
  assert.equal(pullRequest.title, 'Resume automatic Shopify CLI upgrades paused for 5.2.1')
  assert.equal(pullRequest.changes[0].files['static-24h/cli/notifications.json'], feed)
})

test('a dry run prints the new feed and opens nothing', async () => {
  const octokit = fakeOctokit(feed)
  const logs = []
  await stopUpgrades(
    {version: '5.2.1', resume: false, dryRun: true},
    {octokit, readVersions: async () => published, log: (message) => logs.push(message)},
  )

  assert.deepEqual(octokit.pullRequests, [])
  assert.deepEqual(logs, [addNotification(feed, pauseNotification('5.2.1', published))])
})

test('does nothing when the feed already pauses the version, and refuses to resume one it does not', async () => {
  const paused = addNotification(feed, pauseNotification('5.2.1', published))
  const octokit = fakeOctokit(paused)
  const logs = []
  await stopUpgrades(
    {version: '5.2.1', resume: false, dryRun: false},
    {octokit, readVersions: async () => published, log: (message) => logs.push(message)},
  )
  assert.deepEqual(octokit.pullRequests, [])
  assert.deepEqual(logs, ['The feed already pauses automatic upgrades into 5.2.1.'])

  await assert.rejects(
    stopUpgrades({version: '5.2.0', resume: true, dryRun: false}, {octokit, log: () => {}}),
    /The feed doesn't pause automatic upgrades into 5\.2\.0/,
  )
})

test('takes one version and the --resume and --dry-run flags', () => {
  assert.deepEqual(parseOptions(['5.2.1']), {version: '5.2.1', resume: false, dryRun: false})
  assert.deepEqual(parseOptions(['5.2.1', '--resume', '--dry-run']), {version: '5.2.1', resume: true, dryRun: true})
  assert.throws(() => parseOptions([]), /Usage: pnpm stop-upgrades/)
  assert.throws(() => parseOptions(['5.2.1', '5.2.2']), /Usage: pnpm stop-upgrades/)
  assert.throws(() => parseOptions(['5.2.1', '--force']), /Usage: pnpm stop-upgrades/)
})
