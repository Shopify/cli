import {TUNNEL_PROVIDER} from './provider.js'
import install, {installedCloudflaredPath} from './install-cloudflared.js'
import {
  startTunnel,
  TunnelError,
  TunnelStartReturn,
  TunnelStatusType,
  TunnelClient,
} from '@shopify/cli-kit/node/plugins/tunnel'
import {err, ok} from '@shopify/cli-kit/node/result'
import {exec, sleep} from '@shopify/cli-kit/node/system'
import {AbortController} from '@shopify/cli-kit/node/abort'
import {outputDebug} from '@shopify/cli-kit/node/output'
import {isUnitTest} from '@shopify/cli-kit/node/context/local'
import {BugError} from '@shopify/cli-kit/node/error'
import {uniq} from '@shopify/cli-kit/common/array'

import {Writable} from 'stream'

export default startTunnel({provider: TUNNEL_PROVIDER, action: hookStart})

// How much time to wait for a tunnel to be established. in seconds.
const TUNNEL_TIMEOUT = isUnitTest() ? 0.2 : 40

// if the tunnel process crashes, we'll retry this many times before giving up
// If we retry too many times, we might get rate limited by cloudflare
const MAX_RETRIES = 5

export async function hookStart(port: number): Promise<TunnelStartReturn> {
  try {
    const client = new TunnelClientInstance(port)
    await client.startTunnel()
    return ok(client)
    // eslint-disable-next-line no-catch-all/no-catch-all, @typescript-eslint/no-explicit-any
  } catch (error: any) {
    const tunnelError = new TunnelError('unknown', error.message)
    return err(tunnelError)
  }
}

class TunnelClientInstance implements TunnelClient {
  port: number
  provider = TUNNEL_PROVIDER

  private currentStatus: TunnelStatusType = {status: 'not-started'}
  private abortController: AbortController | undefined = undefined

  constructor(port: number) {
    this.port = port
  }

  async startTunnel() {
    try {
      // Where cloudflared was installed, which can be a temporary folder instead of the binary cache. With
      // SHOPIFY_CLI_IGNORE_CLOUDFLARED, nothing is installed, and cloudflared runs from where it would have been, when
      // it can run there.
      const binaryPath = (await install()) ?? (await installedCloudflaredPath())
      if (binaryPath === undefined) {
        // It fails as a missing cloudflared does, without being run.
        this.currentStatus = couldNotStartStatus()
        return
      }
      this.tunnel(binaryPath)
      // eslint-disable-next-line no-catch-all/no-catch-all, @typescript-eslint/no-explicit-any
    } catch (error: any) {
      this.currentStatus = {status: 'error', message: error.message, tryMessage: whatToTry()}
    }
  }

  getTunnelStatus(): TunnelStatusType {
    return this.currentStatus
  }

  stopTunnel() {
    this.abortController?.abort()
  }

  tunnel(binaryPath: string, retries = 0) {
    const abortController = new AbortController()
    this.abortController = abortController
    let resolved = false

    if (retries >= MAX_RETRIES) {
      resolved = true
      this.currentStatus = couldNotStartStatus()
      return
    }

    const args: string[] = ['tunnel', '--url', `http://localhost:${this.port}`, '--no-autoupdate', ...postQuantumArgs()]
    const errors: string[] = []

    let connected = false
    let url: string | undefined
    this.currentStatus = {status: 'starting'}

    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true
        const lastErrors = uniq(errors).slice(-5).join('\n')
        if (lastErrors === '') {
          this.currentStatus = {
            status: 'error',
            message: 'Could not start Cloudflare tunnel: unknown error.',
            tryMessage: whatToTry(),
          }
        } else {
          this.currentStatus = {status: 'error', message: lastErrors, tryMessage: whatToTry()}
        }
        abortController.abort()
      }
    }, TUNNEL_TIMEOUT * 1000)
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this

    const customStdout = new Writable({
      write(chunk, _, callback) {
        // Keep draining cloudflared's output after connecting without forwarding post-connect logs
        // (which can include request headers) to CLI verbose output.
        if (resolved) return callback()
        for (const line of chunk.toString().split(/(?<=\n)/)) {
          if (resolved) break
          outputDebug(line)
          const lineBuffer = Buffer.from(line)
          url ??= findUrl(lineBuffer)
          if (findConnection(lineBuffer)) connected = true
          if (connected) {
            if (url) {
              resolved = true
              clearTimeout(timeout)
              self.currentStatus = {status: 'connected', url}
            } else {
              self.currentStatus = {status: 'error', message: 'Could not start Cloudflare tunnel: URL not found.'}
            }
          }
          const errorMessage = findError(lineBuffer)
          if (errorMessage) errors.push(errorMessage)
        }
        callback()
      },
    })

    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    exec(binaryPath, args, {
      stdout: customStdout,
      stderr: customStdout,
      signal: abortController.signal,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      externalErrorHandler: async (error: any) => {
        // If already resolved, means that the CLI already received the tunnel URL.
        // Can't retry because the CLI is running with an invalid URL
        if (resolved) {
          throw new BugError(
            `Could not start Cloudflare tunnel: process crashed after stablishing a connection: ${error.message}`,
            whatToTry(),
          )
        }

        outputDebug(`Cloudflare tunnel crashed: ${error.message}, restarting...`)

        // This attempt is over: its timeout must not abort the retry's tunnel or overwrite its status.
        resolved = true
        clearTimeout(timeout)

        // wait 1 second before restarting the tunnel, to avoid rate limiting
        if (!isUnitTest()) await sleep(1)
        this.tunnel(binaryPath, retries + 1)
      },
    })
  }
}

