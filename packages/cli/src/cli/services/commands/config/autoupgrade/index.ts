import {autoUpgradeOffFile, installsDirectory} from '../../../../../launcher/installs.js'
import {launchContext} from '../../../../../launcher/launch-context.js'
import {getAutoUpgradeEnabled, setAutoUpgradeEnabled} from '@shopify/cli-kit/node/upgrade'
import {removeFileSync} from '@shopify/cli-kit/node/fs'
import {AbortError} from '@shopify/cli-kit/node/error'
import {closeSync, existsSync, lstatSync, mkdirSync, openSync} from 'node:fs'
import type {AutoUpgradeResult} from './types.js'

/**
 * Whether the CLI upgrades itself: only while the preference is on and the launcher's file doesn't turn it off.
 *
 * @param installsRoot - The folder of installed versions.
 * @returns The preference.
 */
export function getAutoUpgradeStatus(installsRoot: string = installsDirectory()): AutoUpgradeResult {
  return {enabled: getAutoUpgradeEnabled() && !existsSync(autoUpgradeOffFile(installsRoot))}
}

/**
 * Saves the auto-upgrade preference. The launcher reads a file in the folder of installed versions instead, so that
 * it runs the version that the package manager installed while auto-upgrade is off. Each change updates that file
 * before it saves the preference, so that the preference keeps its prior value when the file can't be changed.
 *
 * @param enabled - Whether the CLI upgrades itself.
 * @param installsRoot - The folder of installed versions.
 * @returns The preference.
 */
export function configureAutoUpgrade(enabled: boolean, installsRoot: string = installsDirectory()): AutoUpgradeResult {
  const offFile = autoUpgradeOffFile(installsRoot)
  if (enabled) {
    removeOffFile(offFile)
  } else {
    createInstallsFolder(installsRoot)
    createOffFile(offFile)
  }
  setAutoUpgradeEnabled(enabled)
  return {enabled}
}

/**
 * Removes the launcher's auto-upgrade-off file while the saved preference is on, when only that file kept copies from
 * running in this launch, for example because an older CLI, which saves the same preference and knows nothing of the
 * file, turned auto-upgrade on. From the next launch on, the launcher lets copies run, as the preference says. Never
 * throws.
 *
 * @param offFile - The launcher's file, when only that file kept copies from running in this launch.
 */
export function removeStaleAutoUpgradeOffFile(offFile: string | undefined = launchContext()?.autoUpgradeOffFile): void {
  try {
    if (!offFile || !getAutoUpgradeEnabled()) return
    removeFileSync(offFile)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    // The next command tries again, and `shopify config autoupgrade on` says why when it can't remove the file.
  }
}

/**
 * Writes the launcher's auto-upgrade-off file again while auto-upgrade is off, when the launcher found no file and let
 * copies run, for example because the file was deleted while the preference stayed off, or the preference was saved
 * before the file existed. From the next launch on, the launcher runs the version that the package manager installed.
 * Never throws.
 *
 * @param installsRoot - The folder of installed versions, when the launcher let copies run in this launch.
 */
export function restoreAutoUpgradeOffFile(installsRoot: string | undefined = launchContext()?.installsDirectory): void {
  try {
    if (!installsRoot || getAutoUpgradeEnabled()) return
    createInstallsFolder(installsRoot)
    createOffFile(autoUpgradeOffFile(installsRoot))
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    // `shopify config autoupgrade off` says why when it can't write the file.
  }
}

/**
 * Creates the folder of installed versions, and each missing folder above it, so that only the user can open them,
 * whatever the umask: the launcher runs copies only from folders that no other user can change.
 *
 * @param installsRoot - The folder of installed versions.
 */
function createInstallsFolder(installsRoot: string): void {
  try {
    mkdirSync(installsRoot, {recursive: true, mode: 0o700})
  } catch (error) {
    if (!(error instanceof Error)) throw error
    throw new AbortError(`Couldn't turn off auto-upgrade for the launcher: ${error.message}`)
  }
}

/**
 * Removes the auto-upgrade-off file, so that the launcher runs copies again.
 *
 * @param path - The path of the file.
 */
function removeOffFile(path: string): void {
  try {
    removeFileSync(path)
  } catch (error) {
    if (!(error instanceof Error)) throw error
    throw new AbortError(`Couldn't turn on auto-upgrade for the launcher: ${error.message}`)
  }
}

/**
 * Creates the auto-upgrade-off file without following a link, which another user of a shared cache folder could have
 * put there to make the CLI overwrite a file of the user's.
 *
 * @param path - The path of the file.
 */
function createOffFile(path: string): void {
  try {
    closeSync(openSync(path, 'wx'))
  } catch (error) {
    if (!(error instanceof Error)) throw error
    if (!('code' in error && error.code === 'EEXIST')) {
      throw new AbortError(`Couldn't turn off auto-upgrade for the launcher: ${error.message}`)
    }
    if (lstatSync(path).isFile()) return
    throw new AbortError(`Couldn't turn off auto-upgrade for the launcher, because ${path} isn't a file.`)
  }
}
