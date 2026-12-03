/* eslint-disable no-restricted-imports, no-restricted-globals -- the test reads the dev servers directly */
import {appTestFixture as test, createApp, devDashboardAppUrl, generateExtension} from '../setup/app.js'
import {teardownAll} from '../setup/teardown.js'
import {E2E_STORES, CLI_TIMEOUT, TEST_TIMEOUT} from '../setup/constants.js'
import {e2eAppName, requireEnv} from '../setup/env.js'
import {expect} from '@playwright/test'
import * as fs from 'fs'
import * as path from 'path'

const ADMIN_ACTION = 'e2e-admin-action'
const THEME_EXTENSION = 'e2e-theme-ext'
const READY_MESSAGE = 'Ready, watching for changes in your app'
const PASSWORD_PROMPT = 'store password'

interface ExtensionsPayload {
  extensions: {handle: string; assets: {main: {url: string}}}[]
}

async function fetchOk(url: string): Promise<{status: number; contentType: string; body: string}> {
  const response = await fetch(url, {signal: AbortSignal.timeout(CLI_TIMEOUT.short)})
  return {status: response.status, contentType: response.headers.get('content-type') ?? '', body: await response.text()}
}

test.describe('App dev serves extensions', () => {
  test('dev builds and serves the admin action and the theme app extension preview', async ({cli, env, dashboard}) => {
    const storeFqdn = env.storeFqdn || E2E_STORES.devServer
    test.setTimeout(TEST_TIMEOUT.long)
    requireEnv(env, 'orgId')

    const parentDir = fs.mkdtempSync(path.join(env.tempDir, 'app-'))
    const appName = e2eAppName('dext')
    const themeExtensionPort = env.processEnv.SHOPIFY_FLAG_THEME_APP_EXTENSION_PORT
    let appUrl: string | undefined
    let appDir: string | undefined

    try {
      const initResult = await createApp({cli, parentDir, name: appName, template: 'none', orgId: env.orgId})
      expect(initResult.exitCode, `createApp failed:\nstderr: ${initResult.stderr}`).toBe(0)
      appDir = initResult.appDir
      appUrl = await devDashboardAppUrl({cli, appDir, orgId: env.orgId})

      for (const extension of [
        {name: ADMIN_ACTION, template: 'admin_action', flavor: 'preact'},
        {name: THEME_EXTENSION, template: 'theme_app_extension'},
      ]) {
        // eslint-disable-next-line no-await-in-loop
        const result = await generateExtension({cli, appDir, ...extension})
        expect(
          result.exitCode,
          `generateExtension "${extension.name}" failed:\nstdout: ${result.stdout}\nstderr: ${result.stderr}`,
        ).toBe(0)
      }

      const dev = await cli.spawn(['app', 'dev', '--path', appDir], {env: {CI: '', SHOPIFY_FLAG_STORE: storeFqdn}})

      try {
        // The theme app extension preview asks for the storefront password of a protected store.
        const waiting = new AbortController()
        const ready = dev
          .waitForOutput(READY_MESSAGE, {timeoutMs: CLI_TIMEOUT.long, signal: waiting.signal})
          .then(() => 'ready' as const)
        const passwordPrompt = dev
          .waitForOutput(PASSWORD_PROMPT, {timeoutMs: CLI_TIMEOUT.long, signal: waiting.signal})
          .then(() => 'password' as const)
        ready.catch(() => {})
        passwordPrompt.catch(() => {})
        const first = await Promise.race([ready, passwordPrompt]).finally(() => waiting.abort())
        expect(first, `app dev asked for the storefront password of ${storeFqdn}`).toBe('ready')

        // The admin action's bundle, through the dev proxy, as the admin loads it.
        const proxyPort = dev.getOutput().match(/Proxy server started on port (\d+)/)?.[1]
        expect(proxyPort, 'app dev should print the proxy port').toBeTruthy()
        const payload = await fetchOk(`http://localhost:${proxyPort}/extensions`)
        expect(payload.status, `GET /extensions failed:\n${payload.body}`).toBe(200)
        const adminAction = (JSON.parse(payload.body) as ExtensionsPayload).extensions.find(
          (extension) => extension.handle === ADMIN_ACTION,
        )
        expect(adminAction, `the dev server should list ${ADMIN_ACTION}:\n${payload.body}`).toBeDefined()
        const bundlePath = new URL(adminAction!.assets.main.url).pathname
        const bundle = await fetchOk(`http://localhost:${proxyPort}${bundlePath}`)
        expect(bundle.status, `GET ${bundlePath} failed:\n${bundle.body.slice(0, 500)}`).toBe(200)
        expect(bundle.contentType).toContain('javascript')
        expect(bundle.body.length).toBeGreaterThan(0)

        // The theme app extension preview server.
        const preview = await fetchOk(`http://127.0.0.1:${themeExtensionPort}/`)
        expect(preview.status, `GET the theme app extension preview failed:\n${preview.body.slice(0, 500)}`).toBe(200)
        expect(preview.contentType).toContain('text/html')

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
        fs.rmSync(parentDir, {recursive: true, force: true})
      }
    }
  })
})
