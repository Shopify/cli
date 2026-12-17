import {alwaysLogAnalytics, alwaysLogMetrics, analyticsDisabled, ciPlatform, isShopify} from './context/local.js'
import * as metadata from './metadata.js'
import {publishMonorailEvent, MONORAIL_COMMAND_TOPIC, type Schemas} from './monorail.js'
import {fanoutHooks} from './plugins.js'
import {sendErrorToBugsnag} from './error-handler.js'
import {outputContent, outputDebug, outputToken} from './output.js'
import {
  recordTiming as storageRecordTiming,
  recordError as storageRecordError,
  recordRetry as storageRecordRetry,
  recordEvent as storageRecordEvent,
  compileData as storageCompileData,
  RuntimeData,
} from '../../private/node/analytics/storage.js'
import {getEnvironmentData, getSensitiveEnvironmentData} from '../../private/node/analytics.js'
import {
  redactCredentialFlagArgumentValuesInText,
  redactCredentialFlagArguments,
  redactCredentialFlagsInSerializedJson,
  redactShopifyTokens,
} from '../../private/node/analytics/redact.js'
import {CLI_KIT_VERSION} from '../common/version.js'
import {recordMetrics} from '../../private/node/otel-metrics.js'
import {
  getCurrentSessionId,
  getOrCreateCliInstallId,
  runWithRateLimit,
  type ConfSchema,
} from '../../private/node/conf-store.js'
import {reportingRateLimit} from '../../private/node/constants.js'
import {
  getCredentialAuthMethod,
  getLastSeenUserIdWithKindAfterAuth,
  type UserIdKind,
} from '../../private/node/session.js'
import {requestIdsCollection} from '../../private/node/request-ids.js'
import {eventCollectorAnalyticsEnabled} from '../../private/node/analytics/event-collector/opt-in.js'

import {Interfaces} from '@oclif/core'
import type {LocalStorage} from './local-storage.js'
import type {EventCollectorOnlyData} from '../../private/node/analytics/event-collector/index.js'

export type CommandExitMode =
  // The command completed successfully
  | 'ok'
  // The command exited for some unexpected reason -- i.e. a bug
  | 'unexpected_error'
  // The command exited with an error, but its one we expect and doesn't point to a bug -- i.e. malformed config files
  | 'expected_error'

interface ReportAnalyticsEventOptions {
  config: Interfaces.Config
  errorMessage?: string
  exitMode: CommandExitMode
}

/**
 * The command analytics payload and what its user ID identifies. One decision sets both, so the event collector write
 * never labels an ID that the payload does not carry.
 */
interface BuiltPayload {
  payload: AnalyticsPayload
  userIdKind: UserIdKind | undefined
}

type MonorailCommandPayload = Schemas[typeof MONORAIL_COMMAND_TOPIC]
interface AnalyticsPayload {
  public: MonorailCommandPayload['public'] & {cmd_all_exit: CommandExitMode}
  sensitive: MonorailCommandPayload['sensitive']
  eventCollector?: EventCollectorOnlyData
}

interface AnalyticsDestinations {
  skipMonorailAnalytics: boolean
  skipEventCollectorAnalytics: boolean
  skipMetricAnalytics: boolean
}

async function sendAnalyticsEvent(
  payload: AnalyticsPayload,
  {skipMonorailAnalytics, skipEventCollectorAnalytics, skipMetricAnalytics}: AnalyticsDestinations,
): Promise<void> {
  const doMonorail = async () => {
    if (skipMonorailAnalytics) return
    const response = await publishMonorailEvent(MONORAIL_COMMAND_TOPIC, payload.public, payload.sensitive)
    if (response.type === 'error') {
      outputDebug(response.message)
    }
  }

  // The event collector write catches all of its own errors, including a failed import. The event collector write
  // never stops the Monorail write and never changes the exit code.
  const doEventCollector = async () => {
    if (skipEventCollectorAnalytics) return
    try {
      const {publishEventCollectorEvent} = await import('../../private/node/analytics/event-collector/index.js')
      await publishEventCollectorEvent(payload)
      // eslint-disable-next-line no-catch-all/no-catch-all
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      outputDebug(`Failed to report usage analytics to the event collector: ${message}`)
    }
  }

  const doOpenTelemetry = async () => {
    const active = payload.public.cmd_all_timing_active_ms ?? 0
    const network = payload.public.cmd_all_timing_network_ms ?? 0
    const prompt = payload.public.cmd_all_timing_prompts_ms ?? 0

    return recordMetrics(
      {
        skipMetricAnalytics,
        cliVersion: payload.public.cli_version,
        owningPlugin: payload.public.cmd_all_plugin ?? '@shopify/cli',
        command: payload.public.command,
        exitMode: payload.public.cmd_all_exit,
      },
      {
        active,
        network,
        prompt,
      },
    )
  }

  await Promise.all([doMonorail(), doEventCollector(), doOpenTelemetry()])
}

