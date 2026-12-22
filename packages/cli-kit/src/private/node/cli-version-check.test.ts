import * as cliVersionCheck from './cli-version-check.js'
import {checkForCLIVersions, getCachedCurrentMajorCLIVersion} from './cli-version-check.js'
import {
  cliNodeRangeCacheValue,
  getCachedCLIVersion,
  getCLINodeRangeCacheKey,
  getCLIUpgradeTargetCacheKey,
  getCLIVersionCachedSince,
  getCLIVersionCacheKey,
  hasCachedCLINodeRange,
  resolveCLIRegistry,
} from './cli-version-cache.js'
import * as confStore from './conf-store.js'
import {runsUnattended} from './context/unattended.js'
import {CLI_KIT_VERSION} from '../../public/common/version.js'
import {inTemporaryDirectory} from '../../public/node/fs.js'
import {LocalStorage} from '../../public/node/local-storage.js'
import {checkForNewVersionInBackground} from '../../public/node/hooks/prerun.js'
import {upgradeCLI, versionToAutoUpgrade, warnIfUpgradeAvailable} from '../../public/node/upgrade.js'
import {checkForCachedNewVersion, checkForNewVersion} from '../../public/node/node-package-manager.js'
import * as httpClient from '../../public/node/http.js'
import * as isGlobal from '../../public/node/is-global.js'
import * as system from '../../public/node/system.js'
import {mockAndCaptureOutput} from '../../public/node/testing/output.js'
import {globalCLIVersion, isPreReleaseVersion} from '../../public/node/version.js'
import {SemVer} from 'semver'
import registryUrl from 'registry-url'
import registryAuthToken from 'registry-auth-token'
import {http, HttpResponse, HttpHandler} from 'msw'
import {setupServer} from 'msw/node'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'
import {createServer} from 'node:http'

vi.mock('registry-url')
vi.mock('registry-auth-token')
vi.mock('./context/unattended.js', () => ({runsUnattended: vi.fn(() => false)}))
vi.mock('../../public/node/version.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../public/node/version.js')>()),
  isPreReleaseVersion: vi.fn(() => false),
  globalCLIVersion: vi.fn(),
}))

const currentMajorRange = `${new SemVer(CLI_KIT_VERSION).major}.x`
const currentMajorVersion = new SemVer(CLI_KIT_VERSION).inc('patch').version
const nextMajorVersion = new SemVer(CLI_KIT_VERSION).inc('major').version
const prereleaseVersion = `${new SemVer(CLI_KIT_VERSION).inc('minor').version}-rc.1`
const metadata = {
  'dist-tags': {latest: nextMajorVersion},
  versions: Object.fromEntries(
    [CLI_KIT_VERSION, currentMajorVersion, prereleaseVersion, nextMajorVersion].map((version) => [version, {version}]),
  ),
}
const latestCacheKey = getCLIVersionCacheKey('https://registry.npmjs.org/')
const currentMajorCacheKey = getCLIUpgradeTargetCacheKey('https://registry.npmjs.org/', currentMajorRange)
const nodeRangeCacheKey = getCLINodeRangeCacheKey('https://registry.npmjs.org/')

beforeEach(() => {
  vi.stubEnv('SHOPIFY_CLI_FORCE_AUTO_UPGRADE', undefined)
  vi.mocked(registryUrl).mockReturnValue('https://registry.npmjs.org/')
  vi.spyOn(confStore, 'getAutoUpgradeEnabled').mockReturnValue(true)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

async function withCache(run: (storage: LocalStorage<confStore.ConfSchema>) => Promise<void>) {
  await resolveCLIRegistry()
  await inTemporaryDirectory(async (directory) => {
    const storage = new LocalStorage<confStore.ConfSchema>({cwd: directory})
    const retrieve = confStore.cacheRetrieve
    const store = confStore.cacheStore
    const repopulate = confStore.cacheRetrieveOrRepopulate
    const retrieveSpy = vi.spyOn(confStore, 'cacheRetrieve').mockImplementation((key) => retrieve(key, storage))
    const storeSpy = vi.spyOn(confStore, 'cacheStore').mockImplementation((key, value) => store(key, value, storage))
    const repopulateSpy = vi
      .spyOn(confStore, 'cacheRetrieveOrRepopulate')
      .mockImplementation((key, populate, timeout) => repopulate(key, populate, timeout, storage))
    // Prerun starts a lookup without waiting for it. One that outlived its test would read the real cache, fetch from
    // the real registry, and hand its result to a later test that joins it while it is in flight.
    const lookups: Promise<unknown>[] = []
    const startLookup = cliVersionCheck.checkForCLIVersions
    const lookupSpy = vi.spyOn(cliVersionCheck, 'checkForCLIVersions').mockImplementation((options) => {
      const lookup = startLookup(options)
      lookups.push(lookup)
      return lookup
    })
    try {
      await run(storage)
    } finally {
      await Promise.all(lookups)
      lookupSpy.mockRestore()
      retrieveSpy.mockRestore()
      storeSpy.mockRestore()
      repopulateSpy.mockRestore()
    }
  })
}

// A registry that doesn't serve the latest release's manifest, so lookups read the metadata of every release. Put it
// before a catch-all handler that answers with that metadata.
const latestManifestNotServed = http.get(/\/@shopify%2Fcli\/latest$/, () => new HttpResponse(null, {status: 404}))

async function withRegistry(handler: HttpHandler, run: (storage: LocalStorage<confStore.ConfSchema>) => Promise<void>) {
  const server = setupServer(latestManifestNotServed, handler)
  server.listen({onUnhandledRequest: 'error'})
  try {
    await withCache(run)
  } finally {
    server.close()
  }
}

test.each(['missing', 'expired'])(
  'postrun skips the %s cache without waiting for the prerun lookup',
  async (cacheState) => {
    let requests = 0
    let releaseRequest!: () => void
    const requestCanFinish = new Promise<void>((resolve) => {
      releaseRequest = resolve
    })
    await withRegistry(
      http.get('https://registry.npmjs.org/*', async () => {
        requests += 1
        await requestCanFinish
        return HttpResponse.json(metadata)
      }),
      async (storage) => {
        try {
          if (cacheState === 'expired') {
            confStore.cacheStore(currentMajorCacheKey, currentMajorVersion)
            const cache = storage.get('cache')!
            cache[currentMajorCacheKey]!.timestamp -= 24 * 60 * 60 * 1000 + 1
            storage.set('cache', cache)
          }
          await checkForNewVersionInBackground()
          await vi.waitFor(() => expect(requests).toBe(1))
          expect(versionToAutoUpgrade()).toBeUndefined()
          releaseRequest()

          await checkForCLIVersions()
          expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
          expect(requests).toBe(1)
          expect(storage.get('cache')?.[latestCacheKey]?.value).toBe(nextMajorVersion)
          expect(storage.get('cache')?.[currentMajorCacheKey]?.value).toBe(currentMajorVersion)
        } finally {
          releaseRequest()
          await checkForCLIVersions()
        }
      },
    )
  },
)

test('reuses both caches for 24 hours and refreshes them with one request after expiry', async () => {
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json(metadata)
    }),
    async (storage) => {
      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: nextMajorVersion,
        currentMajor: currentMajorVersion,
      })
      const populatedAt = storage.get('cache')![currentMajorCacheKey]!.timestamp
      const now = vi.spyOn(Date, 'now').mockReturnValue(populatedAt + 23 * 60 * 60 * 1000)
      await checkForNewVersionInBackground()
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
      expect(requests).toBe(1)

      now.mockReturnValue(populatedAt + 24 * 60 * 60 * 1000 + 1)
      await checkForNewVersionInBackground()
      expect(versionToAutoUpgrade()).toBeUndefined()
      await checkForCLIVersions()
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
      expect(requests).toBe(2)
    },
  )
})

