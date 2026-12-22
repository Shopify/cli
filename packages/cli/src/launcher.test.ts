import {launchCLI, type LaunchContext} from './launcher.js'
import {cliPackageDirectory, isQuarantined, platformInstallsDirectory} from './launcher/installs.js'
import {
  inPrivateTemporaryDirectory,
  privateTemporaryDirectoriesAvailable,
  writeInstalledCopy,
  writePointer,
} from './launcher/testing/installed-copies.js'
import {mkdir, readFile, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath, normalizePath} from '@shopify/cli-kit/node/path'
import {describe, expect, test, vi} from 'vitest'
// eslint-disable-next-line no-restricted-imports -- The bundle's shim sets __dirname with the system's own path rules.
import {dirname as nativeDirname} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'

interface Recorded {
  launchedContexts?: LaunchContext[]
  ranVersions?: string[]
  copyLoadedWith?: {dirname?: string; filename?: string; resolved?: string}
  bootstrapLoadedWith?: {dirname?: string; filename?: string; resolved?: string}
}

// The bootstrap that prepareCLI loads records the globals that its modules would read as they load.
vi.mock('./bootstrap.js', () => {
  const globals = globalThis as {require?: NodeJS.Require; __filename?: string; __dirname?: string}
  let resolved: string | undefined
  try {
    resolved = globals.require?.resolve('./launcher.ts')
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    // Another folder's require doesn't find the launcher next to the bootstrap.
  }
  ;(globalThis as Recorded).bootstrapLoadedWith = {dirname: globals.__dirname, filename: globals.__filename, resolved}
  return {prepareShopifyCLI: async () => async () => {}}
})

// The globals that every bundle of the CLI sets as it loads, for dependencies that still expect them.
const bundleGlobals = ['require', '__filename', '__dirname'] as const

const recorded = globalThis as Recorded

// Where pnpm installs global packages, under its home folder.
const pnpmGlobalFolder = ['pnpm', 'global', '5']

