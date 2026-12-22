import {CommandExitMode, reportAnalyticsEvent} from './analytics.js'
import * as path from './path.js'
import {fanoutHooks} from './plugins.js'
import * as metadata from './metadata.js'
import {
  AbortSilentError,
  CancelExecution,
  errorMapper,
  shouldReportErrorAsUnexpected,
  handler,
  cleanSingleStackTracePath,
} from './error.js'
import {outputDebug, outputInfo} from './output.js'
import {analyticsDisabled} from './context/local.js'
import {getEnvironmentData} from '../../private/node/analytics.js'
import {AnonymousErrorReport} from '../../private/node/analytics/anonymous-error-report.js'
import {resolveErrorGrouping} from '../../private/node/analytics/error-grouping.js'
import {redactShopifyTokens, redactShopifyTokensInValue} from '../../private/node/analytics/redact.js'
import {isLocalEnvironment} from '../../private/node/context/service.js'
import {bugsnagApiKey, reportingRateLimit} from '../../private/node/constants.js'
import {CLI_KIT_VERSION} from '../common/version.js'
import {runWithRateLimit} from '../../private/node/conf-store.js'
import {getLastSeenUserIdAfterAuth} from '../../private/node/session.js'

import {settings, Interfaces} from '@oclif/core'
import StackTracey from 'stacktracey'
import Bugsnag, {Event} from '@bugsnag/js'

import {realpath} from 'fs/promises'

// Allowed slice names for error analytics grouping.
// Hardcoded list per product slices to keep analytics consistent.
const ALLOWED_SLICE_NAMES = new Set<string>(['app', 'theme', 'hydrogen', 'store', 'organization'])

// Derives the product slice from the command that was running (e.g. `theme dev` -> `theme`),
// defaulting to `cli` when the command is unknown or not in the allow-list.
function sliceNameFromStartCommand(startCommand: string | undefined): string {
  if (!startCommand) return 'cli'
  const firstWord = startCommand.trim().split(/\s+/)[0] ?? 'cli'
  return ALLOWED_SLICE_NAMES.has(firstWord) ? firstWord : 'cli'
}

export async function errorHandler(
  error: Error & {exitCode?: number | undefined},
  config?: Interfaces.Config,
): Promise<void> {
  if (error instanceof CancelExecution) {
    if (error.message && error.message !== '') {
      outputInfo(`✨  ${error.message}`)
    }
    return
  }

  if (error instanceof AbortSilentError) {
    return
  }

  const mappedError = await errorMapper(error)
  await handler(mappedError)
  await reportError(mappedError, config)
}

const reportError = async (error: unknown, config?: Interfaces.Config): Promise<void> => {
  // categorise the error first
  let exitMode: CommandExitMode = 'expected_error'
  if (shouldReportErrorAsUnexpected(error)) exitMode = 'unexpected_error'

  if (config !== undefined) {
    // Log an analytics event when there's an error
    await reportAnalyticsEvent({config, errorMessage: error instanceof Error ? error.message : undefined, exitMode})
  }
  await sendErrorToBugsnag(error, exitMode)
}

/**
 * Sends an error to Bugsnag. This is configured automatically for uncaught errors from CLI commands, but can also be used to manually record an error.
 *
 * @returns the reported error (this may have been tweaked for better reporting), and a bool to indicate if the error was actually submitted or not
 */
