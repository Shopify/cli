import {launchContext} from '../launcher/launch-context.js'
import {hook as cliKitPostrun} from '@shopify/cli-kit/node/hooks/postrun'
import type {Hook} from '@oclif/core'

/**
 * Keeps the launcher's auto-upgrade-off file in step with the saved auto-upgrade preference, then runs cli-kit's hook,
 * whose upgrade can replace the files of the running CLI. Only a launch that let copies run, or one that only the file
 * kept from running them, loads this code.
 *
 * @param options - The command that ran.
 * @returns Nothing.
 */
export default async function hook(this: Hook.Context, options: Parameters<Hook.Postrun>[0]): Promise<void> {
  const context = launchContext()
  if (context?.installsDirectory) {
    const {restoreAutoUpgradeOffFile} = await import('../cli/services/commands/config/autoupgrade/index.js')
    restoreAutoUpgradeOffFile()
  } else if (context?.autoUpgradeOffFile) {
    const {removeStaleAutoUpgradeOffFile} = await import('../cli/services/commands/config/autoupgrade/index.js')
    removeStaleAutoUpgradeOffFile()
  }
  return cliKitPostrun.call(this, options)
}
