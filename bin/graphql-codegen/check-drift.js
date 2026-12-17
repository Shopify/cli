#! /usr/bin/env node
// The last step of "Check graphql-codegen has been run", once `pnpm graphql-codegen` has regenerated the GraphQL
// types in place. It fails only when the change under test could have made the generated files differ from what
// codegen writes now.
//
// The schemas come from the servers, so a schema change made elsewhere can make the generated files differ for a
// change that doesn't touch GraphQL at all. Such a change passes, with a warning that lists the files. A change
// that edits the operations or generated files of an API whose files differ, or anything codegen reads for every
// API, still fails, and so does a run that can't tell which files the change touched.
//
//   node bin/graphql-codegen/check-drift.js --changed-files <file> [--path-prefix <prefix>] [--shared <path>...]
//   node bin/graphql-codegen/check-drift.js --report-only
//
// --changed-files names a file listing the change's files: a JSON array of paths, or of objects with `filename`
// and, for a rename, `previous_filename`, or one path per line. --path-prefix is removed from the paths that start
// with it, for a list relative to an enclosing repository. Each --shared adds a file, or a directory ending in `/`,
// to the inputs of every API's generated files. --report-only lists the files that differ and never fails.
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {parseArgs} from 'node:util'

// What codegen reads for every API, besides the schemas: its configuration and plugins, the packages that provide
// them, and the Nx targets that post-process and format the files it writes. Those run bin/oxlint-fix.js, which
// fixes the files with oxlint.json and the rules it loads from packages/eslint-plugin-cli, then Prettier, which skips
// the files .prettierignore names. Prettier also reads .editorconfig, whose indentation settings the Prettier
// configuration in package.json doesn't override.
const SHARED_INPUTS = [
  '.editorconfig',
  '.npmrc',
  '.prettierignore',
  'bin/get-graphql-schemas.js',
  'bin/graphql-codegen/',
  'bin/oxlint-fix.js',
  'graphql.config.ts',
  'nx.json',
  'oxlint.json',
  'package.json',
  'packages/eslint-plugin-cli/',
  'patches/',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
]

const REGENERATE_MESSAGE =
  'Run pnpm graphql-codegen when queries are changed, committing any fixes and generated files.'
const OUT_OF_DATE_TITLE = 'Generated GraphQL files are out of date'

/**
 * The files under `directory`, relative to it, that differ from the last commit or that git doesn't track and
 * doesn't ignore.
 *
 * @param {string} directory
 * @param {NodeJS.ProcessEnv} [environment] - The environment git runs in.
 * @returns {string[]}
 */
export function uncommittedFiles(directory, environment = process.env) {
  const git = (args) =>
    execFileSync('git', args, {cwd: directory, encoding: 'utf8', env: environment}).split('\0').filter(Boolean)
  const modified = git(['diff', '--name-only', '-z', '--relative', 'HEAD', '--', '.'])
  const untracked = git(['ls-files', '--others', '--exclude-standard', '-z', '--', '.'])
  return [...new Set([...modified, ...untracked])].sort()
}

/**
 * The paths of a list of changed files in either of the formats `--changed-files` takes.
 *
 * @param {string} text
 * @param {string} [pathPrefix] - Removed from the paths that start with it.
 * @returns {string[]}
 */
export function parseChangedFiles(text, pathPrefix = '') {
  const trimmed = text.trim()
  const paths = trimmed.startsWith('[')
    ? JSON.parse(trimmed).flatMap((entry) =>
        typeof entry === 'string' ? [entry] : [entry.filename, entry.previous_filename],
      )
    : trimmed.split('\n').map((line) => line.trim())
  return paths
    .filter(Boolean)
    .map((path) => (pathPrefix && path.startsWith(pathPrefix) ? path.slice(pathPrefix.length) : path))
}

/**
 * The directory of the API that a generated file belongs to, such as `packages/app/src/cli/api/graphql/app-logs/`,
 * which holds the API's operations as well as its generated files. Undefined for a file outside a `generated`
 * directory.
 *
 * @param {string} path
 * @returns {string | undefined}
 */
export function apiDirectory(path) {
  const index = path.indexOf('/generated/')
  return index === -1 ? undefined : path.slice(0, index + 1)
}

/**
 * Whether a change to `path` can change the generated files of every API.
 *
 * @param {string} path
 * @param {string[]} [extraSharedInputs] - More files, or directories ending in `/`, that count.
 * @returns {boolean}
 */
export function isSharedInput(path, extraSharedInputs = []) {
  if (/^packages\/[^/]+\/project\.json$/.test(path)) return true
  // The packages hold only operations, so a GraphQL file anywhere else is a schema that codegen reads.
  if (path.endsWith('.graphql') && !path.startsWith('packages/')) return true
  return [...SHARED_INPUTS, ...extraSharedInputs].some((input) =>
    input.endsWith('/') ? path.startsWith(input) : path === input,
  )
}

