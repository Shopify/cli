import {
  applyTestAccountStorageState,
  CLI_DEFAULT_SCOPES,
  fetchTestAccountLogin,
  identityTokenFailureLines,
  isTestAccountMode,
  parseTestAccountLogin,
  readTestAccountConfig,
  signInAsTestAccount,
  testAccountSecretParts,
  tokenSetLoginEnv,
  type TestAccountStorageState,
} from '../setup/test-account.js'
import {AuthSetupError} from '../setup/auth-diagnostics.js'
import {authStatePaths, markTestAccountLogin, savedLoginIsTestAccount} from '../setup/auth-state.js'
import {expect, test} from '@playwright/test'
import {execa} from 'execa'
import {createServer, type Server} from 'node:http'
import * as path from 'path' // eslint-disable-line no-restricted-imports
import type {AddressInfo} from 'node:net'

const client = 'e2e-client'
const accountId = '0f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0'
const host = 'credentials.example.com'
const loginUrl = `https://${host}/e2e-logins/${accountId}`
// E2E_TEST_ACCOUNT_ID is the login URL with the client as its user.
const testAccountId = `https://${client}@${host}/e2e-logins/${accountId}`
const clientSecret = 'client-secret-value'
const storageState: TestAccountStorageState = {
  cookies: [
    {
      name: 'e2e_session',
      value: 'session-cookie-value',
      domain: '.example.com',
      path: '/',
      expires: -1,
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
    },
  ],
  origins: [],
}
const sessionCookie = storageState.cookies[0]!
const loginBody = {
  email: 'e2e-account@example.com',
  storage_state: storageState,
  oauth_tokens: {
    access_token: 'access-token-value',
    token_type: 'Bearer',
    expires_in: 7200,
    refresh_token: 'refresh-token-value',
    id_token: 'id-token-value',
    scope: CLI_DEFAULT_SCOPES.join(' '),
  },
}
const tokenSet = {accessToken: loginBody.oauth_tokens.access_token, refreshToken: loginBody.oauth_tokens.refresh_token}
const testAccountEnvironment = {
  E2E_TEST_ACCOUNT_ID: testAccountId,
  E2E_TEST_ACCOUNT_TOKEN_SECRET: clientSecret,
  E2E_ORG_ID: '12345',
  E2E_LOADTEST_HEADER: 'X-Shopify-Loadtest-12345678-1234-1234-1234-123456789abc',
}
// A variable the harness doesn't read but CI workflows can still pass.
const retiredVariable = {E2E_TEST_ACCOUNT_READER_SECRET: 'retired-secret-value'}
const testAccountConfig = {loginUrl, client, clientSecret, orgId: '12345'}
const retryOptions = {maxAttempts: 2, delayMs: 0}
// A log masks a secret only as a whole, so each part of the URL is a secret of its own.
const urlParts = [loginUrl, host, client, 'e2e-logins', accountId]
const secretValues = [
  testAccountId,
  ...urlParts,
  clientSecret,
  retiredVariable.E2E_TEST_ACCOUNT_READER_SECRET,
  loginBody.email,
  sessionCookie.value,
  loginBody.oauth_tokens.access_token,
  loginBody.oauth_tokens.refresh_token,
  loginBody.oauth_tokens.id_token,
]

function fakeFetch(respond: (url: string) => Response) {
  const calls: {url: string; init?: RequestInit}[] = []
  const fetchLogin = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    calls.push({url, init})
    return respond(url)
  }) as typeof globalThis.fetch
  return {calls, fetchLogin}
}

/** A browser context that keeps the storage states it's given. */
function fakeContext() {
  const storageStates: unknown[] = []
  const context = {
    setStorageState: async (state: unknown) => {
      storageStates.push(state)
    },
  }
  return {context, storageStates}
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}})
}

async function listen(server: Server): Promise<void> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
}

async function close(server: Server): Promise<void> {
  if (!server.listening) return
  await new Promise<void>((resolve) => server.close(() => resolve()))
}

