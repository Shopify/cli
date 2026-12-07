export type AuthStage = 'configuration' | 'pty-startup' | 'device-code-generation' | 'browser-login' | 'session-prewarm'

export interface AuthConfig {
  email: string
  password: string
  orgId: string
}

interface NavigationResponse {
  ok(): boolean
  status?(): number
}

interface UrlWaiter {
  waitForURL(predicate: (url: URL) => boolean, options: {timeout: number}): Promise<unknown>
}

export class AuthSetupError extends Error {
  readonly stage: AuthStage
  readonly reason: string
  readonly retryable: boolean
  /** The HTTP status of a failed page load. The error carries nothing else from the response. */
  readonly status?: number

  constructor(stage: AuthStage, reason: string, status?: number) {
    super(`[e2e][auth] failed stage=${stage} reason=${reason}${status === undefined ? '' : ` status=${status}`}`)
    this.name = 'AuthSetupError'
    this.stage = stage
    this.reason = reason
    // A 429 or 403 means the account is being throttled or blocked. Retrying from every job at once
    // would only add to it.
    this.retryable = status !== 429 && status !== 403 && isRetryableAuthFailure(stage, reason)
    this.status = status
  }
}

export interface AuthRetryOptions {
  maxAttempts: number
  delayMs: number
}

/**
 * Attempts and delay for each authentication stage. E2E_AUTH_ATTEMPTS and E2E_AUTH_RETRY_DELAY_MS
 * override the defaults of 2 attempts, 1 second apart.
 */
export function readAuthRetryOptions(env: NodeJS.ProcessEnv = process.env): AuthRetryOptions {
  return {
    maxAttempts: readIntegerSetting(env, 'E2E_AUTH_ATTEMPTS', 2, 1),
    delayMs: readIntegerSetting(env, 'E2E_AUTH_RETRY_DELAY_MS', 1_000, 0),
  }
}

function readIntegerSetting(env: NodeJS.ProcessEnv, name: string, fallback: number, minimum: number): number {
  const value = env[name]?.trim()
  if (!value) return fallback
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new Error(`${name} must be a whole number of at least ${minimum}, not "${value}"`)
  }
  return parsed
}

export function readAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const requiredValues = {
    E2E_ACCOUNT_EMAIL: env.E2E_ACCOUNT_EMAIL,
    E2E_ACCOUNT_PASSWORD: env.E2E_ACCOUNT_PASSWORD,
    E2E_ORG_ID: env.E2E_ORG_ID,
    E2E_LOADTEST_HEADER: env.E2E_LOADTEST_HEADER,
  }
  const missingVariables = Object.entries(requiredValues)
    .filter(([, value]) => !value?.trim())
    .map(([name]) => name)

  if (missingVariables.length > 0) {
    throw new AuthSetupError('configuration', `missing-${missingVariables.join(',')}`)
  }

  return {
    email: requiredValues.E2E_ACCOUNT_EMAIL!.trim(),
    password: requiredValues.E2E_ACCOUNT_PASSWORD!,
    orgId: requiredValues.E2E_ORG_ID!.trim(),
  }
}

function isRetryableAuthFailure(stage: AuthStage, reason: string): boolean {
  return (
    (stage === 'device-code-generation' && reason === 'timeout') ||
    (stage === 'browser-login' &&
      (reason === 'page-load' || reason === 'login-form' || reason === 'cli-confirmation-timeout')) ||
    (stage === 'session-prewarm' && (reason.endsWith('-page-load') || reason.endsWith('-unexpected-url')))
  )
}

export async function retryAuthOperation<T>(
  operation: () => Promise<T>,
  options: {
    maxAttempts?: number
    delayMs?: number
    onRetry?: (failure: AuthSetupError, nextAttempt: number) => void
  } = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 2
  const delayMs = options.delayMs ?? 1_000

  const runAttempt = async (attempt: number): Promise<T> => {
    try {
      return await operation()
    } catch (error) {
      if (!(error instanceof AuthSetupError)) throw error
      if (!error.retryable || attempt === maxAttempts) throw error

      options.onRetry?.(error, attempt + 1)
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
      return runAttempt(attempt + 1)
    }
  }

  return runAttempt(1)
}

export async function runAuthStages<T>({
  authenticate,
  prewarm,
  complete,
  dispose,
  onRetry,
  maxAttempts,
  delayMs,
}: {
  authenticate: () => Promise<T>
  prewarm: (authenticatedSession: T) => Promise<void>
  complete: (authenticatedSession: T) => Promise<void>
  dispose: (authenticatedSession: T) => Promise<void>
  onRetry?: (failure: AuthSetupError, nextAttempt: number) => void
  maxAttempts?: number
  delayMs?: number
}): Promise<void> {
  const authenticatedSession = await retryAuthOperation(authenticate, {onRetry, maxAttempts, delayMs})
  try {
    await retryAuthOperation(() => prewarm(authenticatedSession), {onRetry, maxAttempts, delayMs})
    await complete(authenticatedSession)
  } finally {
    await dispose(authenticatedSession)
  }
}

export async function requireSuccessfulNavigation(
  navigate: () => Promise<NavigationResponse | null>,
  stage: AuthStage,
  reason: string,
): Promise<void> {
  try {
    const response = await navigate()
    if (!response?.ok()) throw new AuthSetupError(stage, reason, response?.status?.())
  } catch (error) {
    if (error instanceof AuthSetupError) throw error
    throw new AuthSetupError(stage, reason)
  }
}

export function isExpectedAuthDestination(rawUrl: string, hostname: string, pathnamePrefix?: string): boolean {
  try {
    const url = new URL(rawUrl)
    return url.hostname === hostname && (!pathnamePrefix || url.pathname.startsWith(pathnamePrefix))
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

export async function requireExpectedAuthDestination(
  page: UrlWaiter,
  hostname: string,
  pathnamePrefix: string | undefined,
  timeout: number,
  reason: string,
): Promise<void> {
  try {
    await page.waitForURL((url) => isExpectedAuthDestination(url.href, hostname, pathnamePrefix), {timeout})
  } catch (_error) {
    throw new AuthSetupError('session-prewarm', reason)
  }
}
