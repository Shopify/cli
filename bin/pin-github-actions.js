#! /usr/bin/env node

import fs from 'node:fs'
import {createRequire} from 'node:module'
import path from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'

import {execa} from 'execa'
import glob from 'fast-glob'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const require = createRequire(import.meta.url)

const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..')
const DEFAULT_PIN_GITHUB_ACTION_BIN = path.join(path.dirname(require.resolve('pin-github-action')), 'bin.js')
const WORKFLOW_BASE_DIRS = [
  ['.github', 'actions'],
  ['.github', 'workflows'],
]
const WORKFLOW_FILE_GLOB = '**/*.yml'

function isPathInsideDirectory(rootDir, candidatePath) {
  const relativePath = path.relative(rootDir, candidatePath)
  const firstSegment = relativePath.split(path.sep, 1)[0]
  return relativePath !== '' && firstSegment !== '..' && !path.isAbsolute(relativePath)
}

function resolveWorkflowBaseDir(realRepoRoot, segments) {
  let currentPath = realRepoRoot
  for (const segment of segments) {
    currentPath = path.join(currentPath, segment)
    let stat
    try {
      stat = fs.lstatSync(currentPath)
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        return null
      }
      throw error
    }
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing to traverse symlinked workflow directory: ${currentPath}`)
    }
    if (!stat.isDirectory()) {
      return null
    }
  }

  const realBaseDir = fs.realpathSync(currentPath)
  if (!isPathInsideDirectory(realRepoRoot, realBaseDir)) {
    throw new Error(`Workflow directory resolves outside the checkout: ${currentPath}`)
  }
  return realBaseDir
}

function resolveWorkflowFileWithinRoot(workflowPath, resolvedRepoRoot, realRepoRoot) {
  const resolvedWorkflowPath = path.resolve(resolvedRepoRoot, workflowPath)
  let relativePath
  if (isPathInsideDirectory(resolvedRepoRoot, resolvedWorkflowPath)) {
    relativePath = path.relative(resolvedRepoRoot, resolvedWorkflowPath)
  } else if (isPathInsideDirectory(realRepoRoot, resolvedWorkflowPath)) {
    relativePath = path.relative(realRepoRoot, resolvedWorkflowPath)
  } else {
    throw new Error(`Workflow path is outside the checkout: ${workflowPath}`)
  }

  const segments = relativePath.split(path.sep).filter(Boolean)
  let currentPath = realRepoRoot
  for (let index = 0; index < segments.length; index++) {
    currentPath = path.join(currentPath, segments[index])
    const stat = fs.lstatSync(currentPath)
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing to follow symlink in workflow path: ${currentPath}`)
    }
    const isLastSegment = index === segments.length - 1
    if (isLastSegment ? !stat.isFile() : !stat.isDirectory()) {
      throw new Error(`Invalid workflow path: ${workflowPath}`)
    }
  }

  const realWorkflowPath = fs.realpathSync(currentPath)
  if (!isPathInsideDirectory(realRepoRoot, realWorkflowPath)) {
    throw new Error(`Workflow path resolves outside the checkout: ${workflowPath}`)
  }
  return realWorkflowPath
}

function discoverWorkflowFiles(realRepoRoot) {
  const discoveredFiles = []
  for (const segments of WORKFLOW_BASE_DIRS) {
    const baseDir = resolveWorkflowBaseDir(realRepoRoot, segments)
    if (!baseDir) continue
    const matches = glob.sync(WORKFLOW_FILE_GLOB, {
      cwd: baseDir,
      absolute: true,
      onlyFiles: true,
      followSymbolicLinks: false,
    })
    for (const filePath of matches) {
      discoveredFiles.push(resolveWorkflowFileWithinRoot(filePath, realRepoRoot, realRepoRoot))
    }
  }
  return discoveredFiles.sort()
}

export async function pinWorkflowFile(
  workflowPath,
  githubAccessToken,
  {cwd = DEFAULT_REPO_ROOT, pinGithubActionBin = DEFAULT_PIN_GITHUB_ACTION_BIN, runCommand = execa} = {},
) {
  if (typeof workflowPath !== 'string' || !workflowPath || workflowPath.includes('\0') || workflowPath.startsWith('-')) {
    throw new Error(`Invalid workflow path: ${workflowPath}`)
  }
  if (typeof githubAccessToken !== 'string' || !githubAccessToken || githubAccessToken.includes('\0')) {
    throw new Error('A GitHub access token is required')
  }

  const resolvedRepoRoot = path.resolve(cwd)
  const realRepoRoot = fs.realpathSync(resolvedRepoRoot)
  const safeWorkflowPath = resolveWorkflowFileWithinRoot(workflowPath, resolvedRepoRoot, realRepoRoot)

  await runCommand(
    process.execPath,
    [pinGithubActionBin, '--allow=actions/*', '--allow-empty', '--', safeWorkflowPath],
    {
      cwd: realRepoRoot,
      env: {GH_ADMIN_TOKEN: githubAccessToken},
    },
  )
}

export async function pinGithubActions(
  githubAccessToken,
  {
    repoRoot = DEFAULT_REPO_ROOT,
    pinGithubActionBin = DEFAULT_PIN_GITHUB_ACTION_BIN,
    runCommand = execa,
    stdout = process.stdout,
  } = {},
) {
  const resolvedRepoRoot = path.resolve(repoRoot)
  const realRepoRoot = fs.realpathSync(resolvedRepoRoot)
  const githubYmls = discoverWorkflowFiles(realRepoRoot)

  for (const githubYml of githubYmls) {
    await pinWorkflowFile(githubYml, githubAccessToken, {cwd: realRepoRoot, pinGithubActionBin, runCommand})
    stdout.write('.')
  }

  stdout.write(' Done!\n')
  return githubYmls
}

function isMainModule() {
  if (!process.argv[1]) return false
  try {
    return pathToFileURL(fs.realpathSync(process.argv[1])).href === pathToFileURL(fs.realpathSync(__filename)).href
  } catch {
    return false
  }
}

if (isMainModule()) {
  const args = process.argv
  if (args.length !== 3 || !args[2]) {
    console.log(
      [
        `Usage: bin/${path.basename(__filename)} <GITHUB_ACCESS_TOKEN>\n`,
        'This script needs a Github access token to avoid hitting rate limits.',
        'You can grab your existing one by running `dev github print-auth --password`.',
      ].join('\n'),
    )
    process.exit(1)
  }

  await pinGithubActions(args[2])
}