test('ignores versions cached in the future, as after the system clock moves back, and looks them up again', async () => {
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json(metadata)
    }),
    async () => {
      const now = Date.now()
      const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 24 * 60 * 60 * 1000)
      await checkForCLIVersions()
      clock.mockReturnValue(now)

      expect(versionToAutoUpgrade()).toBeUndefined()
      expect(checkForCachedNewVersion('@shopify/cli', CLI_KIT_VERSION)).toBeUndefined()
      expect(hasCachedCLINodeRange(nextMajorVersion)).toBe(false)
      await checkForCLIVersions()
      expect(requests).toBe(2)
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
    },
  )
})

test('excludes a deprecated higher stable release after latest is moved back', async () => {
  const deprecatedVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () =>
      HttpResponse.json({
        'dist-tags': {latest: currentMajorVersion},
        versions: {
          [currentMajorVersion]: {version: currentMajorVersion},
          [deprecatedVersion]: {version: deprecatedVersion, deprecated: 'Broken release; do not install'},
        },
      }),
    ),
    async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: currentMajorVersion,
        currentMajor: currentMajorVersion,
      })
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
    },
  )
})

test('does not select a higher stable release in the current major than the latest dist-tag', async () => {
  const rolledBackVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () =>
      HttpResponse.json({
        'dist-tags': {latest: currentMajorVersion},
        versions: {
          [currentMajorVersion]: {version: currentMajorVersion},
          [rolledBackVersion]: {version: rolledBackVersion},
        },
      }),
    ),
    async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: currentMajorVersion,
        currentMajor: currentMajorVersion,
      })
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
    },
  )
})

test('does not select a release whose engines exclude the running Node version', async () => {
  const unsupportedVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () =>
      HttpResponse.json({
        'dist-tags': {latest: unsupportedVersion},
        versions: {
          [currentMajorVersion]: {version: currentMajorVersion, engines: {node: `>=${process.versions.node}`}},
          [unsupportedVersion]: {version: unsupportedVersion, engines: {node: `>${process.versions.node}`}},
        },
      }),
    ),
    async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: unsupportedVersion,
        currentMajor: currentMajorVersion,
        latestNodeRange: `>${process.versions.node}`,
        latestExcludesRunningNode: true,
      })
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
    },
  )
})

test('keeps a release that declares no engines eligible', async () => {
  const newerVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () =>
      HttpResponse.json({
        'dist-tags': {latest: newerVersion},
        versions: {
          [currentMajorVersion]: {version: currentMajorVersion, engines: {node: `>=${process.versions.node}`}},
          [newerVersion]: {version: newerVersion},
        },
      }),
    ),
    async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({latest: newerVersion, currentMajor: newerVersion})
      expect(versionToAutoUpgrade()).toBe(newerVersion)
    },
  )
})

async function withLatestRelease(
  latestRelease: object,
  packageMetadata: object,
  run: (requests: {latestRelease: number; packageMetadata: number}) => Promise<void>,
) {
  const requests = {latestRelease: 0, packageMetadata: 0}
  const server = setupServer(
    http.get(/\/@shopify%2Fcli\/latest$/, () => {
      requests.latestRelease += 1
      return HttpResponse.json(latestRelease)
    }),
    http.get('https://registry.npmjs.org/*', () => {
      requests.packageMetadata += 1
      return HttpResponse.json(packageMetadata)
    }),
  )
  server.listen({onUnhandledRequest: 'error'})
  try {
    await withCache(() => run(requests))
  } finally {
    server.close()
  }
}

test('reads only the latest release when it is the upgrade target', async () => {
  const latestRelease = {version: currentMajorVersion, engines: {node: `>=${process.versions.node}`}}
  await withLatestRelease(latestRelease, metadata, async (requests) => {
    await expect(checkForCLIVersions()).resolves.toEqual({
      latest: currentMajorVersion,
      currentMajor: currentMajorVersion,
      latestNodeRange: `>=${process.versions.node}`,
      latestExcludesRunningNode: false,
    })
    expect(requests).toEqual({latestRelease: 1, packageMetadata: 0})
    expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
  })
})

