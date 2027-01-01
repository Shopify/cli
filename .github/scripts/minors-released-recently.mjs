// Prints the minor and major releases of @shopify/cli, X.Y.0, that npm first published in the last 24
// hours. The scheduled nightly runs once a day, so a 24-hour window sees every such release since the
// previous run, whatever time of day it was published.
//
// Usage, with npm's publish times on standard input:
//   npm view @shopify/cli time --json | node .github/scripts/minors-released-recently.mjs
//
// The times come on standard input: there are thousands of versions, too many for one argument. The
// script prints the versions separated by spaces, or an empty line when there are none.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export const DAY_MS = 24 * 60 * 60 * 1000

/**
 * The X.Y.0 versions in npm's `time` record, `times`, first published less than `windowMs` before `now`,
 * in milliseconds since the epoch. A time slightly after `now`, from clock skew, counts as recent. A
 * version whose value isn't a parseable time string is ignored.
 */
export function releasedWithin(times, now, windowMs = DAY_MS) {
  return Object.entries(times)
    .filter(([version, time]) => /^\d+\.\d+\.0$/.test(version) && typeof time === 'string')
    .filter(([, time]) => now - Date.parse(time) < windowMs)
    .map(([version]) => version)
}

function main() {
  const times = JSON.parse(readFileSync(0, 'utf8'))
  console.log(releasedWithin(times, Date.now()).join(' '))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    console.error(`::error::Couldn't read npm's publish times: ${error.message}`)
    process.exitCode = 1
  }
}
