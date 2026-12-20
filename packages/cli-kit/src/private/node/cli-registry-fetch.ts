import type {Response} from '../../public/node/http.js'

const packageName = '@shopify/cli'
const requestTimeoutMs = 3000

/**
 * Requests a document of the CLI's package from the registry.
 *
 * @param path - The path after the package's URL, such as `/latest` for the latest release's manifest, or an empty
 * string for the package's metadata.
 * @param accept - The `accept` header.
 * @returns The registry's response.
 */
export type CLIRegistryFetch = (path: string, accept: string) => Promise<Response>

/**
 * Prepares requests for documents of the CLI's package from a registry. They send the registry's credentials, never
 * follow a redirect, and give up after three seconds without retrying.
 *
 * @param registry - The registry's URL. A missing trailing slash is added, so that the package's URL keeps the
 * registry's last path segment.
 * @returns A function that requests a document of the package.
 */
export async function cliRegistryFetch(registry: string): Promise<CLIRegistryFetch> {
  const [{fetch}, {default: registryAuthToken}] = await Promise.all([
    import('../../public/node/http.js'),
    import('registry-auth-token'),
  ])
  const registryUrl = new URL(registry)
  if (!registryUrl.pathname.endsWith('/')) registryUrl.pathname += '/'
  const packageUrl = new URL(encodeURIComponent(packageName).replace(/^%40/, '@'), registryUrl).href
  const auth = registryAuthToken(registryUrl.href, {recursive: true})
  return (path, accept) => {
    const headers: Record<string, string> = {accept}
    if (auth) headers.authorization = `${auth.type} ${auth.token}`
    return fetch(
      `${packageUrl}${path}`,
      // Registry credentials must never be copied to a redirect destination.
      {headers, redirect: 'error'},
      {useNetworkLevelRetry: false, useAbortSignal: true, timeoutMs: requestTimeoutMs},
    )
  }
}