export async function sendAnalyticsEventFromStdin(): Promise<void> {
  try {
    const {readStdinString} = await import('./system.js')
    const payloadStr = await readStdinString()
    if (payloadStr === undefined) throw new Error('No analytics payload received from stdin')

    const {payload, skipMonorailAnalytics, skipEventCollectorAnalytics, skipMetricAnalytics} = JSON.parse(
      payloadStr,
    ) as {payload: AnalyticsPayload} & Partial<AnalyticsDestinations>

    await sendAnalyticsEvent(payload, {
      skipMonorailAnalytics: skipMonorailAnalytics ?? false,
      skipEventCollectorAnalytics: skipEventCollectorAnalytics ?? true,
      skipMetricAnalytics: skipMetricAnalytics ?? false,
    })
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    outputDebug(`Failed to send analytics in background: ${message}`)
    await sendErrorToBugsnag(error, 'expected_error')
  }
}

/**
 * Report an analytics event, sending it off to Monorail -- Shopify's internal analytics service.
 *
 * The payload for an event includes both generic data, and data gathered from installed plug-ins.
 *
 * @param options - The command's oclif configuration, exit mode, and error message, if any.
 * @param storage - Local storage for the analytics rate-limit record and the signed-in CLI session ID.
 * Defaults to the CLI's own storage. Tests use storage in a temporary directory.
 */
export async function reportAnalyticsEvent(
  options: ReportAnalyticsEventOptions,
  storage?: LocalStorage<ConfSchema>,
): Promise<void> {
  try {
    const commandStartOptions = metadata.getAllSensitiveMetadata().commandStartOptions
    if (commandStartOptions?.startCommand === 'send-analytics') return

    const builtPayload = await buildPayload(options)
    if (builtPayload === undefined) return
    const {payload, userIdKind} = builtPayload

    let withinRateLimit = false
    await runWithRateLimit(
      {
        key: 'report-analytics-event',
        ...reportingRateLimit,
        task: async () => {
          withinRateLimit = true
        },
      },
      storage,
    )
    if (!withinRateLimit) {
      outputDebug(outputContent`Skipping command analytics due to rate limiting, payload: ${outputToken.json(payload)}`)
      return
    }

    const analyticsAllowed = alwaysLogAnalytics() || !analyticsDisabled()
    const skipMonorailAnalytics = !analyticsAllowed
    const skipMetricAnalytics = !alwaysLogMetrics() && analyticsDisabled()
    if (skipMonorailAnalytics && skipMetricAnalytics) {
      outputDebug(outputContent`Skipping command analytics, payload: ${outputToken.json(payload)}`)
      return
    }
    const eventCollectorOnlyData =
      analyticsAllowed && eventCollectorAnalyticsEnabled()
        ? getEventCollectorOnlyDataOrSkip(userIdKind, storage)
        : undefined
    const skipEventCollectorAnalytics = eventCollectorOnlyData === undefined
    const destinations = {skipMonorailAnalytics, skipEventCollectorAnalytics, skipMetricAnalytics}
    const sentPayload: AnalyticsPayload = eventCollectorOnlyData
      ? {...payload, eventCollector: sanitizePayload(eventCollectorOnlyData)}
      : payload

    const [{platformAndArch}, {isInsideContainer}] = await Promise.all([import('./os.js'), import('./system.js')])
    const sendInBackground =
      !commandStartOptions?.requiresSyncAnalytics &&
      platformAndArch().platform !== 'windows' &&
      !ciPlatform().isCI &&
      !isInsideContainer()
    const deliveryDescription = sendInBackground ? ' in background' : ''
    // Event collector data contains installation and signed-in account IDs.
    // Log only field names because verbose output is often shared in public.
    const eventCollectorDescription = eventCollectorOnlyData
      ? `, event collector fields: ${Object.keys(eventCollectorOnlyData).join(', ')}`
      : ''
    outputDebug(
      outputContent`Sending command analytics${deliveryDescription}, payload: ${outputToken.json(
        payload,
      )}${eventCollectorDescription}`,
    )

    if (!sendInBackground) {
      await sendAnalyticsEvent(sentPayload, destinations)
      return
    }

    const {exec} = await import('./system.js')
    const argv = process.argv
    if (!argv[1]) return
    const nodeBinary = process.execPath
    const shopifyBinary = argv[1]
    const args = [shopifyBinary, 'send-analytics']

    const analyticsProcess = exec(nodeBinary, args, {
      background: true,
      env: {...process.env, SHOPIFY_CLI_NO_ANALYTICS: '1'},
      input: JSON.stringify({payload: sentPayload, ...destinations}),
      externalErrorHandler: async (error: unknown) => {
        outputDebug(`Failed to send analytics in background: ${(error as Error).message}`)
      },
    })
    // eslint-disable-next-line no-void
    void analyticsProcess

    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    let message = 'Failed to report usage analytics'
    if (error instanceof Error) {
      message = message.concat(`: ${error.message}`)
    }
    outputDebug(message)
    await sendErrorToBugsnag(error, 'expected_error')
  }
}

