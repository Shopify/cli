import {getExtensionPointRedirectUrl, getExtensionUrl, getRedirectUrl, sendError} from './utilities.js'
import {GetExtensionsMiddlewareOptions} from './models.js'
import {getExtensionBundleDirectory, getUIExtensionPayload, SOURCE_MAP_SUFFIX} from '../payload.js'
import {getExtensionPointTargetSurface} from '../utilities.js'
import {getHTML} from '../templates.js'
import {
  getDevConsoleUrl,
  getExtensionServerPath,
  getExtensionServerUrl,
  getWebSocketUrl,
  redactExtensionServerKey,
} from '../../extension.js'
import {fileExists, fileRealPath, isDirectory, readFile} from '@shopify/cli-kit/node/fs'
import {sendRedirect, defineEventHandler, getRequestHeader, getRouterParams, setResponseHeader} from 'h3'
import {joinPath, resolvePath, isSubpath, extname} from '@shopify/cli-kit/node/path'
import {outputDebug} from '@shopify/cli-kit/node/output'
import {isServiceAccountTokenSet} from '@shopify/cli-kit/node/session'

import type {H3Event} from 'h3'

export const corsMiddleware = defineEventHandler((event) => {
  setResponseHeader(event, 'Access-Control-Allow-Origin', '*')
  setResponseHeader(event, 'Access-Control-Allow-Methods', 'GET, OPTIONS')
  setResponseHeader(
    event,
    'Access-Control-Allow-Headers',
    'Accept, Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization, ngrok-skip-browser-warning',
  )
})

export const noCacheMiddleware = defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'no-cache')
})

export function getRedirectToExtensionsMiddleware({devOptions}: GetExtensionsMiddlewareOptions) {
  return defineEventHandler(async (event) => {
    return sendRedirect(event, getExtensionServerPath(devOptions.extensionServerKey), 307)
  })
}

/**
 * Serves a file. `contentTypePath` names the file whose extension sets the Content-Type, when it
 * differs from `filePath`, such as the name of a symbolic link whose target is `filePath`.
 */
export async function fileServerMiddleware(event: H3Event, options: {filePath: string; contentTypePath?: string}) {
  let {filePath} = options

  if (!(await fileExists(filePath))) {
    return sendError(event, {statusCode: 404, statusMessage: `Not Found: ${filePath}`})
  }

  if (await isDirectory(filePath)) {
    filePath += filePath.endsWith('/') ? `index.html` : '/index.html'
    if (!(await fileExists(filePath))) {
      return sendError(event, {statusCode: 404, statusMessage: `Not Found: ${filePath}`})
    }
  }

  // Pass `{}` to opt out of cli-kit's `{encoding: 'utf8'}` default — binary
  // files (png, jpeg, pdf, wasm, …) must come back as a Buffer or their bytes
  // get mangled into U+FFFD replacement chars by the UTF-8 decode. h3 sends
  // Buffers as-is and the browser decodes per Content-Type for text types.
  const fileContent = await readFile(filePath, {})
  const extensionToContent = {
    '.ico': 'image/x-icon',
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.map': 'application/json',
    '.wasm': 'application/wasm',
    '.css': 'text/css',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
  } as const

  const extensionName = extname(options.contentTypePath ?? filePath) as keyof typeof extensionToContent
  const contentType = extensionToContent[extensionName] || 'text/plain'

  setResponseHeader(event, 'Content-Type', contentType)
  return fileContent
}

export function getExtensionAssetMiddleware({devOptions, getExtensions, payloadStore}: GetExtensionsMiddlewareOptions) {
  return defineEventHandler(async (event) => {
    const {extensionId, assetPath = ''} = getRouterParams(event)
    const extension = getExtensions().find((ext) => ext.devUUID === extensionId)

    if (!extension) {
      return sendError(event, {
        statusCode: 404,
        statusMessage: `Extension with id ${extensionId} not found`,
      })
    }

    // Serve from the extension's directory in the dev bundle. The build writes the
    // compiled output there and the include_assets build step copies every configured
    // static asset there, so the files under it are the allowlist for this route.
    // Symbolic links that resolve outside of it are not served.
    //
    // URLs emitted by the payload are opaque (`<target>/<assetKey>`) and the
    // resolver maps each to the actual (possibly uniqueBasename-renamed) file.
    // Requests without a resolver entry fall through to direct outputDir serving
    // — covers uncommon direct fetches of compiled artefacts by filename.
    const resolver = payloadStore.getAssetResolver(extension.devUUID)
    const resolvedPath = resolver?.get(assetPath)
    const filesystemPath = resolvedPath ?? assetPath

    // Source maps are the one asset that is deliberately absent from the bundle:
    // `keepBuiltSourcemapsLocally` moves them back into the extension directory so they
    // never reach a deploy bundle. Serve those from the extension directory instead, and
    // only when the payload registered them, so the resolver stays the allowlist and the
    // extension directory isn't otherwise readable through this route.
    const isSourceMap = filesystemPath.endsWith(SOURCE_MAP_SUFFIX)
    if (isSourceMap && resolvedPath === undefined) {
      return sendError(event, {statusCode: 404, statusMessage: 'Not Found'})
    }

    const rootDirectory = isSourceMap
      ? extension.directory
      : getExtensionBundleDirectory(extension, devOptions.appWatcher.buildOutputPath)
    const file = await resolveFileInDirectory(rootDirectory, filesystemPath)

    if (!file) {
      outputDebug(
        `UI extensions server found no file inside ${rootDirectory} for an asset request to ${extension.handle}`,
        devOptions.stdout,
      )
      return sendError(event, {statusCode: 404, statusMessage: 'Not Found'})
    }

    return fileServerMiddleware(event, {filePath: file.realPath, contentTypePath: file.requestedPath})
  })
}

