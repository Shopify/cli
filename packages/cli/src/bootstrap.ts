/**
 * Lightweight CLI bootstrap module.
 *
 * This file is the entry point for bin/dev.js and bin/run.js.
 * It intentionally does NOT import any command modules or heavy packages.
 * Commands are loaded lazily by oclif from the manifest + index.ts only when needed.
 */
import {getManifestCommands, loadCommand} from './command-registry.js'
import {renderUncaughtError} from './uncaught-error-handler.js'
import {createGlobalProxyAgent} from 'global-agent'
import {runCLI} from '@shopify/cli-kit/node/cli'
import {launchCLI} from '@shopify/cli-kit/node/cli-launcher'

// Setup global support for environment variable based proxy configuration.
createGlobalProxyAgent({
  environmentVariableNamespace: 'SHOPIFY_',
  forceGlobalAgent: true,
  socketConnectionTimeout: 60000,
})

// In some cases (for example when we boot the proxy server), when an exception is
// thrown, no 'exit' signal is sent to the process. We don't understand this fully.
// This means that any cleanup code that depends on "process.on('exit', ...)" will
// not be called. The tunnel plugin is an example of that. Here we make sure to print
// the error stack and manually call exit so that the cleanup code is called. This
// makes sure that there are no lingering tunnel processes.
// eslint-disable-next-line @typescript-eslint/no-misused-promises
process.on('uncaughtException', async (err) => {
  await renderUncaughtError(err)
  process.exit(1)
})
const processEvents: NodeJS.EventEmitter = process
let shutdownRequested = false
const signals = ['SIGINT', 'SIGTERM', 'SIGQUIT']
signals.forEach((signal) => {
  process.on(signal, () => {
    // A repeated signal must not interrupt a command that is flushing its output.
    if (shutdownRequested) return
    shutdownRequested = processEvents.emit('shopify:signal', signal)
    if (!shutdownRequested) process.exit(1)
  })
})

// Sometimes we want to specify a precise amount of stdout columns, for example in
// CI or on a cloud environment.
const columns = Number(process.env.SHOPIFY_CLI_COLUMNS)
if (!isNaN(columns)) {
  process.stdout.columns = columns
}

interface RunShopifyCLIOptions {
  development: boolean
}

async function runShopifyCLI(options: RunShopifyCLIOptions) {
  const runCommand = await prepareShopifyCLI(options)
  await runCommand()
}

/**
 * Sets up the environment, loads the modules that start the CLI and reads its command manifest, without running the
 * command yet. The launcher calls the two steps apart, so that a copy of the CLI with missing or damaged files fails
 * before the command runs, when the launcher can still run another version.
 *
 * @param options - Whether the CLI runs in development.
 * @returns A function that runs the command.
 */
export async function prepareShopifyCLI({development}: RunShopifyCLIOptions): Promise<() => Promise<void>> {
  let runCommand = async () => {}
  // runCLI sets up the environment, such as DEBUG for --verbose, and then calls this to launch oclif. The modules that
  // launchCLI loads before it runs the command load here, after that setup, as cli-kit's runCLI requires.
  await runCLI({moduleURL: import.meta.url, development, lazyCommandLoader: loadCommand}, async (launchOptions) => {
    await Promise.all([
      import('@shopify/cli-kit/node/context/local'),
      import('@shopify/cli-kit/node/custom-oclif-loader'),
      import('@oclif/core'),
    ])
    // With a damaged manifest, oclif would look for every command, and then each command would fail to load.
    getManifestCommands()
    runCommand = async () => launchCLI(launchOptions)
  })
  return runCommand
}

export default runShopifyCLI
