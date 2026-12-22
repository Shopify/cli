import {getRedirectUrl, getExtensionPointRedirectUrl} from './utilities.js'
import {testUIExtension} from '../../../../models/app/app.test-data.js'
import {ExtensionInstance} from '../../../../models/extensions/extension-instance.js'
import {ExtensionsPayloadStoreOptions} from '../payload/store.js'
import {describe, expect, test, vi} from 'vitest'

vi.mock('@shopify/cli-kit/node/context/local')
vi.mock('@shopify/cli-kit/node/system')

describe('getRedirectURL()', () => {
  test('returns a URL with a URL param', async () => {
    const extension = await testUIExtension({
      configuration: {type: 'product_subscription', name: 'test', metafields: []},
      devUUID: '123abc',
    })

    // Overwrite the surface to be admin (we don't have real values in tests)
    extension.specification.surface = 'admin'

    const options = {
      storeFqdn: 'example.myshopify.com',
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
    } as unknown as ExtensionsPayloadStoreOptions

    const result = getRedirectUrl(extension, options)

    expect(result).toBe(
      'https://example.myshopify.com/admin/extensions-dev?url=https%3A%2F%2Flocalhost%3A8081%2Fextensions%2Fserver-key%2F123abc',
    )
  })

  test('returns a URL with a dev param if the surface is checkout and the extension has a resourceURL', async () => {
    const extension = await testUIExtension({
      configuration: {type: 'checkout_ui_extension', name: 'test', metafields: []},
    })

    // Overwrite the surface to be checkout (we don't have real values in tests)
    extension.specification.surface = 'checkout'

    const options = {
      storeFqdn: 'example.myshopify.com',
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
      checkoutCartUrl: 'mock/cart/url',
    } as unknown as ExtensionsPayloadStoreOptions

    const result = getRedirectUrl(extension, options)

    expect(result).toBe(
      'https://example.myshopify.com/mock/cart/url?dev=https%3A%2F%2Flocalhost%3A8081%2Fextensions%2Fserver-key',
    )
  })
})

