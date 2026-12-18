import {launchCLI, type LaunchContext} from './launcher.js'
import {isQuarantined, platformInstallsDirectory} from './launcher/installs.js'
import {writeInstalledCopy, writePointer} from './launcher/testing/installed-copies.js'
import {inTemporaryDirectory, mkdir, readFile, writeFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test, vi} from 'vitest'
import {pathToFileURL} from 'node:url'

interface Recorded {
  launchedContexts?: LaunchContext[]
  ranVersions?: string[]
}

const recorded = globalThis as Recorded

// Where pnpm installs global packages, under its home folder.
const pnpmGlobalFolder = ['pnpm', 'global', '5']

function setUp(installsRoot: string, overrides: {env?: NodeJS.ProcessEnv; globalFolder?: string[]} = {}) {
  recorded.launchedContexts = undefined
  recorded.ranVersions = undefined
  const globalFolder = overrides.globalFolder ?? ['global', 'lib']
  const launcherPath = joinPath(installsRoot, ...globalFolder, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
  const runInstalled = vi.fn(async () => {})
  const prepareInstalled = vi.fn(async (_context: LaunchContext) => runInstalled)
  const launch = {
    installedVersion: '5.2.0',
    argv: ['node', launcherPath, 'version'],
    env: {SHOPIFY_CLI_INSTALLS_DIRECTORY: installsRoot, ...overrides.env},
    workingDirectory: joinPath(installsRoot, 'project'),
    nodeVersion: '24.5.0',
    prepareInstalled,
  }
  return {
    launcherURL: pathToFileURL(launcherPath).href,
    launch,
    prepareInstalled,
    runInstalled,
    platformDirectory: platformInstallsDirectory(installsRoot),
  }
}

describe('launchCLI', () => {
  test.each([
    ['the shared folder', ''],
    ['its former folder of its own', '-homebrew'],
  ])('runs no copy for a Homebrew installation, which Homebrew upgrades, from %s', async (_case, suffix) => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, prepareInstalled, runInstalled, platformDirectory} = setUp(installsRoot, {
        env: {SHOPIFY_HOMEBREW_FORMULA: 'shopify-cli'},
      })
      await writeInstalledCopy(`${platformDirectory}${suffix}`, '5.4.1')
      await writePointer(`${platformDirectory}${suffix}`, 5, {schema: 1, version: '5.4.1'})

      await launchCLI(launcherURL, launch)

      expect(runInstalled).toHaveBeenCalledOnce()
      expect(recorded.ranVersions).toBeUndefined()
      // Without an installs folder, the version that runs installs no copies either.
      expect(prepareInstalled.mock.calls[0]?.[0].installsDirectory).toBeUndefined()
    })
  })

  test("doesn't run a copy that another installation put in the shared folder for a pnpm installation", async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, runInstalled, platformDirectory} = setUp(installsRoot, {
        globalFolder: pnpmGlobalFolder,
      })
      await mkdir(joinPath(installsRoot, ...pnpmGlobalFolder, 'node_modules', '@shopify', 'cli'))
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      await launchCLI(launcherURL, launch)

      expect(runInstalled).toHaveBeenCalledOnce()
      expect(recorded.ranVersions).toBeUndefined()
    })
  })

  test("runs a pnpm installation's copies from its own folder", async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, runInstalled} = setUp(installsRoot, {globalFolder: pnpmGlobalFolder})
      await mkdir(joinPath(installsRoot, ...pnpmGlobalFolder, 'node_modules', '@shopify', 'cli'))
      const pnpmDirectory = platformInstallsDirectory(installsRoot, {pnpm: true})
      await writeInstalledCopy(pnpmDirectory, '5.4.1')
      await writePointer(pnpmDirectory, 5, {schema: 1, version: '5.4.1'})

      await launchCLI(launcherURL, launch)

      expect(runInstalled).not.toHaveBeenCalled()
      expect(recorded.ranVersions).toStrictEqual(['5.4.1'])
    })
  })

  test('runs the installed version when there are no copies', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, prepareInstalled, runInstalled} = setUp(installsRoot)

      await launchCLI(launcherURL, launch)

      expect(runInstalled).toHaveBeenCalledOnce()
      expect(prepareInstalled.mock.calls[0]![0]).toStrictEqual({
        schema: 1,
        installed: {
          version: '5.2.0',
          directory: joinPath(installsRoot, 'global', 'lib', 'node_modules', '@shopify', 'cli'),
        },
        selected: {
          version: '5.2.0',
          directory: joinPath(installsRoot, 'global', 'lib', 'node_modules', '@shopify', 'cli'),
          source: 'installed',
        },
        installsDirectory: installsRoot,
      })
    })
  })

  test('runs the newest copy, and tells it what the launcher knows', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, runInstalled, platformDirectory} = setUp(installsRoot)
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writeInstalledCopy(platformDirectory, '5.4.0')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})

      await launchCLI(launcherURL, launch)

      expect(runInstalled).not.toHaveBeenCalled()
      expect(recorded.ranVersions).toStrictEqual(['5.4.1'])
      expect(recorded.launchedContexts?.[0]).toMatchObject({
        schema: 1,
        installed: {version: '5.2.0'},
        selected: {
          version: '5.4.1',
          directory: joinPath(platformDirectory, 'versions', '5.4.1', 'node_modules', '@shopify', 'cli'),
          source: 'copy',
        },
        installsDirectory: installsRoot,
      })
    })
  })

  test('quarantines a copy that fails to load and runs the previous one', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, runInstalled, platformDirectory} = setUp(installsRoot)
      const broken = await writeInstalledCopy(platformDirectory, '5.4.1', {
        launcherSource: `throw Object.assign(new Error('Broken copy'), {code: 'ERR_BROKEN_COPY'})`,
      })
      await writeInstalledCopy(platformDirectory, '5.4.0')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})

      await launchCLI(launcherURL, launch)

      expect(isQuarantined(broken)).toBe(true)
      expect(JSON.parse(await readFile(joinPath(broken, 'quarantined')))).toMatchObject({
        code: 'ERR_BROKEN_COPY',
        message: 'Broken copy',
      })
      expect(runInstalled).not.toHaveBeenCalled()
      expect(recorded.ranVersions).toStrictEqual(['5.4.0'])
      expect(recorded.launchedContexts?.[0]?.quarantined).toStrictEqual({version: '5.4.1', code: 'ERR_BROKEN_COPY'})
    })
  })

  test('runs the installed version when a copy misses one of its files', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, prepareInstalled, runInstalled, platformDirectory} = setUp(installsRoot)
      const broken = await writeInstalledCopy(platformDirectory, '5.4.1', {
        launcherSource: `import './chunk-ABCDEF.js'\nexport async function prepareCLI() { return async () => {} }`,
      })
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      await launchCLI(launcherURL, launch)

      expect(isQuarantined(broken)).toBe(true)
      expect(runInstalled).toHaveBeenCalledOnce()
      expect(prepareInstalled.mock.calls[0]![0].quarantined).toStrictEqual({
        version: '5.4.1',
        code: 'ERR_MODULE_NOT_FOUND',
      })
    })
  })

  test('quarantines a copy whose loader rejects or that has no loader', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, runInstalled, platformDirectory} = setUp(installsRoot)
      const rejecting = await writeInstalledCopy(platformDirectory, '5.4.1', {
        launcherSource: `export async function prepareCLI() { throw new Error('No bootstrap') }`,
      })
      const withoutLoader = await writeInstalledCopy(platformDirectory, '5.4.0', {
        launcherSource: `export const prepareCLI = 'not a function'`,
      })
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})

      await launchCLI(launcherURL, launch)

      expect(isQuarantined(rejecting)).toBe(true)
      expect(isQuarantined(withoutLoader)).toBe(true)
      expect(runInstalled).toHaveBeenCalledOnce()
    })
  })

  test('removes the process listeners that a failed copy added', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, runInstalled, platformDirectory} = setUp(installsRoot)
      await writeInstalledCopy(platformDirectory, '5.4.1', {
        launcherSource: `
          process.on('SIGINT', () => {})
          process.on('uncaughtException', () => {})
          throw new Error('Failed after adding listeners')
        `,
      })
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})
      const sigintListeners = process.listeners('SIGINT')
      const uncaughtExceptionListeners = process.listeners('uncaughtException')

      await launchCLI(launcherURL, launch)

      expect(runInstalled).toHaveBeenCalledOnce()
      expect(process.listeners('SIGINT')).toStrictEqual(sigintListeners)
      expect(process.listeners('uncaughtException')).toStrictEqual(uncaughtExceptionListeners)
    })
  })

  test("doesn't quarantine a copy whose command fails", async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, runInstalled, platformDirectory} = setUp(installsRoot)
      const copy = await writeInstalledCopy(platformDirectory, '5.4.1', {
        launcherSource: `export async function prepareCLI() { return async () => { throw new Error('Command failed') } }`,
      })
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      await expect(launchCLI(launcherURL, launch)).rejects.toThrow('Command failed')

      expect(isQuarantined(copy)).toBe(false)
      expect(runInstalled).not.toHaveBeenCalled()
    })
  })

  test('names the auto-upgrade-off file when only that file keeps copies from running, so the CLI can keep it in step', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, prepareInstalled, platformDirectory} = setUp(installsRoot)
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})
      await writeFile(joinPath(installsRoot, 'auto-upgrade-off'), '')

      await launchCLI(launcherURL, launch)
      await launchCLI(launcherURL, {...launch, env: {...launch.env, SHOPIFY_CLI_NO_AUTO_UPGRADE: '1'}})

      expect(recorded.ranVersions).toBeUndefined()
      expect(prepareInstalled.mock.calls.map(([context]) => context.autoUpgradeOffFile)).toStrictEqual([
        joinPath(installsRoot, 'auto-upgrade-off'),
        undefined,
      ])
    })
  })

  test('runs the installed version in CI, even with a newer copy', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, prepareInstalled, runInstalled, platformDirectory} = setUp(installsRoot, {
        env: {CI: 'true'},
      })
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      await launchCLI(launcherURL, launch)

      expect(runInstalled).toHaveBeenCalledOnce()
      expect(recorded.ranVersions).toBeUndefined()
      expect(prepareInstalled.mock.calls[0]![0].installsDirectory).toBeUndefined()
    })
  })
})
