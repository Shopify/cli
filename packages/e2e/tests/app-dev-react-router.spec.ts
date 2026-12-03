/* eslint-disable no-restricted-imports, no-restricted-globals -- the test reads the dev GraphiQL server directly */
import {appTestFixture as test, createApp, devDashboardAppUrl} from '../setup/app.js'
import {ADMIN_API_VERSION} from '../setup/admin-api.js'
import {teardownAll} from '../setup/teardown.js'
import {E2E_STORES, CLI_TIMEOUT} from '../setup/constants.js'
import {e2eAppName, requireEnv} from '../setup/env.js'
import {expect} from '@playwright/test'
import {randomBytes} from 'crypto'
import * as fs from 'fs'
import * as path from 'path'

const SHOP_NAME_QUERY = 'query { shop { name } }'

test.describe('App dev with a React Router app', () => {
  test('dev runs the web commands, and app execute, GraphiQL and app logs reach the store', async ({
    cli,
    env,
    dashboard,
  }) => {
    const storeFqdn = env.storeFqdn || E2E_STORES.reactRouterDev
    // Creating the app installs its dependencies, and dev then runs its web commands.
    test.setTimeout(15 * 60_000)
    requireEnv(env, 'orgId')

    const parentDir = fs.mkdtempSync(path.join(env.tempDir, 'app-'))
    const appName = e2eAppName('rrdv')
    const graphiqlKey = randomBytes(16).toString('hex')
    const graphiqlPort = env.processEnv.SHOPIFY_FLAG_GRAPHIQL_PORT
    let appUrl: string | undefined
    let appDir: string | undefined

    try {
      // The TypeScript template runs its web commands with npx and npm, which app dev starts.
      const initResult = await createApp({
        cli,
        parentDir,
        name: appName,
        template: 'reactRouter',
        flavor: 'typescript',
        orgId: env.orgId,
      })
      expect(initResult.exitCode, `createApp failed:\nstdout: ${initResult.stdout}\nstderr: ${initResult.stderr}`).toBe(
        0,
      )
      appDir = initResult.appDir
      appUrl = await devDashboardAppUrl({cli, appDir, orgId: env.orgId})

      const dev = await cli.spawn(['app', 'dev', '--path', appDir], {
        env: {CI: '', SHOPIFY_FLAG_STORE: storeFqdn, SHOPIFY_FLAG_GRAPHIQL_KEY: graphiqlKey},
      })

      try {
        // `prisma generate` is the template's predev command.
        await dev.waitForOutput('Generated Prisma Client', CLI_TIMEOUT.long)
        await dev.waitForOutput('Ready, watching for changes in your app', CLI_TIMEOUT.long)

        const executeResult = await cli.exec([
          'app',
          'execute',
          '--query',
          SHOP_NAME_QUERY,
          '--store',
          storeFqdn,
          '--json',
          '--path',
          appDir,
        ])
        expect(
          executeResult.exitCode,
          `app execute failed:\nstdout: ${executeResult.stdout}\nstderr: ${executeResult.stderr}`,
        ).toBe(0)
        const shopName = JSON.parse(executeResult.stdout).data?.shop?.name
        expect(shopName, `app execute returned no shop name:\n${executeResult.stdout}`).toBeTruthy()

        const graphiqlUrl = `http://localhost:${graphiqlPort}/graphiql/graphql.json?key=${graphiqlKey}&api_version=${ADMIN_API_VERSION}`
        const graphiqlResponse = await fetch(graphiqlUrl, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({query: SHOP_NAME_QUERY}),
          signal: AbortSignal.timeout(CLI_TIMEOUT.short),
        })
        const graphiqlBody = await graphiqlResponse.text()
        expect(graphiqlResponse.status, `GraphiQL request failed:\n${graphiqlBody}`).toBe(200)
        expect(JSON.parse(graphiqlBody).data?.shop?.name).toBe(shopName)

        const logsResult = await cli.exec(['app', 'logs', '--json', '--limit', '5', '--path', appDir])
        expect(
          logsResult.exitCode,
          `app logs failed:\nstdout: ${logsResult.stdout}\nstderr: ${logsResult.stderr}`,
        ).toBe(0)
        expect(
          Array.isArray(JSON.parse(logsResult.stdout).logs),
          `app logs printed no logs list:\n${logsResult.stdout}`,
        ).toBe(true)

        dev.sendKey('q')
        const exitCode = await dev.waitForExit(CLI_TIMEOUT.short)
        expect(exitCode, `dev exited with non-zero code. Output:\n${dev.getOutput()}`).toBe(0)
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error(`[react-router dev] Captured PTY output:\n${dev.getOutput()}`)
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
