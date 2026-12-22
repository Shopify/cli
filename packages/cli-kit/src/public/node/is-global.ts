import {cwd, dirname, joinPath, normalizePath, sniffForPath} from './path.js'
import {isUnitTest} from './context/local.js'
import {findPathUpSync, globSync} from './fs.js'
import {
  currentLaunch,
  runsAsProjectDependency,
  runsFromDirectory,
  type ProjectLaunch,
} from '../../private/node/cli-install.js'
import {realpathSync} from 'fs'
import type {PackageManager} from './node-package-manager.js'

let _isGlobal: boolean | undefined

// The folders that show which package manager installed a global CLI, matched as whole folder names, so that a folder
// whose name only holds a package manager's name, such as `ubuntu`, doesn't count.
const packageManagerFolders = {
  yarn: /(?:^|\/)\.?yarn(?:\/|$)/,
  // Its home folder and the `.pnpm` folder of pnpm 10 and earlier, or the layout of the store of later versions.
  pnpm: /(?:^|\/)\.?pnpm(?:\/|$)|\/v\d+\/links\/@[^/]*\/[^/]+\/\d[^/]*\/[\da-f]+\/node_modules(?:\/|$)/,
  // A folder named `.bun` or `bun`, or the layout of Bun's global folder, wherever Bun is installed.
  bun: /(?:^|\/)\.?bun(?:\/|$)|\/install\/global\/node_modules(?:\/|$)/,
}

/**
 * Returns true if the current process is running in a global context.
 *
 * @param argv - The arguments passed to the process.
 * @returns `true` if the current process is running in a global context.
 */
export function currentProcessIsGlobal(argv = process.argv): boolean {
  // If we are running tests, we need to disable the cache
  try {
    if (_isGlobal !== undefined && !isUnitTest()) return _isGlobal

    // From node docs: "The second element [of the array] will be the path to the JavaScript file being executed"
    const binDir = argv[1] ?? ''
    if (!binDir) {
      return true
    }

    // A local CLI is a dependency of a project, or of a workspace that contains it, whatever kind of project it is. A
    // package manager can run it from the root of the workspace, so the project can be the process's folder, the folder
    // that the package manager started from, or the folder of --path.
    const launch = currentLaunch(argv)
    _isGlobal = !runsAsProjectDependency(launch) && !runsFromAppOrHydrogenProject(launch)
    return _isGlobal
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    return false
  }
}

/**
 * Whether the CLI runs from inside the app or Hydrogen project of the folder of --path, or else of the current folder.
 * Yarn Plug'n'Play can unplug a project's CLI into a folder that the project's configuration names, such as
 * `vendor/unplugged`, which `runsAsProjectDependency` recognizes only when the `.yarnrc.yml` file of the project's root
 * folder names it. Only app and Hydrogen projects count: a global installation can be inside the home folder, which can
 * hold a package.json, and the user can work there.
 *
 * @param launch - The paths, arguments, environment and folder of the launch.
 * @returns True when the CLI's script, as given or by its real path, is inside the project.
 */
function runsFromAppOrHydrogenProject(launch: ProjectLaunch): boolean {
  const projectDirectory = getProjectDir(sniffForPath(launch.argv) ?? cwd())
  return projectDirectory !== undefined && runsFromDirectory(launch, projectDirectory)
}

/**
 * Installs the global Shopify CLI, using the provided package manager.
 *
 * @param packageManager - The package manager to use.
 */
export async function installGlobalShopifyCLI(packageManager: PackageManager): Promise<void> {
  const {outputInfo} = await import('./output.js')
  const {exec} = await import('./system.js')
  const {jsonOutputEnabled} = await import('./environment.js')
  const args =
    packageManager === 'yarn' ? ['global', 'add', '@shopify/cli@latest'] : ['install', '-g', '@shopify/cli@latest']
  outputInfo(`Running ${packageManager} ${args.join(' ')}...`)
  await exec(packageManager, args, jsonOutputEnabled() ? {} : {stdio: 'inherit'})
}

