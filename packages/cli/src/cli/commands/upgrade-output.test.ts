import Upgrade from './upgrade.js'
import * as localContext from '@shopify/cli-kit/node/context/local'
import {currentProcessIsGlobal, inferPackageManagerForGlobalCLI, getProjectDir} from '@shopify/cli-kit/node/is-global'
import * as system from '@shopify/cli-kit/node/system'
import * as version from '@shopify/cli-kit/node/version'
import * as nodePackageManager from '@shopify/cli-kit/node/node-package-manager'
import {CLI_KIT_VERSION} from '@shopify/cli-kit/common/version'
import {inTemporaryDirectory, writeFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {ExternalError} from '@shopify/cli-kit/node/error'
import {upgradeJsonOutputSchema} from '@shopify/cli-kit/node/upgrade/types'
import {commandEventOutputSchema} from '@shopify/cli-kit/node/command-events'
import {unstyled} from '@shopify/cli-kit/node/output'
import {beforeEach, afterEach, expect, onTestFinished, test, vi} from 'vitest'
// Vitest intercepts console.warn; exercise the real stderr writer.
import {Console} from 'node:console'
// eslint-disable-next-line no-restricted-imports -- Verify native filesystem paths in JSON output.
import {resolve} from 'node:path'
import type {Writable} from 'node:stream'

vi.mock('@shopify/cli-kit/node/is-global')

beforeEach(() => {
  vi.spyOn(localContext, 'isDevelopment').mockReturnValue(false)
  vi.spyOn(system, 'exec').mockResolvedValue(undefined)
  // npm's settings, which an npm upgrade reads, without a minimum release age.
  vi.spyOn(system, 'captureOutput').mockResolvedValue('')
  vi.spyOn(version, 'globalCLIVersion').mockResolvedValue(undefined)
  vi.spyOn(nodePackageManager, 'checkForCachedNewVersion').mockReturnValue(undefined)
  vi.spyOn(nodePackageManager, 'checkForNewVersion').mockResolvedValue(undefined)
  vi.spyOn(nodePackageManager, 'addNPMDependencies').mockResolvedValue(undefined)
  vi.spyOn(nodePackageManager, 'getPackageManager').mockResolvedValue('npm')
})

function captureStreams() {
  const stdout: string[] = []
  const stderr: string[] = []
  vi.stubEnv('SHOPIFY_UNIT_TEST', 'false')
  const stdoutSpy = vi
    .spyOn(process.stdout, 'write')
    .mockImplementation(
      (
        chunk,
        encoding?: BufferEncoding | ((error?: Error | null) => void),
        callback?: (error?: Error | null) => void,
      ) => {
        stdout.push(String(chunk))
        if (typeof encoding === 'function') encoding()
        else callback?.()
        return true
      },
    )
  const stderrSpy = vi
    .spyOn(process.stderr, 'write')
    .mockImplementation(
      (
        chunk,
        encoding?: BufferEncoding | ((error?: Error | null) => void),
        callback?: (error?: Error | null) => void,
      ) => {
        stderr.push(String(chunk))
        if (typeof encoding === 'function') encoding()
        else callback?.()
        return true
      },
    )
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(new Console(process.stdout, process.stderr).warn)
  onTestFinished(() => {
    stdoutSpy.mockRestore()
    stderrSpy.mockRestore()
    warnSpy.mockRestore()
  })
  return {stdout: () => stdout.join(''), stderr: () => stderr.join('')}
}

afterEach(() => {
  vi.unstubAllEnvs()
  process.exitCode = 0
})

/**
 * Runs the CLI as a package manager runs a project's own CLI: from the project's `node_modules`.
 *
 * @param directory - The project's folder.
 */
function runAsProjectCLI(directory: string): void {
  const argv = process.argv
  process.argv = ['node', joinPath(directory, 'node_modules', '.bin', 'shopify')]
  onTestFinished(() => {
    process.argv = argv
  })
}

test.each([{argv: ['--json']}, {argv: ['--json', '--no-input']}])(
  'writes one global JSON result and package-manager diagnostics as stderr events for %j',
  async ({argv}) => {
    const streams = captureStreams()
    vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(version.globalCLIVersion).mockResolvedValue(CLI_KIT_VERSION)
    vi.mocked(system.exec).mockImplementation(async (_command, _args, options) => {
      expect(options?.stdin).toBe('inherit')
      ;(options?.stdout as Writable).write('installed packages\n')
      ;(options?.stderr as Writable).write('package manager warning\n')
    })

    await Upgrade.run(argv, import.meta.url)

    const expected = {
      status: 'success',
      changed: false,
      scope: 'global',
      previousVersion: CLI_KIT_VERSION,
      version: CLI_KIT_VERSION,
      packageManager: 'npm',
    }
    expect(streams.stdout()).toBe(`${JSON.stringify(expected, null, 2)}\n`)
    expect(upgradeJsonOutputSchema.validate(JSON.parse(streams.stdout()))).toEqual(expected)
    const events = streams
      .stderr()
      .trim()
      .split('\n')
      .map((line) => commandEventOutputSchema.validate(JSON.parse(line)))
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({type: 'diagnostic', message: 'installed packages\n'}),
        expect.objectContaining({type: 'diagnostic', message: 'package manager warning\n'}),
      ]),
    )
    expect(streams.stderr()).not.toContain('Shopify CLI upgraded.')
  },
)

