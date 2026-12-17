/* eslint-disable no-restricted-imports */
import {
  appInfo,
  appTestFixture as test,
  createApp,
  devDashboardAppUrl,
  functionBuild,
  functionRun,
  generateExtension,
} from '../setup/app.js'
import {teardownAll} from '../setup/teardown.js'
import {TEST_TIMEOUT} from '../setup/constants.js'
import {e2eAppName, requireEnv} from '../setup/env.js'
import {expect} from '@playwright/test'
import * as fs from 'fs'
import * as path from 'path'

const FUNCTION_NAME = 'e2e-discount'

// One cart line and every discount class, for the discount Function's cart lines target.
const DISCOUNT_INPUT = {
  cart: {lines: [{id: 'gid://shopify/CartLine/0', cost: {subtotalAmount: {amount: '10.0'}}}]},
  discount: {discountClasses: ['PRODUCT', 'ORDER', 'SHIPPING']},
}

test.describe('App functions', () => {
  test('builds and runs a discount Function, and app info lists it', async ({cli, env, dashboard}) => {
    test.setTimeout(TEST_TIMEOUT.long)
    requireEnv(env, 'orgId')

    const parentDir = fs.mkdtempSync(path.join(env.tempDir, 'app-'))
    const appName = e2eAppName('func')
    let appUrl: string | undefined

    try {
      const initResult = await createApp({cli, parentDir, name: appName, template: 'none', orgId: env.orgId})
      expect(initResult.exitCode, `createApp failed:\nstderr: ${initResult.stderr}`).toBe(0)
      const appDir = initResult.appDir
      appUrl = await devDashboardAppUrl({cli, appDir, orgId: env.orgId})

      const generateResult = await generateExtension({
        cli,
        appDir,
        name: FUNCTION_NAME,
        template: 'discount',
        flavor: 'typescript',
      })
      expect(
        generateResult.exitCode,
        `generateExtension failed:\nstdout: ${generateResult.stdout}\nstderr: ${generateResult.stderr}`,
      ).toBe(0)

      const functionDir = path.join(appDir, 'extensions', FUNCTION_NAME)
      const buildResult = await functionBuild({cli, appDir: functionDir})
      expect(
        buildResult.exitCode,
        `function build failed:\nstdout: ${buildResult.stdout}\nstderr: ${buildResult.stderr}`,
      ).toBe(0)

      const inputPath = path.join(parentDir, 'discount-input.json')
      fs.writeFileSync(inputPath, JSON.stringify(DISCOUNT_INPUT))
      const runResult = await functionRun({
        cli,
        appDir: functionDir,
        inputPath,
        exportName: 'cart-lines-discounts-generate-run',
      })
      expect(runResult.exitCode, `function run failed:\nstdout: ${runResult.stdout}\nstderr: ${runResult.stderr}`).toBe(
        0,
      )
      expect(runResult.stdout, 'function run should print the discount operations').toContain('operations')

      const info = await appInfo({cli, appDir})
      expect(info.allExtensions.map((extension) => extension.configuration.handle)).toContain(FUNCTION_NAME)
    } finally {
      // E2E_SKIP_TEARDOWN=1 skips teardown for debugging. Run cleanup scripts afterward.
      if (!process.env.E2E_SKIP_TEARDOWN) {
        fs.rmSync(parentDir, {recursive: true, force: true})
        await teardownAll({
          dashboard,
          appName,
          appUrl,
          orgId: env.orgId,
          workerIndex: env.workerIndex,
        })
      }
    }
  })
})
