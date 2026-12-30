import {authStatePaths} from './auth-state.js'
import {installedCliBin} from './env.js'
import {restoreInstalledCliAutoUpgrade} from './installed-cli.js'
import {withoutTestAccountVariables} from './test-account.js'
import {test as teardown} from '@playwright/test'

teardown('restore the installed CLI auto-upgrade setting', async () => {
  const cliBin = installedCliBin()
  if (!cliBin) return
  await restoreInstalledCliAutoUpgrade({
    cliBin,
    processEnv: {...withoutTestAccountVariables(process.env), SHOPIFY_CLI_NO_ANALYTICS: '1', NODE_OPTIONS: ''},
    restorePath: authStatePaths().autoUpgradeRestorePath,
  })
})