test.each([
  ['is deprecated', {version: new SemVer(CLI_KIT_VERSION).inc('minor').version, deprecated: 'Broken release'}],
  ['is in a newer major', {version: nextMajorVersion}],
  [
    'needs a newer Node',
    {version: new SemVer(CLI_KIT_VERSION).inc('minor').version, engines: {node: `>${process.versions.node}`}},
  ],
])('reads every release to find the upgrade target when the latest release %s', async (_reason, latestRelease) => {
  const packageMetadata = {
    'dist-tags': {latest: latestRelease.version},
    versions: {[currentMajorVersion]: {version: currentMajorVersion}, [latestRelease.version]: latestRelease},
  }
  await withLatestRelease(latestRelease, packageMetadata, async (requests) => {
    await expect(checkForCLIVersions()).resolves.toMatchObject({
      latest: latestRelease.version,
      currentMajor: currentMajorVersion,
    })
    expect(requests).toEqual({latestRelease: 1, packageMetadata: 1})
  })
})

test('reads every release when the registry does not serve the latest release', async () => {
  let packageMetadataRequests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      packageMetadataRequests += 1
      return HttpResponse.json(metadata)
    }),
    async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: nextMajorVersion,
        currentMajor: currentMajorVersion,
      })
      expect(packageMetadataRequests).toBe(1)
    },
  )
})

test('sends the scoped registry authentication with the latest release request', async () => {
  vi.mocked(registryUrl).mockReturnValue('https://npm.example.com/scoped/')
  vi.mocked(registryAuthToken).mockReturnValue({type: 'Bearer', token: 'test-token'})
  let authorization: string | null = null
  const server = setupServer(
    http.get('https://npm.example.com/scoped/@shopify%2Fcli/latest', ({request}) => {
      authorization = request.headers.get('authorization')
      return HttpResponse.json({version: currentMajorVersion})
    }),
  )
  server.listen({onUnhandledRequest: 'error'})
  try {
    await withCache(async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: currentMajorVersion,
        currentMajor: currentMajorVersion,
      })
      expect(authorization).toBe('Bearer test-token')
    })
  } finally {
    server.close()
  }
})

test('ignores the current-major target that a CLI without the Node check cached', async () => {
  const unsupportedVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json({
        'dist-tags': {latest: unsupportedVersion},
        versions: {
          [currentMajorVersion]: {version: currentMajorVersion, engines: {node: `>=${process.versions.node}`}},
          [unsupportedVersion]: {version: unsupportedVersion, engines: {node: `>${process.versions.node}`}},
        },
      })
    }),
    async () => {
      // An older CLI on the same machine, such as one that a project pins, caches its unchecked pick here.
      confStore.cacheStore(latestCacheKey, unsupportedVersion)
      confStore.cacheStore(getCLIVersionCacheKey('https://registry.npmjs.org/', currentMajorRange), unsupportedVersion)
      expect(getCachedCurrentMajorCLIVersion()).toBeUndefined()
      expect(versionToAutoUpgrade()).toBeUndefined()

      await checkForNewVersionInBackground()
      await checkForCLIVersions()
      expect(requests).toBe(1)
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
    },
  )
})

test('picks the current-major target again after a switch to a Node version that the cached one excludes', async () => {
  const newerVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
  const runningNode = Object.getOwnPropertyDescriptor(process, 'version')!
  const useNode = (version: string) => Object.defineProperty(process, 'version', {...runningNode, value: version})
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json({
        'dist-tags': {latest: newerVersion},
        versions: {
          [currentMajorVersion]: {version: currentMajorVersion},
          [newerVersion]: {version: newerVersion, engines: {node: '>=24.5.0'}},
        },
      })
    }),
    async () => {
      try {
        useNode('v24.5.0')
        await checkForCLIVersions()
        expect(versionToAutoUpgrade()).toBe(newerVersion)

        useNode('v24.4.0')
        expect(versionToAutoUpgrade()).toBeUndefined()
        await checkForCLIVersions()
        expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
        expect(requests).toBe(2)
      } finally {
        Object.defineProperty(process, 'version', runningNode)
      }
    },
  )
})

test('caches the Node range that the latest release needs with the versions', async () => {
  const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json({
        'dist-tags': {latest},
        versions: {[latest]: {version: latest, engines: {node: '>=22.20.0'}}},
      })
    }),
    async () => {
      const versions = {latest, currentMajor: latest, latestNodeRange: '>=22.20.0', latestExcludesRunningNode: false}
      await expect(checkForCLIVersions()).resolves.toEqual(versions)
      await expect(checkForCLIVersions()).resolves.toEqual(versions)
      expect(requests).toBe(1)
    },
  )
})

const nodeRangesWithUnprintableCharacters = [
  ['an escape sequence', '>=99.0.0\u001b[0m'],
  ['a carriage return', '>=99.0.0\r<100.0.0'],
  ['a line separator', '>=99.0.0\u2028<100.0.0'],
  ['a paragraph separator', '>=99.0.0\u2029<100.0.0'],
]

// Node ranges that aren't valid to print. None of them admits the running Node.
const unprintableNodeRanges = [
  ["words that semver can't parse", '>=99.0.0 or later'],
  ...nodeRangesWithUnprintableCharacters,
]

function metadataWithLatestNodeRange(latest: string, nodeRange: string) {
  return {
    'dist-tags': {latest},
    versions: {
      [currentMajorVersion]: {version: currentMajorVersion},
      [latest]: {version: latest, engines: {node: nodeRange}},
    },
  }
}

test.each(unprintableNodeRanges)(
  'returns no Node range for a latest release whose range holds %s, but says that it excludes this Node, fresh or cached',
  async (_kind, nodeRange) => {
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    let requests = 0
    await withRegistry(
      http.get('https://registry.npmjs.org/*', () => {
        requests += 1
        return HttpResponse.json(metadataWithLatestNodeRange(latest, nodeRange))
      }),
      async () => {
        const versions = {latest, currentMajor: currentMajorVersion, latestExcludesRunningNode: true}
        await expect(checkForCLIVersions()).resolves.toEqual(versions)
        await expect(checkForCLIVersions()).resolves.toEqual(versions)
        expect(requests).toBe(1)
      },
    )
  },
)

