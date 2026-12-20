import {cliRegistryFetch} from './cli-registry-fetch.js'
import {expect, test, vi} from 'vitest'
import {createServer} from 'node:http'

vi.mock('registry-auth-token')

test.each(['/npm/private', '/npm/private/'])(
  'requests documents under the path of the registry %s',
  async (registryPath) => {
    const requestedPaths: string[] = []
    const server = createServer((request, response) => {
      requestedPaths.push(request.url ?? '')
      response.writeHead(200, {'content-type': 'application/json'})
      response.end('{}')
    })
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    try {
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Expected an HTTP server port.')
      const fetchFromRegistry = await cliRegistryFetch(`http://127.0.0.1:${address.port}${registryPath}`)

      await fetchFromRegistry('/latest', 'application/json')

      expect(requestedPaths).toEqual(['/npm/private/@shopify%2Fcli/latest'])
    } finally {
      server.closeAllConnections()
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    }
  },
)