async function buildPayload({
  config,
  errorMessage,
  exitMode,
}: ReportAnalyticsEventOptions): Promise<BuiltPayload | undefined> {
  const {
    commandStartOptions,
    environmentFlags,
    graphqlExecute,
    commandLineFlagNames,
    environmentFileFlagNames,
    ...sensitiveMetadata
  } = metadata.getAllSensitiveMetadata()
  if (commandStartOptions === undefined) {
    outputDebug('Unable to log analytics event - no information on executed command')
    return
  }
  const {startCommand, startArgs, startTime, endTime} = commandStartOptions
  const currentTime = endTime ?? new Date().getTime()

  // All bundled plugins appear as `@shopify/cli` in the payload
  const {'@shopify/cli': internalPluginsPublic, ...externalPluginsPublic} = await fanoutHooks(
    config,
    'public_command_metadata',
    {},
  )
  const {'@shopify/cli': internalPluginsSensitive, ...externalPluginsSensitive} = await fanoutHooks(
    config,
    'sensitive_command_metadata',
    {},
  )

  const environmentData = await getEnvironmentData(config)
  const sensitiveEnvironmentData = await getSensitiveEnvironmentData(config)
  const publicMetadata = metadata.getAllPublicMetadata()

  // Automatically calculate the total time spent in the command, excluding time spent in subtimers.
  const subTimers = ['cmd_all_timing_network_ms', 'cmd_all_timing_prompts_ms'] as const
  const totalTimeFromSubtimers = subTimers.reduce((total, timer) => {
    const value = publicMetadata[timer]
    if (value !== undefined) {
      return total + value
    }
    return total
  }, 0)
  const wallClockElapsed = currentTime - startTime
  const totalTimeWithoutSubtimers = wallClockElapsed - totalTimeFromSubtimers
  const user = await getLastSeenUserIdWithKindAfterAuth()

  const payload = {
    public: {
      command: startCommand,
      time_start: startTime,
      time_end: currentTime,
      total_time: wallClockElapsed,
      success: exitMode === 'ok' && errorMessage === undefined,
      cli_version: CLI_KIT_VERSION,
      ruby_version: '',
      node_version: process.version.replace('v', ''),
      is_employee: await isShopify(),
      ...environmentData,
      ...internalPluginsPublic,
      ...publicMetadata,
      cmd_all_timing_active_ms: totalTimeWithoutSubtimers,
      cmd_all_exit: exitMode,
      user_id: user.id,
      request_ids: requestIdsCollection.getRequestIds(),
    },
    sensitive: {
      args: redactCredentialFlagArguments(startArgs).join(' '),
      cmd_all_environment_flags: environmentFlags,
      error_message:
        errorMessage === undefined ? undefined : redactCredentialFlagArgumentValuesInText(errorMessage, startArgs),
      ...internalPluginsSensitive,
      ...sensitiveEnvironmentData,
      metadata: JSON.stringify({
        ...sensitiveMetadata,
        extraPublic: {
          ...externalPluginsPublic,
        },
        extraSensitive: {...externalPluginsSensitive},
      }),
    },
  }

  // round down timing metrics
  const timingMetrics = ['cmd_all_timing_active_ms', 'cmd_all_timing_network_ms', 'cmd_all_timing_prompts_ms'] as const
  timingMetrics.forEach((metric) => {
    const current = payload.public[metric]
    if (current !== undefined) {
      payload.public[metric] = Math.floor(current)
    }
  })

  return {payload: sanitizePayload(payload), userIdKind: user.kind}
}

/**
 * Builds the data that only the event collector write uses. The first call stores the CLI installation ID, so call
 * this function only when the event collector write is on.
 *
 * @param userIdKind - What the payload's user ID identifies. The kind and ID come from the same decision.
 * @param storage - The CLI's local storage. Defaults to the CLI's own storage.
 * @returns The event collector data.
 */
