// dashboard.spec.ts runs this test in a separate Playwright run and reads that run's HTML report. The app
// name comes from the environment, so no source snippet in the report shows it.
import {createDashboardRequest, DevDashboardClient, type DashboardHttp} from '../../setup/dashboard.js'
import {expect, test} from '@playwright/test'
import {createServer} from 'node:http'

test('a teardown whose dashboard request fails', async () => {
  const server = createServer((request) => request.socket.destroy())
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('The test server has no port.')
    const http = await createDashboardRequest({cookies: [], origins: []})
    const local = (url: string) => url.replace('https://dev.shopify.com', `http://127.0.0.1:${address.port}`)
    const localHttp: DashboardHttp = {
      get: async (url, options) => http.get(local(url), options),
      delete: async (url, options) => http.delete(local(url), options),
    }

    const deletion = new DevDashboardClient(localHttp, '123').deleteApp({name: process.env.E2E_FIXTURE_APP_NAME!})

    await expect(deletion).rejects.toThrow('Dashboard request failed')
    // Like the teardown, log the failure, so that the report keeps the message.
    process.stdout.write(`app deletion failed: ${await deletion.catch((error: Error) => error.message)}\n`)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
