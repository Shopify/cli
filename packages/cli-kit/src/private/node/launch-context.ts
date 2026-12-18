/**
 * What the launcher of `@shopify/cli` recorded about this launch. The launcher and the version it starts each bundle
 * their own copy of cli-kit, so the launcher publishes it on `globalThis`, in the schema 1 `LaunchContext` format.
 */
const launchContextKey = Symbol.for('shopify.cli.launch-context')

/**
 * The version that the package manager installed, when a launcher started this process. A launcher can run a newer
 * copy that the CLI installed for itself.
 *
 * @returns The version, or undefined when the CLI didn't start through a launcher.
 */
export function packageManagerCLIVersion(): string | undefined {
  const context = (globalThis as {[key: symbol]: unknown})[launchContextKey] as
    | {installed?: {version?: unknown}}
    | undefined
  const version = context?.installed?.version
  return typeof version === 'string' ? version : undefined
}
