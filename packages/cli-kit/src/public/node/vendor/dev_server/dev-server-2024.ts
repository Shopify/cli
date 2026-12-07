import {assertConnectable, getIpFromHosts} from './network/index.js'
import {assertCompatibleEnvironment} from './env.js'
import {manifestPath} from '../../../../private/node/dev-server-manifest.js'
import fs from 'node:fs'
import os from 'node:os'

import type {HostOptions} from './types.js'

const NON_SHOP_PREFIXES = ['admin', 'app', 'dev', 'shopify']
const BACKEND_PORT = 8080

/**
 *
 * @param projectName
 */
export function createServer(projectName: string) {
  return {
    host: (options: HostOptions = {}) => host(projectName, options),
    url: (options: HostOptions = {}) => url(projectName, options),
  }
}

function host(projectName: string, options: HostOptions = {}): string {
  assertCompatibleEnvironment()
  ;(assertRunningOverride || assertRunning2024)(projectName)

  const prefix = (options.nonstandardHostPrefix || projectName).replace(/_/g, '-')

  if (projectName === 'shopify') {
    if (prefix.endsWith('-dev-api')) {
      const shopName = prefix.replace('-dev-api', '')
      return `${shopName}.dev-api.shop.dev`
    }
    if (!NON_SHOP_PREFIXES.includes(prefix)) {
      return `${prefix}.my.shop.dev`
    }
  }
  return `${prefix}.shop.dev`
}

function url(projectName: string, options: HostOptions = {}): string {
  return `https://${host(projectName, options)}`
}

function assertRunning2024(projectName: string): void {
  assertConnectable({
    projectName,
    addr: getBackendIp(projectName),
    port: BACKEND_PORT,
  })
}

function getBackendIp(projectName: string): string {
  try {
    const backendIp = resolveBackendHost(projectName)
    assertInternalIpv4Address(backendIp)

    return backendIp
  } catch (error) {
    throw new Error(`DevServer for '${projectName}' is not running: \`dev up ${projectName}\` to start it.`)
  }
}

// NOTE TO UPDATERS: this IP validation exists only in this vendored copy. Upstream
// (Shopify/dev_server) resolves a hostname with getBackendHost and never validates IPs.
// The check was added when vendoring, first with the `network-interfaces` package and
// later with this dependency-free helper. Keep it if you sync a newer version of the file.
function assertInternalIpv4Address(ip: string): void {
  const matches = Object.values(os.networkInterfaces())
    .flat()
    .some((iface) => iface?.internal && iface.family === 'IPv4' && iface.address === ip)
  if (!matches) {
    throw new Error(`No internal IPv4 network interface has the address '${ip}'`)
  }
}

function resolveBackendHost(name: string): string {
  let host: string
  try {
    host = fs.readlinkSync(manifestPath([name, 'current']))
  } catch (error) {
    host = `${name}.root.shopify.dev.internal`
  }

  try {
    return getIpFromHosts(host)
  } catch {
    return host
  }
}

// Allow overrides for more concise test setup. Meh.
let assertRunningOverride: typeof assertRunning2024 | undefined

/**
 *
 * @param override
 */
export function setAssertRunning(override: typeof assertRunningOverride) {
  assertRunningOverride = override
}
