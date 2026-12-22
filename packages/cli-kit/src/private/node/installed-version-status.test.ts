import {checkInstalledVersionStatus, getCachedInstalledVersionDeprecated} from './installed-version-status.js'
import {getCLIVersionCacheKey} from './cli-version-cache.js'
import * as confStore from './conf-store.js'
import {CLI_KIT_VERSION} from '../../public/common/version.js'
import {inTemporaryDirectory} from '../../public/node/fs.js'
import {LocalStorage} from '../../public/node/local-storage.js'
import * as httpClient from '../../public/node/http.js'
import {SemVer} from 'semver'
import registryUrl from 'registry-url'
import registryAuthToken from 'registry-auth-token'
import {expect, test, vi} from 'vitest'
import {createServer, IncomingMessage, ServerResponse} from 'node:http'

vi.mock('registry-url')
vi.mock('registry-auth-token')

const versionPath = `/@shopify%2Fcli/${CLI_KIT_VERSION}`
const day = 24 * 60 * 60 * 1000
const minute = 60 * 1000

type Handler = (request: IncomingMessage, response: ServerResponse) => void

function respondWithJSON(body: object): Handler {
  return (_request, response) => {
    response.writeHead(200, {'content-type': 'application/json'})
    response.end(JSON.stringify(body))
  }
}

/**
 * Runs `run` against a local registry that answers every request with `handler`, and a cache in a temporary directory.
 */
