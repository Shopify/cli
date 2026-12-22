import {ExtensionInstance} from '../../../../models/extensions/extension-instance.js'
import {getUIExtensionResourceURL} from '../../../../utilities/extensions/configuration.js'
import {getExtensionPointTargetSurface} from '../utilities.js'
import {ExtensionsPayloadStoreOptions} from '../payload/store.js'
import {getExtensionServerPath, getExtensionServerUrl} from '../../extension.js'
import {createError, sendError as h3SendError} from 'h3'
import type {H3Error, H3Event} from 'h3'

export function getRedirectUrl(extension: ExtensionInstance, options: ExtensionsPayloadStoreOptions): string {
  const {url: resourceUrl} = getUIExtensionResourceURL(extension.type, options)

  if (extension.surface === 'checkout' && resourceUrl) {
    const rawUrl = new URL(`https://${options.storeFqdn}/`)
    rawUrl.pathname = resourceUrl
    rawUrl.searchParams.append('dev', getExtensionServerUrl(options.url, options.extensionServerKey))

    return rawUrl.toString()
  } else {
    const rawUrl = new URL(`https://${options.storeFqdn}/`)
    rawUrl.pathname = 'admin/extensions-dev'
    rawUrl.searchParams.append('url', getExtensionUrl(extension, options))

    return rawUrl.toString()
  }
}

export function getExtensionPointRedirectUrl(
  requestedTarget: string,
  extension: ExtensionInstance,
  options: ExtensionsPayloadStoreOptions,
): string | undefined {
  const surface = getExtensionPointTargetSurface(requestedTarget)
  let rawUrl = new URL(`https://${options.storeFqdn}/`)

  switch (surface) {
    case 'checkout':
      // Dev builds the cart URL at startup, except for a service account's extension added while dev runs.
      if (!options.checkoutCartUrl) return undefined
      rawUrl.pathname = options.checkoutCartUrl
      rawUrl.searchParams.append('dev', getExtensionServerUrl(options.url, options.extensionServerKey))
      break
    case 'post_purchase':
      if (!options.checkoutCartUrl) return undefined
      rawUrl.pathname = options.checkoutCartUrl

      rawUrl.searchParams.set(
        'script_url',
        `${getExtensionServerUrl(options.url, options.extensionServerKey)}/${extension.devUUID}/assets/${extension.localIdentifier}.js`,
      )

      rawUrl.searchParams.set('post_purchase_dev_api_key', options.apiKey)

      // Live reload params
      if (extension.devUUID && options.websocketURL) {
        rawUrl.searchParams.set('uuid', extension.devUUID)
        rawUrl.searchParams.set('socket_url', options.websocketURL)
      }

      if ('metafields' in extension.configuration) {
        const config = {config: {metafields: extension.configuration.metafields}}
        rawUrl.searchParams.set('config', JSON.stringify(config))
      }
      break
    case 'admin':
      rawUrl.pathname = 'admin/extensions-dev'
      rawUrl.searchParams.append('url', getExtensionUrl(extension, options))
      rawUrl.searchParams.append('target', requestedTarget)
      break
    case 'customer-accounts':
      // The customer account URL names the store by ID, which a service account can't look up.
      if (!options.storeId) return undefined
      rawUrl = getCustomerAccountsRedirectUrl(extension, options, requestedTarget)
      break
    default:
      return undefined
  }

  return rawUrl.toString()
}

function getCustomerAccountsRedirectUrl(
  extension: ExtensionInstance,
  options: ExtensionsPayloadStoreOptions,
  requestedTarget = '',
): URL {
  const origin = getExtensionServerUrl(options.url, options.extensionServerKey)
  const storeId = options.storeId
  const customerAccountHost = 'shopify.com'
  const rawUrl = new URL(`https://${customerAccountHost}/${storeId}/account/extensions-development`)

  rawUrl.searchParams.append('origin', origin)
  rawUrl.searchParams.append('extensionId', extension.devUUID)
  rawUrl.searchParams.append('source', 'CUSTOMER_ACCOUNT_EXTENSION')
  rawUrl.searchParams.append('appId', options.id ?? '')
  if (requestedTarget !== '') {
    rawUrl.searchParams.append('target', requestedTarget)
  }
  return rawUrl
}

export function getExtensionUrl(extension: ExtensionInstance, options: ExtensionsPayloadStoreOptions): string {
  const extensionUrl = new URL(options.url)
  extensionUrl.pathname = `${getExtensionServerPath(options.extensionServerKey)}/${extension.devUUID}`
  return extensionUrl.toString()
}

export function sendError(event: H3Event, error: Partial<H3Error>) {
  h3SendError(event, createError(error))
}
