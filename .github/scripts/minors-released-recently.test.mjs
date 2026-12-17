// Tests for minors-released-recently.mjs. Run from the CLI's root with:
// node --test .github/scripts/minors-released-recently.test.mjs
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {test} from 'node:test'
import {DAY_MS, releasedWithin} from './minors-released-recently.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), 'minors-released-recently.mjs')
const HOUR_MS = 60 * 60 * 1000

function runScript(input) {
  const {status, stdout, stderr} = spawnSync(process.execPath, [script], {encoding: 'utf8', input})
  return {status, stdout, stderr}
}

test('sees a minor published in the afternoon from the next morning', () => {
  const times = {'5.2.0': '2026-12-02T14:00:00.000Z'}

  assert.deepEqual(releasedWithin(times, Date.parse('2026-12-03T06:00:00.000Z')), ['5.2.0'])
})

test('ignores a minor published 24 hours or more before', () => {
  const now = Date.parse('2026-12-03T06:00:00.000Z')

  assert.deepEqual(releasedWithin({'5.2.0': '2026-12-02T06:00:00.000Z'}, now), [])
  assert.deepEqual(releasedWithin({'5.2.0': '2026-11-30T20:31:12.715Z'}, now), [])
  assert.deepEqual(releasedWithin({'5.2.0': '2026-12-02T06:00:00.001Z'}, now), ['5.2.0'])
})

test('sees majors and ignores patches, prereleases and nightlies', () => {
  const published = '2026-12-03T05:00:00.000Z'
  const times = {
    '6.0.0': published,
    '5.3.0': published,
    '5.2.7': published,
    '6.1.0-pre.0': published,
    '0.0.0-nightly-20261203050000': published,
  }

  assert.deepEqual(releasedWithin(times, Date.parse('2026-12-03T06:00:00.000Z')), ['6.0.0', '5.3.0'])
})

test('counts a time slightly after now as recent', () => {
  const times = {'5.3.0': '2026-12-03T06:01:00.000Z'}

  assert.deepEqual(releasedWithin(times, Date.parse('2026-12-03T06:00:00.000Z')), ['5.3.0'])
})

test('ignores values that are not a time string', () => {
  const times = {
    created: '2026-12-03T05:00:00.000Z',
    modified: '2026-12-03T05:00:00.000Z',
    unpublished: {time: '2026-12-03T05:00:00.000Z', versions: ['5.3.0']},
    '5.3.0': {time: '2026-12-03T05:00:00.000Z'},
    '5.4.0': null,
    '5.5.0': 'not a time',
  }

  assert.deepEqual(releasedWithin(times, Date.parse('2026-12-03T06:00:00.000Z')), [])
})

test('takes the window as an argument', () => {
  const times = {'5.3.0': '2026-12-01T06:00:00.000Z'}
  const now = Date.parse('2026-12-03T06:00:00.000Z')

  assert.deepEqual(releasedWithin(times, now), [])
  assert.deepEqual(releasedWithin(times, now, 3 * DAY_MS), ['5.3.0'])
})

test('the command reads the times on standard input and prints the recent minors', () => {
  const now = Date.now()
  const times = {
    created: new Date(now - 1000 * DAY_MS).toISOString(),
    modified: new Date(now - HOUR_MS).toISOString(),
    '5.2.0': new Date(now - 2 * DAY_MS).toISOString(),
    '5.3.0': new Date(now - HOUR_MS).toISOString(),
    '5.3.1': new Date(now - HOUR_MS).toISOString(),
    '6.0.0': new Date(now - 2 * HOUR_MS).toISOString(),
  }

  const {status, stdout, stderr} = runScript(JSON.stringify(times))

  assert.equal(status, 0)
  assert.equal(stdout, '5.3.0 6.0.0\n')
  assert.equal(stderr, '')
})

test('the command prints an empty line when no minor is recent', () => {
  const {status, stdout} = runScript(JSON.stringify({'5.2.0': new Date(Date.now() - 2 * DAY_MS).toISOString()}))

  assert.equal(status, 0)
  assert.equal(stdout, '\n')
})

test('the command fails with an error and no versions when the times are not JSON', () => {
  const {status, stdout, stderr} = runScript('npm error code E500')

  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.match(stderr, /^::error::Couldn't read npm's publish times/)
})