function localUrl(server: Server): string {
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

function basicHeader(user: string, secret: string): string {
  return `Basic ${Buffer.from(`${user}:${secret}`).toString('base64')}`
}

async function captureError(operation: () => unknown): Promise<Error> {
  try {
    await operation()
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    return error as Error
  }
  throw new Error('expected the operation to fail')
}

function expectNoSecrets(text: string) {
  for (const secret of secretValues) {
    expect(text).not.toContain(secret)
  }
}

test.describe('test-account mode', () => {
  test('is on only when both test-account variables are set', () => {
    expect(isTestAccountMode({})).toBe(false)
    expect(isTestAccountMode({...testAccountEnvironment, E2E_TEST_ACCOUNT_TOKEN_SECRET: undefined})).toBe(false)
    expect(isTestAccountMode({...testAccountEnvironment, E2E_TEST_ACCOUNT_TOKEN_SECRET: ' '})).toBe(false)
    expect(isTestAccountMode({...testAccountEnvironment, E2E_TEST_ACCOUNT_ID: ''})).toBe(false)
    expect(isTestAccountMode(retiredVariable)).toBe(false)
    expect(isTestAccountMode(testAccountEnvironment)).toBe(true)
  })

  test('leaves the shared-account login in place when no test-account variable is set', () => {
    expect(readTestAccountConfig({E2E_ORG_ID: '12345', E2E_TEST_ACCOUNT_ID: ' '})).toBeUndefined()
    expect(readTestAccountConfig({E2E_ORG_ID: '12345', ...retiredVariable})).toBeUndefined()
  })

  test('reads the test-account configuration', () => {
    const env = {...testAccountEnvironment, ...retiredVariable, E2E_TEST_ACCOUNT_ID: ` ${testAccountId}\n`}

    expect(readTestAccountConfig(env)).toEqual(testAccountConfig)
  })

  test('decodes a percent-encoded client name', () => {
    const encodedClientId = testAccountId.replace(client, 'e2e%2Bclient')

    expect(readTestAccountConfig({...testAccountEnvironment, E2E_TEST_ACCOUNT_ID: encodedClientId})?.client).toBe(
      'e2e+client',
    )
  })

  test('reports a partial configuration by variable name, not by value', async () => {
    const error = await captureError(() =>
      readTestAccountConfig({E2E_TEST_ACCOUNT_ID: testAccountId, ...retiredVariable}),
    )

    expect(error).toBeInstanceOf(AuthSetupError)
    expect(error.message).toBe(
      '[e2e][auth] failed stage=configuration reason=missing-E2E_TEST_ACCOUNT_TOKEN_SECRET,E2E_ORG_ID,E2E_LOADTEST_HEADER',
    )
    expectNoSecrets(error.message)

    for (const name of ['E2E_TEST_ACCOUNT_ID', 'E2E_TEST_ACCOUNT_TOKEN_SECRET']) {
      // eslint-disable-next-line no-await-in-loop
      const blankError = await captureError(() => readTestAccountConfig({...testAccountEnvironment, [name]: ' '}))
      expect(blankError.message).toBe(`[e2e][auth] failed stage=configuration reason=missing-${name}`)
      expectNoSecrets(blankError.message)
    }
  })

  test("rejects a login URL it can't use without echoing it", async () => {
    const unusableValues = [
      'not a url',
      accountId,
      loginUrl,
      testAccountId.replace('https:', 'http:'),
      testAccountId.replace(`${client}@`, `${client}:${clientSecret}@`),
      testAccountId.replace(client, 'e2e%zzclient'),
      `${testAccountId}?scope=openid`,
      `${testAccountId}#login`,
      // HTTP Basic can't send a user with a colon, or a blank one.
      testAccountId.replace(client, 'e2e%3Aclient'),
      testAccountId.replace(client, '%20'),
    ]

    for (const value of unusableValues) {
      // eslint-disable-next-line no-await-in-loop
      const error = await captureError(() =>
        readTestAccountConfig({...testAccountEnvironment, E2E_TEST_ACCOUNT_ID: value}),
      )

      expect(error.message).toBe('[e2e][auth] failed stage=configuration reason=invalid-E2E_TEST_ACCOUNT_ID')
      expect(error.message).not.toContain(value)
      expectNoSecrets(error.message)
    }
  })

  test('accepts a login URL at any path', () => {
    for (const pathname of ['/login', '/']) {
      const env = {...testAccountEnvironment, E2E_TEST_ACCOUNT_ID: `https://${client}@${host}${pathname}`}

      expect(readTestAccountConfig(env)?.loginUrl).toBe(`https://${host}${pathname}`)
    }
  })
})

test.describe('test-account login request', () => {
  test('requests the login for the CLI default scopes as the client', async () => {
    const {calls, fetchLogin} = fakeFetch(() => jsonResponse(loginBody))

    const login = await fetchTestAccountLogin(testAccountConfig, fetchLogin)

    expect(login).toEqual({email: loginBody.email, storageState, tokenSet})
    expect(calls).toHaveLength(1)
    const url = new URL(calls[0]!.url)
    expect(url.username).toBe('')
    expect(`${url.origin}${url.pathname}`).toBe(loginUrl)
    expect([...url.searchParams.entries()]).toEqual([['scope', CLI_DEFAULT_SCOPES.join(' ')]])
    expect(calls[0]!.url).toContain('?scope=openid+https%3A%2F%2Fapi.shopify.com%2Fauth%2Fshop.admin.graphql+')
    const headers = calls[0]!.init?.headers as {[name: string]: string}
    expect(headers.Authorization).toBe(basicHeader(client, clientSecret))
    expect(calls[0]!.init?.redirect).toBe('manual')
    expect(calls[0]!.init?.signal).toBeInstanceOf(AbortSignal)
  })

  test('fails on a redirect instead of following it', async () => {
    const requestedHosts: string[] = []
    const redirectTarget = createServer((_request, response) => {
      requestedHosts.push('redirect target')
      response.writeHead(404).end()
    })
    const wrongHost = createServer((request, response) => {
      requestedHosts.push('wrong host')
      response.writeHead(301, {Location: `${localUrl(redirectTarget)}${request.url}`}).end()
    })

    try {
      await Promise.all([listen(redirectTarget), listen(wrongHost)])
      // Sends the harness's request, path and options unchanged, to the local server that redirects.
      const fetchLogin = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = new URL(String(input))
        return globalThis.fetch(`${localUrl(wrongHost)}${url.pathname}${url.search}`, init)
      }) as typeof globalThis.fetch

      const error = await captureError(() => fetchTestAccountLogin(testAccountConfig, fetchLogin))

      expect(error.message).toBe('[e2e][auth] failed stage=test-account-request reason=http-301 status=301')
      expect((error as AuthSetupError).retryable).toBe(false)
      expect(requestedHosts).toEqual(['wrong host'])
    } finally {
      await Promise.all([close(redirectTarget), close(wrongHost)])
    }
  })

  test('fails a refused request with a reason that names only its status, and retries only some', async () => {
    const retryableStatuses = [404, 502, 503]

    for (const status of [400, 401, 403, 404, 429, 500, 502, 503]) {
      const {fetchLogin} = fakeFetch(() => jsonResponse({error: loginBody.oauth_tokens.refresh_token}, status))
      // eslint-disable-next-line no-await-in-loop
      const error = await captureError(() => fetchTestAccountLogin(testAccountConfig, fetchLogin))

      expect(error.message).toBe(`[e2e][auth] failed stage=test-account-request reason=http-${status} status=${status}`)
      expect((error as AuthSetupError).retryable).toBe(retryableStatuses.includes(status))
      expectNoSecrets(error.message)
    }
  })

  test('reports a failed request without its URL or cause', async () => {
    const {fetchLogin} = fakeFetch((url) => {
      throw new Error(`getaddrinfo ENOTFOUND ${url} ${testAccountId} ${clientSecret}`)
    })

    const error = await captureError(() => fetchTestAccountLogin(testAccountConfig, fetchLogin))

    expect(error.message).toBe('[e2e][auth] failed stage=test-account-request reason=request-failed')
    expect((error as AuthSetupError).retryable).toBe(false)
    expectNoSecrets(error.message)
  })

  test('times out a stalled request as retryable, without its URL', async () => {
    // The first request gets no response at all; the second gets headers and part of a body.
    let requestCount = 0
    const stalledServer = createServer((_request, response) => {
      requestCount++
      if (requestCount === 1) return
      response.writeHead(200, {'Content-Type': 'application/json'}).write('{"email":')
    })

    try {
      await listen(stalledServer)
      const signals: (AbortSignal | null | undefined)[] = []
      // Sends the harness's request to the local server, with a shorter timeout than the harness's.
      const fetchLogin = (async (input: string | URL | Request, init?: RequestInit) => {
        signals.push(init?.signal)
        const url = new URL(String(input))
        return globalThis.fetch(`${localUrl(stalledServer)}${url.pathname}${url.search}`, {
          ...init,
          signal: AbortSignal.timeout(200),
        })
      }) as typeof globalThis.fetch

      for (const stall of ['no response', 'part of a body']) {
        // eslint-disable-next-line no-await-in-loop
        const error = await captureError(() => fetchTestAccountLogin(testAccountConfig, fetchLogin))

        expect(error.message, stall).toBe('[e2e][auth] failed stage=test-account-request reason=timeout')
        expect((error as AuthSetupError).retryable, stall).toBe(true)
        expectNoSecrets(error.message)
      }
      expect(requestCount).toBe(2)
      expect(signals).toHaveLength(2)
      for (const signal of signals) {
        expect(signal).toBeInstanceOf(AbortSignal)
        expect(signal?.aborted).toBe(false)
      }
    } finally {
      stalledServer.closeAllConnections()
      await close(stalledServer)
    }
  })

  test('reports a body that is not JSON without echoing it', async () => {
    const {fetchLogin} = fakeFetch(() => new Response(`not json ${loginBody.oauth_tokens.access_token}`, {status: 200}))

    const error = await captureError(() => fetchTestAccountLogin(testAccountConfig, fetchLogin))

    expect(error.message).toBe('[e2e][auth] failed stage=test-account-request reason=invalid-json')
    expectNoSecrets(error.message)
  })
})

