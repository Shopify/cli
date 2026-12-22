import {jsonOutputEnabled} from '../../public/node/environment.js'

// Plugins load their own copy of cli-kit, so the choice is kept on `globalThis`, where the CLI's hooks read it.
const jsonOutputChoiceKey = Symbol.for('shopify.cli.json-output')

/**
 * Records that the running command chose JSON output. The choice holds for the rest of the process.
 */
export function recordJsonOutputChoice(): void {
  ;(globalThis as {[key: symbol]: unknown})[jsonOutputChoiceKey] = true
}

/**
 * Whether the command chose JSON output: with `--json` or SHOPIFY_FLAG_JSON, which `jsonOutputEnabled` reads from the
 * process, or in a way that only its parsed flags show, such as `--output json` or an environment file. Notices and
 * reminders that the CLI shows on its own stay silent in JSON mode.
 *
 * @param environment - Process environment variables.
 * @returns True if the command chose JSON output.
 */
export function commandChoseJsonOutput(environment?: NodeJS.ProcessEnv): boolean {
  return jsonOutputEnabled(environment) || (globalThis as {[key: symbol]: unknown})[jsonOutputChoiceKey] === true
}
