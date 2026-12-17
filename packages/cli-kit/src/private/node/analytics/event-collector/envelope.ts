import {buildCliCommandEvent, type CommandEventSource} from './command-event.js'
import {uuidPattern} from './privacy.js'
import {uint64} from './proto-json.js'
import {JsonMap} from '../../../common/json.js'

export const CLI_COMMAND_EVENT_TYPE_URL = 'type.googleapis.com/shopify.apps.cli.CliCommandEvent'

/**
 * The collector treats an empty consent list as essential consent only. Command events need only essential consent.
 *
 * @returns The user consents of the event envelope.
 */
function userConsents(): JsonMap[] {
  return []
}

const maxUint64 = '18446744073709551615'

function isUint64Id(value: string): boolean {
  return (
    /^[1-9][0-9]*$/.test(value) &&
    (value.length < maxUint64.length || (value.length === maxUint64.length && value <= maxUint64))
  )
}

/**
 * Chooses the accounts of the event from the user ID and its kind. One decision sets both the ID and the kind.
 *
 * - A Shopify account UUID is the account of the event.
 * - A numeric ID of a store's admin user is that admin user. The event also carries the account signed in to the CLI.
 * - A preview store created without an account reports a shop ID, which is not a user. The event carries only the
 *   account signed in to the CLI.
 * - A pseudonym from a token or a password is not an account. An ID of unknown kind is not an account either.
 *
 * A user ID with no kind that equals the ID of the account signed in to the CLI is that account. Each ID must match the
 * format of its field, so a numeric ID never reaches `identity_account.uuid`.
 *
 * @param source - The command analytics payload.
 * @returns The account fields of the event's user context.
 */
function userAccounts(source: CommandEventSource): {identity_account?: JsonMap; admin_user?: JsonMap} {
  const userId = source.public.user_id
  const loggedInUserId = source.eventCollector?.logged_in_user_id
  const loggedInAccount = loggedInUserId && uuidPattern.test(loggedInUserId) ? {uuid: loggedInUserId} : undefined
  const kind = source.eventCollector?.user_id_kind ?? (userId === loggedInUserId ? 'account' : undefined)

  switch (kind) {
    case 'account':
      return uuidPattern.test(userId) ? {identity_account: {uuid: userId}} : {}
    case 'store_admin_user':
      return isUint64Id(userId) ? {identity_account: loggedInAccount, admin_user: {id: {lowid: userId}}} : {}
    case 'preview_store_shop':
      return {identity_account: loggedInAccount}
    case 'credential':
    case undefined:
      return {}
  }
}

/**
 * Builds the event envelope that carries the command event.
 *
 * @param source - The command analytics payload.
 * @returns The event in ProtoJSON.
 */
export function buildEventEnvelope(source: CommandEventSource): JsonMap {
  const data = source.public

  return {
    event_class: 'EVENT_CLASS_EVENT',
    source: 'EVENT_APP_SHOPIFY_CLI',
    data_originator: 'DATA_ORIGINATOR_SHOPIFY',
    user: {
      type: 'USER_TYPE_MERCHANT',
      is_shopify_employee_impersonation: false,
      ...userAccounts(source),
      device_install: deviceInstall(source),
    },
    organization: globalIdContext(data.business_platform_id),
    shop: globalIdContext(data.store_id),
    user_consents: userConsents(),
    payload: {'@type': CLI_COMMAND_EVENT_TYPE_URL, ...buildCliCommandEvent(source)},
  }
}

/**
 * The CLI installation, identified by the random ID in the CLI's configuration file. The event never carries the
 * Monorail device ID, because the Monorail device ID is a hash of a hardware address, which nobody can reset.
 *
 * @param source - The command analytics payload.
 * @returns The device install context of the event's user context.
 */
function deviceInstall(source: CommandEventSource): JsonMap | undefined {
  const id = source.eventCollector?.device_install_id
  return id ? {id} : undefined
}

function globalIdContext(id: number | null | undefined): JsonMap | undefined {
  const lowid = uint64(id)
  return lowid && lowid !== '0' ? {id: {lowid}} : undefined
}