/**
 * Without --post-quantum, cloudflared silently falls back to classical key agreement when the TLS peer can't
 * negotiate a post-quantum one. Only an explicit falsy SHOPIFY_CLI_CLOUDFLARED_ENFORCE_POST_QUANTUM turns
 * enforcement off, so an unrecognised value keeps the stricter behaviour.
 *
 * Quick tunnels accept --post-quantum from cloudflared 2022.10.1. install() guarantees the binary is at least
 * CURRENT_CLOUDFLARE_VERSION, unless SHOPIFY_CLI_IGNORE_CLOUDFLARED is set.
 */
function postQuantumArgs(env = process.env): string[] {
  const falsyValues = ['0', 'false', 'FALSE', 'no', 'NO']
  const enforcePostQuantum = !falsyValues.includes(env.SHOPIFY_CLI_CLOUDFLARED_ENFORCE_POST_QUANTUM ?? '')
  return enforcePostQuantum ? ['--post-quantum'] : []
}

// The status when cloudflared can't start: it failed each time it ran, or it can't be run at all, as when it's missing.
function couldNotStartStatus(): TunnelStatusType {
  return {status: 'error', message: 'Could not start Cloudflare tunnel: max retries reached.', tryMessage: whatToTry()}
}

function whatToTry() {
  return [
    'You can run the command again, or try networking with Shopify via',
    {
      command: '--use-localhost',
    },
    'or',
    {
      command: '--tunnel-url <custom tunnel>',
    },
    '.',
    {
      link: {
        label: 'See documentation for details.',
        url: 'https://shopify.dev/docs/apps/build/cli-for-apps/networking-options',
      },
    },
  ]
}

function findUrl(data: Buffer): string | undefined {
  const regex = new RegExp(`(https:\\/\\/[^\\s]+\\.${getTunnelDomain()})`)
  const match = data.toString().match(regex) ?? undefined
  return match && match[1]
}

function findError(data: Buffer): string | undefined {
  const knownErrors = [
    /failed to request quick Tunnel/,
    /failed to unmarshal quick Tunnel/,
    /failed to parse quick Tunnel ID/,
    /failed to provision routing/,
    /ERR Couldn't start tunnel/,
    /ERR Failed to serve quic connection/,
    /ERR Failed to create new quic connection error/,
  ]
  const match = knownErrors.some((error) => error.test(data.toString()))
  if (!match) return undefined

  return `Could not start Cloudflare tunnel: ${cleanCloudflareLog(data.toString())}`
}

function cleanCloudflareLog(input: string): string {
  const prefixRegex = /^[0-9TZ:-]+ (ERR )?/g
  const suffixRegex = /connIndex.*/g
  return input.replace(prefixRegex, '').replace(suffixRegex, '')
}

function findConnection(data: Buffer): string | undefined {
  const match = data.toString().match(/(INF Registered tunnel connection|INF Connection)/) ?? undefined
  return match && match[0]
}

function getTunnelDomain() {
  return process.env.SHOPIFY_CLI_CLOUDFLARED_DOMAIN ?? 'trycloudflare.com'
}