test('writes one local JSON result and routes dependency installation output through events', async () => {
  await inTemporaryDirectory(async (directory) => {
    await writeFile(
      joinPath(directory, 'package.json'),
      JSON.stringify({devDependencies: {'@shopify/cli-kit': '4.0.0'}}),
    )
    const streams = captureStreams()
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    // The CLI runs from inside the app, as from a folder that Yarn Plug'n'Play unplugs packages into.
    vi.mocked(getProjectDir).mockReturnValue(directory)
    const argv = process.argv
    process.argv = ['node', joinPath(directory, 'vendor', 'unplugged', 'cli', 'node_modules', '.bin', 'shopify')]
    onTestFinished(() => {
      process.argv = argv
    })
    vi.mocked(nodePackageManager.checkForNewVersion).mockResolvedValue('4.9.0')
    vi.mocked(nodePackageManager.getPackageManager).mockResolvedValue('npm')
    vi.mocked(nodePackageManager.addNPMDependencies).mockImplementation(async (_dependencies, options) => {
      options.stdout?.write('updated dependency\n')
      options.stderr?.write('dependency warning\n')
      options.stdout?.write(Buffer.from([0xc3]))
      options.stderr?.write(Buffer.from([0xf0, 0x9f]))
    })

    await Upgrade.run(['--json'], import.meta.url)

    expect(JSON.parse(streams.stdout())).toEqual({
      status: 'success',
      changed: null,
      scope: 'local',
      directory: resolve(directory),
      previousVersion: '4.0.0',
      availableVersion: '4.9.0',
      packages: ['@shopify/cli-kit'],
    })
    expect(nodePackageManager.addNPMDependencies).toHaveBeenCalledWith(
      [{name: '@shopify/cli-kit', version: 'latest'}],
      expect.objectContaining({type: 'dev', directory}),
    )
    const events = streams
      .stderr()
      .trim()
      .split('\n')
      .map((line) => commandEventOutputSchema.validate(JSON.parse(line)))
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({type: 'diagnostic', message: 'updated dependency\n'}),
        expect.objectContaining({type: 'diagnostic', message: 'dependency warning\n'}),
      ]),
    )
    expect(events.filter((event) => event.type === 'diagnostic' && event.message === '�')).toHaveLength(2)
  })
})

const protocolSpecs = [
  'catalog:',
  'workspace:*',
  'npm:@shopify/cli@5.0.0',
  'file:../shopify-cli',
  'link:../shopify-cli',
  'git+https://github.com/Shopify/cli.git',
  'git://github.com/Shopify/cli.git',
  'github:Shopify/cli',
  'Shopify/cli#main',
  'git@github.com:Shopify/cli.git',
  'https://example.com/shopify-cli.tgz',
  'http://example.com/shopify-cli.tgz',
  '..\\shopify-cli',
  '..',
  'shopify-cli.tgz',
  'cli.TAR.GZ',
  'cli.tar',
]

