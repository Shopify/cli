/* eslint-disable no-restricted-imports, no-restricted-globals -- the test reads the dev proxy directly */
import {appTestFixture as test, createApp, devDashboardAppUrl, generateExtension} from '../setup/app.js'
import {teardownAll} from '../setup/teardown.js'
import {E2E_STORES, CLI_TIMEOUT, TEST_TIMEOUT} from '../setup/constants.js'
import {e2eAppName, requireEnv} from '../setup/env.js'
import {expect} from '@playwright/test'
import * as fs from 'fs'
import * as path from 'path'

const ADMIN_ACTION = 'e2e-admin-action'

interface ExtensionsPayload {
  extensions: {handle: string; assets: {main: {url: string}}}[]
}

async function get(url: string): Promise<{status: number; contentType: string; body: string}> {
  const response = await fetch(url, {signal: AbortSignal.timeout(CLI_TIMEOUT.short)})
  return {status: response.status, contentType: response.headers.get('content-type') ?? '', body: await response.text()}
}

test.describe('App dev serves extensions', () => {
  test('dev builds the admin action and serves its bundle', async ({cli, env, dashboard}) => {
    const storeFqdn = env.storeFqdn || E2E_STORES.devServer
    test.setTimeout(TEST_TIMEOUT.long)
    requireEnv(env, 'orgId')

    const parentDir = fs.mkdtempSync(path.join(env.tempDir, 'app-'))
    const appName = e2eAppName('dext')
    let appUrl: string | undefined
    let appDir: string | undefined

    try {
      const initResult = await createApp({cli, parentDir, name: appName, template: 'none', orgId: env.orgId})
      expect(initResult.exitCode, `createApp failed:\nstderr: ${initResult.stderr}`).toBe(0)
      appDir = initResult.appDir
      appUrl = await devDashboardAppUrl({cli, appDir, orgId: env.orgId})

      const generateResult = await generateExtension({
        cli,
        appDir,
        name: ADMIN_ACTION,
        template: 'admin_action',
        flavor: 'preact',
      })
      expect(
        generateResult.exitCode,
        `generateExtension failed:\nstdout: ${generateResult.stdout}\nstderr: ${generateResult.stderr}`,
      ).toBe(0)

      const dev = await cli.spawn(['app', 'dev', '--path', appDir], {env: {CI: '', SHOPIFY_FLAG_STORE: storeFqdn}})

      try {
        await dev.waitForOutput('Ready, watching for changes in your app', CLI_TIMEOUT.long)

        // The bundle the admin loads for the action, through the dev proxy.
        const proxyPort = dev.getOutput().match(/Proxy server started on port (\d+)/)?.[1]
        expect(proxyPort, 'app dev should print the proxy port').toBeTruthy()
        const payload = await get(`http://localhost:${proxyPort}/extensions`)
        expect(payload.status, `GET /extensions failed:\n${payload.body}`).toBe(200)
        const adminAction = (JSON.parse(payload.body) as ExtensionsPayload).extensions.find(
          (extension) => extension.handle === ADMIN_ACTION,
        )
        expect(adminAction, `the dev server should list ${ADMIN_ACTION}:\n${payload.body}`).toBeDefined()
        const bundlePath = new URL(adminAction!.assets.main.url).pathname
        const bundle = await get(`http://localhost:${proxyPort}${bundlePath}`)
        expect(bundle.status, `GET ${bundlePath} failed:\n${bundle.body.slice(0, 500)}`).toBe(200)
        expect(bundle.contentType).toContain('javascript')
        expect(bundle.body.length).toBeGreaterThan(0)

        dev.sendKey('q')
        const exitCode = await dev.waitForExit(CLI_TIMEOUT.short)
        expect(exitCode, `dev exited with non-zero code. Output:\n${dev.getOutput()}`).toBe(0)
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error(`[dev extensions] Captured PTY output:\n${dev.getOutput()}`)
        throw error
      }
    } finally {
      // E2E_SKIP_TEARDOWN=1 skips teardown for debugging. Run cleanup scripts afterward.
      if (!process.env.E2E_SKIP_TEARDOWN) {
        await teardownAll({
          cli,
          dashboard,
          appName,
          appUrl,
          appDir,
          orgId: env.orgId,
          storeFqdn,
          workerIndex: env.workerIndex,
        })
        // Windows can hold files for a moment after dev's processes exit.
        fs.rmSync(parentDir, {recursive: true, force: true, maxRetries: 10, retryDelay: 500})
      }
    }
  })
})
