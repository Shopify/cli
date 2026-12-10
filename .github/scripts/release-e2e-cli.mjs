// Chooses the CLI a Release E2E run tests: the @shopify/cli tarball a release would publish, or the
// CLI from source when the E2E harness of the commit under test can't test an installed CLI. Only
// stable lines and release tags older than FIRST_TARBALL_LINE may fall back to the source CLI.
// `main`, newer lines and any other ref must test the tarball, so a harness that loses that ability
// fails the run instead of quietly testing the source.
//
// Usage, with the commit under test checked out in <checkout>:
//   node .github/scripts/release-e2e-cli.mjs <tested ref> <checkout>
//
// <tested ref> is the stable line a pull request goes into, or the branch or tag a dispatch names.
// The script prints `cli=tarball` or `cli=source`, for $GITHUB_OUTPUT.
import {existsSync, readFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

// The first stable line cut after the E2E harness on `main` could test an installed CLI.
export const FIRST_TARBALL_LINE = {major: 5, minor: 3}

// Stable lines, such as stable/5.2, and release tags, such as 5.2.3 or v2.34.0.
const VERSIONED_REFS = [/^stable\/(\d+)\.(\d+)$/, /^v?(\d+)\.(\d+)\.\d+/]

/** Whether the harness in `checkout` reads E2E_CLI_BIN, and the action that builds the tarball exists. */
export function harnessTestsInstalledCli(checkout) {
  const envFile = join(checkout, 'packages', 'e2e', 'setup', 'env.ts')
  const tarballAction = join(checkout, '.github', 'actions', 'build-cli-tarball', 'action.yml')
  return existsSync(envFile) && readFileSync(envFile, 'utf8').includes('E2E_CLI_BIN') && existsSync(tarballAction)
}

/** Whether `ref` must test the tarball: anything but a stable line or release tag older than FIRST_TARBALL_LINE. */
export function mustTestTarball(ref) {
  const match = VERSIONED_REFS.map((pattern) => pattern.exec(ref)).find(Boolean)
  if (!match) return true
  const [major, minor] = [Number(match[1]), Number(match[2])]
  return major > FIRST_TARBALL_LINE.major || (major === FIRST_TARBALL_LINE.major && minor >= FIRST_TARBALL_LINE.minor)
}

export function chooseCli({ref, checkout}) {
  if (harnessTestsInstalledCli(checkout)) return 'tarball'
  if (!mustTestTarball(ref)) return 'source'
  throw new Error(
    `${ref} must test the release tarball, but the E2E harness of the commit under test can't test an installed CLI: packages/e2e/setup/env.ts doesn't read E2E_CLI_BIN, or .github/actions/build-cli-tarball is missing.`,
  )
}

function main([ref, checkout]) {
  if (!ref || !checkout) {
    console.error('Usage: release-e2e-cli.mjs <tested ref> <checkout>')
    process.exitCode = 2
    return
  }
  const cli = chooseCli({ref, checkout})
  if (cli === 'source') {
    console.error(
      `::warning::The E2E harness of the commit under test can't test an installed CLI, so ${ref} tests the CLI from source.`,
    )
  }
  console.log(`cli=${cli}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(`::error::${error.message}`)
    process.exitCode = 1
  }
}