test.each(protocolSpecs)(
  'tells a project that gets the CLI from %s to upgrade it there, without running the package manager',
  async (declared) => {
    const streams = captureStreams()
    await inTemporaryDirectory(async (directory) => {
      await writeFile(
        joinPath(directory, 'package.json'),
        JSON.stringify({devDependencies: {'@shopify/cli-kit': declared}}),
      )
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(directory)
      runAsProjectCLI(directory)

      await Upgrade.run([], import.meta.url)

      expect(streams.stdout()).toBe('')
      expect(streams.stderr()).toBe(
        `Your project gets Shopify CLI from \`${declared}\` in package.json, so upgrade it there.\n`,
      )
      expect(process.exitCode ?? 0).toBe(0)
      expect(nodePackageManager.addNPMDependencies).not.toHaveBeenCalled()
    })
  },
)

test.each(protocolSpecs)(
  'returns a JSON skip for a project that gets the CLI from %s and keeps the guidance on stderr',
  async (declared) => {
    const streams = captureStreams()
    await inTemporaryDirectory(async (directory) => {
      await writeFile(
        joinPath(directory, 'package.json'),
        JSON.stringify({devDependencies: {'@shopify/cli-kit': declared}}),
      )
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(directory)
      runAsProjectCLI(directory)

      await Upgrade.run(['--json'], import.meta.url)

      expect(JSON.parse(streams.stdout())).toEqual({
        status: 'skipped',
        reason: 'dependency-not-upgradable',
        scope: 'local',
      })
      expect(JSON.parse(streams.stderr())).toMatchObject({
        type: 'diagnostic',
        message: `Your project gets Shopify CLI from \`${declared}\` in package.json, so upgrade it there.`,
      })
      expect(process.exitCode ?? 0).toBe(0)
      expect(nodePackageManager.addNPMDependencies).not.toHaveBeenCalled()
    })
  },
)

const specsWithCredentials = [
  {
    declared: 'https://user:token@registry.example.com/cli.tgz?X-Amz-Signature=abc',
    shown: 'https://registry.example.com/cli.tgz',
  },
  {declared: 'git+https://token@github.com/org/cli.git#v5.0.0', shown: 'git+https://github.com/org/cli.git#v5.0.0'},
]

test.each(specsWithCredentials)(
  'shows a CLI dependency URL with credentials as $shown when it tells the project to upgrade it there',
  async ({declared, shown}) => {
    const streams = captureStreams()
    await inTemporaryDirectory(async (directory) => {
      await writeFile(
        joinPath(directory, 'package.json'),
        JSON.stringify({devDependencies: {'@shopify/cli-kit': declared}}),
      )
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(directory)
      runAsProjectCLI(directory)

      await Upgrade.run([], import.meta.url)

      expect(streams.stdout()).toBe('')
      expect(streams.stderr()).toBe(
        `Your project gets Shopify CLI from \`${shown}\` in package.json, so upgrade it there.\n`,
      )
      expect(process.exitCode ?? 0).toBe(0)
    })
  },
)

test.each(specsWithCredentials)(
  'shows a CLI dependency URL with credentials as $shown in the JSON skip guidance',
  async ({declared, shown}) => {
    const streams = captureStreams()
    await inTemporaryDirectory(async (directory) => {
      await writeFile(
        joinPath(directory, 'package.json'),
        JSON.stringify({devDependencies: {'@shopify/cli-kit': declared}}),
      )
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(directory)
      runAsProjectCLI(directory)

      await Upgrade.run(['--json'], import.meta.url)

      expect(JSON.parse(streams.stdout())).toEqual({
        status: 'skipped',
        reason: 'dependency-not-upgradable',
        scope: 'local',
      })
      expect(JSON.parse(streams.stderr())).toMatchObject({
        type: 'diagnostic',
        message: `Your project gets Shopify CLI from \`${shown}\` in package.json, so upgrade it there.`,
      })
      expect(`${streams.stdout()}${streams.stderr()}`).not.toContain('token')
    })
  },
)