test.each(nodeRangesWithUnprintableCharacters)(
  "tells a project's local CLI to upgrade Node first, without printing a cached Node range that holds %s",
  async (_kind, nodeRange) => {
    vi.mocked(confStore.getAutoUpgradeEnabled).mockReturnValue(false)
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    const output = mockAndCaptureOutput()
    output.clear()
    await withCache(async (storage) => {
      const runAtMinimumInterval = confStore.runAtMinimumInterval
      const intervalSpy = vi
        .spyOn(confStore, 'runAtMinimumInterval')
        .mockImplementation((key, timeout, task) => runAtMinimumInterval(key, timeout, task, storage))
      try {
        confStore.cacheStore(latestCacheKey, latest)
        confStore.cacheStore(nodeRangeCacheKey, cliNodeRangeCacheValue(latest, nodeRange))

        await warnIfUpgradeAvailable()

        // The range excludes the running Node, so a project's CLI is told to upgrade Node first, without the range.
        expect(output.warn()).toContain(
          `Shopify CLI ${latest} doesn't support Node ${process.versions.node}. Upgrade Node, then run`,
        )
        expect(output.warn()).not.toContain('>=99.0.0')
      } finally {
        intervalSpy.mockRestore()
      }
    })
  },
)

// Has `shopify upgrade` upgrade a global npm installation without running npm, and find `installedVersion` installed.
function upgradeGlobalNpmInstallation(installedVersion: string) {
  // Tests run in development mode, where `shopify upgrade` skips.
  vi.stubEnv('SHOPIFY_CLI_ENV', undefined)
  vi.spyOn(isGlobal, 'currentProcessIsGlobal').mockReturnValue(true)
  vi.spyOn(isGlobal, 'inferPackageManagerForGlobalCLI').mockReturnValue('npm')
  vi.mocked(globalCLIVersion).mockResolvedValue(installedVersion)
  return vi.spyOn(system, 'exec').mockResolvedValue(undefined)
}

test.each(unprintableNodeRanges)(
  '`shopify upgrade` installs the newest release that supports this Node instead of a latest release whose range holds %s',
  async (_kind, nodeRange) => {
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    const output = mockAndCaptureOutput()
    output.clear()
    await withRegistry(
      http.get('https://registry.npmjs.org/*', () => HttpResponse.json(metadataWithLatestNodeRange(latest, nodeRange))),
      async () => {
        const exec = upgradeGlobalNpmInstallation(currentMajorVersion)

        await upgradeCLI()

        expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', `@shopify/cli@${currentMajorVersion}`], {
          stdio: 'inherit',
        })
        expect(output.info()).toContain(
          `Version ${latest} doesn't support Node ${process.versions.node}. Upgrading to ${currentMajorVersion}`,
        )
        expect(output.info()).not.toContain('>=99.0.0')
      },
    )
  },
)

test.each(unprintableNodeRanges)(
  '`shopify upgrade` falls back to the cached lookup, and still skips a latest release whose range holds %s, when the registry fails',
  async (_kind, nodeRange) => {
    const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
    let registryFails = false
    await withRegistry(
      http.get('https://registry.npmjs.org/*', () =>
        registryFails
          ? new HttpResponse(null, {status: 503})
          : HttpResponse.json(metadataWithLatestNodeRange(latest, nodeRange)),
      ),
      async () => {
        await checkForCLIVersions()
        registryFails = true
        const exec = upgradeGlobalNpmInstallation(currentMajorVersion)

        await upgradeCLI()

        expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', `@shopify/cli@${currentMajorVersion}`], {
          stdio: 'inherit',
        })
      },
    )
  },
)

test('looks the versions up again once another lookup caches a new latest release without its Node range', async () => {
  const latest = new SemVer(CLI_KIT_VERSION).inc('minor').version
  const refreshedLatest = new SemVer(latest).inc('patch').version
  let publishedLatest = latest
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json({
        'dist-tags': {latest: publishedLatest},
        versions: {
          [latest]: {version: latest, engines: {node: '>=0.10.0'}},
          [refreshedLatest]: {version: refreshedLatest, engines: {node: '>=0.12.0'}},
        },
      })
    }),
    async () => {
      await checkForCLIVersions()
      // An older CLI, or the generic latest-version lookup, refreshes the same entry and caches no Node range.
      publishedLatest = refreshedLatest
      confStore.cacheStore(latestCacheKey, refreshedLatest)

      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: refreshedLatest,
        currentMajor: refreshedLatest,
        latestNodeRange: '>=0.12.0',
        latestExcludesRunningNode: false,
      })
      expect(requests).toBe(2)
    },
  )
})

test('a refresh looks the versions up again despite a fresh cache or a recent failure', async () => {
  const floorRaise = new SemVer(CLI_KIT_VERSION).inc('minor').version
  const refreshed = {
    latest: floorRaise,
    currentMajor: currentMajorVersion,
    latestNodeRange: `>${process.versions.node}`,
    latestExcludesRunningNode: true,
  }
  let publishedLatest = currentMajorVersion
  let registryFails = false
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      if (registryFails) return new HttpResponse(null, {status: 503})
      return HttpResponse.json({
        'dist-tags': {latest: publishedLatest},
        versions: {
          [currentMajorVersion]: {version: currentMajorVersion},
          [floorRaise]: {version: floorRaise, engines: {node: `>${process.versions.node}`}},
        },
      })
    }),
    async () => {
      await checkForCLIVersions()
      // A release that raises the Node floor ships after the cached lookup.
      publishedLatest = floorRaise
      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: currentMajorVersion,
        currentMajor: currentMajorVersion,
      })
      expect(requests).toBe(1)

      await expect(checkForCLIVersions({refresh: true})).resolves.toEqual(refreshed)
      expect(requests).toBe(2)

      registryFails = true
      await expect(checkForCLIVersions({refresh: true})).resolves.toEqual({})
      // A failed refresh leaves the cached lookup for a manual upgrade to fall back on.
      await expect(checkForCLIVersions()).resolves.toEqual(refreshed)
      expect(requests).toBe(3)
      registryFails = false
      await expect(checkForCLIVersions({refresh: true})).resolves.toEqual(refreshed)
      expect(requests).toBe(4)
    },
  )
})

