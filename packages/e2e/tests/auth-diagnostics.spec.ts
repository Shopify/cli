import {
  AuthSetupError,
  isExpectedAuthDestination,
  readAuthConfig,
  readAuthRetryOptions,
  requireExpectedAuthDestination,
  requireSuccessfulNavigation,
  retryAuthOperation,
  runAuthStages,
} from '../setup/auth-diagnostics.js'
import {expect, test} from '@playwright/test'

const validEnvironment = {
  E2E_ACCOUNT_EMAIL: 'e2e@example.com',
  E2E_ACCOUNT_PASSWORD: 'password',
  E2E_ORG_ID: '12345',
  E2E_LOADTEST_HEADER: 'X-Shopify-Loadtest-12345678-1234-1234-1234-123456789abc',
}

test.describe('auth diagnostics', () => {
  test('reports missing configuration by variable name', () => {
    expect(() => readAuthConfig({})).toThrow(
      'stage=configuration reason=missing-E2E_ACCOUNT_EMAIL,E2E_ACCOUNT_PASSWORD,E2E_ORG_ID,E2E_LOADTEST_HEADER',
    )
  })

  test('validates the required remote configuration', () => {
    expect(readAuthConfig(validEnvironment)).toEqual({
      email: validEnvironment.E2E_ACCOUNT_EMAIL,
      password: validEnvironment.E2E_ACCOUNT_PASSWORD,
      orgId: validEnvironment.E2E_ORG_ID,
    })
  })

  test('retries transient authentication failures once', async () => {
    let attempts = 0

    const result = await retryAuthOperation(
      async () => {
        attempts++
        if (attempts === 1) throw new AuthSetupError('device-code-generation', 'timeout')
        return 'authenticated'
      },
      {delayMs: 0},
    )

    expect(result).toBe('authenticated')
    expect(attempts).toBe(2)
  })

  test('marks only device login, page-load, login form and prewarm destination failures as retryable', () => {
    expect(new AuthSetupError('device-code-generation', 'timeout').retryable).toBe(true)
    expect(new AuthSetupError('browser-login', 'page-load').retryable).toBe(true)
    expect(new AuthSetupError('browser-login', 'login-form').retryable).toBe(true)
    expect(new AuthSetupError('session-prewarm', 'admin-page-load').retryable).toBe(true)
    expect(new AuthSetupError('session-prewarm', 'admin-unexpected-url').retryable).toBe(true)
    expect(new AuthSetupError('session-prewarm', 'admin-unexpected-url', 429).retryable).toBe(false)
    expect(new AuthSetupError('browser-login', 'webauthn-setup').retryable).toBe(false)
    expect(new AuthSetupError('configuration', 'autoupgrade-off').retryable).toBe(false)
  })

  test('does not retry deterministic authentication failures', async () => {
    let attempts = 0

    await expect(
      retryAuthOperation(
        async () => {
          attempts++
          throw new AuthSetupError('browser-login', 'webauthn-setup')
        },
        {delayMs: 0},
      ),
    ).rejects.toThrow('stage=browser-login reason=webauthn-setup')
    expect(attempts).toBe(1)
  })

  test('reads the attempts and delay from the environment, with defaults', () => {
    expect(readAuthRetryOptions({})).toEqual({maxAttempts: 2, delayMs: 1_000})
    expect(readAuthRetryOptions({E2E_AUTH_ATTEMPTS: '4', E2E_AUTH_RETRY_DELAY_MS: '30000'})).toEqual({
      maxAttempts: 4,
      delayMs: 30_000,
    })
    expect(() => readAuthRetryOptions({E2E_AUTH_ATTEMPTS: '0'})).toThrow('E2E_AUTH_ATTEMPTS')
    expect(() => readAuthRetryOptions({E2E_AUTH_RETRY_DELAY_MS: 'soon'})).toThrow('E2E_AUTH_RETRY_DELAY_MS')
  })

  test('does not retry a throttled or blocked page load', () => {
    expect(new AuthSetupError('browser-login', 'page-load', 429).retryable).toBe(false)
    expect(new AuthSetupError('browser-login', 'page-load', 403).retryable).toBe(false)
    expect(new AuthSetupError('browser-login', 'page-load', 502).retryable).toBe(true)
  })

  test('retries a stage as many times as configured', async () => {
    let attempts = 0

    await expect(
      retryAuthOperation(
        async () => {
          attempts++
          throw new AuthSetupError('browser-login', 'login-form')
        },
        {maxAttempts: 4, delayMs: 0},
      ),
    ).rejects.toThrow('stage=browser-login reason=login-form')
    expect(attempts).toBe(4)
  })

  test('reports only the HTTP status of a failed page load', async () => {
    const failure = await requireSuccessfulNavigation(
      async () => ({ok: () => false, status: () => 429, text: () => 'token=secret'}),
      'browser-login',
      'page-load',
    ).catch((error: unknown) => error)

    expect(failure).toBeInstanceOf(AuthSetupError)
    expect((failure as AuthSetupError).status).toBe(429)
    expect((failure as AuthSetupError).retryable).toBe(false)
    expect((failure as AuthSetupError).message).toBe(
      '[e2e][auth] failed stage=browser-login reason=page-load status=429',
    )
  })

  test('retries one HTTP prewarm failure without restarting authentication', async () => {
    let authenticationAttempts = 0
    let prewarmAttempts = 0
    let completedSessions = 0
    let disposedSessions = 0

    await runAuthStages({
      authenticate: async () => {
        authenticationAttempts++
        return 'authenticated-session'
      },
      prewarm: async () => {
        prewarmAttempts++
        await requireSuccessfulNavigation(
          async () => ({ok: () => prewarmAttempts > 1}),
          'session-prewarm',
          'admin-page-load',
        )
      },
      complete: async () => {
        completedSessions++
      },
      dispose: async () => {
        disposedSessions++
      },
      delayMs: 0,
    })

    expect(authenticationAttempts).toBe(1)
    expect(prewarmAttempts).toBe(2)
    expect(completedSessions).toBe(1)
    expect(disposedSessions).toBe(1)
  })

  test('requires the final prewarm URL to match the authenticated destination', () => {
    expect(isExpectedAuthDestination('https://admin.shopify.com/store/test', 'admin.shopify.com')).toBe(true)
    expect(isExpectedAuthDestination('https://accounts.shopify.com/lookup', 'admin.shopify.com')).toBe(false)
    expect(
      isExpectedAuthDestination(
        'https://dev.shopify.com/dashboard/12345/apps',
        'dev.shopify.com',
        '/dashboard/12345/apps',
      ),
    ).toBe(true)
  })

  test('waits for delayed navigation to the authenticated destination', async () => {
    let waitCompleted = false
    const page = {
      waitForURL: async (predicate: (url: URL) => boolean, options: {timeout: number}) => {
        expect(options.timeout).toBe(60_000)
        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(predicate(new URL('https://admin.shopify.com/store/test'))).toBe(true)
        waitCompleted = true
      },
    }

    await requireExpectedAuthDestination(page, 'admin.shopify.com', undefined, 60_000, 'admin-unexpected-url')

    expect(waitCompleted).toBe(true)
  })

  test('reports an unexpected URL after authenticated destination navigation times out', async () => {
    const page = {
      waitForURL: async () => {
        throw new Error('Timeout')
      },
    }

    await expect(
      requireExpectedAuthDestination(page, 'admin.shopify.com', undefined, 60_000, 'admin-unexpected-url'),
    ).rejects.toThrow('stage=session-prewarm reason=admin-unexpected-url')
  })
})
