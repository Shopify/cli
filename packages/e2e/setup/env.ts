/* eslint-disable no-restricted-imports */
import {withoutTestAccountVariables} from './test-account.js'
import {test as base} from '@playwright/test'
import * as path from 'path'
import * as fs from 'fs'
import {fileURLToPath} from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export interface E2EEnv {
  /** Optional store override for local runs. */
  storeFqdn: string
  /** Dedicated e2e org ID for fresh-app tests (empty string if not set) */
  orgId: string
  /** Environment variables to pass to CLI processes */
  processEnv: NodeJS.ProcessEnv
  /** Temporary directory root for this worker */
  tempDir: string
  /** Playwright worker index (0-based) for debug logging */
  workerIndex: number
}

/** Worker context for logging */
interface LogCtx {
  workerIndex: number
}

/**
 * Create a tagged logger for a module.
 * Usage: `const log = createLogger('browser')` → `[e2e][w0][browser] message`
 */
export function createLogger(tag: string) {
  return {
    log(ctx: LogCtx, msg: string): void {
      if (process.env.DEBUG === '1') {
        process.stdout.write(`[e2e][w${ctx.workerIndex}][${tag}] ${msg}\n`)
      }
    },
    error(ctx: LogCtx, msg: string): void {
      if (process.env.DEBUG === '1') {
        process.stderr.write(`[e2e][w${ctx.workerIndex}][${tag}] ${msg}\n`)
      }
    },
  }
}

/**
 * Log a section header: `[e2e][w0] ----- Setup: store e2e-w0-123 -----`
 */
export function e2eSection(ctx: LogCtx, msg: string): void {
  if (process.env.DEBUG === '1') {
    process.stdout.write(`\n[e2e][w${ctx.workerIndex}] ----- ${msg} ----- \n`)
  }
}

/**
 * Log without worker context (for global setup before workers start).
 */
export function globalLog(tag: string, msg: string): void {
  if (process.env.DEBUG === '1') {
    process.stdout.write(`[e2e][${tag}] ${msg}\n`)
  }
}

export const directories = {
  root: path.resolve(__dirname, '../../..'),
  packages: {
    cli: path.resolve(__dirname, '../../../packages/cli'),
    app: path.resolve(__dirname, '../../../packages/app'),
    cliKit: path.resolve(__dirname, '../../../packages/cli-kit'),
  },
}

/**
 * The installed CLI that E2E_CLI_BIN names (the `bin/run.js` of an installed `@shopify/cli`, such as
 * a release tarball installed globally), or undefined when the tests run the CLI from source.
 */
export function installedCliBin(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const bin = env.E2E_CLI_BIN?.trim()
  return bin ? path.resolve(bin) : undefined
}

export const executables = {
  // Pseudo-terminals start this Node. On Windows, node-pty looks for a relative command on PATH by its
  // exact file name, without adding .exe, so it can't find `node`.
  node: process.execPath,
  cli: installedCliBin() ?? path.resolve(__dirname, '../../../packages/cli/bin/run.js'),
  // Apps are created from source even when testing an installed CLI: an unreleased CLI writes its own
  // version, not yet on npm, into a new app's dependencies, so the app's install would fail.
  createApp: path.resolve(__dirname, '../../../packages/create-app/bin/run.js'),
}

/**
 * Creates an isolated temporary directory with XDG subdirectories and .npmrc.
 * Returns the temp directory path and the env vars to pass to child processes.
 */
export function createIsolatedEnv(baseDir: string): {tempDir: string; xdgEnv: {[key: string]: string}} {
  const tempDir = fs.mkdtempSync(path.join(baseDir, 'e2e-'))

  const xdgDirs = {
    XDG_DATA_HOME: path.join(tempDir, 'XDG_DATA_HOME'),
    XDG_CONFIG_HOME: path.join(tempDir, 'XDG_CONFIG_HOME'),
    XDG_STATE_HOME: path.join(tempDir, 'XDG_STATE_HOME'),
    XDG_CACHE_HOME: path.join(tempDir, 'XDG_CACHE_HOME'),
  }

  for (const dir of Object.values(xdgDirs)) {
    fs.mkdirSync(dir, {recursive: true})
  }

  // Write .npmrc to ensure package resolution works in CI
  fs.writeFileSync(path.join(tempDir, '.npmrc'), '//registry.npmjs.org/')

  return {tempDir, xdgEnv: xdgDirs}
}

