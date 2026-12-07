import {prepareGlobalAuth} from './global-auth.js'
import {readAuthRetryOptions} from './auth-diagnostics.js'
import {TEST_TIMEOUT} from './constants.js'
import {test as setup} from '@playwright/test'

setup('authenticate', async () => {
  setup.setTimeout(TEST_TIMEOUT.long)
  // Playwright's retry starts a new login right after the failed one, which the account's throttling
  // tends to answer with 429. Wait as long as between login attempts first.
  if (setup.info().retry > 0) {
    await new Promise((resolve) => setTimeout(resolve, readAuthRetryOptions().delayMs))
  }
  await prepareGlobalAuth()
})
