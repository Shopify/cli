import {launchCLI, type LaunchContext} from './launcher.js'
import {isQuarantined, platformInstallsDirectory} from './launcher/installs.js'
import {
  inPrivateTemporaryDirectory,
  privateTemporaryDirectoriesAvailable,
  writeInstalledCopy,
  writePointer,
} from './launcher/testing/installed-copies.js'
import {joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test, vi} from 'vitest'
import {pathToFileURL} from 'node:url'

// The copy in this test leaves globals that nothing can change or remove for the rest of the process, so the test has
// a file of its own: Vitest gives each test file its own globals. The installed version and the later copy are stubs
// that don't load a bundle, whose shim assigns those globals as it loads, so the test shows only that the launcher
// tries them.
describe.skipIf(!privateTemporaryDirectoriesAvailable)('launchCLI', () => {
  test("calls the installed version's prepareCLI after a failed copy made the globals of bundles unchangeable", async () => {
    await inPrivateTemporaryDirectory(async (installsRoot) => {
      const launcherPath = joinPath(installsRoot, 'global', 'lib', 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
      const runInstalled = vi.fn(async () => {})
      const launch = {
        installedVersion: '5.2.0',
        argv: ['node', launcherPath, 'version'],
        env: {SHOPIFY_CLI_INSTALLS_DIRECTORY: installsRoot},
        workingDirectory: joinPath(installsRoot, 'project'),
        nodeVersion: '24.5.0',
        prepareInstalled: vi.fn(async (_context: LaunchContext) => runInstalled),
      }
      const platformDirectory = platformInstallsDirectory(installsRoot)
      const lockingCopy = await writeInstalledCopy(platformDirectory, '5.4.1', {
        launcherSource: `
          for (const name of ['require', '__filename', '__dirname']) {
            Object.defineProperty(globalThis, name, {value: 'copy', writable: false, configurable: false})
          }
          throw new Error('Broken copy')
        `,
      })
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})
      Object.assign(globalThis, {
        require: () => 'installed',
        __filename: '/installed/dist/chunk.js',
        __dirname: '/installed/dist',
      })

      await launchCLI(pathToFileURL(launcherPath).href, launch)

      expect(isQuarantined(lockingCopy)).toBe(true)
      expect(runInstalled).toHaveBeenCalledOnce()

      // The launcher still calls a later copy's prepareCLI, though it can't give the copy the globals of its own files.
      await writeInstalledCopy(platformDirectory, '5.4.2')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.2'})
      await launchCLI(pathToFileURL(launcherPath).href, launch)

      expect((globalThis as {ranVersions?: string[]}).ranVersions).toStrictEqual(['5.4.2'])
      expect(runInstalled).toHaveBeenCalledOnce()
    })
  })
})
