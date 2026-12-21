import {inTemporaryDirectory, mkdir, pathToFileURL, readFile, symlink, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath, moduleDirectory, normalizePath} from '@shopify/cli-kit/node/path'
import {captureOutputWithExitCode} from '@shopify/cli-kit/node/system'
import {describe, expect, test, vi} from 'vitest'

interface PinGithubActionsModule {
  pinWorkflowFile: (
    path: string,
    token: string,
    opts?: {
      cwd?: string
      pinGithubActionBin?: string
      runCommand?: (file: string, args: string[], options: Record<string, unknown>) => Promise<unknown>
    },
  ) => Promise<void>
  pinGithubActions: (
    token: string,
    opts?: {
      repoRoot?: string
      pinGithubActionBin?: string
      runCommand?: (file: string, args: string[], options: Record<string, unknown>) => Promise<unknown>
      stdout?: {write: (chunk: string) => boolean}
    },
  ) => Promise<string[]>
}

const repoRoot = joinPath(moduleDirectory(import.meta.url), '../../../..')
const scriptPath = joinPath(repoRoot, 'bin/pin-github-actions.js')
const allowedWorkflowYaml =
  'name: Test\non: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n'

async function loadModule(): Promise<PinGithubActionsModule> {
  return (await import(pathToFileURL(scriptPath).href)) as PinGithubActionsModule
}

async function writeWorkflow(root: string, relativePath: string): Promise<string> {
  const fullPath = joinPath(root, relativePath)
  await mkdir(dirname(fullPath))
  await writeFile(fullPath, allowedWorkflowYaml)
  return fullPath
}

async function runPin(token: string, options: {repoRoot: string; pinGithubActionBin?: string}) {
  const {pinGithubActions} = await loadModule()
  const chunks: string[] = []
  const processed = await pinGithubActions(token, {
    ...options,
    stdout: {write: (chunk: string) => Boolean(chunks.push(chunk))},
  })
  return {processed: processed.map((filePath) => normalizePath(filePath)), output: chunks.join('')}
}

