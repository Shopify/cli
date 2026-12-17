import {buildEventEnvelope} from './envelope.js'
import {byteLength} from './proto-json.js'
import {trimmableThemeLists} from './theme.js'
import {fetch, type RequestModeInput} from '../../../../public/node/http.js'
import {outputDebug} from '../../../../public/node/output.js'
import {isDevelopment} from '../../../../public/node/context/local.js'
import {JsonMap} from '../../../common/json.js'
import {Environment, serviceEnvironment} from '../../context/service.js'
import type {CommandEventSource} from './command-event.js'

export type {EventCollectorOnlyData} from './command-event.js'

export const EVENT_COLLECTOR_URL = 'https://frontend-event-collector.shopifysvc.com/produce'
export const EVENT_COLLECTOR_MAX_REQUEST_BYTES = 300_000

/**
 * On Windows, in CI and in containers, the command waits for the event collector request before the command exits.
 * The CLI does not retry the request and cancels the request after 5 seconds, so a slow event collector delays a
 * command by 5 seconds at most.
 */
const EVENT_COLLECTOR_REQUEST_BEHAVIOUR: RequestModeInput = {
  useNetworkLevelRetry: false,
  useAbortSignal: true,
  timeoutMs: 5_000,
}

type EventCollectorResult = {type: 'ok'} | {type: 'error'; message: string}

/**
 * Checks whether command events use the event collector's test destination.
 *
 * @param env - The current process's environment variables.
 * @returns `true` in development mode or when the CLI does not use production services.
 */
export function sendsToTestDestination(env = process.env): boolean {
  return isDevelopment(env) || serviceEnvironment(env) !== Environment.Production
}

const publishedCommandNames = new Set<string>()

/**
 * Sends the command event to the event collector in a batch of one event.
 * Like the Monorail write, sends each named command at most once per process.
 *
 * @param source - The command analytics payload.
 * @returns Whether the collector accepts the event.
 */
export async function publishEventCollectorEvent(source: CommandEventSource): Promise<EventCollectorResult> {
  const commandName = source.public.command
  if (commandName) {
    if (publishedCommandNames.has(commandName)) {
      return {type: 'ok'}
    }
    publishedCommandNames.add(commandName)
  }

  try {
    const body = eventCollectorRequestBody(source)
    if (body === undefined) {
      const message = `Command event not sent to the event collector: it is larger than ${EVENT_COLLECTOR_MAX_REQUEST_BYTES} bytes`
      outputDebug(message)
      return {type: 'error', message}
    }
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      ...(sendsToTestDestination() && {'X-Event-Destination': 'test'}),
    }
    const response = await fetch(
      EVENT_COLLECTOR_URL,
      {method: 'POST', body, headers},
      EVENT_COLLECTOR_REQUEST_BEHAVIOUR,
    )

    if (response.status !== 200) {
      const message = `Failed to report usage analytics to the event collector: ${response.status} ${response.statusText}`
      outputDebug(message)
      return {type: 'error', message}
    }
    outputDebug('Analytics event sent to the event collector')
    return {type: 'ok'}
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    let message = 'Failed to report usage analytics to the event collector'
    if (error instanceof Error) {
      message = message.concat(`: ${error.message}`)
    }
    outputDebug(message)
    return {type: 'error', message}
  }
}

/**
 * Builds the request body sent to the event collector. If the body exceeds the size limit, the function leaves out
 * the oldest theme records, and then the app configuration files from the end of the name order, until the body fits.
 * The function never leaves out the linked configuration file. The counts of records and files stay exact.
 *
 * @param source - The command analytics payload.
 * @returns The request body, or `undefined` if the body exceeds the size limit even without the theme records and the
 * app configuration files.
 */
export function eventCollectorRequestBody(source: CommandEventSource): string | undefined {
  const event = buildEventEnvelope(source)
  let body = JSON.stringify({events: [event]})
  let excess = byteLength(body) - EVENT_COLLECTOR_MAX_REQUEST_BYTES
  if (excess <= 0) return body

  const payload = event.payload as JsonMap
  const theme = payload.theme_details as JsonMap | undefined
  for (const list of theme ? trimmableThemeLists : []) {
    const entries = theme?.[list]
    if (!theme || !Array.isArray(entries)) continue
    let leftOut = 0
    let saved = 0
    while (leftOut < entries.length && saved < excess) {
      saved += byteLength(JSON.stringify(entries[leftOut])) + 1
      leftOut += 1
    }
    theme[list] = leftOut < entries.length ? (entries.slice(leftOut) as JsonMap[]) : undefined
    body = JSON.stringify({events: [event]})
    excess = byteLength(body) - EVENT_COLLECTOR_MAX_REQUEST_BYTES
    if (excess <= 0) return body
  }

  const appCommand = payload.app_command as JsonMap | undefined
  const configFiles = appCommand?.config_files
  if (!appCommand || !Array.isArray(configFiles)) return undefined
  const keptFiles = [...configFiles] as JsonMap[]
  let saved = 0
  for (let index = keptFiles.length - 1; index >= 0 && saved < excess; index--) {
    if (keptFiles[index]?.linked === true) continue
    saved += byteLength(JSON.stringify(keptFiles[index])) + 1
    keptFiles.splice(index, 1)
  }
  appCommand.config_files = keptFiles.length > 0 ? keptFiles : undefined
  body = JSON.stringify({events: [event]})
  return byteLength(body) <= EVENT_COLLECTOR_MAX_REQUEST_BYTES ? body : undefined
}
