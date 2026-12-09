import {
  AuthSetupError,
  describeLandingPage,
  failureWithLandingPage,
  isExpectedAuthDestination,
  readAuthConfig,
  readAuthRetryOptions,
  requireExpectedAuthDestination,
  requireSuccessfulNavigation,
  retryAuthOperation,
  runAuthStages,
} from '../setup/auth-diagnostics.js'
import {completeLogin} from '../helpers/browser-login.js'
import {expect, test, type Page} from '@playwright/test'

/**
 * A page whose login URL loads with `loginPageStatus` and lands on `landingUrl`, and whose login form
 * never appears.
 */
function fakeLoginPage(landingUrl: string, loginPageStatus: number): Page {
  let currentUrl = 'about:blank'
  const page = {
    context: () => ({newCDPSession: async () => ({send: async () => ({})})}),
    goto: async (url: string) => {
      currentUrl = url === 'about:blank' ? url : landingUrl
      return {ok: () => loginPageStatus < 400, status: () => loginPageStatus}
    },
    waitForSelector: async () => {
      throw new Error('Timeout 60000ms exceeded')
    },
    url: () => currentUrl,
  }
  return page as unknown as Page
}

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

  test('marks only device login, page-load and login form failures as retryable', () => {
    expect(new AuthSetupError('device-code-generation', 'timeout').retryable).toBe(true)
    expect(new AuthSetupError('browser-login', 'page-load').retryable).toBe(true)
    expect(new AuthSetupError('browser-login', 'login-form').retryable).toBe(true)
    expect(new AuthSetupError('session-prewarm', 'admin-page-load').retryable).toBe(true)
    expect(new AuthSetupError('browser-login', 'webauthn-setup').retryable).toBe(false)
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

  test('names the page a failed session prewarm stopped on', () => {
    const failure = failureWithLandingPage(
      new AuthSetupError('session-prewarm', 'admin-unexpected-url'),
      'https://accounts.shopify.com/lookup',
      'session-prewarm',
      'admin-unexpected-error',
    )

    expect(failure.landingPage).toBe('accounts.shopify.com/lookup')
    expect(failure.message).toBe(
      '[e2e][auth] failed stage=session-prewarm reason=admin-unexpected-url landed_on=accounts.shopify.com/lookup',
    )
  })

  test('keeps only the host and first path segment of the landing page', () => {
    const failure = failureWithLandingPage(
      new AuthSetupError('session-prewarm', 'dev-dashboard-page-load', 502),
      'https://dev.shopify.com/dashboard/12345/apps?token=secret#access_token=secret',
      'session-prewarm',
      'dev-dashboard-unexpected-error',
    )

    expect(failure.message).toBe(
      '[e2e][auth] failed stage=session-prewarm reason=dev-dashboard-page-load status=502 landed_on=dev.shopify.com/dashboard',
    )
    expect(failure.retryable).toBe(true)
  })

  test('reports an unexpected prewarm error without its message', () => {
    const failure = failureWithLandingPage(
      new Error('token=secret'),
      'https://admin.shopify.com/',
      'session-prewarm',
      'admin-unexpected-error',
    )

    expect(failure.message).toBe(
      '[e2e][auth] failed stage=session-prewarm reason=admin-unexpected-error landed_on=admin.shopify.com',
    )
  })

  test('reports a missing CLI confirmation with the landing page and without the CLI output', () => {
    const failure = failureWithLandingPage(
      new Error('Timed out waiting for: "Logged in"\n\nOutput:\nhttps://accounts.shopify.com/activate?code=secret'),
      'https://accounts.shopify.com/activate/confirm?code=secret',
      'browser-login',
      'cli-confirmation-timeout',
    )

    expect(failure.message).toBe(
      '[e2e][auth] failed stage=browser-login reason=cli-confirmation-timeout landed_on=accounts.shopify.com/activate',
    )
    expect(failure.retryable).toBe(true)
  })

  test('names the page a failed login form stopped on before leaving it', async () => {
    const page = fakeLoginPage('https://accounts.shopify.com/lookup?rid=secret', 200)

    const failure = await completeLogin(page, 'https://accounts.shopify.com/activate?code=secret', 'e2e', 'pw').catch(
      (error: unknown) => error,
    )

    expect((failure as AuthSetupError).message).toBe(
      '[e2e][auth] failed stage=browser-login reason=login-form landed_on=accounts.shopify.com/lookup',
    )
    expect(page.url()).toBe('about:blank')
  })

  test('names the login page that failed to load, with its status', async () => {
    const page = fakeLoginPage('https://accounts.shopify.com/activate?code=secret', 429)

    const failure = await completeLogin(page, 'https://accounts.shopify.com/activate?code=secret', 'e2e', 'pw').catch(
      (error: unknown) => error,
    )

    expect((failure as AuthSetupError).message).toBe(
      '[e2e][auth] failed stage=browser-login reason=page-load status=429 landed_on=accounts.shopify.com/activate',
    )
    expect((failure as AuthSetupError).retryable).toBe(false)
    expect(page.url()).toBe('about:blank')
  })

  test('names a page off the web by its scheme only', () => {
    expect(describeLandingPage('data:text/html,token=secret')).toBe('data:')
    expect(describeLandingPage('not a url')).toBeUndefined()
  })
})