test.describe('test-account login response', () => {
  test('keeps the email, the storage state and the token set', () => {
    expect(parseTestAccountLogin(loginBody)).toEqual({email: loginBody.email, storageState, tokenSet})
  })

  test('names each missing or mistyped field, not its value', async () => {
    const withCookie = (cookie: unknown) => ({
      ...loginBody,
      storage_state: {...storageState, cookies: [sessionCookie, cookie]},
    })
    const allFields = 'email,storage_state,oauth_tokens.access_token,oauth_tokens.refresh_token'
    const invalidBodies: {body: unknown; fields: string}[] = [
      {body: {...loginBody, email: undefined}, fields: 'email'},
      {body: {...loginBody, email: ' '}, fields: 'email'},
      {body: {...loginBody, storage_state: [storageState]}, fields: 'storage_state'},
      {body: {...loginBody, storage_state: {origins: []}}, fields: 'storage_state.cookies'},
      {body: {...loginBody, storage_state: {...storageState, origins: {}}}, fields: 'storage_state.origins'},
      {body: withCookie(sessionCookie.value), fields: 'storage_state.cookies'},
      {body: withCookie({...sessionCookie, sameSite: 'lax'}), fields: 'storage_state.cookies.sameSite'},
      {
        body: withCookie({...sessionCookie, name: undefined, expires: '-1', httpOnly: 'true'}),
        fields: 'storage_state.cookies.name,storage_state.cookies.expires,storage_state.cookies.httpOnly',
      },
      {
        body: {...loginBody, oauth_tokens: {...loginBody.oauth_tokens, access_token: 42, refresh_token: ''}},
        fields: 'oauth_tokens.access_token,oauth_tokens.refresh_token',
      },
      {body: {...loginBody, oauth_tokens: undefined}, fields: 'oauth_tokens.access_token,oauth_tokens.refresh_token'},
      {body: null, fields: allFields},
      {body: 'text', fields: allFields},
      {body: [loginBody], fields: allFields},
    ]

    for (const {body, fields} of invalidBodies) {
      // eslint-disable-next-line no-await-in-loop
      const error = await captureError(() => parseTestAccountLogin(body))

      expect(error.message).toBe(`[e2e][auth] failed stage=test-account-request reason=invalid-response-${fields}`)
      expectNoSecrets(error.message)
    }
  })
})