describe('getExtensionPointRedirectUrl()', () => {
  test.each(['Admin::CheckoutEditor::RenderSettings', 'admin.checkout-editor.render-settings'])(
    'returns Admin dev server URL if the extension point targets Admin using naming convention: %s',
    (extensionPoint: string) => {
      const extension = {
        devUUID: '123abc',
      } as ExtensionInstance

      const options = {
        storeFqdn: 'example.myshopify.com',
        url: 'https://localhost:8081',
        extensionServerKey: 'server-key',
      } as unknown as ExtensionsPayloadStoreOptions

      const result = getExtensionPointRedirectUrl(extensionPoint, extension, options)

      expect(result).toBe(
        `https://example.myshopify.com/admin/extensions-dev?url=https%3A%2F%2Flocalhost%3A8081%2Fextensions%2Fserver-key%2F123abc&target=${encodeURIComponent(
          extensionPoint,
        )}`,
      )
    },
  )

  test('returns Checkout dev server URL if the extension point targets Checkout', () => {
    const extension = {
      devUUID: '123abc',
    } as ExtensionInstance

    const options = {
      storeFqdn: 'example.myshopify.com',
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
      checkoutCartUrl: 'mock/cart/url',
    } as unknown as ExtensionsPayloadStoreOptions

    const result = getExtensionPointRedirectUrl('Checkout::Dynamic::Render', extension, options)

    expect(result).toBe(
      'https://example.myshopify.com/mock/cart/url?dev=https%3A%2F%2Flocalhost%3A8081%2Fextensions%2Fserver-key',
    )
  })

  test('returns post-purchase redirect to cart permalink and add required params if the extension point targets post_purchase', () => {
    const extension = {
      devUUID: '123abc',
      localIdentifier: 'post-purchase-extension',
      configuration: {},
    } as ExtensionInstance

    const options = {
      storeFqdn: 'example.myshopify.com',
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
      checkoutCartUrl: 'mock/cart/url',
      websocketURL: 'wss://mock.url/extensions',
      apiKey: '123key',
    } as unknown as ExtensionsPayloadStoreOptions

    const result = getExtensionPointRedirectUrl('purchase.post.render', extension, options)

    expect(result).toBe(
      'https://example.myshopify.com/mock/cart/url?script_url=https%3A%2F%2Flocalhost%3A8081%2Fextensions%2Fserver-key%2F123abc%2Fassets%2Fpost-purchase-extension.js&post_purchase_dev_api_key=123key&uuid=123abc&socket_url=wss%3A%2F%2Fmock.url%2Fextensions',
    )
  })

  test('returns post-purchase redirect to cart permalink and add metafields if included', () => {
    const extension = {
      devUUID: '123abc',
      localIdentifier: 'post-purchase-extension',
      configuration: {metafields: [{namespace: 'test', key: 'test'}]},
    } as unknown as ExtensionInstance

    const options = {
      storeFqdn: 'example.myshopify.com',
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
      checkoutCartUrl: 'mock/cart/url',
      websocketURL: 'wss://mock.url/extensions',
      apiKey: '123key',
    } as unknown as ExtensionsPayloadStoreOptions

    const result = getExtensionPointRedirectUrl('purchase.post.render', extension, options)

    expect(result).toBe(
      'https://example.myshopify.com/mock/cart/url?script_url=https%3A%2F%2Flocalhost%3A8081%2Fextensions%2Fserver-key%2F123abc%2Fassets%2Fpost-purchase-extension.js&post_purchase_dev_api_key=123key&uuid=123abc&socket_url=wss%3A%2F%2Fmock.url%2Fextensions&config=%7B%22config%22%3A%7B%22metafields%22%3A%5B%7B%22namespace%22%3A%22test%22%2C%22key%22%3A%22test%22%7D%5D%7D%7D',
    )
  })

  test('returns customer account URL on shopify.com if the target is a customer account target', () => {
    const extension = {
      devUUID: '123abc',
    } as ExtensionInstance

    const options = {
      storeFqdn: 'example.myshopify.com',
      storeId: '123456789',
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
      id: 123,
    } as unknown as ExtensionsPayloadStoreOptions

    const result = getExtensionPointRedirectUrl('customer-account.page.render', extension, options)

    expect(result).toBe(
      'https://shopify.com/123456789/account/extensions-development?origin=https%3A%2F%2Flocalhost%3A8081%2Fextensions%2Fserver-key&extensionId=123abc&source=CUSTOMER_ACCOUNT_EXTENSION&appId=123&target=customer-account.page.render',
    )
  })

  test('returns customer account URL on shopify.com if the extension point uses legacy customer account target', () => {
    const extension = {
      devUUID: '123abc',
    } as ExtensionInstance

    const options = {
      storeFqdn: 'example.myshopify.com',
      storeId: '123456789',
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
      id: 123,
    } as unknown as ExtensionsPayloadStoreOptions

    const result = getExtensionPointRedirectUrl('customer-account.page.render', extension, options)

    expect(result).toBe(
      'https://shopify.com/123456789/account/extensions-development?origin=https%3A%2F%2Flocalhost%3A8081%2Fextensions%2Fserver-key&extensionId=123abc&source=CUSTOMER_ACCOUNT_EXTENSION&appId=123&target=customer-account.page.render',
    )
  })

  test('returns undefined for a customer account target when the store ID is unknown', () => {
    const extension = {
      devUUID: '123abc',
    } as ExtensionInstance

    const options = {
      storeFqdn: 'example.myshopify.com',
      storeId: undefined,
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
      id: 123,
    } as unknown as ExtensionsPayloadStoreOptions

    expect(getExtensionPointRedirectUrl('customer-account.page.render', extension, options)).toBeUndefined()
  })

  test('returns undefined for checkout and post-purchase targets when there is no cart URL', () => {
    const extension = {
      devUUID: '123abc',
      localIdentifier: 'checkout-extension',
      configuration: {},
    } as ExtensionInstance

    const options = {
      storeFqdn: 'example.myshopify.com',
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
      apiKey: 'api-key',
    } as unknown as ExtensionsPayloadStoreOptions

    expect(getExtensionPointRedirectUrl('purchase.checkout.block.render', extension, options)).toBeUndefined()
    expect(getExtensionPointRedirectUrl('purchase.post.render', extension, options)).toBeUndefined()
  })

  test('returns undefined if the extension point surface is not supported', () => {
    const extension = {
      devUUID: '123abc',
    } as ExtensionInstance

    const options = {
      storeFqdn: 'example.myshopify.com',
      url: 'https://localhost:8081',
      extensionServerKey: 'server-key',
      checkoutCartUrl: 'mock/cart/url',
    } as unknown as ExtensionsPayloadStoreOptions

    expect(getExtensionPointRedirectUrl('ABC', extension, options)).toBeUndefined()
    expect(getExtensionPointRedirectUrl('SomeOtherArea::Test::Extension', extension, options)).toBeUndefined()
  })
})
