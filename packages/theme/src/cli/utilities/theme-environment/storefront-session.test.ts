import {
  getStorefrontSessionCookies,
  isStorefrontPasswordCorrect,
  isStorefrontPasswordProtected,
  ShopifyEssentialError,
} from './storefront-session.js'
import {describe, expect, test, vi} from 'vitest'
import {shopifyFetch} from '@shopify/cli-kit/node/http'
import {AbortError} from '@shopify/cli-kit/node/error'
import {passwordProtected} from '@shopify/cli-kit/node/themes/api'
import {type AdminSession} from '@shopify/cli-kit/node/session'
import {getThemeKitAccessDomain} from '@shopify/cli-kit/node/context/local'
import {outputDebug} from '@shopify/cli-kit/node/output'

vi.mock('@shopify/cli-kit/node/http')
vi.mock('@shopify/cli-kit/node/themes/api')
vi.mock('@shopify/cli-kit/node/system')
vi.mock('@shopify/cli-kit/node/output', async (realImport) => {
  const realModule = await realImport<typeof import('@shopify/cli-kit/node/output')>()
  return {
    ...realModule,
    outputDebug: vi.fn(),
  }
})

describe('Storefront API', () => {
  describe('isStorefrontPasswordProtected', () => {
    const adminSession: AdminSession = {
      storeFqdn: 'example-store.myshopify.com',
      token: '123456',
    }

    test('makes an API call to check if the storefront is password protected', async () => {
      // Given
      vi.mocked(passwordProtected).mockResolvedValueOnce(true)

      // When
      const isProtected = await isStorefrontPasswordProtected(adminSession)

      // Then
      expect(isProtected).toBe(true)
      expect(passwordProtected).toHaveBeenCalledWith(adminSession)
    })
  })

  describe('getStorefrontSessionCookies', () => {
    test('retrieves only _shopify_essential cookie when no password is provided', async () => {
      // Given
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 200,
          headers: {'set-cookie': '_shopify_essential=:AABBCCDDEEFFGGHH==123:; path=/; HttpOnly'},
        }),
      )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
      )

      // Then
      expect(cookies).toEqual({_shopify_essential: ':AABBCCDDEEFFGGHH==123:'})
    })

    test('retrieves _shopify_essential and storefront_digest cookies when a password is provided', async () => {
      // Given
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': '_shopify_essential=:AABBCCDDEEFFGGHH==123:; path=/; HttpOnly'},
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': 'storefront_digest=digest-value; path=/; HttpOnly',
              location: 'https://example-store.myshopify.com/',
            },
          }),
        )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
        'password',
      )

      // Then
      expect(cookies).toEqual({_shopify_essential: ':AABBCCDDEEFFGGHH==123:', storefront_digest: 'digest-value'})
    })

    test('passes caller-provided headers when retrieving session cookies', async () => {
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': '_shopify_essential=:AABBCCDDEEFFGGHH==123:; path=/; HttpOnly'},
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': 'storefront_digest=digest-value; path=/; HttpOnly',
              location: 'https://example-store.myshopify.com/',
            },
          }),
        )

      await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
        'password',
        {
          Signature: 'signature-value',
          'Signature-Input': 'signature-input-value',
          'Signature-Agent': 'signature-agent-value',
        },
      )

      expect(shopifyFetch).toHaveBeenNthCalledWith(
        1,
        'https://example-store.myshopify.com?preview_theme_id=123456&_fd=0&pb=0',
        expect.objectContaining({
          headers: expect.objectContaining({
            Signature: 'signature-value',
            'Signature-Input': 'signature-input-value',
            'Signature-Agent': 'signature-agent-value',
          }),
        }),
      )
      expect(shopifyFetch).toHaveBeenNthCalledWith(
        2,
        'https://example-store.myshopify.com/password',
        expect.objectContaining({
          headers: expect.objectContaining({
            Signature: 'signature-value',
            'Signature-Input': 'signature-input-value',
            'Signature-Agent': 'signature-agent-value',
          }),
        }),
      )
    })

    test(`throws an ShopifyEssentialError when _shopify_essential can't be defined`, async () => {
      // Given
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': ''},
            text: () => Promise.resolve(''),
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': ''},
            text: () => Promise.resolve(''),
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': ''},
            text: () => Promise.resolve(''),
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': 'storefront_digest=digest-value; path=/; HttpOnly'},
            text: () => Promise.resolve(''),
          }),
        )

      // When
      const cookies = getStorefrontSessionCookies('https://example-store.myshopify.com', '123456', 'password')

      // Then
      await expect(cookies).rejects.toThrow(
        new ShopifyEssentialError(
          'Your development session could not be created because the "_shopify_essential" could not be defined. Please, check your internet connection.',
        ),
      )
    })

    test('throws an error when the password is wrong', async () => {
      // Given
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': '_shopify_essential=:AABBCCDDEEFFGGHH==123:; path=/; HttpOnly'},
            text: () => Promise.resolve(''),
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 401,
            text: () => Promise.resolve(''),
          }),
        )

      // When
      const cookies = getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
        'wrongpassword',
      )

      // Then
      await expect(cookies).rejects.toThrow(
        new AbortError(
          'Your development session could not be created because the store password is invalid. Please, retry with a different password.',
        ),
      )
    })

    test('retries to obtain _shopify_essential cookie and succeeds', async () => {
      // Given: first 2 calls return no cookie, 3rd returns the cookie
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': ''},
            text: () => Promise.resolve(''),
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': ''},
            text: () => Promise.resolve(''),
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': '_shopify_essential=:AABBCCDDEEFFGGHH==RETRYCOOKIE:; path=/; HttpOnly'},
            text: () => Promise.resolve(''),
          }),
        )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
      )

      // Then
      expect(cookies).toEqual({_shopify_essential: ':AABBCCDDEEFFGGHH==RETRYCOOKIE:'})
      expect(shopifyFetch).toHaveBeenCalledTimes(3)
    })

    test('handles storefront_digest migration to _shopify_essential cookie', async () => {
      const originalEssential = ':AABBCCDDEEFFGGHH==123:'
      const authenticatedEssential = ':NEWESSENTIAL==456:'

      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': `_shopify_essential=${originalEssential}; path=/; HttpOnly`},
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': `_shopify_essential=${authenticatedEssential}; path=/; HttpOnly`,
              location: 'https://example-store.myshopify.com/',
            },
          }),
        )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
        'password',
      )

      // Then
      expect(cookies).toEqual({
        _shopify_essential: authenticatedEssential,
      })
    })

    test('handles theme kit access with _shopify_essential cookies', async () => {
      const originalEssential = ':AABBCCDDEEFFGGHH==123:'
      const authenticatedEssential = ':NEWESSENTIAL==456:'

      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': `_shopify_essential=${originalEssential}; path=/; HttpOnly`},
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': `_shopify_essential=${authenticatedEssential}; path=/; HttpOnly`,
              location: 'https://example-store.myshopify.com/',
            },
          }),
        )

      // When
      const cookies = await getStorefrontSessionCookies(
        `https://${getThemeKitAccessDomain()}`,
        'example-store.myshopify.com',
        '123456',
        'password',
      )

      // Then
      expect(cookies).toEqual({
        _shopify_essential: authenticatedEssential,
      })
    })

    test('handles case when storefront_digest is present (non-migrated case)', async () => {
      // Given: storefront_digest is still being used
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': '_shopify_essential=:AABBCCDDEEFFGGHH==123:; path=/; HttpOnly'},
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': 'storefront_digest=digest-value; path=/; HttpOnly',
              location: 'https://example-store.myshopify.com/',
            },
          }),
        )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
        'password',
      )

      // Then
      expect(cookies).toEqual({
        _shopify_essential: ':AABBCCDDEEFFGGHH==123:',
        storefront_digest: 'digest-value',
      })
    })

    test('throws error when password page does not return a 302', async () => {
      // Given: password redirects correctly but _shopify_essential doesn't change (shouldn't happen)
      const sameEssential = ':AABBCCDDEEFFGGHH==123:'

      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': `_shopify_essential=${sameEssential}; path=/; HttpOnly`},
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 200,
          }),
        )

      // When
      const cookies = getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
        'password',
      )

      // Then
      await expect(cookies).rejects.toThrow(
        new AbortError(
          'Your development session could not be created because the store password is invalid. Please, retry with a different password.',
        ),
      )
    })

    test('follows a same-origin redirect that still carries preview_theme_id and keeps the final cookie', async () => {
      // Given: every market uses a subfolder, so SFR redirects before storing the preview
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': '_shopify_essential=:FIRST:; path=/; HttpOnly',
              location: '/en-us?preview_theme_id=123456&_fd=0&pb=0',
            },
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': '_shopify_essential=:SECOND:; path=/; HttpOnly',
              location: '/en-us?_fd=0&pb=0',
            },
          }),
        )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
        undefined,
        {
          Signature: 'signature-value',
          'Signature-Input': 'signature-input-value',
          'Signature-Agent': 'signature-agent-value',
        },
      )

      // Then
      expect(cookies).toEqual({_shopify_essential: ':SECOND:'})
      expect(shopifyFetch).toHaveBeenNthCalledWith(
        2,
        'https://example-store.myshopify.com/en-us?preview_theme_id=123456&_fd=0&pb=0',
        expect.objectContaining({
          method: 'HEAD',
          headers: expect.objectContaining({
            Cookie: '_shopify_essential=:FIRST:',
            Signature: 'signature-value',
            'Signature-Input': 'signature-input-value',
            'Signature-Agent': 'signature-agent-value',
          }),
        }),
      )
    })

    test('does not follow a redirect to another host', async () => {
      // Given
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 302,
          headers: {
            'set-cookie': '_shopify_essential=:FIRST:; path=/; HttpOnly',
            location: 'https://www.example-store.com/en-us?preview_theme_id=123456&_fd=0&pb=0',
          },
        }),
      )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
      )

      // Then
      expect(cookies).toEqual({_shopify_essential: ':FIRST:'})
      expect(shopifyFetch).toHaveBeenCalledTimes(1)
    })

    test('stops following once the redirect no longer carries preview_theme_id', async () => {
      // Given
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': '_shopify_essential=:FIRST:; path=/; HttpOnly',
              location: '/en-us?preview_theme_id=123456&_fd=0&pb=0',
            },
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {location: '/en-us?_fd=0&pb=0'},
          }),
        )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
      )

      // Then
      expect(cookies).toEqual({_shopify_essential: ':FIRST:'})
      expect(shopifyFetch).toHaveBeenCalledTimes(2)
      expect(outputDebug).toHaveBeenCalledWith(expect.stringContaining('did not set a new _shopify_essential cookie'))
    })

    test('does not follow a redirect that does not carry preview_theme_id', async () => {
      // Given
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': '_shopify_essential=:FIRST:; path=/; HttpOnly',
              location: '/en-us?_fd=0&pb=0',
            },
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': '_shopify_essential=:SECOND:; path=/; HttpOnly'},
          }),
        )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
      )

      // Then
      expect(cookies).toEqual({_shopify_essential: ':FIRST:'})
      expect(shopifyFetch).toHaveBeenCalledTimes(1)
    })

    test('stops after one followed redirect even if the next still carries preview_theme_id', async () => {
      // Given
      vi.mocked(shopifyFetch)
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': '_shopify_essential=:FIRST:; path=/; HttpOnly',
              location: '/en-us?preview_theme_id=123456&_fd=0&pb=0',
            },
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 302,
            headers: {
              'set-cookie': '_shopify_essential=:SECOND:; path=/; HttpOnly',
              location: '/en-us?preview_theme_id=123456&_fd=0&pb=0',
            },
          }),
        )
        .mockResolvedValueOnce(
          response({
            status: 200,
            headers: {'set-cookie': '_shopify_essential=:THIRD:; path=/; HttpOnly'},
          }),
        )

      // When
      const cookies = await getStorefrontSessionCookies(
        'https://example-store.myshopify.com',
        'example-store.myshopify.com',
        '123456',
      )

      // Then
      expect(shopifyFetch).toHaveBeenCalledTimes(2)
      expect(cookies).toEqual({_shopify_essential: ':SECOND:'})
    })
  })

  // Tests rely on this function because the 'packages/theme' package cannot
  // directly access node-fetch and they use: new Response('OK', {status: 200})
  function response(mock: {
    status: number
    url?: string
    headers?: Record<string, string>
    text?: () => Promise<string>
  }) {
    const setCookieHeader = (mock.headers ?? {})['set-cookie'] ?? ''
    const setCookieArray = [setCookieHeader]

    return {
      ...mock,
      headers: {
        ...mock.headers,
        raw: vi.fn().mockReturnValue({'set-cookie': setCookieArray}),
        get: vi.fn().mockImplementation((key) => mock.headers?.[key]),
      },
    } as any
  }

  describe('isStorefrontPasswordCorrect', () => {
    test('returns true when the password is correct', async () => {
      // Given
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 302,
          headers: {
            location: 'https://store.myshopify.com/',
          },
        }),
      )

      // When
      const result = await isStorefrontPasswordCorrect('correct-password-&', 'store.myshopify.com')

      // Then
      expect(result).toBe(true)
      expect(shopifyFetch).toBeCalledWith('https://store.myshopify.com/password', {
        body: 'form_type=storefront_password&utf8=%E2%9C%93&password=correct-password-%26',
        headers: {
          'cache-control': 'no-cache',
          'content-type': 'application/x-www-form-urlencoded',
        },
        method: 'POST',
        redirect: 'manual',
      })
    })

    test('returns true when the password is correct and the store redirects to a localized URL', async () => {
      // Given
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 302,
          headers: {
            location: 'https://store.myshopify.com/en',
          },
        }),
      )

      // When
      const result = await isStorefrontPasswordCorrect('correct-password', 'store.myshopify.com')

      // Then
      expect(result).toBe(true)
    })

    test('returns true when the password is correct and the store name is capitalized', async () => {
      // Given
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 302,
          headers: {
            location: 'https://store.myshopify.com',
          },
        }),
      )

      // When
      const result = await isStorefrontPasswordCorrect('correct-password-&', 'Store.myshopify.com')

      // Then
      expect(result).toBe(true)
      expect(shopifyFetch).toBeCalledWith('https://Store.myshopify.com/password', {
        body: 'form_type=storefront_password&utf8=%E2%9C%93&password=correct-password-%26',
        headers: {
          'cache-control': 'no-cache',
          'content-type': 'application/x-www-form-urlencoded',
        },
        method: 'POST',
        redirect: 'manual',
      })
    })

    test('passes crawler signature headers when checking the storefront password', async () => {
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 302,
          headers: {
            location: 'https://store.myshopify.com/',
          },
        }),
      )

      await isStorefrontPasswordCorrect('correct-password', 'store.myshopify.com', {
        Signature: 'signature-value',
        'Signature-Input': 'signature-input-value',
        'Signature-Agent': 'signature-agent-value',
      })

      expect(shopifyFetch).toBeCalledWith(
        'https://store.myshopify.com/password',
        expect.objectContaining({
          headers: expect.objectContaining({
            Signature: 'signature-value',
            'Signature-Input': 'signature-input-value',
            'Signature-Agent': 'signature-agent-value',
          }),
        }),
      )
    })

    test('returns false when the password is incorrect', async () => {
      // Given
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 401,
        }),
      )

      // When
      const result = await isStorefrontPasswordCorrect('wrong-password', 'store.myshopify.com')

      // Then
      expect(result).toBe(false)
    })

    test('returns false when the redirect location is incorrect', async () => {
      // Given
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 302,
          headers: {
            location: 'https://random-location.com/',
          },
        }),
      )

      // When
      const result = await isStorefrontPasswordCorrect('correct-password', 'store.myshopify.com')

      // Then
      expect(result).toBe(false)
    })

    test('returns false when the redirect location has a different origin', async () => {
      // Given
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 302,
          headers: {
            location: 'https://another-store.myshopify.com/',
          },
        }),
      )

      // When
      const result = await isStorefrontPasswordCorrect('correct-password', 'store.myshopify.com')

      // Then
      expect(result).toBe(false)
    })

    test('throws an error when the server responds with "Too Many Requests"', async () => {
      // Given
      vi.mocked(shopifyFetch).mockResolvedValueOnce(
        response({
          status: 429,
          headers: {
            'retry-after': '60',
          },
        }),
      )

      // When
      const result = isStorefrontPasswordCorrect('wrong-password', 'store.myshopify.com')

      // Then
      await expect(result).rejects.toThrow('Too many incorrect password attempts. Please try again after 60 seconds.')
    })
  })
})