export async function sendErrorToBugsnag(
  error: unknown,
  exitMode: Omit<CommandExitMode, 'ok'>,
): Promise<{reported: false; error: unknown; unhandled: unknown} | {error: Error; reported: true; unhandled: boolean}> {
  try {
    if (isLocalEnvironment() || settings.debug) {
      outputDebug(`Skipping Bugsnag report`)
      return {reported: false, error, unhandled: undefined}
    }

    if (exitMode === 'expected_error') {
      outputDebug(`Skipping Bugsnag report for expected error`)
      return {reported: false, error, unhandled: undefined}
    }

    if (error instanceof AnonymousErrorReport && analyticsDisabled()) {
      outputDebug(`Skipping Bugsnag report, because analytics are disabled`)
      return {reported: false, error, unhandled: undefined}
    }

    // If the error was unexpected, we flag it as "unhandled" in Bugsnag. This is a helpful distinction.
    const unhandled = exitMode === 'unexpected_error'

    let reportableError: Error
    let stacktrace: string | undefined
    let report = false

    if (error instanceof Error) {
      report = true
      reportableError = new Error(redactShopifyTokens(error.message))
      stacktrace = error.stack

      /**
       * Some errors that reach this point have an empty string. For example:
       * https://app.bugsnag.com/shopify/cli/errors/62cd5d31fd5040000814086c?filters[event.since]=30d&filters[error.status]=new&filters[release.seen_in]=3.1.0
       *
       * Because at this point we have neither the error message nor a stack trace reporting them
       * to Bugsnag is pointless and adds noise.
       */
    } else if (typeof error === 'string' && error.trim().length !== 0) {
      report = true
      reportableError = new Error(redactShopifyTokens(error))
      stacktrace = reportableError.stack
    } else {
      report = false
      reportableError = new Error('Unknown error')
    }

    const formattedStacktrace = new StackTracey(stacktrace ?? '')
      .clean()
      .items.map((item) => {
        const filePath = cleanSingleStackTracePath(item.file)
        return `    at ${item.callee} (${filePath}:${item.line}:${item.column})`
      })
      .join('\n')
    reportableError.stack = redactShopifyTokens(`Error: ${reportableError.message}\n${formattedStacktrace}`)

    let withinRateLimit = false
    await runWithRateLimit({
      key: 'send-error-to-bugsnag',
      ...reportingRateLimit,
      task: async () => {
        withinRateLimit = true
      },
    })
    if (!withinRateLimit) {
      outputDebug(`Skipping Bugsnag report due to rate limiting`)
      report = false
    }

    if (report) {
      initializeBugsnag()
      let userId: string | undefined = await getLastSeenUserIdAfterAuth()
      if (userId === 'unknown') {
        // Observe will use the IP when undefined
        userId = undefined
      }
      await new Promise((resolve, reject) => {
        outputDebug(`Reporting ${unhandled ? 'unhandled' : 'handled'} error to Bugsnag: ${reportableError.message}`)
        const eventHandler = (event: Event) => {
          event.severity = 'error'
          event.unhandled = unhandled
          event.setUser(userId)
          // Attach command metadata so we know which CLI command triggered the error
          const {commandStartOptions} = metadata.getAllSensitiveMetadata()
          const {startCommand} = commandStartOptions ?? {}
          const sliceName = sliceNameFromStartCommand(startCommand)
          if (startCommand) {
            event.addMetadata('custom', {slice_name: sliceName})
          }

          // Group on structured signals from the *original* error (not the flattened
          // `reportableError`), and emit those signals as metadata so backend dashboards and
          // routing work without depending on the grouping hash or on CLI version adoption.
          // A single resolution drives both the hash and the metadata so they can never disagree:
          // the metadata carries the resolved category and the same (message-merged) signals.
          // When no meaningful category resolves we leave `groupingHash` unset so Bugsnag's
          // stack-trace grouping applies and distinct unknown bugs are not merged.
          const {hash: groupingHash, category, signals} = resolveErrorGrouping(error, sliceName)
          if (groupingHash) {
            event.groupingHash = groupingHash
          }
          event.addMetadata('error_grouping', {
            slice_name: sliceName,
            category,
            http_status: signals.httpStatus,
            error_code: signals.code,
            error_class: signals.errorClass,
          })
          redactBugsnagEvent(event)
          if (error instanceof AnonymousErrorReport) anonymizeBugsnagEvent(event, error.details)
        }
        const errorHandler = (error: unknown) => {
          if (error) {
            reject(error instanceof Error ? error : new Error(String(error)))
          } else {
            resolve(reportableError)
          }
        }
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        Bugsnag.notify(reportableError, eventHandler, errorHandler)
      })
    }
    return {error: reportableError, reported: report, unhandled}
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (err) {
    outputDebug(`Error reporting to Bugsnag: ${err}`)
    return {error, reported: false, unhandled: undefined}
  }
}

/**
 * Removes Shopify credentials from the errors, the breadcrumbs and the metadata of a Bugsnag event.
 * Each stack frame can carry the source lines around it. Bugsnag records console output as
 * breadcrumbs, and the CLI prints an error there before it reports it. Plugins share the CLI's
 * Bugsnag client and add their own metadata to it, so the metadata can hold values that the CLI
 * never saw.
 *
 * @param event - The event to redact before Bugsnag sends it.
 */
function redactBugsnagEvent(event: Event): void {
  event.errors.forEach((error) => {
    error.errorMessage = redactShopifyTokens(error.errorMessage)
    error.stacktrace = redactShopifyTokensInValue(error.stacktrace)
  })
  // A copy, because the event shares its breadcrumb objects with the client.
  event.breadcrumbs = redactShopifyTokensInValue(event.breadcrumbs)
  // Bugsnag has no public way to list the metadata sections of an event. The event holds its own copy
  // of the sections, so replacing it leaves the client's metadata as it is.
  const eventWithMetadata = event as unknown as {_metadata: {[section: string]: unknown}}
  eventWithMetadata._metadata = redactShopifyTokensInValue(eventWithMetadata._metadata)
}

/**
 * Leaves only what an anonymous report carries: the error, its details, the CLI version and the operating system. It
 * removes the console output, the user, the name, ID and memory of the machine, the grouping and the metadata that the
 * CLI and its plugins add about the command and the project, and the folders above the CLI's packages in the stack
 * trace. Bugsnag
 * describes the machine before the report's own callback runs, so this runs last.
 *
 * @param event - The event to reduce before Bugsnag sends it.
 * @param details - The values that the report adds.
 */
function anonymizeBugsnagEvent(event: Event, details: {[key: string]: string}): void {
  event.breadcrumbs = []
  event.setUser()
  // The grouping hash starts with the slice of the command that ran.
  event.groupingHash = undefined
  const {osName, osVersion, runtimeVersions, time} = event.device
  event.device = {osName, osVersion, runtimeVersions, time}
  // Bugsnag has no public way to list the metadata sections of an event, so they're replaced as a whole.
  const eventWithMetadata = event as unknown as {_metadata: {[section: string]: unknown}}
  eventWithMetadata._metadata = {}
  event.addMetadata('details', details)
  // The folders above the CLI's packages can name the user, as the home folder of a global installation does.
  event.errors
    .flatMap((error) => error.stacktrace)
    .filter((frame) => frame.file)
    .forEach((frame) => {
      frame.file = anonymousFramePath(frame.file)
    })
}

/**
 * The path of a stack frame without the folders that can name the user. A path that already starts at a package, as
 * the cleanup for plugins leaves it, such as `@shopify/cli/dist/chunk.js`, stays as it is, so that its source map
 * still applies. Of an absolute path, the part after the last `node_modules` folder stays, or else the part from the
 * last `dist` folder, as in a link to a checkout of the CLI, or else only the file's name.
 *
 * @param file - The frame's path, with forward slashes.
 * @returns The path that an anonymous report keeps.
 */
function anonymousFramePath(file: string): string {
  // A drive letter that the path cleanup kept, such as a lowercase one, also makes a path absolute.
  if (!file.startsWith('/') && !/^[a-z]:/i.test(file)) return file
  const nodeModules = file.lastIndexOf('node_modules/')
  if (nodeModules !== -1) return file.slice(nodeModules + 'node_modules/'.length)
  const dist = file.lastIndexOf('/dist/')
  if (dist !== -1) return file.slice(dist + 1)
  return file.slice(file.lastIndexOf('/') + 1)
}

/**
 * If the given file path is within a node_modules folder, remove prefix up
 * to and including the node_modules folder.
 *
 * This gives us very consistent paths for errors generated by the CLI.
 */
export function cleanStackFrameFilePath({
  currentFilePath,
  projectRoot,
  pluginLocations,
}: {
  currentFilePath: string
  projectRoot: string
  pluginLocations: {name: string; pluginPath: string}[]
}): string {
  const fullLocation = path.isAbsolutePath(currentFilePath)
    ? currentFilePath
    : path.joinPath(projectRoot, currentFilePath)

  const matchingPluginPath = pluginLocations.find(({pluginPath}) => fullLocation.startsWith(pluginPath))

  if (matchingPluginPath !== undefined) {
    // the plugin name (e.g. @shopify/cli-kit), plus the relative path of the error line from within the plugin's code (e.g. dist/something.js )
    return path.joinPath(matchingPluginPath.name, path.relativePath(matchingPluginPath.pluginPath, fullLocation))
  }

  // strip prefix up to node_modules folder, so we can normalize error reporting
  return currentFilePath.replace(/.*node_modules\//, '')
}

/**
 * Register a Bugsnag error listener to clean up stack traces for errors within plugin code.
 *
 */
export async function registerCleanBugsnagErrorsFromWithinPlugins(config: Interfaces.Config): Promise<void> {
  // Bugsnag have their own plug-ins that use this private field

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bugsnagConfigProjectRoot: string = (Bugsnag as any)?._client?._config?.projectRoot ?? path.cwd()
  const projectRoot = path.normalizePath(bugsnagConfigProjectRoot)
  const pluginLocations = await Promise.all(
    [...config.plugins].map(async ([_, plugin]) => {
      const followSymlinks = await realpath(plugin.root)
      return {name: plugin.name, pluginPath: path.normalizePath(followSymlinks)}
    }),
  )
  initializeBugsnag()
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  Bugsnag.addOnError(async (event) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    event.errors.forEach((error: any) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      error.stacktrace.forEach((stackFrame: any) => {
        stackFrame.file = cleanStackFrameFilePath({currentFilePath: stackFrame.file, projectRoot, pluginLocations})
      })
    })
    try {
      await addBugsnagMetadata(event, config)
      // eslint-disable-next-line no-catch-all/no-catch-all
    } catch (metadataError) {
      outputDebug(`There was an error adding metadata to the Bugsnag report; Ignoring and carrying on ${metadataError}`)
    }
    redactBugsnagEvent(event)
  })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any, typescript/explicit-module-boundary-types -- Retain the public metadata helper's permissive event parameter.
export async function addBugsnagMetadata(event: any, config: Interfaces.Config): Promise<void> {
  const publicData = metadata.getAllPublicMetadata()
  const {commandStartOptions} = metadata.getAllSensitiveMetadata()
  const {startCommand} = commandStartOptions ?? {}

  const {'@shopify/app': appPublic, ...otherPluginsPublic} = await fanoutHooks(config, 'public_command_metadata', {})

  const environment = await getEnvironmentData(config)

  const allMetadata = {
    command: startCommand,
    ...appPublic,
    ...publicData,
    ...environment,
    pluginData: otherPluginsPublic,
  }

  const appData = {} as Record<string, unknown>
  const commandData = {} as Record<string, unknown>
  const environmentData = {} as Record<string, unknown>
  const miscData = {} as Record<string, unknown>
  const appKeys = ['api_key', 'business_platform_id', 'partner_id', 'project_type']
  const commandKeys = ['command']
  const environmentKeys = ['cli_version', 'node_version', 'uname']

  Object.entries(allMetadata).forEach(([key, value]) => {
    if (key.startsWith('app_') || appKeys.includes(key)) {
      appData[key] = value
    } else if (key.startsWith('cmd_') || commandKeys.includes(key)) {
      commandData[key] = value
    } else if (key.startsWith('env_') || environmentKeys) {
      environmentData[key] = value
    } else {
      miscData[key] = value
    }
  })

  // app, command, environment, misc
  const bugsnagMetadata = {
    'Shopify App': appData,
    Command: commandData,
    Environment: environmentData,
    Misc: miscData,
  }
  Object.entries(bugsnagMetadata).forEach(([section, values]) => {
    event.addMetadata(section, values)
  })
}

function initializeBugsnag() {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  if (Bugsnag.isStarted()) {
    return
  }
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  Bugsnag.start({
    appType: 'node',
    apiKey: bugsnagApiKey,
    logger: null,
    appVersion: CLI_KIT_VERSION,
    autoTrackSessions: false,
    autoDetectErrors: false,
    enabledReleaseStages: ['production'],
    endpoints: {
      notify: 'https://error-analytics-production.shopifysvc.com',
      sessions: 'https://error-analytics-sessions-production.shopifysvc.com',
    },
    // Set the project root to `null` to prevent the default behavior of
    // Bugsnag which is to set it to the cwd. That is unhelpful for us because
    // the cwd can be anywhere in the user's filesystem, not necessarily
    // related to the CLI codebase.
    projectRoot: null,
  })
}
