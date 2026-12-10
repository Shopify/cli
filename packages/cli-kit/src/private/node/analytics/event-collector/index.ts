import {buildEventEnvelope} from './envelope.js'
import {byteLength} from './proto-json.js'
import {fetch, type RequestModeInput} from '../../../../public/node/http.js'
import {outputDebug} from '../../../../public/node/output.js'
import {isDevelopment} from '../../../../public/node/context/local.js'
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
 * Builds the request body sent to the event collector.
 *
 * @param source - The command analytics payload.
 * @returns The request body, or `undefined` if the body exceeds the event collector's size limit.
 */
export function eventCollectorRequestBody(source: CommandEventSource): string | undefined {
  const body = JSON.stringify({events: [buildEventEnvelope(source)]})
  return byteLength(body) <= EVENT_COLLECTOR_MAX_REQUEST_BYTES ? body : undefined
}
