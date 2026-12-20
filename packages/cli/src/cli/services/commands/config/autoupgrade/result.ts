import {autoUpgradeJsonOutputSchema, type AutoUpgradeResult} from './types.js'
import {launchContext} from '../../../../../launcher/launch-context.js'
import {CLI_KIT_VERSION} from '@shopify/cli-kit/common/version'
import {outputResult} from '@shopify/cli-kit/node/output'
import {renderInfo} from '@shopify/cli-kit/node/ui'

export function presentAutoUpgradeResult(result: AutoUpgradeResult, format: 'json' | 'text'): void {
  if (format === 'json') {
    outputResult(autoUpgradeJsonOutputSchema.encode({enabled: result.enabled}))
    return
  }

  // While auto-upgrade is off, the launcher runs the version that the package manager installed.
  const installedVersion = launchContext()?.installed.version ?? CLI_KIT_VERSION
  renderInfo({
    body: result.enabled
      ? 'Auto-upgrade on. Shopify CLI will update automatically once per day.'
      : `Auto-upgrade off. Shopify CLI runs ${installedVersion}, the version that your package manager installed. Run \`shopify upgrade\` to update manually.`,
  })
}
