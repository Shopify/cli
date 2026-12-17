import {environmentVariables} from '../../constants.js'
import {isTruthy} from '../../../../public/node/context/utilities.js'

export const EVENT_COLLECTOR_ANALYTICS_DEFAULT = false

/**
 * Checks whether to send command analytics to the event collector too.
 * The module stays small so each command can check without loading the event collector code.
 *
 * @param env - The current process's environment variables.
 * @param defaultValue - The result when the opt-in variable is unset or empty.
 * @returns The default when the opt-in variable is unset or empty. Otherwise, whether the variable is truthy.
 */
export function eventCollectorAnalyticsEnabled(
  env = process.env,
  defaultValue = EVENT_COLLECTOR_ANALYTICS_DEFAULT,
): boolean {
  const value = env[environmentVariables.eventCollectorAnalytics]
  return value ? isTruthy(value) : defaultValue
}