test.each([
  {
    packageManager: 'npm',
    userAgent: 'npm/10.9.2 node/v22.12.0 darwin arm64 workspaces/false',
    command: 'npx shopify upgrade',
  },
  {
    packageManager: 'pnpm',
    userAgent: 'pnpm/10.11.1 npm/? node/v22.12.0 darwin arm64',
    command: 'pnpm shopify upgrade',
  },
])(
  "warns that nothing was upgraded in a folder whose package.json doesn't list the CLI, run with $packageManager",
  async ({userAgent, command}) => {
    const streams = captureStreams()
    await inTemporaryDirectory(async (directory) => {
      await writeFile(joinPath(directory, 'package.json'), '{}')
      vi.stubEnv('npm_config_user_agent', userAgent)
      vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
      vi.mocked(getProjectDir).mockReturnValue(directory)
      runAsProjectCLI(directory)

      await Upgrade.run([], import.meta.url)

      expect(streams.stdout()).toBe('')
      expect(unstyled(streams.stderr())).toBe(
        `This folder's package.json doesn't list @shopify/cli, so nothing was upgraded. Run \`${command}\` in the folder of the package that does.\n`,
      )
      expect(process.exitCode ?? 0).toBe(0)
      expect(nodePackageManager.addNPMDependencies).not.toHaveBeenCalled()
    })
  },
)

test("keeps the JSON result for a folder whose package.json doesn't list the CLI, and the warning on stderr", async () => {
  const streams = captureStreams()
  await inTemporaryDirectory(async (directory) => {
    await writeFile(joinPath(directory, 'package.json'), '{}')
    vi.stubEnv('npm_config_user_agent', 'npm/10.9.2 node/v22.12.0 darwin arm64 workspaces/false')
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)
    vi.mocked(getProjectDir).mockReturnValue(directory)
    runAsProjectCLI(directory)

    await Upgrade.run(['--json'], import.meta.url)

    const expected = {status: 'skipped', reason: 'dependency-not-found', scope: 'local'}
    expect(streams.stdout()).toBe(`${JSON.stringify(expected, null, 2)}\n`)
    expect(JSON.parse(streams.stderr())).toMatchObject({
      type: 'diagnostic',
      level: 'warning',
      message:
        "This folder's package.json doesn't list @shopify/cli, so nothing was upgraded. Run `npx shopify upgrade` in the folder of the package that does.",
    })
    expect(process.exitCode ?? 0).toBe(0)
    expect(nodePackageManager.addNPMDependencies).not.toHaveBeenCalled()
  })
})

test('keeps development skip guidance on stderr and returns its reason on stdout', async () => {
  const streams = captureStreams()
  vi.mocked(localContext.isDevelopment).mockReturnValue(true)
  vi.mocked(currentProcessIsGlobal).mockReturnValue(true)

  await Upgrade.run(['--json'], import.meta.url)

  expect(JSON.parse(streams.stdout())).toEqual({status: 'skipped', reason: 'development', scope: 'global'})
  expect(JSON.parse(streams.stderr())).toMatchObject({
    type: 'diagnostic',
    message: 'Skipping upgrade in development mode.',
  })
  expect(system.exec).not.toHaveBeenCalled()
})

test.each(['install', 'verification'] as const)('preserves fatal JSON errors for %s failures', async (failure) => {
  const streams = captureStreams()
  // The shared fatal-error path inspects the process environment/argv, as it does in a real CLI run.
  vi.stubEnv('SHOPIFY_FLAG_JSON', '1')
  const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('exit')
  })
  onTestFinished(() => exitSpy.mockRestore())
  vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
  vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
  vi.mocked(nodePackageManager.checkForCachedNewVersion).mockReturnValue(CLI_KIT_VERSION)
  vi.mocked(version.globalCLIVersion).mockResolvedValue(undefined)
  if (failure === 'install') {
    vi.mocked(system.exec).mockRejectedValue(new ExternalError('install failed', 'npm', ['install']))
  }

  await expect(Upgrade.run(['--json'], import.meta.url)).rejects.toThrow()

  const result = JSON.parse(streams.stdout())
  expect(exitSpy).toHaveBeenCalledWith(1)
  expect(result.error.type).toBe(failure === 'install' ? 'external' : 'abort')
  expect(result).not.toHaveProperty('status')
  expect(streams.stdout()).toContain(failure === 'install' ? 'install failed' : "Couldn't verify")
})