test('after a Node switch and a failed refresh, the cached latest release and its Node range stay readable', async () => {
  const floorRaise = new SemVer(CLI_KIT_VERSION).inc('minor').version
  const runningNode = Object.getOwnPropertyDescriptor(process, 'version')!
  const useNode = (version: string) => Object.defineProperty(process, 'version', {...runningNode, value: version})
  let registryFails = false
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      if (registryFails) return new HttpResponse(null, {status: 503})
      return HttpResponse.json({
        'dist-tags': {latest: floorRaise},
        versions: {
          [currentMajorVersion]: {version: currentMajorVersion},
          [floorRaise]: {version: floorRaise, engines: {node: '>=24.5.0'}},
        },
      })
    }),
    async () => {
      try {
        useNode('v24.5.0')
        await checkForCLIVersions()
        // The same user switches to an older Node, where only an older CLI's unchecked pick is cached as a target.
        useNode('v24.4.0')
        confStore.cacheStore(getCLIVersionCacheKey('https://registry.npmjs.org/', currentMajorRange), floorRaise)
        registryFails = true
        await expect(checkForCLIVersions({refresh: true})).resolves.toEqual({})

        await expect(checkForCLIVersions()).resolves.toEqual({})
        await expect(checkForCLIVersions({includeCurrentMajor: false})).resolves.toEqual({
          latest: floorRaise,
          latestNodeRange: '>=24.5.0',
          latestExcludesRunningNode: true,
        })
      } finally {
        Object.defineProperty(process, 'version', runningNode)
      }
    },
  )
})

test('public ranged checks cannot seed or overwrite the vetted auto-upgrade target with a deprecated release', async () => {
  const deprecatedVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json({
        name: '@shopify/cli',
        'dist-tags': {latest: currentMajorVersion},
        versions: {
          [currentMajorVersion]: {name: '@shopify/cli', version: currentMajorVersion},
          [deprecatedVersion]: {
            name: '@shopify/cli',
            version: deprecatedVersion,
            deprecated: 'Broken release; do not install',
          },
        },
      })
    }),
    async () => {
      const options = {versionRange: currentMajorRange, cacheExpiryInHours: 24}
      await expect(checkForNewVersion('@shopify/cli', CLI_KIT_VERSION, options)).resolves.toBe(deprecatedVersion)
      expect(versionToAutoUpgrade()).toBeUndefined()

      await checkForCLIVersions()
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
      await expect(checkForNewVersion('@shopify/cli', CLI_KIT_VERSION, options)).resolves.toBe(deprecatedVersion)
      await expect(
        checkForNewVersion('@shopify/cli', CLI_KIT_VERSION, {versionRange: currentMajorRange}),
      ).resolves.toBe(deprecatedVersion)
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
      expect(requests).toBe(3)
    },
  )
})

test.each([
  ['answers', 200, CLI_KIT_VERSION],
  ['fails', 404, undefined],
] as const)(
  'gives the latest release that a lookup cached after it started only when the registry %s, not one that an earlier lookup cached',
  async (_outcome, status, cachedSinceLookup) => {
    await withRegistry(
      http.get('https://registry.npmjs.org/*', () =>
        status === 200
          ? HttpResponse.json({
              name: '@shopify/cli',
              'dist-tags': {latest: CLI_KIT_VERSION},
              versions: {[CLI_KIT_VERSION]: {name: '@shopify/cli', version: CLI_KIT_VERSION}},
            })
          : new HttpResponse(null, {status}),
      ),
      async (storage) => {
        // Given: an earlier lookup cached the latest release an hour ago
        confStore.cacheStore(latestCacheKey, CLI_KIT_VERSION)
        const cache = storage.get('cache')!
        cache[latestCacheKey]!.timestamp -= 60 * 60 * 1000
        storage.set('cache', cache)
        const lookupStartedAt = Date.now()

        // When: the lookup asks the registry, as `shopify upgrade` does with a minimum release age
        const newerVersion = await checkForNewVersion('@shopify/cli', CLI_KIT_VERSION, {cacheExpiryInHours: 0})

        // Then: the earlier entry is still fresh, but only an answer cached the latest release again
        expect(newerVersion).toBeUndefined()
        expect(getCachedCLIVersion()).toBe(CLI_KIT_VERSION)
        expect(getCLIVersionCachedSince(lookupStartedAt)).toBe(cachedSinceLookup)
      },
    )
  },
)

test('caches a successful lookup even when no current-major update is available', async () => {
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json({
        'dist-tags': {latest: CLI_KIT_VERSION},
        versions: {[CLI_KIT_VERSION]: {version: CLI_KIT_VERSION}},
      })
    }),
    async () => {
      await checkForCLIVersions()
      expect(versionToAutoUpgrade()).toBeUndefined()
      await checkForNewVersionInBackground()
      expect(versionToAutoUpgrade()).toBeUndefined()
      expect(requests).toBe(1)
    },
  )
})

test('backs off failed lookups for five minutes without discarding cached versions', async () => {
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return requests === 1 ? new HttpResponse(null, {status: 503}) : HttpResponse.json(metadata)
    }),
    async (storage) => {
      confStore.cacheStore(latestCacheKey, CLI_KIT_VERSION)
      await checkForCLIVersions()
      expect(versionToAutoUpgrade()).toBeUndefined()
      await checkForCLIVersions()
      expect(versionToAutoUpgrade()).toBeUndefined()
      expect(requests).toBe(1)
      expect(storage.get('cache')?.[latestCacheKey]?.value).toBe(CLI_KIT_VERSION)

      const failedAt = storage.get('cache')![`${currentMajorCacheKey}-lookup-failure`]!.timestamp
      vi.spyOn(Date, 'now').mockReturnValue(failedAt + 5 * 60 * 1000 + 1)
      await checkForCLIVersions()
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
      expect(requests).toBe(2)
    },
  )
})