function setUp(installsRoot: string, overrides: {env?: NodeJS.ProcessEnv; globalFolder?: string[]} = {}) {
  recorded.launchedContexts = undefined
  recorded.ranVersions = undefined
  recorded.copyLoadedWith = undefined
  recorded.bootstrapLoadedWith = undefined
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

describe.skipIf(!privateTemporaryDirectoriesAvailable)('launchCLI', () => {
  test.each([
    ['the shared folder', ''],
    ['its former folder of its own', '-homebrew'],
  ])('runs no copy for a Homebrew installation, which Homebrew upgrades, from %s', async (_case, suffix) => {
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
        platformDirectory: platformInstallsDirectory(installsRoot),
      })
    })
  })

  test('runs the newest copy, and tells it what the launcher knows', async () => {
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
        platformDirectory,
      })
    })
  })

  test('quarantines a copy that fails to load and runs the previous one', async () => {
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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
    await inPrivateTemporaryDirectory(async (installsRoot) => {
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

  test("runs no copy for an installation in Nix's store, which Nix upgrades", async () => {
    await inPrivateTemporaryDirectory(async (installsRoot) => {
      const globalFolder = ['nix', 'store', 'a1b2c3-shopify-cli-5.2.0', 'lib']
      const {launcherURL, launch, prepareInstalled, runInstalled, platformDirectory} = setUp(installsRoot, {
        globalFolder,
      })
      await mkdir(joinPath(installsRoot, ...globalFolder, 'node_modules', '@shopify', 'cli'))
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      await launchCLI(launcherURL, launch)

      expect(runInstalled).toHaveBeenCalledOnce()
      expect(recorded.ranVersions).toBeUndefined()
      expect(prepareInstalled.mock.calls[0]?.[0].installsDirectory).toBeUndefined()
      expect(prepareInstalled.mock.calls[0]?.[0].platformDirectory).toBeUndefined()
    })
  })

  test.each([
    ["Bun's global folder", ['.bun', 'install', 'global'], undefined],
    ["the link in Bun's bin folder", ['global-packages'], ['.bun', 'bin', 'shopify']],
  ])(
    'runs no copy for a Bun installation, which applies its own install settings, found by %s',
    async (_case, globalFolder, link) => {
      await inPrivateTemporaryDirectory(async (installsRoot) => {
        const setup = setUp(installsRoot, {globalFolder})
        const {launcherURL, prepareInstalled, runInstalled, platformDirectory} = setup
        const launch = link
          ? {...setup.launch, argv: ['node', joinPath(installsRoot, ...link), 'version']}
          : setup.launch
        await mkdir(joinPath(installsRoot, ...globalFolder, 'node_modules', '@shopify', 'cli'))
        await writeInstalledCopy(platformDirectory, '5.4.1')
        await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

        await launchCLI(launcherURL, launch)

        expect(runInstalled).toHaveBeenCalledOnce()
        expect(recorded.ranVersions).toBeUndefined()
        expect(prepareInstalled.mock.calls[0]?.[0].installsDirectory).toBeUndefined()
        expect(prepareInstalled.mock.calls[0]?.[0].platformDirectory).toBeUndefined()
      })
    },
  )

  test('runs whatever version a copy prepares, such as the installed version, without falling back', async () => {
    await inPrivateTemporaryDirectory(async (installsRoot) => {
      const {launcherURL, launch, prepareInstalled, runInstalled, platformDirectory} = setUp(installsRoot)
      // The installed version's own launcher, which a copy can load from the folder that the context names.
      const installedDist = joinPath(installsRoot, 'global', 'lib', 'node_modules', '@shopify', 'cli', 'dist')
      await mkdir(installedDist)
      await writeFile(joinPath(installedDist, '..', 'package.json'), JSON.stringify({type: 'module'}))
      await writeFile(
        joinPath(installedDist, 'launcher.js'),
        `export async function prepareCLI(context) {
          return async () => {
            globalThis.ranVersions = [...(globalThis.ranVersions ?? []), context.selected.source + ' ' + context.selected.version]
          }
        }`,
      )
      const copy = await writeInstalledCopy(platformDirectory, '5.4.1', {
        launcherSource: `
          import {join} from 'node:path'
          import {pathToFileURL} from 'node:url'
          export async function prepareCLI(context) {
            const installed = await import(pathToFileURL(join(context.installed.directory, 'dist', 'launcher.js')).href)
            return installed.prepareCLI({...context, selected: {...context.installed, source: 'installed'}})
          }
        `,
      })
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      await launchCLI(launcherURL, launch)

      expect(recorded.ranVersions).toStrictEqual(['installed 5.2.0'])
      expect(prepareInstalled).not.toHaveBeenCalled()
      expect(runInstalled).not.toHaveBeenCalled()
      expect(isQuarantined(copy)).toBe(false)
    })
  })

  test("gives a copy's bundle the require, __filename and __dirname of its own files while it loads", async () => {
    await withBundleGlobalsRestored(async () => {
      await inPrivateTemporaryDirectory(async (installsRoot) => {
        const {launcherURL, launch, platformDirectory} = setUp(installsRoot)
        const copy = await writeInstalledCopy(platformDirectory, '5.4.1', {
          launcherSource: `
            const loadedWith = {
              dirname: globalThis.__dirname,
              filename: globalThis.__filename,
              resolved: globalThis.require?.resolve('./asset.cjs'),
            }
            export async function prepareCLI() {
              globalThis.copyLoadedWith = loadedWith
              return async () => {}
            }
          `,
        })
        const copyDist = joinPath(cliPackageDirectory(copy), 'dist')
        await writeFile(joinPath(copyDist, 'asset.cjs'), '')
        await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

        await launchCLI(launcherURL, launch)

        const loadedWith = recorded.copyLoadedWith
        expect(loadedWith?.dirname && normalizePath(loadedWith.dirname)).toBe(copyDist)
        expect(loadedWith?.filename && normalizePath(loadedWith.filename)).toBe(joinPath(copyDist, 'launcher.js'))
        expect(loadedWith?.resolved && normalizePath(loadedWith.resolved)).toBe(joinPath(copyDist, 'asset.cjs'))
        // In the forms that the bundle's own shim gives them, as for the installed version: on Windows, with
        // backslashes.
        const copyLauncherPath = fileURLToPath(pathToFileURL(joinPath(copyDist, 'launcher.js')))
        expect(loadedWith?.filename).toBe(copyLauncherPath)
        expect(loadedWith?.dirname).toBe(nativeDirname(copyLauncherPath))
      })
    })
  })

  test('gives the installed version the require, __filename and __dirname of its own files when a copy hands the launch back to it', async () => {
    await withBundleGlobalsRestored(async () => {
      await inPrivateTemporaryDirectory(async (installsRoot) => {
        const {launcherURL, launch, prepareInstalled, platformDirectory} = setUp(installsRoot)
        // The installed version's launcher is this module, whose real prepareCLI loads the bootstrap. A copy would import
        // it from the installed version's folder, and get the module that the launcher already loaded.
        const installedLauncherURL = new URL('./launcher.ts', import.meta.url).href
        const handback = globalThis as {installedLauncher?: unknown}
        handback.installedLauncher = await import('./launcher.js')
        const copy = await writeInstalledCopy(platformDirectory, '5.4.1', {
          launcherSource: `
            export async function prepareCLI(context) {
              const selected = {...context.installed, source: 'installed'}
              return globalThis.installedLauncher.prepareCLI({...context, selected})
            }
          `,
        })
        await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

        try {
          await launchCLI(launcherURL, launch)
        } finally {
          delete handback.installedLauncher
        }

        const installedLauncherPath = normalizePath(fileURLToPath(installedLauncherURL))
        const loadedWith = recorded.bootstrapLoadedWith
        expect(isQuarantined(copy)).toBe(false)
        expect(prepareInstalled).not.toHaveBeenCalled()
        expect(loadedWith?.dirname && normalizePath(loadedWith.dirname)).toBe(dirname(installedLauncherPath))
        expect(loadedWith?.filename && normalizePath(loadedWith.filename)).toBe(installedLauncherPath)
        expect(loadedWith?.resolved && normalizePath(loadedWith.resolved)).toBe(installedLauncherPath)
      })
    })
  })

  test("restores the require, __filename and __dirname that a failed copy's bundle set", async () => {
    await withBundleGlobalsRestored(async () => {
      await inPrivateTemporaryDirectory(async (installsRoot) => {
        const {launcherURL, launch, runInstalled, platformDirectory} = setUp(installsRoot)
        const brokenCopySource = `
          globalThis.require = () => 'copy'
          globalThis.__filename = '/copy/dist/chunk.js'
          globalThis.__dirname = '/copy/dist'
          throw new Error('Broken copy')
        `
        await writeInstalledCopy(platformDirectory, '5.4.1', {launcherSource: brokenCopySource})
        await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})
        const installedRequire = () => 'installed'
        const globals = globalThis as {require?: unknown; __filename?: unknown; __dirname?: unknown}
        Object.assign(globals, {
          require: installedRequire,
          __filename: '/installed/dist/chunk.js',
          __dirname: '/installed/dist',
        })

        await launchCLI(launcherURL, launch)

        expect(runInstalled).toHaveBeenCalledOnce()
        expect(globals.require).toBe(installedRequire)
        expect(globals.__filename).toBe('/installed/dist/chunk.js')
        expect(globals.__dirname).toBe('/installed/dist')

        // Globals that didn't exist before a copy loaded don't exist after it failed either.
        for (const name of bundleGlobals) delete globals[name]
        await writeInstalledCopy(platformDirectory, '5.4.2', {launcherSource: brokenCopySource})
        await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.2'})
        await launchCLI(launcherURL, launch)

        expect(runInstalled).toHaveBeenCalledTimes(2)

        expect(bundleGlobals.filter((name) => name in globalThis)).toStrictEqual([])
      })
    })
  })
})

/**
 * Runs a test that changes the globals that bundles set, and puts them back as they were afterwards.
 *
 * @param run - The test.
 */
async function withBundleGlobalsRestored(run: () => Promise<void>): Promise<void> {
  const saved = bundleGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const)
  try {
    await run()
  } finally {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else delete (globalThis as {[key: string]: unknown})[name]
    }
  }
}
