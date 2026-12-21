import {createError, defineEventHandler, sendError} from 'h3'
import * as os from 'node:os'

function createAllowedHostsSet(host: string, port: number): Set<string> {
  const allowedHosts = new Set<string>()
  const portSuffix = `:${port}`
  const normalizedHost = host.toLowerCase().trim().replace(/\.$/, '')

  allowedHosts.add(`${normalizedHost}${portSuffix}`)

  const localhostVariants = ['localhost', '127.0.0.1', '::1', '0.0.0.0']
  if (localhostVariants.includes(normalizedHost)) {
    allowedHosts.add(`localhost${portSuffix}`)
    allowedHosts.add(`127.0.0.1${portSuffix}`)
    allowedHosts.add(`[::1]${portSuffix}`)
  }

  // When binding to a wildcard address, the server is also reachable through the machine's
  // interface IPs (e.g. a LAN address like 192.168.x.x from another device on the network).
  if (normalizedHost === '0.0.0.0' || normalizedHost === '::') {
    for (const interfaces of Object.values(os.networkInterfaces())) {
      for (const iface of interfaces ?? []) {
        const address = iface.address.toLowerCase().split('%')[0]
        const isIPv6 = iface.family === 'IPv6'
        const formatted = isIPv6 ? `[${address}]` : address
        allowedHosts.add(`${formatted}${portSuffix}`)
      }
    }
  }

  return allowedHosts
}

function normalizeHostHeader(hostHeader: string | undefined): string | undefined {
  if (!hostHeader) return undefined
  return hostHeader.toLowerCase().replace(/\.(?=:\d|$)/, '')
}

function normalizeOrigin(origin: string): string {
  const trimmed = origin.trim().toLowerCase()
  const match = /^(https?:\/\/)([^/?#]+)$/.exec(trimmed)
  if (!match) return trimmed
  const [, scheme, authority] = match
  const normalizedAuthority = authority!.includes(':')
    ? authority!.replace(/\.(?=:\d+$)/, '')
    : authority!.replace(/\.$/, '')
  return `${scheme}${normalizedAuthority}`
}

export function createAllowedOriginsSet(host: string, port: number, storeFqdn: string): Set<string> {
  const allowedOrigins = new Set<string>()
  for (const allowedHost of createAllowedHostsSet(host, port)) {
    allowedOrigins.add(`http://${allowedHost}`)
  }
  allowedOrigins.add(`https://${storeFqdn.toLowerCase().replace(/\.$/, '')}`)
  // Required for HMR with the theme editor
  allowedOrigins.add('https://online-store-web.shopifyapps.com')
  return allowedOrigins
}

export function isAllowedOrigin(allowedOrigins: ReadonlySet<string>, origin: string): boolean {
  return allowedOrigins.has(normalizeOrigin(origin))
}

export function createOriginValidationHandler(allowedOrigins: ReadonlySet<string>) {
  return defineEventHandler((event) => {
    const rawOrigin = event.headers.get('origin') ?? event.node.req.headers.origin
    const secFetchSite = event.headers.get('sec-fetch-site')?.trim().toLowerCase()

    if (rawOrigin !== undefined) {
      const originValue = Array.isArray(rawOrigin) ? (rawOrigin[0] ?? '') : rawOrigin
      if (!isAllowedOrigin(allowedOrigins, originValue)) {
        return sendError(
          event,
          createError({statusCode: 403, statusMessage: 'Forbidden', message: 'Forbidden cross-site request'}),
        )
      }
      return
    }

    if (secFetchSite === 'cross-site') {
      return sendError(
        event,
        createError({statusCode: 403, statusMessage: 'Forbidden', message: 'Forbidden cross-site request'}),
      )
    }
  })
}

export function createHostValidationHandler(host: string, port: number) {
  const allowedHosts = createAllowedHostsSet(host, port)

  return defineEventHandler((event) => {
    const hostHeader = event.node.req.headers.host
    const normalizedHost = normalizeHostHeader(hostHeader)

    if (!normalizedHost || !allowedHosts.has(normalizedHost)) {
      return sendError(
        event,
        createError({statusCode: 400, statusMessage: 'Bad Request', message: 'Invalid Host header'}),
      )
    }
  })
}