test('a failed lookup recorded in the future, as after the system clock moves back, does not hold off lookups', async () => {
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return requests === 1 ? new HttpResponse(null, {status: 503}) : HttpResponse.json(metadata)
    }),
    async () => {
      const now = Date.now()
      const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 24 * 60 * 60 * 1000)
      await checkForCLIVersions()
      clock.mockReturnValue(now)

      await checkForCLIVersions()
      expect(requests).toBe(2)
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
    },
  )
})

test('registry switches isolate fresh latest and current-major caches while the new lookup is pending', async () => {
  let secondRegistryRequests = 0
  let releaseRequest!: () => void
  const requestCanFinish = new Promise<void>((resolve) => {
    releaseRequest = resolve
  })
  const server = setupServer(
    latestManifestNotServed,
    http.get('https://registry.npmjs.org/*', () => HttpResponse.json(metadata)),
    http.get('https://mirror.example.com/*', async () => {
      secondRegistryRequests += 1
      await requestCanFinish
      return HttpResponse.json({
        'dist-tags': {latest: CLI_KIT_VERSION},
        versions: {[CLI_KIT_VERSION]: {version: CLI_KIT_VERSION}},
      })
    }),
  )
  server.listen({onUnhandledRequest: 'error'})
  try {
    await withCache(async () => {
      await checkForCLIVersions()
      vi.mocked(registryUrl).mockReturnValue('https://mirror.example.com/')
      const lookup = checkForCLIVersions()
      try {
        await vi.waitFor(() => expect(secondRegistryRequests).toBe(1))
        vi.mocked(registryUrl).mockClear()
        expect(versionToAutoUpgrade()).toBeUndefined()
        expect(checkForCachedNewVersion('@shopify/cli', CLI_KIT_VERSION)).toBeUndefined()
        expect(registryUrl).not.toHaveBeenCalled()
      } finally {
        releaseRequest()
        await lookup
      }
      expect(getCachedCurrentMajorCLIVersion()).toBe(CLI_KIT_VERSION)
      expect(checkForCachedNewVersion('@shopify/cli', CLI_KIT_VERSION)).toBeUndefined()
    })
  } finally {
    releaseRequest()
    server.close()
  }
})

test.each([true, false])(
  'overlapping registry resolutions read their captured cache source with includeCurrentMajor=%s',
  async (includeCurrentMajor) => {
    const secondRegistry = 'https://mirror.example.com/'
    const requests = {first: 0, second: 0}
    const server = setupServer(
      latestManifestNotServed,
      http.get('https://registry.npmjs.org/*', () => {
        requests.first += 1
        return HttpResponse.json(metadata)
      }),
      http.get(`${secondRegistry}*`, () => {
        requests.second += 1
        return HttpResponse.json(metadata)
      }),
    )
    server.listen({onUnhandledRequest: 'error'})
    try {
      await withCache(async (storage) => {
        confStore.cacheStore(getCLIVersionCacheKey(secondRegistry), CLI_KIT_VERSION)
        confStore.cacheStore(
          getCLINodeRangeCacheKey(secondRegistry),
          cliNodeRangeCacheValue(CLI_KIT_VERSION, undefined),
        )
        confStore.cacheStore(getCLIUpgradeTargetCacheKey(secondRegistry, currentMajorRange), CLI_KIT_VERSION)
        vi.mocked(registryUrl).mockReturnValueOnce('https://registry.npmjs.org/').mockReturnValue(secondRegistry)

        // Both source resolutions finish before either caller resumes its cache reads.
        const firstLookup = checkForCLIVersions({includeCurrentMajor})
        const secondLookup = checkForCLIVersions({includeCurrentMajor})
        const [firstVersions, secondVersions] = await Promise.all([firstLookup, secondLookup])
        expect(firstVersions).toEqual({latest: nextMajorVersion, currentMajor: currentMajorVersion})
        expect(secondVersions).toEqual({latest: CLI_KIT_VERSION, currentMajor: CLI_KIT_VERSION})
        expect(requests).toEqual({first: 1, second: 0})
        expect(storage.get('cache')?.[latestCacheKey]?.value).toBe(nextMajorVersion)
        expect(storage.get('cache')?.[currentMajorCacheKey]?.value).toBe(currentMajorVersion)
        vi.mocked(registryUrl).mockClear()
        expect(getCachedCurrentMajorCLIVersion()).toBe(CLI_KIT_VERSION)
        expect(checkForCachedNewVersion('@shopify/cli', CLI_KIT_VERSION)).toBeUndefined()
        expect(registryUrl).not.toHaveBeenCalled()
      })
    } finally {
      server.close()
    }
  },
)

test('a registry failure does not suppress a lookup from another registry', async () => {
  const server = setupServer(
    http.get('https://registry.npmjs.org/*', () => new HttpResponse(null, {status: 503})),
    http.get('https://mirror.example.com/*', () => HttpResponse.json(metadata)),
  )
  server.listen({onUnhandledRequest: 'error'})
  try {
    await withCache(async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({})
      vi.mocked(registryUrl).mockReturnValue('https://mirror.example.com/')
      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: nextMajorVersion,
        currentMajor: currentMajorVersion,
      })
    })
  } finally {
    server.close()
  }
})

