import {CLI_DEFAULT_SCOPES} from '../setup/test-account.js'
import {expect, test} from '@playwright/test'

// Playwright's loader can't import cli-kit's source here: scopes.ts reaches cli-kit's Ink components,
// whose JSX Babel rejects. So this reads the built cli-kit, which the local project's CLI tests need too.
const builtScopesModule = new URL('../../cli-kit/dist/private/node/session/scopes.js', import.meta.url)

test('the test-account token set requests exactly the scopes auth login requests', async () => {
  const {allDefaultScopes} = (await import(builtScopesModule.href)) as {allDefaultScopes: () => string[]}

  expect(CLI_DEFAULT_SCOPES).toEqual(allDefaultScopes())
})
