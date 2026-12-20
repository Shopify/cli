/**
 * Loads parts of the CLI after the launcher handed over: a command loads its own modules only when it runs, so a
 * damaged copy can fail then.
 */
import {quarantine} from './installs.js'
import {launchContext} from './launch-context.js'
import {AbortError} from '@shopify/cli-kit/node/error'
import {dirname} from '@shopify/cli-kit/node/path'

/**
 * Loads a part of the CLI, such as a command's module. When that fails in an installed copy, the copy is
 * quarantined, so that the next launch runs another version instead of failing the same way.
 *
 * @param load - Loads the part.
 * @returns What `load` returns.
 * @throws AbortError when a part of an installed copy fails to load, and otherwise the error of `load`.
 */
export async function loadPartOfCLI<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load()
  } catch (error) {
    const context = launchContext()
    if (context?.selected.source !== 'copy') throw error
    // The copy's package is <version>/node_modules/@shopify/cli.
    quarantine(dirname(dirname(dirname(context.selected.directory))), error)
    throw new AbortError(
      `Shopify CLI ${context.selected.version} couldn't load this command, because some of its files are missing or damaged.`,
      'Run the command again: Shopify CLI then runs another version.',
    )
  }
}