/**
 * Splits the files that differ from a fresh codegen run into those the change could have caused, each with the
 * reason, and the rest. When the change edits something codegen reads for every API, every file counts and
 * `sharedInputs` lists what it edits.
 *
 * @param {{differingFiles: string[], changedFiles: string[], extraSharedInputs?: string[]}} options
 * @returns {{
 *   causedByChange: string[],
 *   notCausedByChange: string[],
 *   sharedInputs: string[],
 *   reasons: Record<string, string>,
 * }}
 */
export function attributeDrift({differingFiles, changedFiles, extraSharedInputs = []}) {
  const sharedInputs = changedFiles.filter((path) => isSharedInput(path, extraSharedInputs))
  const reasons = {}
  for (const path of differingFiles) {
    const directory = apiDirectory(path)
    if (sharedInputs.length > 0) {
      reasons[path] = 'the change edits a shared codegen input'
    } else if (directory === undefined) {
      reasons[path] = 'not in a generated directory'
    } else if (changedFiles.some((changed) => changed.startsWith(directory))) {
      reasons[path] = `the change edits files in ${directory}`
    }
  }
  return {
    causedByChange: differingFiles.filter((path) => path in reasons),
    notCausedByChange: differingFiles.filter((path) => !(path in reasons)),
    sharedInputs,
    reasons,
  }
}

/**
 * @param {string[]} paths
 * @returns {string}
 */
function indented(paths) {
  return paths.map((path) => `  ${path}`).join('\n')
}

/**
 * Prints a warning and the files it's about, and on GitHub Actions also an annotation with the warning.
 *
 * @param {string} message - One line.
 * @param {string[]} paths
 * @param {NodeJS.ProcessEnv} environment
 */
function warn(message, paths, environment) {
  if (environment.GITHUB_ACTIONS === 'true') {
    console.log(`::warning title=${OUT_OF_DATE_TITLE}::${message.replaceAll('%', '%25')}`)
  }
  console.log(`${OUT_OF_DATE_TITLE}. ${message}\n${indented(paths)}`)
}

/**
 * @param {{argv?: string[], directory?: string, environment?: NodeJS.ProcessEnv}} [options]
 * @returns {number} The exit code.
 */
export function main({argv = process.argv.slice(2), directory = process.cwd(), environment = process.env} = {}) {
  const {values} = parseArgs({
    args: argv,
    options: {
      'changed-files': {type: 'string'},
      'path-prefix': {type: 'string', default: ''},
      shared: {type: 'string', multiple: true, default: []},
      'report-only': {type: 'boolean', default: false},
    },
    strict: true,
  })

  const differingFiles = uncommittedFiles(directory, environment)
  if (differingFiles.length === 0) {
    console.log('The generated GraphQL files are up to date.')
    return 0
  }

  if (values['report-only']) {
    warn(
      'These files differ from a fresh pnpm graphql-codegen run. This run only reports it.',
      differingFiles,
      environment,
    )
    return 0
  }

  let changedFiles = []
  if (values['changed-files'] === undefined) {
    console.log('No --changed-files list was given.')
  } else {
    try {
      changedFiles = parseChangedFiles(readFileSync(values['changed-files'], 'utf8'), values['path-prefix'])
    } catch (error) {
      console.log(`Couldn't read the change's files from ${values['changed-files']}: ${error.message}`)
    }
  }
  if (changedFiles.length === 0) {
    console.log(`${REGENERATE_MESSAGE}\nWith no list of the change's files, these differences count:`)
    console.log(indented(differingFiles))
    return 1
  }

  const {causedByChange, notCausedByChange, sharedInputs, reasons} = attributeDrift({
    differingFiles,
    changedFiles,
    extraSharedInputs: values.shared,
  })
  if (notCausedByChange.length > 0) {
    warn(
      "These files differ from a fresh pnpm graphql-codegen run, but the change doesn't touch their operations, " +
        'their generated files or the codegen setup, so a schema change made elsewhere caused it. ' +
        'They get regenerated separately, and the check passes for them.',
      notCausedByChange,
      environment,
    )
  }
  if (causedByChange.length > 0) {
    console.log(REGENERATE_MESSAGE)
    if (sharedInputs.length > 0) {
      console.log(
        `The change edits ${sharedInputs.join(', ')}, which codegen reads for every API, so these differences count:`,
      )
      console.log(indented(causedByChange))
    } else {
      console.log('These differences count:')
      console.log(causedByChange.map((path) => `  ${path}: ${reasons[path]}`).join('\n'))
    }
    return 1
  }
  return 0
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main())
}
