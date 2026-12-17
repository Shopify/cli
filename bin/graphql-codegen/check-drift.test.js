import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'
import {test} from 'node:test'

import {attributeDrift, main, parseChangedFiles} from './check-drift.js'

const appLogsTypes = 'packages/app/src/cli/api/graphql/app-logs/generated/types.d.ts'
const appLogsQuery = 'packages/app/src/cli/api/graphql/app-logs/queries/historical-logs.graphql'
const organizationsTypes = 'packages/app/src/cli/api/graphql/business-platform-organizations/generated/types.d.ts'
const unrelatedFile = 'packages/theme/src/cli/services/pull.ts'
// The environment main runs git in, without a filesystem monitor, which can stall on a new repository.
const environment = {
  ...process.env,
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'core.fsmonitor',
  GIT_CONFIG_VALUE_0: 'false',
}

test('passes a difference in an API that the change leaves alone', () => {
  const result = attributeDrift({differingFiles: [organizationsTypes], changedFiles: [unrelatedFile]})

  assert.deepEqual(result.causedByChange, [])
  assert.deepEqual(result.notCausedByChange, [organizationsTypes])
})

test("fails a difference in an API whose operations the change edits, and passes the other APIs' differences", () => {
  const result = attributeDrift({
    differingFiles: [appLogsTypes, organizationsTypes],
    changedFiles: [appLogsQuery, unrelatedFile],
  })

  assert.deepEqual(result.causedByChange, [appLogsTypes])
  assert.deepEqual(result.notCausedByChange, [organizationsTypes])
})

test('fails a difference in an API whose generated files the change edits', () => {
  const result = attributeDrift({differingFiles: [appLogsTypes], changedFiles: [appLogsTypes]})

  assert.deepEqual(result.causedByChange, [appLogsTypes])
})

test('fails every difference when the change edits something codegen reads for every API', () => {
  for (const sharedInput of [
    'graphql.config.ts',
    'bin/graphql-codegen/operation-types-plugin.js',
    'bin/get-graphql-schemas.js',
    'package.json',
    'pnpm-lock.yaml',
    'patches/graphql.patch',
    'packages/app/project.json',
    'oxlint.json',
    'bin/oxlint-fix.js',
    '.prettierignore',
    '.editorconfig',
    'schemas/app_logs_schema.graphql',
  ]) {
    const result = attributeDrift({differingFiles: [appLogsTypes, organizationsTypes], changedFiles: [sharedInput]})

    assert.deepEqual(result.causedByChange, [appLogsTypes, organizationsTypes], sharedInput)
    assert.deepEqual(result.sharedInputs, [sharedInput])
  }
})

test('counts the files and directories given as extra shared inputs', () => {
  const result = attributeDrift({
    differingFiles: [organizationsTypes],
    changedFiles: ['ci/sed-shim/sed'],
    extraSharedInputs: ['ci/sed-shim/'],
  })

  assert.deepEqual(result.causedByChange, [organizationsTypes])
})

test('fails a difference outside the generated directories', () => {
  const result = attributeDrift({differingFiles: ['packages/app/src/cli/index.ts'], changedFiles: [unrelatedFile]})

  assert.deepEqual(result.causedByChange, ['packages/app/src/cli/index.ts'])
  assert.equal(result.reasons['packages/app/src/cli/index.ts'], 'not in a generated directory')
})

test('reads a JSON list of files with the old path of a rename, and removes the prefix', () => {
  const text = JSON.stringify([
    {filename: 'zone/packages/a.ts'},
    {filename: 'zone/b.ts', previous_filename: 'zone/c.ts'},
    {filename: 'other/d.graphql'},
  ])

  assert.deepEqual(parseChangedFiles(text, 'zone/'), ['packages/a.ts', 'b.ts', 'c.ts', 'other/d.graphql'])
})

test('reads a JSON list of paths and a list with one path per line', () => {
  assert.deepEqual(parseChangedFiles('["a.ts", "b.ts"]'), ['a.ts', 'b.ts'])
  assert.deepEqual(parseChangedFiles('a.ts\n\n b.ts \n'), ['a.ts', 'b.ts'])
})

// A temporary repository with one committed generated file, and a place outside it for lists of changed files.
async function setUp(t) {
  const root = await mkdtemp(join(tmpdir(), 'check-drift-'))
  t.after(() => rm(root, {recursive: true, force: true}))
  const directory = join(root, 'repository')
  await mkdir(join(directory, dirname(appLogsTypes)), {recursive: true})
  await writeFile(join(directory, appLogsTypes), 'export type Scalars = {}\n')
  const git = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args],
      {cwd: directory, env: environment},
    )
  git('init', '--quiet')
  git('add', '--all')
  git('commit', '--quiet', '--message', 'generated files')

  const changedFiles = async (name, paths) => {
    const path = join(root, `${name}.json`)
    await writeFile(path, JSON.stringify(paths.map((filename) => ({filename}))))
    return path
  }
  return {directory, changedFiles, missingList: join(root, 'missing.json')}
}

test('main passes when the generated files are up to date', async (t) => {
  const {directory} = await setUp(t)

  assert.equal(main({argv: [], directory, environment}), 0)
})

test('main passes a difference that the change did not cause and fails one that it did', async (t) => {
  const {directory, changedFiles} = await setUp(t)
  await writeFile(join(directory, appLogsTypes), 'export type Scalars = {DateTime: string}\n')
  const unrelated = await changedFiles('unrelated', [unrelatedFile])
  const related = await changedFiles('related', [appLogsQuery])

  assert.equal(main({argv: ['--changed-files', unrelated], directory, environment}), 0)
  assert.equal(main({argv: ['--changed-files', related], directory, environment}), 1)
})

test("main fails a difference when it has no list of the change's files", async (t) => {
  const {directory, changedFiles, missingList} = await setUp(t)
  await writeFile(join(directory, appLogsTypes), 'export type Scalars = {DateTime: string}\n')
  const empty = await changedFiles('empty', [])

  assert.equal(main({argv: [], directory, environment}), 1)
  assert.equal(main({argv: ['--changed-files', missingList], directory, environment}), 1)
  assert.equal(main({argv: ['--changed-files', empty], directory, environment}), 1)
})

test('main only reports differences with --report-only', async (t) => {
  const {directory} = await setUp(t)
  await writeFile(join(directory, 'untracked.ts'), 'export {}\n')

  assert.equal(main({argv: ['--report-only'], directory, environment}), 0)
})