/**
 * Finds the file that `relativeFilePath` names inside `directory`, or returns undefined when there
 * is no such file inside it. A directory names its `index.html`. Returns the requested path and
 * the real path of the file.
 *
 * Symbolic links are resolved on both sides before the containment check, so a link inside
 * `directory` can't expose a file outside of it. The real path is never a directory, so the file
 * server reads that path and does not look up an `index.html` that this check did not resolve.
 */
async function resolveFileInDirectory(
  directory: string,
  relativeFilePath: string,
): Promise<{requestedPath: string; realPath: string} | undefined> {
  const rootDirectory = resolvePath(directory)
  let requestedPath = resolvePath(joinPath(rootDirectory, relativeFilePath))
  if (!isSubpath(rootDirectory, requestedPath)) return undefined

  try {
    const realRootDirectory = await fileRealPath(rootDirectory)
    let realPath = await fileRealPath(requestedPath)
    if (await isDirectory(realPath)) {
      requestedPath = joinPath(requestedPath, 'index.html')
      realPath = await fileRealPath(joinPath(realPath, 'index.html'))
      // A directory named index.html is not a file to serve.
      if (await isDirectory(realPath)) return undefined
    }
    return isSubpath(realRootDirectory, realPath, {native: true}) ? {requestedPath, realPath} : undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    // fileRealPath rejects a missing file and a broken link.
    return undefined
  }
}

export function getExtensionsPayloadMiddleware({payloadStore}: GetExtensionsMiddlewareOptions) {
  return defineEventHandler((event) => {
    setResponseHeader(event, 'content-type', 'application/json')
    return payloadStore.getRawPayload()
  })
}

export function getLogMiddleware({devOptions}: GetExtensionsMiddlewareOptions) {
  return defineEventHandler((event) => {
    const path = redactExtensionServerKey(event.path, devOptions.extensionServerKey)
    outputDebug(`UI extensions server received a ${event.method} request to URL ${path}`, devOptions.stdout)
  })
}

export function getExtensionPayloadMiddleware({devOptions, getExtensions}: GetExtensionsMiddlewareOptions) {
  return defineEventHandler(async (event) => {
    const {extensionId: extensionID} = getRouterParams(event)
    const extension = getExtensions().find((ext) => ext.devUUID === extensionID)

    if (!extension) {
      return sendError(event, {
        statusCode: 404,
        statusMessage: `Extension with id ${extensionID} not found`,
      })
    }

    const accept = getRequestHeader(event, 'accept')
    if (accept?.startsWith('text/html')) {
      if (extension.type === 'checkout_post_purchase') {
        return getHTML({
          data: {
            url: getExtensionUrl(extension, devOptions),
          },
          template: 'index',
          extensionSurface: 'post_purchase',
        })
      } else {
        const url = getRedirectUrl(extension, devOptions)
        return sendRedirect(event, url, 307)
      }
    }
    const bundlePath = devOptions.appWatcher.buildOutputPath

    setResponseHeader(event, 'content-type', 'application/json')
    return {
      app: {
        apiKey: devOptions.apiKey,
      },
      version: devOptions.manifestVersion,
      root: {
        url: getExtensionServerUrl(devOptions.url, devOptions.extensionServerKey),
      },
      socket: {
        url: getWebSocketUrl(devOptions.url, devOptions.extensionServerKey),
      },
      devConsole: {
        url: getDevConsoleUrl(devOptions.url, devOptions.extensionServerKey),
      },
      store: devOptions.storeFqdn,
      extension: await getUIExtensionPayload(extension, bundlePath, devOptions),
    }
  })
}

export function getExtensionPointMiddleware({devOptions, getExtensions}: GetExtensionsMiddlewareOptions) {
  return defineEventHandler(async (event) => {
    const {extensionId: extensionID, extensionPointTarget: requestedTarget = ''} = getRouterParams(event)
    const extension = getExtensions().find((ext) => ext.devUUID === extensionID)

    if (!extension) {
      return sendError(event, {
        statusCode: 404,
        statusMessage: `Extension with id ${extensionID} not found`,
      })
    }

    if (
      extension.configuration.type !== 'checkout_post_purchase' &&
      !extension.hasExtensionPointTarget(requestedTarget)
    ) {
      return sendError(event, {
        statusCode: 404,
        statusMessage: `Extension with id ${extensionID} has not configured the "${requestedTarget}" extension target`,
      })
    }

    const url = getExtensionPointRedirectUrl(requestedTarget, extension, devOptions)
    if (!url) {
      return sendError(event, {
        statusCode: 404,
        statusMessage: missingRedirectUrlMessage(extensionID, requestedTarget, devOptions),
      })
    }

    return sendRedirect(event, url, 307)
  })
}

function missingRedirectUrlMessage(
  extensionID: string | undefined,
  requestedTarget: string,
  devOptions: GetExtensionsMiddlewareOptions['devOptions'],
) {
  const target = `extension with id ${extensionID} and extension target "${requestedTarget}"`
  const surface = getExtensionPointTargetSurface(requestedTarget)
  if ((surface === 'checkout' || surface === 'post_purchase') && !devOptions.checkoutCartUrl) {
    return `Can't preview ${target} without a cart. Restart dev with --checkout-cart-url, in the format "/cart/{productVariantID}:{productQuantity}"`
  }
  if (surface === 'customer-accounts' && !devOptions.storeId) {
    const reason = isServiceAccountTokenSet()
      ? ", which dev can't look up with SHOPIFY_SERVICE_ACCOUNT_TOKEN"
      : ', which dev could not find'
    return `Can't preview ${target}: customer account previews need the store's ID${reason}`
  }
  return `Redirect url can't be constructed for ${target}`
}