/**
 * Returns the Homebrew formula that installed the running CLI.
 *
 * @param env - Environment variables set by the Homebrew wrapper.
 * @returns The wrapper's formula name, or the unversioned formula for older installs.
 */
export function getHomebrewCLIFormula(env = process.env): string {
  return env.SHOPIFY_HOMEBREW_FORMULA ?? 'shopify-cli'
}

export interface InstallGlobalCLIPromptResult {
  install: boolean
  alreadyInstalled: boolean
}
/**
 * Prompts the user to install the global CLI.
 *
 * @returns `true` if the user has installed the global CLI.
 */
export async function installGlobalCLIPrompt(): Promise<InstallGlobalCLIPromptResult> {
  const {terminalSupportsPrompting} = await import('./system.js')
  if (!terminalSupportsPrompting()) return {install: false, alreadyInstalled: false}
  const {globalCLIVersion} = await import('./version.js')
  if (await globalCLIVersion()) {
    return {install: false, alreadyInstalled: true}
  }
  const {renderSelectPrompt} = await import('./ui.js')
  const result = await renderSelectPrompt({
    message: 'We recommend installing Shopify CLI globally in your system. Would you like to install it now?',
    choices: [
      {value: 'yes', label: 'Yes'},
      {value: 'no', label: 'No, just for this project'},
    ],
  })

  return {install: result === 'yes', alreadyInstalled: false}
}

/**
 * Infers the package manager used by the global CLI.
 *
 * @param argv - The arguments passed to the process.
 * @param env - The environment variables of the process.
 * @returns The package manager used by the global CLI.
 */
export function inferPackageManagerForGlobalCLI(argv = process.argv, env = process.env): PackageManager {
  if (!currentProcessIsGlobal(argv)) return 'unknown'

  // Check for Homebrew first (most reliable via environment variable)
  if (env.SHOPIFY_HOMEBREW_FORMULA) {
    return 'homebrew'
  }

  const processArgv = argv[1] ?? ''
  const symlinkPath = processArgv.toLowerCase()

  // Resolve symlinks to get the real path of the binary.
  let realPath = symlinkPath
  try {
    realPath = realpathSync(processArgv).toLowerCase()
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    // fall back to using the original path for detection
  }

  // Inspect both the (unresolved) symlink path and the resolved real path. Some
  // package managers — notably bun (`~/.bun/bin/<name>`) — install global binaries
  // as symlinks pointing into a generic `node_modules` directory whose real path
  // no longer contains the package manager name. The original symlink under the
  // PM's bin dir is the most reliable signal in that case.
  const matches = (packageManager: keyof typeof packageManagerFolders) =>
    [realPath, symlinkPath].some((path) => packageManagerFolders[packageManager].test(normalizePath(path)))

  if (matches('yarn')) return 'yarn'
  if (matches('pnpm')) return 'pnpm'
  if (matches('bun')) return 'bun'

  // Check for Homebrew via Cellar path (resolved symlink)
  if (realPath.includes('/cellar/')) return 'homebrew'

  return 'npm'
}

/**
 * Returns the project directory for the given path.
 *
 * @param directory - The path to search upward from.
 * @returns The project root directory, or undefined if not found.
 */
export function getProjectDir(directory: string): string | undefined {
  const configFiles = ['shopify.app{,.*}.toml', 'hydrogen.config.js', 'hydrogen.config.ts']
  const existsConfigFile = (directory: string) => {
    const configPaths = globSync(configFiles.map((file) => joinPath(directory, file)))
    return configPaths.length > 0 ? configPaths[0] : undefined
  }
  try {
    const configFile = findPathUpSync(existsConfigFile, {
      cwd: directory,
      type: 'file',
    })
    if (configFile) return dirname(configFile)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    return undefined
  }
}
