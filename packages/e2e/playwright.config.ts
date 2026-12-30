import {TEST_TIMEOUT} from './setup/constants.js'
import {isTestAccountMode} from './setup/test-account.js'
import {config} from 'dotenv'
import {defineConfig} from '@playwright/test'

config()

const isCI = Boolean(process.env.CI)

export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  workers: 4,
  maxFailures: isCI ? 3 : 0, // Stop early in CI after 3 failures
  reporter: isCI ? [['html', {open: 'never'}], ['list']] : [['list']],
  timeout: TEST_TIMEOUT.default, // Heavy tests override via test.setTimeout()
  globalTimeout: 20 * 60 * 1000,

  use: {
    trace: isCI ? 'on' : 'off',
    screenshot: isCI ? 'on' : 'off',
    video: 'off',
  },
  projects: [
    {
      name: 'local',
      testMatch: [
        'tests/smoke.spec.ts',
        'tests/smoke-pty.spec.ts',
        'tests/fixture-toml.spec.ts',
        'tests/auth-diagnostics.spec.ts',
        'tests/persistent-stores.spec.ts',
        'tests/dashboard.spec.ts',
        'tests/toml-syntax.spec.ts',
        'tests/test-account.spec.ts',
        'tests/cli-scopes.spec.ts',
        'tests/installed-cli.spec.ts',
      ],
    },
    {
      name: 'remote-auth',
      testMatch: 'setup/global-auth.setup.ts',
      teardown: 'remote-auth-teardown',
      // Traces record the parameters of each call, so a test-account login's would hold the storage
      // state it applies. A screenshot of a page left open, as when the setup times out, would show the
      // account.
      use: isTestAccountMode() ? {trace: 'off', screenshot: 'off'} : {},
    },
    {
      // Turns back on a developer's auto-upgrade setting that global auth turned off for the run.
      name: 'remote-auth-teardown',
      testMatch: 'setup/global-auth.teardown.ts',
    },
    {
      name: 'remote',
      testMatch: 'tests/*.spec.ts',
      testIgnore: [
        'tests/smoke.spec.ts',
        'tests/smoke-pty.spec.ts',
        'tests/fixture-toml.spec.ts',
        'tests/auth-diagnostics.spec.ts',
        'tests/persistent-stores.spec.ts',
        'tests/dashboard.spec.ts',
        'tests/toml-syntax.spec.ts',
        'tests/test-account.spec.ts',
        'tests/cli-scopes.spec.ts',
        'tests/installed-cli.spec.ts',
      ],
      dependencies: ['remote-auth'],
      // These tests drive no browser pages. Their Dev Dashboard requests carry the session cookie and
      // the load-test header, which a trace would record.
      use: {trace: 'off'},
    },
  ],
})
