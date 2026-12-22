import {AbortController} from '@shopify/cli-kit/node/abort'
import {outputDebug, outputContent, outputToken, outputWarn} from '@shopify/cli-kit/node/output'
import {useConcurrentOutputContext} from '@shopify/cli-kit/node/ui/components'
import * as http from 'http'
import * as https from 'https'
import {Writable} from 'stream'
import type Server from 'http-proxy-node16'

function isAggregateError(err: Error): err is Error & {errors: Error[]} {
  return 'errors' in err && Array.isArray((err as {errors?: unknown}).errors)
}

export interface LocalhostCert {
  key: string
  cert: string
  certPath: string
}

/**
 * Masks the secret parts of a request path before the proxy prints it.
 */
type RedactPath = (path: string) => string

const keepPath: RedactPath = (path) => path

/**
 * Starts the reverse proxy that forwards each request to the target of the first rule that matches its path.
 *
 * @param rules - The targets, by path prefix. `default` and `websocket` name the fallback targets.
 * @param abortSignal - Closes the server when it aborts.
 * @param localhostCert - The certificate of an HTTPS server. Without it, the server uses HTTP.
 * @param stdout - Where the proxy prints its warnings.
 * @param redactPath - Masks the secret parts of a request path, such as a key, before a warning or a debug line shows it.
 * @returns The server, which does not listen yet.
 */
export async function getProxyingWebServer(
  rules: {[key: string]: string},
  abortSignal: AbortController['signal'],
  localhostCert?: LocalhostCert,
  stdout?: Writable,
  redactPath: RedactPath = keepPath,
) {
  // Lazy-importing it because it's CJS and we don't want it
  // to block the loading of the ESM module graph.
  const httpProxy = await import('http-proxy-node16')
  const proxy = httpProxy.default.createProxyServer()

  const requestListener = getProxyServerRequestListener(rules, proxy, stdout, redactPath)

  const server = localhostCert ? https.createServer(localhostCert, requestListener) : http.createServer(requestListener)

  // Capture websocket requests and forward them to the proxy
  server.on('upgrade', getProxyServerWebsocketUpgradeListener(rules, proxy, stdout, redactPath))

  abortSignal.addEventListener('abort', () => {
    outputDebug('Closing reverse HTTP proxy')
    server.close()
  })
  return {server}
}

function getProxyServerWebsocketUpgradeListener(
  rules: {[key: string]: string},
  proxy: Server,
  stdout: Writable | undefined,
  redactPath: RedactPath,
): (req: http.IncomingMessage, socket: import('stream').Duplex, head: Buffer) => void {
  return function (req, socket, head) {
    const target = match(rules, req, true)
    if (target) {
      return proxy.ws(req, socket, head, {target}, (err) => {
        useConcurrentOutputContext({outputPrefix: 'proxy', stripAnsi: false}, () => {
          const lastError = isAggregateError(err) ? err.errors[err.errors.length - 1] : undefined
          const error = lastError ?? err
          outputWarn(`Error forwarding websocket request: ${error.message}`, stdout)
          outputWarn(`└  Unreachable target "${target}" for path: "${redactPath(req.url ?? '')}"`, stdout)
        })
      })
    }
    socket.destroy()
  }
}

function getProxyServerRequestListener(
  rules: {[key: string]: string},
  proxy: Server,
  stdout: Writable | undefined,
  redactPath: RedactPath,
): http.RequestListener | undefined {
  return function (req, res) {
    const target = match(rules, req)
    if (target) {
      // Handle CORS preflight requests directly
      // The proxy does not forward OPTIONS reliably, so we respond here
      // using the headers requested by the client.
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': req.headers.origin ?? '*',
          'Access-Control-Allow-Methods':
            req.headers['access-control-request-method'] ?? 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
          'Access-Control-Allow-Headers':
            req.headers['access-control-request-headers'] ?? 'Content-Type, Authorization',
          'Access-Control-Max-Age': '86400',
        })
        return res.end()
      }
      return proxy.web(req, res, {target}, (err) => {
        useConcurrentOutputContext({outputPrefix: 'proxy', stripAnsi: false}, () => {
          const lastError = isAggregateError(err) ? err.errors[err.errors.length - 1] : undefined
          const error = lastError ?? err
          outputWarn(`Error forwarding web request: ${error.message}`, stdout)
          outputWarn(`└  Unreachable target "${target}" for path: "${redactPath(req.url ?? '')}"`, stdout)
        })
      })
    }

    outputDebug(outputContent`
Reverse HTTP proxy error - Invalid path: ${redactPath(req.url ?? '')}
These are the allowed paths:
${outputToken.json(JSON.stringify(rules))}
`)

    res.statusCode = 500
    res.end(`Invalid path ${req.url}`)
  }
}

function match(rules: {[key: string]: string}, req: http.IncomingMessage, websocket = false) {
  const path: string = req.url ?? '/'

  for (const pathPrefix in rules) {
    if (path.startsWith(pathPrefix)) return rules[pathPrefix]
  }

  if (websocket && rules.websocket) return rules.websocket

  return rules.default
}
