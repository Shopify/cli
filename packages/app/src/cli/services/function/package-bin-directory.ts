import {findPathUpSync} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {fileURLToPath} from 'node:url'

/**
 * The `bin` folder of the package that runs this code, where earlier versions of the CLI kept the binaries that they
 * downloaded: the one next to the nearest `package.json` above the module, whether a bundle holds the module or the
 * package's own build does. In the CLI that a package manager installs, it's the folder that holds `run.js`, and in a
 * copy that the CLI installs for itself, that copy's own folder.
 *
 * @param moduleURL - The file URL of the module that runs. Only tests pass it.
 * @returns The folder, which might not exist, or undefined when no `package.json` is above the module.
 */
export function packageBinDirectory(moduleURL: string = import.meta.url): string | undefined {
  const packageJson = findPathUpSync('package.json', {cwd: dirname(fileURLToPath(moduleURL)), type: 'file'})
  return packageJson ? joinPath(dirname(packageJson), 'bin') : undefined
}
