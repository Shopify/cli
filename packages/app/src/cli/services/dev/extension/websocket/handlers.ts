import {
  EventType,
  IncomingDispatchMessage,
  LogPayload,
  OutgoingDispatchMessage,
  OutgoingMessage,
  SetupWebSocketConnectionOptions,
} from './models.js'
import {getExtensionServerPath, redactExtensionServerKey} from '../../extension.js'
import {RawData, WebSocket, WebSocketServer} from 'ws'
import {outputDebug, outputContent, outputToken, stringifyMessage, OutputMessage} from '@shopify/cli-kit/node/output'
import {useConcurrentOutputContext} from '@shopify/cli-kit/node/ui/components'
import {zod} from '@shopify/cli-kit/node/schema'
import {IncomingMessage} from 'http'
import {Duplex} from 'stream'

// Hosts send back whole extension payloads in update events. The parsed message keeps only the fields that a
// client may change.
const resourceUpdateSchema = zod.object({url: zod.string().optional()})

const incomingMessageSchema = zod.discriminatedUnion('event', [
  zod.object({
    event: zod.literal(EventType.Update),
    data: zod.object({
      app: zod.object({apiKey: zod.string()}).passthrough().optional(),
      extensions: zod
        .array(
          zod.object({
            uuid: zod.string(),
            development: zod
              .object({resource: resourceUpdateSchema.optional(), hidden: zod.boolean().optional()})
              .optional(),
            extensionPoints: zod
              .union([
                zod.array(zod.string()),
                zod.array(zod.object({target: zod.string(), resource: resourceUpdateSchema.optional()})),
                zod.null(),
              ])
              .optional(),
          }),
        )
        .optional(),
    }),
  }),
  zod.object({
    event: zod.literal(EventType.Dispatch),
    data: zod.object({
      type: zod.enum(['focus', 'unfocus']),
      payload: zod.array(zod.object({uuid: zod.string()})).optional(),
    }),
  }),
  zod.object({
    event: zod.literal(EventType.Log),
    data: zod.object({
      type: zod.string(),
      message: zod.string(),
      extensionName: zod.string(),
    }),
  }),
])

// Payloads hold URLs with the server's key, and developers share debug output, so it never carries the key.
function outputDebugWithoutKey(content: OutputMessage, options: SetupWebSocketConnectionOptions) {
  outputDebug(redactExtensionServerKey(stringifyMessage(content), options.extensionServerKey), options.stdout)
}

export function websocketUpgradeHandler(
  wss: WebSocketServer,
  options: SetupWebSocketConnectionOptions,
): (req: IncomingMessage, socket: Duplex, head: Buffer) => void {
  const websocketPath = getExtensionServerPath(options.extensionServerKey)
  return (request, socket, head) => {
    // Accept only upgrades to the path with the run's key, and close the other connections.
    if (request.url !== websocketPath) {
      outputDebug(`Refused a websocket connection to a path that doesn't have the server's key`, options.stdout)
      socket.destroy()
      return
    }
    outputDebug(`Upgrading HTTP request to a websocket connection`, options.stdout)
    wss.handleUpgrade(request, socket, head, getConnectionDoneHandler(wss, options))
  }
}

export function getConnectionDoneHandler(wss: WebSocketServer, options: SetupWebSocketConnectionOptions) {
  return (ws: WebSocket) => {
    outputDebug(`Websocket connection successfully established`, options.stdout)
    const connectedPayload = {
      event: 'connected',
      data: options.payloadStore.getConnectedPayload(),
      version: options.manifestVersion,
    }
    outputDebugWithoutKey(outputContent`Sending connected payload: ${outputToken.json(connectedPayload)}`, options)
    ws.send(JSON.stringify(connectedPayload))
    ws.on('message', getOnMessageHandler(wss, options))
    // Without an error listener, a client that breaks the protocol crashes the process.
    // ws closes the failing connection by itself, so logging is enough.
    ws.on('error', (error) => {
      outputDebug(`Websocket connection error: ${error.message}`, options.stdout)
    })
  }
}

export function parseLogMessage(message: string): string {
  try {
    const parsed = JSON.parse(message)

    // it is expected that the message is an array of console arguments
    if (!Array.isArray(parsed)) {
      return message
    }

    const formatted = parsed
      .map((arg) => {
        if (typeof arg === 'object' && arg !== null) {
          return outputToken.json(arg).output()
        } else {
          return String(arg)
        }
      })
      .join(' ')

    return outputContent`${formatted}`.value
  } catch (error) {
    // If parsing fails, return the original message
    if (error instanceof SyntaxError) {
      return message
    }
    throw error
  }
}