/**
 * Asserts that a required environment variable is set.
 * Call this at the top of tests that need specific env vars.
 */
export function requireEnv(env: E2EEnv, ...keys: (keyof Pick<E2EEnv, 'storeFqdn' | 'orgId'>)[]): void {
  for (const key of keys) {
    if (!env[key]) {
      const envVarNames: {[key: string]: string} = {
        storeFqdn: 'E2E_STORE_FQDN',
        orgId: 'E2E_ORG_ID',
      }
      throw new Error(`${envVarNames[key]} environment variable is required for this test`)
    }
  }
}

const E2E_APP_PREFIXES: Record<string, string> = {
  deploy1: 'dep1',
  deploy2: 'dep2',
  scaffold: 'scaf',
  'ext-only': 'exto',
  'ext-gen': 'extg',
  'hot-reload': 'hrel',
  'hot-create': 'hcrt',
  'hot-delete': 'hdel',
  'multi-cfg': 'mcfg',
  'mcfg-def': 'mdef',
  'toml-deploy': 'tdep',
  'toml-dev': 'tdev',
}

/**
 * Generate a short E2E app name that can be clustered by GitHub Actions run.
 */
export function e2eRunSegment(env: NodeJS.ProcessEnv = process.env): string {
  const runId = env.GITHUB_RUN_ID
  const runAttempt = env.GITHUB_RUN_ATTEMPT ?? '1'
  const shardNumber = env.E2E_SHARD?.split('/')[0] ?? '1'
  return runId ? `r${BigInt(runId).toString(36)}a${runAttempt}s${shardNumber}` : 'local'
}

/**
 * App names must fit in 30 characters, the limit of an app configuration's `name`. The time segment
 * keeps the last 7 base-36 digits of the time in milliseconds, which repeat only every 2.5 years, so
 * names still fit once GitHub run IDs need 8 base-36 digits.
 */
export function e2eAppName(prefix: string, env: NodeJS.ProcessEnv = process.env): string {
  const timestampSegment = Date.now().toString(36).slice(-7)

  return `E2E-${E2E_APP_PREFIXES[prefix] ?? prefix}-${e2eRunSegment(env)}-${timestampSegment}`
}

/**
 * Worker-scoped fixture providing environment configuration.
 * Env vars are optional — tests that need them should call requireEnv().
 */
export const envFixture = base.extend<{testSection: void}, {env: E2EEnv}>({
  // Auto-log TEST section header for every test
  testSection: [
    async ({env}, use, testInfo) => {
      e2eSection(env, `TEST: ${testInfo.title}`)
      await use()
    },
    {auto: true},
  ],
  env: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, workerInfo) => {
      const storeFqdn = process.env.E2E_STORE_FQDN ?? ''
      const orgId = process.env.E2E_ORG_ID ?? ''

      const tmpBase = process.env.E2E_TEMP_DIR ?? path.join(directories.root, '.e2e-tmp')
      fs.mkdirSync(tmpBase, {recursive: true})

      const {tempDir, xdgEnv} = createIsolatedEnv(tmpBase)
      const cloudflaredPath = path.join(
        tempDir,
        'cloudflared',
        process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared',
      )

      const portBase = 3457 + workerInfo.parallelIndex * 10
      const processEnv: NodeJS.ProcessEnv = {
        ...withoutTestAccountVariables(process.env),
        ...xdgEnv,
        SHOPIFY_CLI_CLOUDFLARED_PATH: cloudflaredPath,
        SHOPIFY_RUN_AS_USER: '0',
        SHOPIFY_CLI_NO_ANALYTICS: '1',
        NODE_OPTIONS: '',
        CI: '1',
        SHOPIFY_FLAG_CLIENT_ID: undefined,
        SHOPIFY_FLAG_GRAPHIQL_PORT: String(portBase),
        SHOPIFY_FLAG_THEME_APP_EXTENSION_PORT: String(portBase + 2),
      }

      if (storeFqdn) {
        processEnv.SHOPIFY_FLAG_STORE = storeFqdn
      }

      const env: E2EEnv = {
        storeFqdn,
        orgId,
        processEnv,
        tempDir,
        workerIndex: workerInfo.parallelIndex,
      }

      await use(env)

      // Cleanup
      fs.rmSync(tempDir, {recursive: true, force: true})
    },
    {scope: 'worker'},
  ],
})