async function withRegistry(
  handler: Handler,
  run: (context: {registry: string; requests: IncomingMessage[]}) => Promise<void>,
) {
  const requests: IncomingMessage[] = []
  const server = createServer((request, response) => {
    requests.push(request)
    handler(request, response)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected an HTTP server port.')
  const registry = `http://127.0.0.1:${address.port}/`
  vi.mocked(registryUrl).mockReturnValue(registry)
  try {
    await inTemporaryDirectory(async (directory) => {
      const storage = new LocalStorage<confStore.ConfSchema>({cwd: directory})
      const retrieve = confStore.cacheRetrieve
      const store = confStore.cacheStore
      const retrieveSpy = vi.spyOn(confStore, 'cacheRetrieve').mockImplementation((key) => retrieve(key, storage))
      const storeSpy = vi.spyOn(confStore, 'cacheStore').mockImplementation((key, value) => store(key, value, storage))
      try {
        await run({registry, requests})
      } finally {
        retrieveSpy.mockRestore()
        storeSpy.mockRestore()
      }
    })
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
  }
}

test('caches that the installed version is deprecated, sending the registry credentials', async () => {
  const token = 'synthetic-registry-token'
  vi.mocked(registryAuthToken).mockReturnValue({type: 'Bearer', token})
  const fetch = vi.spyOn(httpClient, 'fetch')
  await withRegistry(
    respondWithJSON({version: CLI_KIT_VERSION, deprecated: 'Upgrade to a newer version.'}),
    async ({registry, requests}) => {
      await checkInstalledVersionStatus()

      expect(getCachedInstalledVersionDeprecated()).toBe(true)
      expect(requests).toHaveLength(1)
      expect(requests[0]!.url).toBe(versionPath)
      expect(requests[0]!.headers.authorization).toBe(`Bearer ${token}`)
      expect(requests[0]!.headers.accept).toBe('application/json')
      expect(registryAuthToken).toHaveBeenCalledWith(registry, {recursive: true})
      expect(fetch).toHaveBeenCalledWith(
        `${registry}@shopify%2Fcli/${CLI_KIT_VERSION}`,
        expect.objectContaining({redirect: 'error'}),
        {useNetworkLevelRetry: false, useAbortSignal: true, timeoutMs: 3000},
      )
    },
  )
})

test.each([
  ['no deprecation message', {version: CLI_KIT_VERSION}],
  ['an empty deprecation message', {version: CLI_KIT_VERSION, deprecated: ''}],
  ['a deprecation field that is not a message', {version: CLI_KIT_VERSION, deprecated: true}],
])('caches that the installed version is not deprecated for %s', async (_kind, manifest) => {
  vi.mocked(registryAuthToken).mockReturnValue(undefined)
  await withRegistry(respondWithJSON(manifest), async ({requests}) => {
    await checkInstalledVersionStatus()

    expect(getCachedInstalledVersionDeprecated()).toBe(false)
    expect(requests[0]!.headers.authorization).toBeUndefined()
  })
})

test('reuses the cached status for 24 hours and looks it up again after it expires', async () => {
  await withRegistry(respondWithJSON({version: CLI_KIT_VERSION}), async ({requests}) => {
    const start = Date.now()
    const now = vi.spyOn(Date, 'now').mockReturnValue(start)
    await checkInstalledVersionStatus()

    now.mockReturnValue(start + day - 1)
    await checkInstalledVersionStatus()
    expect(getCachedInstalledVersionDeprecated()).toBe(false)
    expect(requests).toHaveLength(1)

    now.mockReturnValue(start + day)
    expect(getCachedInstalledVersionDeprecated()).toBeUndefined()
    await checkInstalledVersionStatus()
    expect(requests).toHaveLength(2)
    expect(getCachedInstalledVersionDeprecated()).toBe(false)
  })
})

test('fails silently and waits five minutes before looking the status up again', async () => {
  let failing = true
  const handler: Handler = (request, response) => {
    if (failing) {
      response.writeHead(503)
      response.end()
      return
    }
    respondWithJSON({version: CLI_KIT_VERSION, deprecated: 'Upgrade to a newer version.'})(request, response)
  }
  await withRegistry(handler, async ({requests}) => {
    const start = Date.now()
    const now = vi.spyOn(Date, 'now').mockReturnValue(start)
    await expect(checkInstalledVersionStatus()).resolves.toBeUndefined()
    expect(getCachedInstalledVersionDeprecated()).toBeUndefined()

    failing = false
    now.mockReturnValue(start + 5 * minute - 1)
    await checkInstalledVersionStatus()
    expect(requests).toHaveLength(1)
    expect(getCachedInstalledVersionDeprecated()).toBeUndefined()

    now.mockReturnValue(start + 5 * minute)
    await checkInstalledVersionStatus()
    expect(requests).toHaveLength(2)
    expect(getCachedInstalledVersionDeprecated()).toBe(true)
  })
})

test('looks the status up again when it was cached in the future, as after the system clock moves back', async () => {
  await withRegistry(respondWithJSON({version: CLI_KIT_VERSION}), async ({requests}) => {
    const start = Date.now()
    const now = vi.spyOn(Date, 'now').mockReturnValue(start + day)
    await checkInstalledVersionStatus()

    now.mockReturnValue(start)
    expect(getCachedInstalledVersionDeprecated()).toBeUndefined()
    await checkInstalledVersionStatus()
    expect(requests).toHaveLength(2)
    expect(getCachedInstalledVersionDeprecated()).toBe(false)
  })
})

test('a failure recorded in the future, as after the system clock moves back, does not hold off the lookup', async () => {
  let failing = true
  const handler: Handler = (request, response) => {
    if (failing) {
      response.writeHead(503)
      response.end()
      return
    }
    respondWithJSON({version: CLI_KIT_VERSION})(request, response)
  }
  await withRegistry(handler, async ({requests}) => {
    const start = Date.now()
    const now = vi.spyOn(Date, 'now').mockReturnValue(start + day)
    await checkInstalledVersionStatus()

    failing = false
    now.mockReturnValue(start)
    await checkInstalledVersionStatus()
    expect(requests).toHaveLength(2)
    expect(getCachedInstalledVersionDeprecated()).toBe(false)
  })
})

test("doesn't follow a redirect, which could send the registry credentials elsewhere", async () => {
  vi.mocked(registryAuthToken).mockReturnValue({type: 'Bearer', token: 'synthetic-registry-token'})
  const handler: Handler = (request, response) => {
    if (request.url === versionPath) {
      response.writeHead(302, {location: '/redirected'})
      response.end()
      return
    }
    respondWithJSON({version: CLI_KIT_VERSION, deprecated: 'Upgrade to a newer version.'})(request, response)
  }
  await withRegistry(handler, async ({requests}) => {
    await checkInstalledVersionStatus()

    expect(requests.map((request) => request.url)).toEqual([versionPath])
    expect(getCachedInstalledVersionDeprecated()).toBeUndefined()
  })
})

test.each([
  ['a new major', new SemVer(CLI_KIT_VERSION).inc('major').version],
  ['the running version', CLI_KIT_VERSION],
])(
  "doesn't look up the status when the cached latest release is %s, so no reminder needs it",
  async (_kind, latest) => {
    await withRegistry(respondWithJSON({version: CLI_KIT_VERSION}), async ({registry, requests}) => {
      confStore.cacheStore(getCLIVersionCacheKey(registry), latest)

      await checkInstalledVersionStatus()

      expect(requests).toHaveLength(0)
      expect(getCachedInstalledVersionDeprecated()).toBeUndefined()
    })
  },
)

test('looks up the status when the cached latest release is newer in the same major', async () => {
  await withRegistry(
    respondWithJSON({version: CLI_KIT_VERSION, deprecated: 'Upgrade.'}),
    async ({registry, requests}) => {
      confStore.cacheStore(getCLIVersionCacheKey(registry), new SemVer(CLI_KIT_VERSION).inc('minor').version)

      await checkInstalledVersionStatus()

      expect(requests).toHaveLength(1)
      expect(getCachedInstalledVersionDeprecated()).toBe(true)
    },
  )
})