test.describe('test-account browser session', () => {
  test('retries the login, signs a browser in with its storage state and returns the email for the account picker', async () => {
    const responses = [jsonResponse({}, 404), jsonResponse(loginBody)]
    const {calls, fetchLogin} = fakeFetch(() => responses.shift()!)
    const {context, storageStates} = fakeContext()

    const email = await signInAsTestAccount(context, testAccountConfig, {fetchLogin, retryOptions})

    expect(email).toBe(loginBody.email)
    expect(calls).toHaveLength(2)
    expect(storageStates).toEqual([storageState])
  })

  test('signs no browser in when the login is refused, and asks only once', async () => {
    const {calls, fetchLogin} = fakeFetch(() => jsonResponse({}, 401))
    const {context, storageStates} = fakeContext()

    const error = await captureError(() => signInAsTestAccount(context, testAccountConfig, {fetchLogin, retryOptions}))

    expect(error.message).toBe('[e2e][auth] failed stage=test-account-request reason=http-401 status=401')
    expect(calls).toHaveLength(1)
    expect(storageStates).toEqual([])
  })

  test('reports a storage state the browser refuses without its values', async () => {
    const context = {
      setStorageState: async () => {
        throw new Error(`Invalid cookie ${sessionCookie.value}`)
      },
    }

    const error = await captureError(() => applyTestAccountStorageState(context, storageState))

    expect(error.message).toBe('[e2e][auth] failed stage=session-prewarm reason=storage-state-apply')
    expectNoSecrets(error.message)
  })
})

