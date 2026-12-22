import {DevSessionStatusManager} from './dev-session-status-manager.js'
import {DevSession} from './dev-session.js'
import {BaseProcess, DevProcessFunction} from '../types.js'
import {DeveloperPlatformClient} from '../../../../utilities/developer-platform-client.js'
import {AppLinkedInterface} from '../../../../models/app/app.js'
import {AppEventWatcher} from '../../app-events/app-event-watcher.js'

export interface DevSessionProcessOptions {
  developerPlatformClient: DeveloperPlatformClient
  storeFqdn: string
  apiKey: string
  url: string
  /** The secret path segment of the UI extensions server, which the WebSocket URL of the dev session names. */
  extensionServerKey: string
  app: AppLinkedInterface
  organizationId: string
  appId: string
  appWatcher: AppEventWatcher
  appPreviewURL: string
  devSessionStatusManager: DevSessionStatusManager
  unsafeValidation?: boolean
}

export interface DevSessionProcess extends BaseProcess<DevSessionProcessOptions> {
  type: 'dev-session'
}

export async function setupDevSessionProcess({
  app,
  apiKey,
  developerPlatformClient,
  ...options
}: Omit<DevSessionProcessOptions, 'extensions'>): Promise<DevSessionProcess | undefined> {
  return {
    type: 'dev-session',
    prefix: 'app-preview',
    function: pushUpdatesForDevSession,
    options: {
      app,
      apiKey,
      developerPlatformClient,
      ...options,
    },
  }
}

export const pushUpdatesForDevSession: DevProcessFunction<DevSessionProcessOptions> = async ({stdout}, options) => {
  await DevSession.start(options, stdout)
}