test('in-flight lookups are shared only within the same registry and late results retain their source', async () => {
  let requests = 0
  let releaseRequest!: () => void
  const requestCanFinish = new Promise<void>((resolve) => {
    releaseRequest = resolve
  })
  const server = setupServer(
    latestManifestNotServed,
    http.get('https://registry.npmjs.org/*', async () => {
      requests += 1
      await requestCanFinish
      return HttpResponse.json(metadata)
    }),
    http.get('https://mirror.example.com/*', () =>
      HttpResponse.json({
        'dist-tags': {latest: CLI_KIT_VERSION},
        versions: {[CLI_KIT_VERSION]: {version: CLI_KIT_VERSION}},
      }),
    ),
  )
  server.listen({onUnhandledRequest: 'error'})
  try {
    await withCache(async () => {
      const firstLookup = checkForCLIVersions()
      const sharedLookup = checkForCLIVersions()
      try {
        await vi.waitFor(() => expect(requests).toBe(1))
        vi.mocked(registryUrl).mockReturnValue('https://mirror.example.com/')
        await expect(checkForCLIVersions()).resolves.toEqual({latest: CLI_KIT_VERSION, currentMajor: CLI_KIT_VERSION})
      } finally {
        releaseRequest()
        await Promise.all([firstLookup, sharedLookup])
      }
      expect(requests).toBe(1)
      expect(getCachedCurrentMajorCLIVersion()).toBe(CLI_KIT_VERSION)
      expect(checkForCachedNewVersion('@shopify/cli', CLI_KIT_VERSION)).toBeUndefined()
    })
  } finally {
    releaseRequest()
    server.close()
  }
})

test('normalizes registry identity without including URL credentials, query, or fragment in cache keys', async () => {
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json(metadata)
    }),
    async (storage) => {
      vi.mocked(registryUrl).mockReturnValue(
        'https://synthetic-user:synthetic-password@REGISTRY.NPMJS.ORG:443/?synthetic-query#synthetic-fragment',
      )
      await checkForCLIVersions()
      const keys = Object.keys(storage.get('cache')!)
      expect(keys).toEqual(expect.arrayContaining([latestCacheKey, currentMajorCacheKey]))
      expect(keys.join(' ')).not.toContain('synthetic')
      vi.mocked(registryUrl).mockReturnValue('https://registry.npmjs.org')
      await checkForCLIVersions()
      expect(requests).toBe(1)
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
    },
  )
})

test('registry paths are distinct cache sources', async () => {
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json(metadata)
    }),
    async () => {
      await checkForCLIVersions()
      vi.mocked(registryUrl).mockReturnValue('https://registry.npmjs.org/mirror/')
      await checkForCLIVersions()
      expect(requests).toBe(2)
    },
  )
})

test('registry ports and major ranges have distinct cache keys', async () => {
  vi.mocked(registryUrl).mockReturnValue('https://registry.npmjs.org:8443/')
  const registry = await resolveCLIRegistry()
  expect(getCLIVersionCacheKey(registry)).not.toBe(latestCacheKey)
  expect(getCLIVersionCacheKey(registry, '5.x')).not.toBe(getCLIVersionCacheKey(registry, '6.x'))
})

test('ignores legacy unscoped caches and rejects reads when the registry cannot be resolved', async () => {
  await withCache(async () => {
    confStore.cacheStore('npm-package-@shopify/cli', nextMajorVersion)
    confStore.cacheStore(`npm-package-@shopify/cli@${currentMajorRange}`, currentMajorVersion)
    expect(versionToAutoUpgrade()).toBeUndefined()
    expect(checkForCachedNewVersion('@shopify/cli', CLI_KIT_VERSION)).toBeUndefined()

    confStore.cacheStore(latestCacheKey, nextMajorVersion)
    confStore.cacheStore(currentMajorCacheKey, currentMajorVersion)
    expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
    vi.mocked(registryUrl).mockImplementation(() => {
      throw new Error('Invalid registry configuration')
    })
    await expect(checkForCLIVersions()).resolves.toEqual({})
    vi.mocked(registryUrl).mockClear()
    expect(versionToAutoUpgrade()).toBeUndefined()
    expect(checkForCachedNewVersion('@shopify/cli', CLI_KIT_VERSION)).toBeUndefined()
    expect(registryUrl).not.toHaveBeenCalled()
  })
})

test('uses the configured scoped registry and its authentication', async () => {
  vi.mocked(registryUrl).mockReturnValue('https://npm.example.com/scoped/')
  vi.mocked(registryAuthToken).mockReturnValue({type: 'Bearer', token: 'test-token'})
  let authorization: string | null = null
  await withRegistry(
    http.get('https://npm.example.com/scoped/*', ({request}) => {
      authorization = request.headers.get('authorization')
      return HttpResponse.json(metadata)
    }),
    async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({
        latest: nextMajorVersion,
        currentMajor: currentMajorVersion,
      })
      expect(registryUrl).toHaveBeenCalledWith('@shopify')
      expect(registryAuthToken).toHaveBeenCalledWith('https://npm.example.com/scoped/', {recursive: true})
      expect(authorization).toBe('Bearer test-token')
    },
  )
})

test.each([
  ['cross-port', 'https://registry.npmjs.org:8443/'],
  ['subdomain', 'https://mirror.registry.npmjs.org/'],
  ['unrelated-host', 'https://other.example.com/'],
])('rejects authenticated %s redirects without sending credentials to the destination', async (_kind, destination) => {
  const token = 'synthetic-redirect-test-token'
  vi.mocked(registryAuthToken).mockReturnValue({type: 'Bearer', token})
  let destinationRequests = 0
  const server = setupServer(
    http.get('https://registry.npmjs.org/*', ({request}) => {
      expect(request.headers.get('authorization')).toBe(`Bearer ${token}`)
      return new HttpResponse(null, {status: 302, headers: {location: destination}})
    }),
    http.get(`${destination}*`, () => {
      destinationRequests += 1
      return HttpResponse.json(metadata)
    }),
  )
  server.listen({onUnhandledRequest: 'error'})
  try {
    await withCache(async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({})
      expect(destinationRequests).toBe(0)
      expect(versionToAutoUpgrade()).toBeUndefined()
    })
  } finally {
    server.close()
  }
})

