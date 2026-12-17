/* eslint-disable no-restricted-imports */
import {cliFixture as test} from '../setup/cli.js'
import {CLI_TIMEOUT, TEST_TIMEOUT} from '../setup/constants.js'
import {expect} from '@playwright/test'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

test.describe('Hydrogen', () => {
  test('init creates a mock.shop storefront that builds', async ({cli}) => {
    test.setTimeout(TEST_TIMEOUT.long)

    // Outside this repository, so pnpm doesn't treat the storefront as part of the repository's
    // workspace. pnpm whatever the job's package manager: with npm, hydrogen init didn't finish within
    // 5 minutes on Windows, and the app tests already cover npm.
    const parentDir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-hydrogen-'))
    const storefrontDir = path.join(parentDir, 'storefront')

    try {
      const initResult = await cli.exec(
        [
          'hydrogen',
          'init',
          '--path',
          storefrontDir,
          '--mock-shop',
          '--language',
          'ts',
          '--styling',
          'none',
          '--markets',
          'none',
          '--no-shortcut',
          '--no-git',
          '--install-deps',
          '--package-manager',
          'pnpm',
        ],
        {timeout: CLI_TIMEOUT.long},
      )
      expect(
        initResult.exitCode,
        `hydrogen init failed:\nstdout: ${initResult.stdout}\nstderr: ${initResult.stderr}`,
      ).toBe(0)
      expect(fs.existsSync(path.join(storefrontDir, 'node_modules')), 'hydrogen init should install dependencies').toBe(
        true,
      )

      const buildResult = await cli.exec(['hydrogen', 'build', '--path', storefrontDir], {timeout: CLI_TIMEOUT.long})
      expect(
        buildResult.exitCode,
        `hydrogen build failed:\nstdout: ${buildResult.stdout}\nstderr: ${buildResult.stderr}`,
      ).toBe(0)
      expect(fs.existsSync(path.join(storefrontDir, 'dist')), 'hydrogen build should write dist').toBe(true)
    } finally {
      // Windows can hold files for a moment after the processes that used them exit.
      fs.rmSync(parentDir, {recursive: true, force: true, maxRetries: 10, retryDelay: 500})
    }
  })
})