function heldBackByPnpm(newerVersion: string): string {
  return `${newerVersion} is newer, but pnpm's minimum release age (a day by default) may have held it back. Run \`shopify upgrade\` again later.`
}

function mockExit() {
  const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('exit')
  })
  onTestFinished(() => exitSpy.mockRestore())
  return exitSpy
}

test.each([
  {
    installs: 'a release older than the latest',
    installedVersion: '999.0.0',
    result: ['Shopify CLI upgraded.', "You're now on version 999.0.0."],
  },
  {
    installs: 'the version it replaced',
    installedVersion: CLI_KIT_VERSION,
    result: ['Shopify CLI is up to date.', `You're on version ${CLI_KIT_VERSION}.`],
  },
])('exits 0 and says why when pnpm installs $installs', async ({installedVersion, result}) => {
  const streams = captureStreams()
  const exitSpy = mockExit()
  vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
  vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
  vi.mocked(nodePackageManager.checkForNewVersion).mockResolvedValue('999.0.1')
  vi.mocked(version.globalCLIVersion).mockResolvedValue(installedVersion)

  await Upgrade.run([], import.meta.url)

  expect(exitSpy).not.toHaveBeenCalled()
  expect(process.exitCode ?? 0).toBe(0)
  expect(system.exec).toHaveBeenCalledWith('pnpm', ['add', '-g', '@shopify/cli@latest'], {stdio: 'inherit'})
  const output = unstyled(streams.stderr())
  expect(output).toContain(heldBackByPnpm('999.0.1'))
  for (const line of result) expect(output).toContain(line)
})

test('exits 1 when pnpm installs an older version than the one it replaced', async () => {
  const streams = captureStreams()
  const exitSpy = mockExit()
  vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
  vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
  vi.mocked(nodePackageManager.checkForNewVersion).mockResolvedValue('999.0.1')
  vi.mocked(version.globalCLIVersion).mockResolvedValue('3.94.3')

  await expect(Upgrade.run([], import.meta.url)).rejects.toThrow('exit')

  expect(exitSpy).toHaveBeenCalledWith(1)
  // The error banner wraps its text between borders.
  const output = unstyled(streams.stderr()).replace(/[│\s]+/g, ' ')
  expect(output).toContain(
    `Failed to upgrade Shopify CLI. Expected to be on version ${CLI_KIT_VERSION}, but version 3.94.3 is now installed.`,
  )
})

test('writes the version that pnpm installed as the JSON result, and why it is older than the latest as a diagnostic', async () => {
  const streams = captureStreams()
  const exitSpy = mockExit()
  vi.mocked(currentProcessIsGlobal).mockReturnValue(true)
  vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('pnpm')
  vi.mocked(nodePackageManager.checkForNewVersion).mockResolvedValue('999.0.1')
  vi.mocked(version.globalCLIVersion).mockResolvedValue('999.0.0')

  await Upgrade.run(['--json'], import.meta.url)

  expect(exitSpy).not.toHaveBeenCalled()
  expect(JSON.parse(streams.stdout())).toEqual({
    status: 'success',
    changed: true,
    scope: 'global',
    previousVersion: CLI_KIT_VERSION,
    version: '999.0.0',
    packageManager: 'pnpm',
  })
  const events = streams
    .stderr()
    .trim()
    .split('\n')
    .map((line) => commandEventOutputSchema.validate(JSON.parse(line)))
  expect(events).toEqual(
    expect.arrayContaining([expect.objectContaining({type: 'diagnostic', message: heldBackByPnpm('999.0.1')})]),
  )
})
