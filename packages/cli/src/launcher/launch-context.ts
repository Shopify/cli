/**
 * The launch, as the launcher described it, for code that runs after the launcher handed over.
 */
import type {LaunchContext} from '../launcher.js'

const launchContextKey = Symbol.for('shopify.cli.launch-context')

/**
 * Records the launch for the rest of the process.
 *
 * @param context - What the launcher knows about this launch.
 */
export function publishLaunchContext(context: LaunchContext): void {
  ;(globalThis as {[key: symbol]: unknown})[launchContextKey] = context
}

/**
 * The launch of this process.
 *
 * @returns What the launcher knew, or undefined when the CLI didn't start through a launcher, as in development.
 */
export function launchContext(): LaunchContext | undefined {
  return (globalThis as {[key: symbol]: unknown})[launchContextKey] as LaunchContext | undefined
}
