/**
 * The launcher of Shopify CLI: `bin/run.js` calls {@link launchCLI}, which runs the version that the package manager
 * installed, or a newer copy of the CLI that it installed for itself.
 *
 * The launcher of a package-manager installation never changes after it's installed, while the copies it runs keep
 * changing, so this module's exports are a contract between versions: any version's launcher calls
 * {@link prepareCLI} of another version with a schema 1 {@link LaunchContext}. Keep this module small: it loads before
 * every command.
 */
import {
  autoUpgradeOffFile,
  installsDirectory,
  isHomebrewInstallation,
  isPnpmInstallation,
  platformInstallsDirectory,
  quarantine,
} from './launcher/installs.js'
import {publishLaunchContext} from './launcher/launch-context.js'
import {installedCopies, installedOnlyReason, type InstalledCopy} from './launcher/select.js'
import {CLI_KIT_VERSION} from '@shopify/cli-kit/common/version'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {fileURLToPath, pathToFileURL} from 'node:url'

/** What the launcher tells the version that it starts. */
export interface LaunchContext {
  schema: 1
  /** The version that the package manager installed, whose launcher runs. */
  installed: {version: string; directory: string}
  /** The version that runs. */
  selected: {version: string; directory: string; source: 'installed' | 'copy'}
  /** The folder of installed copies, when copies may run. */
  installsDirectory?: string
  /** A copy that failed to start in this launch, and was quarantined. */
  quarantined?: {version: string; code?: string}
  /** The auto-upgrade-off file, when only that file kept copies from running. */
  autoUpgradeOffFile?: string
}

type PrepareCLI = (context: LaunchContext) => Promise<() => Promise<void>>

interface Launch {
  installedVersion: string
  argv: string[]
  env: NodeJS.ProcessEnv
  workingDirectory: string
  nodeVersion: string
  /** Loads the installed version. */
  prepareInstalled: PrepareCLI
}

const listenedEvents = ['uncaughtException', 'unhandledRejection', 'SIGINT', 'SIGTERM', 'SIGQUIT', 'exit'] as const

/**
 * Runs Shopify CLI: the newest usable installed copy of the CLI when copies may run, otherwise the version that the
 * package manager installed. A copy that fails to load is quarantined, and the next one, or the installed version,
 * runs instead in the same process.
 *
 * @param launcherURL - The URL of the launcher script, `bin/run.js`.
 * @param launch - This launch's version, arguments and environment. Defaults to the current process.
 * @returns A promise that settles when the command finishes.
 */
export async function launchCLI(launcherURL: string, launch: Launch = currentLaunch()): Promise<void> {
  // bin/run.js is in the package's bin folder.
  const installedDirectory = dirname(dirname(fileURLToPath(launcherURL)))
  const context: LaunchContext = {
    schema: 1,
    installed: {version: launch.installedVersion, directory: installedDirectory},
    selected: {version: launch.installedVersion, directory: installedDirectory, source: 'installed'},
  }

  for (const copy of findCopies(launcherURL, launch, context)) {
    // Copies load one at a time: the next one is only needed when this one fails.
    // eslint-disable-next-line no-await-in-loop
    const run = await prepareCopy(copy, context)
    if (run) return run()
  }
  const run = await launch.prepareInstalled(context)
  return run()
}

/**
 * Loads this version of the CLI, ready to run the command in `process.argv`. Loading and running are separate steps,
 * so a launcher can tell a version that doesn't load from a command that fails.
 *
 * @param context - What the launcher knows about this launch.
 * @returns A function that runs the command.
 * @public Launchers of other versions import it.
 */
export async function prepareCLI(context: LaunchContext): Promise<() => Promise<void>> {
  const {prepareShopifyCLI} = await import('./bootstrap.js')
  publishLaunchContext(context)
  return prepareShopifyCLI({development: false})
}

function currentLaunch(): Launch {
  return {
    installedVersion: CLI_KIT_VERSION,
    argv: process.argv,
    env: process.env,
    // Not cli-kit's cwd(), which prefers INIT_CWD: commands resolve a relative --path from the process's folder.
    // eslint-disable-next-line @shopify/cli/no-process-cwd
    workingDirectory: process.cwd(),
    nodeVersion: process.versions.node,
    prepareInstalled: prepareCLI,
  }
}

function findCopies(launcherURL: string, launch: Launch, context: LaunchContext): InstalledCopy[] {
  try {
    const reason = installedOnlyReason({
      installedVersion: launch.installedVersion,
      launcherPath: fileURLToPath(launcherURL),
      argv: launch.argv,
      env: launch.env,
      workingDirectory: launch.workingDirectory,
    })
    // The CLI keeps the file in step with the saved preference after the command.
    if (reason === 'turned-off') context.autoUpgradeOffFile = autoUpgradeOffFile(installsDirectory(launch.env))
    if (reason) return []
    // Homebrew upgrades its own installation, checking the checksum that its formula pins, so it runs no copies.
    if (isHomebrewInstallation(context.installed.directory, launch.env)) return []
    const root = installsDirectory(launch.env)
    context.installsDirectory = root
    const pnpm = isPnpmInstallation(context.installed.directory)
    return installedCopies({
      platformDirectory: platformInstallsDirectory(root, {pnpm}),
      installedVersion: launch.installedVersion,
      nodeVersion: launch.nodeVersion,
    })
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    // Copies only make the CLI newer: the installed version runs whenever they can't be read.
    return []
  }
}

async function prepareCopy(copy: InstalledCopy, context: LaunchContext): Promise<(() => Promise<void>) | undefined> {
  const processEvents: NodeJS.EventEmitter = process
  const listeners = listenedEvents.map((event) => [event, processEvents.listeners(event)] as const)
  try {
    const copyLauncher = (await import(pathToFileURL(joinPath(copy.cliDirectory, 'dist', 'launcher.js')).href)) as {
      prepareCLI: PrepareCLI
    }
    return await copyLauncher.prepareCLI({
      ...context,
      selected: {version: copy.version, directory: copy.cliDirectory, source: 'copy'},
    })
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    // A copy can fail after adding process listeners, such as signal handlers, that would then act twice.
    for (const [event, before] of listeners) {
      for (const listener of processEvents.listeners(event)) {
        if (!before.includes(listener)) processEvents.removeListener(event, listener as (...args: unknown[]) => void)
      }
    }
    quarantine(copy.directory, error)
    context.quarantined = {version: copy.version, code: errorCode(error)}
    return undefined
  }
}

function errorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code
  }
  return undefined
}