test('does not refresh a missing major cache when auto-upgrade is disabled and latest is cached', async () => {
  vi.mocked(confStore.getAutoUpgradeEnabled).mockReturnValue(false)
  const fetch = vi.spyOn(httpClient, 'fetch')
  await withCache(async () => {
    confStore.cacheStore(latestCacheKey, nextMajorVersion)
    confStore.cacheStore(nodeRangeCacheKey, cliNodeRangeCacheValue(nextMajorVersion, undefined))
    await checkForNewVersionInBackground()
    expect(versionToAutoUpgrade()).toBeUndefined()
    expect(fetch).not.toHaveBeenCalled()
  })
})

test('looks up the Node range of a latest release that another lookup cached when auto-upgrade is disabled', async () => {
  vi.mocked(confStore.getAutoUpgradeEnabled).mockReturnValue(false)
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json(metadata)
    }),
    async () => {
      confStore.cacheStore(latestCacheKey, nextMajorVersion)
      await checkForNewVersionInBackground()
      await checkForCLIVersions({includeCurrentMajor: false})
      expect(requests).toBe(1)
    },
  )
})

test('reads a fresh current-major version even when latest is not cached', async () => {
  const fetch = vi.spyOn(httpClient, 'fetch')
  await withCache(async () => {
    confStore.cacheStore(currentMajorCacheKey, currentMajorVersion)
    expect(getCachedCurrentMajorCLIVersion()).toBe(currentMajorVersion)
    expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
    expect(fetch).not.toHaveBeenCalled()
  })
})

test('a forced upgrade skips a missing current-major cache without using latest or fetching', async () => {
  vi.stubEnv('SHOPIFY_CLI_FORCE_AUTO_UPGRADE', '1')
  const fetch = vi.spyOn(httpClient, 'fetch')
  await withCache(async () => {
    confStore.cacheStore(latestCacheKey, nextMajorVersion)
    expect(getCachedCurrentMajorCLIVersion()).toBeUndefined()
    expect(versionToAutoUpgrade()).toBeUndefined()
    expect(fetch).not.toHaveBeenCalled()
  })
})

test.each([24 * 60 * 60 * 1000 - 1, 24 * 60 * 60 * 1000, 24 * 60 * 60 * 1000 + 1])(
  'expires current-major cache-only reads at 24 hours, age=%i ms',
  async (ageMs) => {
    const fetch = vi.spyOn(httpClient, 'fetch')
    await withCache(async (storage) => {
      confStore.cacheStore(currentMajorCacheKey, currentMajorVersion)
      const timestamp = storage.get('cache')![currentMajorCacheKey]!.timestamp
      vi.spyOn(Date, 'now').mockReturnValue(timestamp + ageMs)
      const expectedVersion = ageMs < 24 * 60 * 60 * 1000 ? currentMajorVersion : undefined
      expect(getCachedCurrentMajorCLIVersion()).toBe(expectedVersion)
      expect(versionToAutoUpgrade()).toBe(expectedVersion)
      expect(fetch).not.toHaveBeenCalled()
    })
  },
)

test.each(['invalid-version', nextMajorVersion, prereleaseVersion])(
  'skips an invalid, wrong-major, or prerelease cached version: %s',
  async (version) => {
    const fetch = vi.spyOn(httpClient, 'fetch')
    await withCache(async () => {
      confStore.cacheStore(currentMajorCacheKey, version)
      expect(getCachedCurrentMajorCLIVersion()).toBeUndefined()
      expect(versionToAutoUpgrade()).toBeUndefined()
      expect(fetch).not.toHaveBeenCalled()
    })
  },
)

test.each(['unattended runs', 'prerelease'])('skips background and automatic lookups for %s', async (gate) => {
  vi.mocked(runsUnattended).mockReturnValue(gate === 'unattended runs')
  vi.mocked(isPreReleaseVersion).mockReturnValue(gate === 'prerelease')
  const fetch = vi.spyOn(httpClient, 'fetch')
  await withCache(async () => {
    await checkForNewVersionInBackground()
    expect(versionToAutoUpgrade()).toBeUndefined()
  })
  // withCache waits for the lookups that started.
  expect(fetch).not.toHaveBeenCalled()
})

test('a forced lookup runs in prerun even when normal update checks are disabled', async () => {
  vi.stubEnv('SHOPIFY_CLI_FORCE_AUTO_UPGRADE', '1')
  vi.mocked(runsUnattended).mockReturnValue(true)
  vi.mocked(isPreReleaseVersion).mockReturnValue(true)
  vi.mocked(confStore.getAutoUpgradeEnabled).mockReturnValue(false)
  let requests = 0
  await withRegistry(
    http.get('https://registry.npmjs.org/*', () => {
      requests += 1
      return HttpResponse.json(metadata)
    }),
    async () => {
      await checkForNewVersionInBackground()
      await checkForCLIVersions()
      expect(versionToAutoUpgrade()).toBe(currentMajorVersion)
      expect(requests).toBe(1)
    },
  )
})

test('cancels a stalled response body after three seconds', async () => {
  const fetch = vi.spyOn(httpClient, 'fetch')
  let connectionClosed!: () => void
  const closed = new Promise<void>((resolve) => {
    connectionClosed = resolve
  })
  const server = createServer((_request, response) => {
    response.writeHead(200, {'content-type': 'application/json'})
    response.write('{')
    response.on('close', connectionClosed)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected an HTTP server port.')
  vi.mocked(registryUrl).mockReturnValue(`http://127.0.0.1:${address.port}/`)
  try {
    await withCache(async () => {
      await expect(checkForCLIVersions()).resolves.toEqual({})
      await closed
      expect(fetch).toHaveBeenCalledWith(`http://127.0.0.1:${address.port}/@shopify%2Fcli/latest`, expect.anything(), {
        useNetworkLevelRetry: false,
        useAbortSignal: true,
        timeoutMs: 3000,
      })
    })
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
  }
})
