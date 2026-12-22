import {runOnce} from './conf-store.js'
import {folderOthersCanWrite, writePermissionsToRemove} from './private-directory.js'
import {outputWarn} from '../../public/node/output.js'

interface WarningOptions {
  /** The real path of the folder to start checking from, instead of the root folder. Only tests set it. */
  root?: string
}

/**
 * Tells the user that the binaries go in the system's temporary folder, naming the folder on the path whose permissions
 * keep other users able to change what's in it, and the `chmod` that fixes it when the user can. The warning is shown
 * once for each folder that it names, so when the user fixes one and another one still keeps the cache from being
 * used, the next warning names that one.
 *
 * @param directory - The folder for downloaded binaries.
 * @param temporaryDirectory - The folder in the system's temporary folder.
 * @param options - The folder to start checking from, which defaults to the root folder.
 */
export function warnAboutTemporaryFolder(
  directory: string,
  temporaryDirectory: string,
  {root}: WarningOptions = {},
): void {
  const folder = folderOthersCanWrite(directory, {root}) ?? directory
  const permissions = writePermissionsToRemove(folder)
  const howToKeep = permissions
    ? `run \`chmod ${permissions} ${folder}\` or set XDG_CACHE_HOME to a folder that only you can write to.`
    : 'set XDG_CACHE_HOME to a folder that only you can write to.'
  const warn = () =>
    outputWarn(
      `Other users can change ${folder}, so Shopify CLI keeps the binaries it downloads in ${temporaryDirectory}, which the system clears. To keep them, ${howToKeep}`,
    )
  try {
    runOnce(`downloaded-binaries-warning-${folder}`, warn)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    // Without the conf store, the warning can't be kept from repeating.
    warn()
  }
}