describe('bin/pin-github-actions.js', () => {
  test('pins workflow and action files whose paths contain spaces', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const actionFile = await writeWorkflow(tmpDir, '.github/actions/build tools/action.yml')
      const workflowFile = await writeWorkflow(tmpDir, '.github/workflows/release check.yml')

      const result = await runPin('synthetic-test-token', {repoRoot: tmpDir})

      expect(result.processed).toEqual([actionFile, workflowFile].sort())
      expect(result.output).toBe('.. Done!\n')
    })
  })

  test('invokes node directly with positional paths after -- and GH_ADMIN_TOKEN in env', async () => {
    const {pinWorkflowFile} = await loadModule()

    await inTemporaryDirectory(async (tmpDir) => {
      const actionFile = await writeWorkflow(tmpDir, '.github/actions/setup/action.yml')
      const workflowFile = await writeWorkflow(tmpDir, '.github/workflows/release check.yml')
      const recordPath = joinPath(tmpDir, 'invocations.ndjson')
      const probeScript = joinPath(tmpDir, 'probe-bin.mjs')
      await writeFile(
        probeScript,
        `import fs from 'node:fs'\nfs.appendFileSync(${JSON.stringify(recordPath)}, JSON.stringify({argv: process.argv.slice(2), token: process.env.GH_ADMIN_TOKEN}) + '\\n')\n`,
      )

      const tokenWithSpaces = 'synthetic token with spaces'
      await runPin(tokenWithSpaces, {repoRoot: tmpDir, pinGithubActionBin: probeScript})

      const invocations = (await readFile(recordPath))
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as {argv: string[]; token: string})

      expect(
        invocations.map(({token, argv}) => ({
          token,
          argv: [...argv.slice(0, -1), normalizePath(argv[argv.length - 1] ?? '')],
        })),
      ).toEqual([
        {token: tokenWithSpaces, argv: ['--allow=actions/*', '--allow-empty', '--', actionFile]},
        {token: tokenWithSpaces, argv: ['--allow=actions/*', '--allow-empty', '--', workflowFile]},
      ])
      expect(invocations.every((inv) => !inv.argv.some((arg) => arg.includes(tokenWithSpaces)))).toBe(true)

      const runCommand = vi.fn().mockResolvedValue(undefined)
      await pinWorkflowFile(workflowFile, tokenWithSpaces, {
        cwd: tmpDir,
        pinGithubActionBin: probeScript,
        runCommand,
      })
      expect(runCommand).toHaveBeenCalledTimes(1)
      const [calledExecutable, calledArgs, calledOptions] = runCommand.mock.calls[0] as [
        string,
        string[],
        {cwd: string; env: Record<string, string>},
      ]
      expect(calledExecutable).toBe(process.execPath)
      expect([...calledArgs.slice(0, -1), normalizePath(calledArgs[calledArgs.length - 1] ?? '')]).toEqual([
        probeScript,
        '--allow=actions/*',
        '--allow-empty',
        '--',
        workflowFile,
      ])
      expect(normalizePath(calledOptions.cwd)).toBe(normalizePath(tmpDir))
      expect(calledOptions.env).toEqual({GH_ADMIN_TOKEN: tokenWithSpaces})
    })
  })

  test('rejects invalid workflow paths, out-of-checkout paths, symlinks, and missing tokens in pinWorkflowFile', async () => {
    const {pinWorkflowFile} = await loadModule()

    await expect(pinWorkflowFile('-invalid.yml', 'synthetic-test-token')).rejects.toThrow(/Invalid workflow path/)
    await expect(pinWorkflowFile('', 'synthetic-test-token')).rejects.toThrow(/Invalid workflow path/)
    await expect(pinWorkflowFile('bad\0path.yml', 'synthetic-test-token')).rejects.toThrow(/Invalid workflow path/)
    await expect(pinWorkflowFile('/tmp/ci.yml', '')).rejects.toThrow(/GitHub access token is required/)

    await inTemporaryDirectory(async (tmpDir) => {
      const checkoutDir = joinPath(tmpDir, 'checkout')
      const outsideDir = joinPath(tmpDir, 'outside')
      const outsideWorkflow = await writeWorkflow(outsideDir, 'ci.yml')
      await mkdir(joinPath(checkoutDir, '.github/workflows'))
      const linkedFile = joinPath(checkoutDir, '.github/workflows/linked.yml')
      await symlink(outsideWorkflow, linkedFile)
      const linkedSubdir = joinPath(checkoutDir, '.github/workflows/linked-dir')
      await symlink(outsideDir, linkedSubdir)

      const runCommand = vi.fn().mockResolvedValue(undefined)

      await expect(
        pinWorkflowFile(outsideWorkflow, 'synthetic-test-token', {cwd: checkoutDir, runCommand}),
      ).rejects.toThrow(/outside the checkout/)
      await expect(
        pinWorkflowFile('../outside/ci.yml', 'synthetic-test-token', {cwd: checkoutDir, runCommand}),
      ).rejects.toThrow(/outside the checkout/)
      await expect(pinWorkflowFile(linkedFile, 'synthetic-test-token', {cwd: checkoutDir, runCommand})).rejects.toThrow(
        /symlink/,
      )
      await expect(
        pinWorkflowFile(joinPath(linkedSubdir, 'ci.yml'), 'synthetic-test-token', {cwd: checkoutDir, runCommand}),
      ).rejects.toThrow(/symlink/)
      expect(runCommand).not.toHaveBeenCalled()
    })
  })

  test('skips symlinked files and subdirectories while pinning regular workflow and action files', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const checkoutDir = joinPath(tmpDir, 'checkout')
      const outsideDir = joinPath(tmpDir, 'outside')
      const actionFile = await writeWorkflow(checkoutDir, '.github/actions/build/action.yml')
      const workflowFile = await writeWorkflow(checkoutDir, '.github/workflows/ci.yml')
      const externalFile = await writeWorkflow(outsideDir, 'outside.yml')
      const externalSubdirFile = await writeWorkflow(outsideDir, 'nested/external.yml')
      await symlink(externalFile, joinPath(checkoutDir, '.github/workflows/linked.yml'))
      await symlink(dirname(externalSubdirFile), joinPath(checkoutDir, '.github/workflows/linked-dir'))

      const result = await runPin('synthetic-test-token', {repoRoot: checkoutDir})

      expect(result.processed).toEqual([actionFile, workflowFile])
      expect(result.output).toBe('.. Done!\n')
    })
  })

  test('rejects symlinked .github, workflows, and actions base directories without invoking the tool', async () => {
    const {pinGithubActions} = await loadModule()

    await inTemporaryDirectory(async (tmpDir) => {
      const outsideGithub = joinPath(tmpDir, 'outside-github')
      await writeWorkflow(outsideGithub, 'workflows/external.yml')
      const checkoutWithLinkedGithub = joinPath(tmpDir, 'checkout-linked-github')
      await mkdir(checkoutWithLinkedGithub)
      await symlink(outsideGithub, joinPath(checkoutWithLinkedGithub, '.github'))

      const runCommand = vi.fn().mockResolvedValue(undefined)
      await expect(
        pinGithubActions('synthetic-test-token', {
          repoRoot: checkoutWithLinkedGithub,
          runCommand,
          stdout: {write: () => true},
        }),
      ).rejects.toThrow(/symlinked workflow directory/)
      expect(runCommand).not.toHaveBeenCalled()

      const outsideWorkflows = joinPath(tmpDir, 'outside-workflows')
      await writeWorkflow(outsideWorkflows, 'external.yml')
      const checkoutWithLinkedWorkflows = joinPath(tmpDir, 'checkout-linked-workflows')
      await writeWorkflow(checkoutWithLinkedWorkflows, '.github/actions/build/action.yml')
      await symlink(outsideWorkflows, joinPath(checkoutWithLinkedWorkflows, '.github/workflows'))

      await expect(
        pinGithubActions('synthetic-test-token', {
          repoRoot: checkoutWithLinkedWorkflows,
          runCommand,
          stdout: {write: () => true},
        }),
      ).rejects.toThrow(/symlinked workflow directory/)
      expect(runCommand).not.toHaveBeenCalled()

      const outsideActions = joinPath(tmpDir, 'outside-actions')
      await writeWorkflow(outsideActions, 'build/action.yml')
      const checkoutWithLinkedActions = joinPath(tmpDir, 'checkout-linked-actions')
      await writeWorkflow(checkoutWithLinkedActions, '.github/workflows/ci.yml')
      await symlink(outsideActions, joinPath(checkoutWithLinkedActions, '.github/actions'))

      await expect(
        pinGithubActions('synthetic-test-token', {
          repoRoot: checkoutWithLinkedActions,
          runCommand,
          stdout: {write: () => true},
        }),
      ).rejects.toThrow(/symlinked workflow directory/)
      expect(runCommand).not.toHaveBeenCalled()
    })
  })

  test('pins regular workflow files when repoRoot itself is accessed through a symlink', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const realCheckout = joinPath(tmpDir, 'real-checkout')
      const workflowFile = await writeWorkflow(realCheckout, '.github/workflows/ci.yml')
      const symlinkedCheckout = joinPath(tmpDir, 'symlinked-checkout')
      await symlink(realCheckout, symlinkedCheckout)

      const result = await runPin('synthetic-test-token', {repoRoot: symlinkedCheckout})

      expect(result.processed).toEqual([workflowFile])
      expect(result.output).toBe('. Done!\n')
    })
  })

  test('exits with usage text when invoked as a script without a token', async () => {
    const missingToken = await captureOutputWithExitCode(process.execPath, [scriptPath])
    expect(missingToken.exitCode).toBe(1)
    expect(missingToken.stdout).toContain('Usage: bin/pin-github-actions.js <GITHUB_ACCESS_TOKEN>')

    const emptyToken = await captureOutputWithExitCode(process.execPath, [scriptPath, ''])
    expect(emptyToken.exitCode).toBe(1)
    expect(emptyToken.stdout).toContain('Usage: bin/pin-github-actions.js <GITHUB_ACCESS_TOKEN>')
  })
})
