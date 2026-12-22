import {
  cacheVendorBinariesDirectory,
  ciPlatform,
  hasGit,
  isDevelopment,
  isShopify,
  isTerminalInteractive,
  isUnitTest,
  analyticsDisabled,
  cloudEnvironment,
  macAddress,
  getThemeKitAccessDomain,
  opentelemetryDomain,
} from './local.js'
import {fileExists} from '../fs.js'
import {isAbsolutePath, isSubpath, joinPath, resolvePath} from '../path.js'
import {exec} from '../system.js'
import {afterEach, expect, describe, vi, test} from 'vitest'
import * as os from 'os'
import type {NetworkInterfaceInfo} from 'os'

vi.mock('../fs.js')
vi.mock('../system.js')
vi.mock('../environment.js')
vi.mock('os', async (importOriginal) => {
  const actual = await importOriginal<typeof os>()
  return {
    ...actual,
    networkInterfaces: vi.fn(actual.networkInterfaces),
  }
})

describe('isTerminalInteractive', () => {
  const originalIsTTY = process.stdout.isTTY
  const originalEnv = {...process.env}

  afterEach(() => {
    vi.unstubAllEnvs()
    process.stdout.isTTY = originalIsTTY
    process.env.TERM = originalEnv.TERM
    if (originalEnv.CI === undefined) {
      delete process.env.CI
    } else {
      process.env.CI = originalEnv.CI
    }
  })

  test('returns true when stdout is a TTY, TERM is not dumb, and not in CI', () => {
    process.stdout.isTTY = true
    delete process.env.CI
    process.env.TERM = 'xterm-256color'
    expect(isTerminalInteractive()).toBe(true)
  })

  test('returns false when stdout is not a TTY', () => {
    process.stdout.isTTY = false
    delete process.env.CI
    process.env.TERM = 'xterm-256color'
    expect(isTerminalInteractive()).toBe(false)
  })

  test('returns false when TERM is dumb', () => {
    process.stdout.isTTY = true
    delete process.env.CI
    process.env.TERM = 'dumb'
    expect(isTerminalInteractive()).toBe(false)
  })

  test('returns false when CI env var is set', () => {
    process.stdout.isTTY = true
    process.env.CI = 'true'
    process.env.TERM = 'xterm-256color'
    expect(isTerminalInteractive()).toBe(false)
  })

  test('returns false when CI env var is empty string (still set)', () => {
    process.stdout.isTTY = true
    process.env.CI = ''
    process.env.TERM = 'xterm-256color'
    expect(isTerminalInteractive()).toBe(false)
  })

  test('returns false when user input is disabled', () => {
    process.stdout.isTTY = true
    delete process.env.CI
    process.env.TERM = 'xterm-256color'
    vi.stubEnv('SHOPIFY_FLAG_NO_INPUT', 'true')

    expect(isTerminalInteractive()).toBe(false)
  })
})