const consoleTypeColors = {
  debug: (text: string) => outputToken.gray(text),
  warn: (text: string) => outputToken.yellow(text),
  error: (text: string) => outputToken.errorText(text),
} as const

function getOutput({type, message}: LogPayload) {
  const formattedMessage = parseLogMessage(message)

  switch (type) {
    case 'debug':
    case 'warn':
    case 'error':
      return outputContent`${consoleTypeColors[type](type.toUpperCase())}: ${formattedMessage}`.value
    case 'log':
    case 'info':
      return formattedMessage
    default:
      return `${type.toUpperCase()}: ${formattedMessage}`
  }
}

export function handleLogEvent(eventData: LogPayload, options: SetupWebSocketConnectionOptions) {
  useConcurrentOutputContext({outputPrefix: eventData.extensionName, stripAnsi: false}, () => {
    options.stdout.write(getOutput(eventData))
  })
}

export function getOnMessageHandler(wss: WebSocketServer, options: SetupWebSocketConnectionOptions) {
  return (data: RawData) => {
    let jsonData
    try {
      jsonData = JSON.parse(data.toString())
    } catch (error) {
      // An exception thrown here escapes the socket's message listener and stops `app dev`.
      if (error instanceof SyntaxError) {
        outputDebug(`Ignoring websocket message that is not valid JSON: ${error.message}`, options.stdout)
        return
      }
      throw error
    }
    const message = incomingMessageSchema.safeParse(jsonData)
    if (!message.success) {
      outputDebug('Ignoring websocket message with an invalid shape', options.stdout)
      return
    }
    const {event: eventType, data: eventData} = message.data

    outputDebugWithoutKey(
      outputContent`Received websocket message with event type ${eventType} and data:
${outputToken.json(eventData)}
          `,
      options,
    )

    if (eventType === EventType.Update) {
      const payloadStoreApiKey = options.payloadStore.getRawPayload().app.apiKey
      const eventAppApiKey = eventData.app?.apiKey

      if (eventData.app) {
        if (payloadStoreApiKey !== eventAppApiKey) {
          return
        }
        /**
         * App updates must take precedence over extensions. Otherwise the websocket server
         * will send an update to the client with missing app data and will cause the loading
         * of extensions to fail.
         */
        options.payloadStore.updateApp(eventData.app)
      }
      if (eventData.extensions) {
        options.payloadStore.updateExtensions(eventData.extensions)
      }
    } else if (eventType === EventType.Dispatch) {
      const outGoingMessage = getOutgoingDispatchMessage(jsonData, options)

      notifyClients(wss, outGoingMessage, options)
    } else if (eventType === EventType.Log) {
      handleLogEvent(eventData, options)
    }
  }
}

export function getPayloadUpdateHandler(
  wss: WebSocketServer,
  options: SetupWebSocketConnectionOptions,
): (extensionIds: string[]) => void {
  return (extensionIds: string[]) => {
    const payload = {
      event: EventType.Update,
      version: options.manifestVersion,
      data: {
        ...options.payloadStore.getRawPayloadFilteredByExtensionIds(extensionIds),
      },
    }
    outputDebugWithoutKey(
      outputContent`Sending websocket update event to the websocket clients:
  ${outputToken.json(payload)}
    `,
      options,
    )
    notifyClients(wss, payload, options)
  }
}

function notifyClients(wss: WebSocketServer, payload: OutgoingMessage, options: SetupWebSocketConnectionOptions) {
  outputDebugWithoutKey(
    outputContent`Sending websocket with event type ${payload.event} and data:
${outputToken.json(payload.data)}
        `,
    options,
  )

  const stringPayload = JSON.stringify(payload)
  wss.clients.forEach((ws) => ws.send(stringPayload))
}

function getOutgoingDispatchMessage(
  incomingMessage: IncomingDispatchMessage,
  options: SetupWebSocketConnectionOptions,
): OutgoingDispatchMessage {
  const extensionsPayload = options.payloadStore.getRawPayload()
  return {
    ...incomingMessage,
    version: options.manifestVersion,
    data: {
      ...incomingMessage.data,
      extensions: [],
      store: extensionsPayload.store,
      app: extensionsPayload.app,
    },
  }
}