test.describe('test-account CLI login', () => {
  const loginSecrets = [tokenSet.accessToken, tokenSet.refreshToken, ...testAccountSecretParts(testAccountConfig)]

  test('treats the login URL, each of its parts and the client secret as secrets', () => {
    expect(testAccountSecretParts(testAccountConfig)).toEqual([...urlParts, clientSecret])
  })

  test('gives auth login the token set but no test-account variable', async () => {
    const env = tokenSetLoginEnv({...testAccountEnvironment, ...retiredVariable}, tokenSet)
    const names = [
      'E2E_TEST_ACCOUNT_ID',
      'E2E_TEST_ACCOUNT_READER_SECRET',
      'E2E_TEST_ACCOUNT_TOKEN_SECRET',
      'E2E_ORG_ID',
      'SHOPIFY_CLI_IDENTITY_TOKEN',
      'SHOPIFY_CLI_REFRESH_TOKEN',
    ]
    const printPresentNames = `process.stdout.write(JSON.stringify(${JSON.stringify(names)}.filter((name) => name in process.env)))`

    // The child inherits this process's environment too, as `auth login` does, so this also covers a
    // run whose own environment holds the test-account variables.
    const {stdout} = await execa(process.execPath, ['-e', printPresentNames], {env})

    expect(JSON.parse(stdout)).toEqual(['E2E_ORG_ID', 'SHOPIFY_CLI_IDENTITY_TOKEN', 'SHOPIFY_CLI_REFRESH_TOKEN'])
    expect(env.SHOPIFY_CLI_IDENTITY_TOKEN).toBe(tokenSet.accessToken)
    expect(env.SHOPIFY_CLI_REFRESH_TOKEN).toBe(tokenSet.refreshToken)
  })

  test('keeps only the lines that say why Identity refused a token request, without any secret', () => {
    const output = [
      'Sending POST request to URL https://accounts.shopify.com/oauth/token',
      `\u001b[2m2026-12-11T15:22:15.000Z: Token request to Identity failed with status 400: invalid_request - subject ${tokenSet.accessToken} from ${loginUrl} is not valid\u001b[22m`,
      `Token request to Identity failed with status 401: invalid_client - ${client} at ${host} with ${clientSecret}`,
      `Session stored for refresh token ${tokenSet.refreshToken}`,
    ].join('\r\n')

    const lines = identityTokenFailureLines(output, loginSecrets)
    // Listed before the URL, its parts would break it up before it could be replaced whole.
    const linesWithPartsFirst = identityTokenFailureLines(output, [...loginSecrets].reverse())

    const expectedLines = [
      'Token request to Identity failed with status 400: invalid_request - subject [redacted] from [redacted] is not valid',
      'Token request to Identity failed with status 401: invalid_client - [redacted] at [redacted] with [redacted]',
    ]
    expect(lines).toEqual(expectedLines)
    expect(linesWithPartsFirst).toEqual(expectedLines)
    expectNoSecrets(lines.join('\n'))
  })

  test('returns at most five lines, and none when Identity refused nothing', () => {
    const failures = Array.from(
      {length: 7},
      (_, index) => `Token request to Identity failed with status 50${index}: unknown_error`,
    )

    expect(identityTokenFailureLines(failures.join('\n'), loginSecrets)).toEqual(failures.slice(0, 5))
    expect(identityTokenFailureLines('Error: Flag not specified: --alias', loginSecrets)).toEqual([])
  })
})

test.describe('saved test-account login', () => {
  // eslint-disable-next-line no-empty-pattern
  test('marks the saved login as a test account and reads the mark back', ({}, testInfo) => {
    const markerPath = testInfo.outputPath('test-account-login')
    expect(savedLoginIsTestAccount(markerPath)).toBe(false)

    markTestAccountLogin(markerPath)

    expect(savedLoginIsTestAccount(markerPath)).toBe(true)
  })

  test('keeps the mark in the global-auth folder, which each login attempt empties', () => {
    const {authDir, testAccountLoginPath} = authStatePaths()

    expect(path.dirname(testAccountLoginPath)).toBe(authDir)
  })
})