describe('cacheVendorBinariesDirectory', () => {
  afterEach(() => vi.unstubAllEnvs())

  test("returns a directory in the CLI's own folder inside XDG_CACHE_HOME when it is set", () => {
    // Given
    const cacheHome = joinPath(os.tmpdir(), 'xdg-cache-home')
    vi.stubEnv('XDG_CACHE_HOME', cacheHome)

    // When
    const got = cacheVendorBinariesDirectory()

    // Then
    // Other programs keep their caches in XDG_CACHE_HOME too, so the CLI uses the folder that env-paths names for it.
    expect(got).toBe(joinPath(cacheHome, 'shopify-cli-nodejs', 'vendor', 'binaries'))
  })

  test('ignores a relative XDG_CACHE_HOME, so the folder the CLI runs in never supplies the binaries', () => {
    // Given
    vi.stubEnv('XDG_CACHE_HOME', 'relative-cache-home')

    // When
    const got = cacheVendorBinariesDirectory()

    // Then
    expect(isAbsolutePath(got)).toBe(true)
    expect(isSubpath(resolvePath('relative-cache-home'), got)).toBe(false)
  })

  test.skipIf(process.platform === 'win32')(
    'ignores an XDG_CACHE_HOME that only Windows counts as absolute, such as C:\\cache',
    () => {
      // Given
      vi.stubEnv('XDG_CACHE_HOME', 'C:\\cache')

      // When
      const got = cacheVendorBinariesDirectory()

      // Then
      expect(got).toMatch(/^\//)
    },
  )
})

describe('isUnitTest', () => {
  test('returns true when SHOPIFY_UNIT_TEST is truthy', () => {
    // Given
    const env = {SHOPIFY_UNIT_TEST: '1'}

    // When
    const got = isUnitTest(env)

    // Then
    expect(got).toBe(true)
  })
})

describe('isDevelopment', () => {
  test('returns true when SHOPIFY_CLI_ENV is debug', () => {
    // Given
    const env = {SHOPIFY_CLI_ENV: 'development'}

    // When
    const got = isDevelopment(env)

    // Then
    expect(got).toBe(true)
  })
})

describe('isShopify', () => {
  test('returns false when the SHOPIFY_RUN_AS_USER env. variable is truthy', async () => {
    // Given
    const env = {SHOPIFY_RUN_AS_USER: '1'}

    // When
    await expect(isShopify(env)).resolves.toEqual(false)
  })

  test('returns true when the SHOPIFY_RUN_AS_USER env. variable is falsy', async () => {
    // Given
    const env = {SHOPIFY_RUN_AS_USER: '0'}

    // When
    await expect(isShopify(env)).resolves.toEqual(true)
  })

  test('returns true when dev is installed', async () => {
    // Given
    vi.mocked(fileExists).mockResolvedValue(true)

    // When
    await expect(isShopify()).resolves.toBe(true)
  })
})

describe('hasGit', () => {
  test('returns false if git --version errors', async () => {
    // Given
    vi.mocked(exec).mockRejectedValue(new Error('git not found'))

    // When
    const got = await hasGit()

    // Then
    expect(got).toBeFalsy()
  })

  test('returns true if git --version succeeds', async () => {
    // Given
    vi.mocked(exec).mockResolvedValue(undefined)

    // When
    const got = await hasGit()

    // Then
    expect(got).toBeTruthy()
  })
})

describe('analyticsDisabled', () => {
  test('returns true when SHOPIFY_CLI_NO_ANALYTICS is truthy', () => {
    // Given
    const env = {SHOPIFY_CLI_NO_ANALYTICS: '1'}

    // When
    const got = analyticsDisabled(env)

    // Then
    expect(got).toBe(true)
  })

  test('returns true when OPT_OUT_INSTRUMENTATION is truthy', () => {
    // Given
    const env = {OPT_OUT_INSTRUMENTATION: 'true'}

    // When
    const got = analyticsDisabled(env)

    // Then
    expect(got).toBe(true)
  })

  test('returns true when either opt-out env var is truthy', () => {
    // Given
    const env = {
      SHOPIFY_CLI_NO_ANALYTICS: '1',
      OPT_OUT_INSTRUMENTATION: 'true',
    }

    // When
    const got = analyticsDisabled(env)

    // Then
    expect(got).toBe(true)
  })

  test('returns true when DO_NOT_TRACK is truthy', () => {
    // Given
    const env = {DO_NOT_TRACK: '1'}

    // When
    const got = analyticsDisabled(env)

    // Then
    expect(got).toBe(true)
  })

  test('returns true when in development', () => {
    // Given
    const env = {SHOPIFY_CLI_ENV: 'development'}

    // When
    const got = analyticsDisabled(env)

    // Then
    expect(got).toBe(true)
  })

  test('returns false without env variables', () => {
    // Given
    const env = {}

    // When
    const got = analyticsDisabled(env)

    // Then
    expect(got).toBe(false)
  })
})

describe('macAddress', () => {
  function networkInterface(mac: string, internal: boolean): NetworkInterfaceInfo {
    return {mac, internal} as NetworkInterfaceInfo
  }

  test('returns any mac address value', async () => {
    // When
    const got = await macAddress()

    // Then
    expect(got).not.toBeUndefined()
  })

  test('prefers the mac address of an external interface', async () => {
    // Given
    vi.mocked(os.networkInterfaces).mockReturnValue({
      lo0: [networkInterface('aa:aa:aa:aa:aa:aa', true)],
      en0: [networkInterface('bb:bb:bb:bb:bb:bb', false)],
    })

    // When
    const got = await macAddress()

    // Then
    expect(got).toBe('bb:bb:bb:bb:bb:bb')
  })

  test('falls back to an internal interface when no external interface has a mac address', async () => {
    // Given
    vi.mocked(os.networkInterfaces).mockReturnValue({
      lo0: [networkInterface('aa:aa:aa:aa:aa:aa', true)],
      en0: [networkInterface('00:00:00:00:00:00', false)],
    })

    // When
    const got = await macAddress()

    // Then
    expect(got).toBe('aa:aa:aa:aa:aa:aa')
  })

  test('returns a random value when no interface has a mac address', async () => {
    // Given
    vi.mocked(os.networkInterfaces).mockReturnValue({
      lo0: [networkInterface('00:00:00:00:00:00', true)],
    })

    // When
    const got = await macAddress()

    // Then
    expect(got).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  })
})

describe('cloudEnvironment', () => {
  test('when codespace environment returns correct cloud platform', () => {
    // Given
    const env = {CODESPACES: '1'}

    // When
    const got = cloudEnvironment(env)

    // Then
    expect(got.platform).toBe('codespaces')
  })

  test('when gitpod environment returns correct cloud platform', () => {
    // Given
    const env = {GITPOD_WORKSPACE_URL: 'http://custom.gitpod.io'}

    // When
    const got = cloudEnvironment(env)

    // Then
    expect(got.platform).toBe('gitpod')
  })

  test('returns localhost when no cloud environment variable exist', () => {
    // Given
    const env = {}

    // When
    const got = cloudEnvironment(env)

    // Then
    expect(got.platform).toBe('localhost')
  })
})

describe('ciPlatform', () => {
  test('should return isCI false for non-CI environment', () => {
    // Given
    const nonCIResult = ciPlatform({})

    // Then
    expect(nonCIResult.isCI).toBe(false)
  })

  test('should return correct data for Bitbucket CI environment', () => {
    // Given
    const bitbucketEnv = {
      CI: 'true',
      BITBUCKET_BUILD_NUMBER: '123',
      BITBUCKET_BRANCH: 'main',
      BITBUCKET_COMMIT: 'abcdef',
      BITBUCKET_REPO_SLUG: 'some-repo',
      BITBUCKET_WORKSPACE: 'some-workspace',
    }

    // When
    const result = ciPlatform(bitbucketEnv)

    // Then
    expect(result).toEqual({
      isCI: true,
      name: 'bitbucket',
      metadata: {
        branch: 'main',
        build: '123',
        commitSha: 'abcdef',
        run: '123',
        url: 'https://bitbucket.org/some-workspace/some-repo/pipelines/results/123',
      },
    })
  })

  test('should return correct data for Github CI environment', () => {
    // Given
    const githubEnv = {
      CI: 'true',
      GITHUB_ACTION: '1',
      GITHUB_ACTOR: 'github_actor',
      GITHUB_REF_NAME: 'main',
      GITHUB_RUN_ATTEMPT: '1',
      GITHUB_RUN_ID: '456',
      GITHUB_RUN_NUMBER: '789',
      GITHUB_SHA: 'abcdef',
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_REPOSITORY: 'user/repo',
    }

    // When
    const result = ciPlatform(githubEnv)

    // Then
    expect(result).toEqual({
      isCI: true,
      name: 'github',
      metadata: {
        actor: 'github_actor',
        attempt: '1',
        branch: 'main',
        build: '456',
        commitSha: 'abcdef',
        run: '456',
        runNumber: '789',
        url: 'https://github.com/user/repo/actions/runs/456',
      },
    })
  })

  test('should return correct data for Azure CI environment', () => {
    // Given
    const azureEnv = {
      TF_BUILD: 'true',
    }

    // When
    const result = ciPlatform(azureEnv)

    // Then
    expect(result).toEqual({
      isCI: true,
      name: 'azure',
      metadata: {},
    })
  })
})

describe('getThemeKitAccessDomain', () => {
  test('returns default domain when env var not set', () => {
    // Given
    const env = {}

    // When
    const got = getThemeKitAccessDomain(env)

    // Then
    expect(got).toBe('theme-kit-access.shopifyapps.com')
  })

  test('returns custom domain when env var set', () => {
    // Given
    const env = {SHOPIFY_CLI_THEME_KIT_ACCESS_DOMAIN: 'theme-kit-staging.shopifyapps.com'}

    // When
    const got = getThemeKitAccessDomain(env)

    // Then
    expect(got).toBe('theme-kit-staging.shopifyapps.com')
  })
})

describe('opentelemetryDomain', () => {
  test('returns default domain when env var not set', () => {
    // Given
    const env = {}

    // When
    const got = opentelemetryDomain(env)

    // Then
    expect(got).toBe('https://otlp-http-production-cli.shopifysvc.com')
  })

  test('returns custom domain when env var set', () => {
    // Given
    const env = {SHOPIFY_CLI_OTEL_EXPORTER_OTLP_ENDPOINT: 'custom-otel-domain.com'}

    // When
    const got = opentelemetryDomain(env)

    // Then
    expect(got).toBe('custom-otel-domain.com')
  })
})
