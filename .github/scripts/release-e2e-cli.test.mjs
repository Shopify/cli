// Tests for release-e2e-cli.mjs. Run from the CLI's root with:
// node --test .github/scripts/release-e2e-cli.test.mjs
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {afterEach, test} from 'node:test'
import {chooseCli, harnessTestsInstalledCli, mustTestTarball} from './release-e2e-cli.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), 'release-e2e-cli.mjs')
const scratchDirs = []
afterEach(() => {
  for (const dir of scratchDirs.splice(0)) rmSync(dir, {recursive: true, force: true})
})

// A checkout of the commit under test, with only the files the choice reads.
function checkout({harness = true, readsCliBin = true, tarballAction = true} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'release-e2e-cli-'))
  scratchDirs.push(dir)
  if (harness) {
    mkdirSync(join(dir, 'packages', 'e2e', 'setup'), {recursive: true})
    const envSource = readsCliBin ? 'const bin = env.E2E_CLI_BIN?.trim()\n' : 'export const directories = {}\n'
    writeFileSync(join(dir, 'packages', 'e2e', 'setup', 'env.ts'), envSource)
  }
  if (tarballAction) {
    mkdirSync(join(dir, '.github', 'actions', 'build-cli-tarball'), {recursive: true})
    writeFileSync(join(dir, '.github', 'actions', 'build-cli-tarball', 'action.yml'), 'name: Build the tarball\n')
  }
  return dir
}

function runScript(...args) {
  const {status, stdout, stderr} = spawnSync(process.execPath, [script, ...args], {encoding: 'utf8'})
  return {status, stdout, stderr}
}

test('tests the tarball whenever the harness can test an installed CLI', () => {
  const dir = checkout()

  for (const ref of ['main', 'stable/5.3', 'stable/5.2', '5.2.3']) {
    assert.equal(chooseCli({ref, checkout: dir}), 'tarball', ref)
  }
})

test('falls back to the source CLI on stable lines and release tags older than 5.3', () => {
  const dir = checkout({readsCliBin: false})

  for (const ref of ['stable/5.2', 'stable/4.9', '5.2.3', '5.0.0', 'v2.34.0', '3.7.2-SNAPSHOT']) {
    assert.equal(chooseCli({ref, checkout: dir}), 'source', ref)
  }
})

test('refuses to test main, release candidates, newer lines and other refs from source', () => {
  const dir = checkout({readsCliBin: false})

  const refs = ['main', 'release-candidate/5.3.0', 'release-candidate/4.10.0', 'stable/5.3', 'stable/5.10', 'stable/6.0']
  for (const ref of [...refs, '5.3.0', 'release-e2e-tarball']) {
    assert.throws(
      () => chooseCli({ref, checkout: dir}),
      (error) => error.message.startsWith(`${ref} must test the release tarball`),
      ref,
    )
  }
})

test('compares versions as numbers', () => {
  assert.equal(mustTestTarball('stable/5.10'), true)
  assert.equal(mustTestTarball('stable/10.0'), true)
  assert.equal(mustTestTarball('5.12.0'), true)
  assert.equal(mustTestTarball('stable/5.2'), false)
})

test('needs the harness to read E2E_CLI_BIN and the tarball action to exist', () => {
  assert.equal(harnessTestsInstalledCli(checkout()), true)
  assert.equal(harnessTestsInstalledCli(checkout({readsCliBin: false})), false)
  assert.equal(harnessTestsInstalledCli(checkout({tarballAction: false})), false)
  assert.equal(harnessTestsInstalledCli(checkout({harness: false})), false)
})

test('the command prints only the choice on standard output, and warns when it falls back', () => {
  const tarball = runScript('main', checkout())
  assert.equal(tarball.status, 0)
  assert.equal(tarball.stdout, 'cli=tarball\n')
  assert.equal(tarball.stderr, '')

  const source = runScript('stable/5.2', checkout({readsCliBin: false}))
  assert.equal(source.status, 0)
  assert.equal(source.stdout, 'cli=source\n')
  assert.match(source.stderr, /^::warning::.*stable\/5\.2 tests the CLI from source/)
})

test('the command fails with an error and no choice when main would test the source CLI', () => {
  const {status, stdout, stderr} = runScript('main', checkout({readsCliBin: false}))

  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.match(stderr, /^::error::main must test the release tarball/)
})