function getEventCollectorOnlyData(
  userIdKind: UserIdKind | undefined,
  storage?: LocalStorage<ConfSchema>,
): EventCollectorOnlyData {
  const loggedInUserId = getCurrentSessionId(storage)
  const {graphqlExecute, commandStartOptions, commandLineFlagNames, environmentFileFlagNames} =
    metadata.getAllSensitiveMetadata()
  const withholdsErrorMessage = commandStartOptions?.withholdsErrorMessageFromAnalytics === true
  const commandLineFlags = commandLineFlagNames ?? []
  const environmentFileFlags = environmentFileFlagNames ?? []
  const credentialAuthMethod = userIdKind === 'credential' ? getCredentialAuthMethod() : undefined
  return {
    device_install_id: getOrCreateCliInstallId(storage),
    ...(loggedInUserId && {logged_in_user_id: loggedInUserId}),
    ...(userIdKind && {user_id_kind: userIdKind}),
    ...(credentialAuthMethod && {credential_auth_method: credentialAuthMethod}),
    ...(graphqlExecute && {graphql_execute: graphqlExecute}),
    ...(withholdsErrorMessage && {withholds_error_message: true}),
    ...(commandLineFlags.length > 0 && {command_line_flags: commandLineFlags}),
    ...(environmentFileFlags.length > 0 && {environment_file_flags: environmentFileFlags}),
  }
}

/**
 * Builds the data that only the event collector write uses, or skips the event collector write when building the data
 * fails. The first call stores the CLI installation ID in the configuration file, and a failed write must not stop the
 * Monorail write.
 *
 * @param userIdKind - What the payload's user ID identifies. The kind and ID come from the same decision.
 * @param storage - The CLI's local storage. Defaults to the CLI's own storage.
 * @returns The event collector data, or `undefined` to skip the event collector write.
 */
function getEventCollectorOnlyDataOrSkip(
  userIdKind: UserIdKind | undefined,
  storage?: LocalStorage<ConfSchema>,
): EventCollectorOnlyData | undefined {
  try {
    return getEventCollectorOnlyData(userIdKind, storage)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    outputDebug(`Skipping the event collector write: ${message}`)
    return undefined
  }
}

function sanitizePayload<T>(payload: T): T {
  const payloadString = JSON.stringify(payload)
  // Before serialization, the command-line arguments, the error message and the environment flags have each credential
  // value masked whole, because a value can hold spaces, quotes or backslashes. On the serialized payload,
  // `redactCredentialFlagsInSerializedJson` masks the same flags in the rest of the payload, and the last rule masks a
  // `signup` value in a URL.
  const sanitizedPayloadString = redactCredentialFlagsInSerializedJson(redactShopifyTokens(payloadString)).replace(
    /(?<![\w-])(signup=)[^&\s"'\\]+/g,
    '$1*****',
  )
  return JSON.parse(sanitizedPayloadString)
}

/**
 * Records timing data for performance monitoring. Call twice with the same
 * event name to start and stop timing. First call starts the timer, second
 * call stops it and records the duration.
 *
 * @example
 * ```ts
 *   recordTiming('theme-upload') // Start timing
 *   // ... do work ...
 *   recordTiming('theme-upload') // Stop timing and record duration
 * ```
 *
 * @param eventName - Unique identifier for the timing event
 */
export function recordTiming(eventName: string): void {
  storageRecordTiming(eventName)
}

/**
 * Records error information for debugging and monitoring. Use this to track
 * any exceptions or error conditions that occur during theme operations.
 * Errors are automatically categorized for easier analysis.
 *
 * @example
 * ```ts
 *   try {
 *     // ... risky operation ...
 *   } catch (error) {
 *     recordError(error)
 *   }
 * ```
 *
 * @param error - Error object or message to record
 */
export function recordError<T>(error: T): T {
  storageRecordError(error)
  return error
}

/**
 * Records retry attempts for network operations. Use this to track when
 * operations are retried due to transient failures. Helps identify
 * problematic endpoints or operations that frequently fail.
 *
 * @example
 * ```ts
 *   recordRetry('https://api.shopify.com/themes', 'upload')
 * ```
 *
 * @param url - The URL or endpoint being retried
 * @param operation - Description of the operation being retried
 */
export function recordRetry(url: string, operation: string): void {
  storageRecordRetry(url, operation)
}

/**
 * Records custom events for tracking specific user actions or system events.
 * Use this for important milestones, user interactions, or significant
 * state changes in the application.
 *
 * @example
 * ```ts
 *   recordEvent('theme-dev-started')
 *   recordEvent('file-watcher-connected')
 * ```
 *
 * @param eventName - Descriptive name for the event
 */
export function recordEvent(eventName: string): void {
  storageRecordEvent(eventName)
}

/**
 * Compiles and returns all runtime analytics data collected during the session.
 * This includes timing measurements, error records, retry attempts, and custom
 * events. Use this to retrieve a complete snapshot of analytics data for
 * reporting or debugging purposes.
 *
 * @example
 * ```ts
 *   const analyticsData = compileData()
 *   console.log(`Recorded ${analyticsData.timings.length} timing events`)
 *   console.log(`Recorded ${analyticsData.errors.length} errors`)
 * ```
 *
 * @returns Object containing all collected analytics data including timings, errors, retries, and events
 */
export function compileData(): RuntimeData {
  return storageCompileData()
}
