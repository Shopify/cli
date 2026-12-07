import {redactShopifyTokens, redactShopifyTokensInValue} from './redact.js'
import {describe, expect, test} from 'vitest'

describe('redactShopifyTokens', () => {
  test.each(['shpat_', 'shpca_', 'shppa_', 'shpss_', 'shprt_', 'shpsb_', 'shptka_', 'shpua_', 'atkn_'])(
    'redacts a %s credential',
    (prefix) => {
      const credential = `${prefix}fake_value`

      const redacted = redactShopifyTokens(`Invalid value "${credential}" for header "X-Shopify-Access-Token"`)

      expect(redacted).toBe('Invalid value "*****" for header "X-Shopify-Access-Token"')
    },
  )

  test('redacts the whole of an Identity token that has parts', () => {
    const text = 'Authorization: Bearer atkn_2.CiQfake-part_one.second~part+/3==. Try again.'

    expect(redactShopifyTokens(text)).toBe('Authorization: Bearer *****. Try again.')
  })

  test('redacts every credential in a multiline text', () => {
    const text = [
      'Error: request failed with shpat_fake_token',
      '    at fetch (headers: {"X-Shopify-Access-Token":"shptka_fake_password"})',
    ].join('\n')

    expect(redactShopifyTokens(text)).toBe(
      ['Error: request failed with *****', '    at fetch (headers: {"X-Shopify-Access-Token":"*****"})'].join('\n'),
    )
  })

  test('keeps a serialized JSON payload valid', () => {
    const payload = JSON.stringify({
      error_message: 'Invalid password "shpat_abc123"\nTry again',
      args: '--password shptka_x',
    })

    expect(JSON.parse(redactShopifyTokens(payload))).toEqual({
      error_message: 'Invalid password "*****"\nTry again',
      args: '--password *****',
    })
  })

  test('keeps a bare prefix and text without credentials', () => {
    const text = 'Use a token that starts with shpat_, shptka_ or atkn_, not ghp_abc or shopify_app'

    expect(redactShopifyTokens(text)).toBe(text)
  })
})

describe('redactShopifyTokensInValue', () => {
  test('redacts the credentials in every nested string', () => {
    const value = {
      config: {
        overriddenEnvironmentVariables: [
          {isSecret: true, key: 'PRIVATE_API_TOKEN', value: 'shpat_fake_token'},
          {isSecret: true, key: 'SESSION', value: 'Bearer atkn_fake_token'},
        ],
        workerOnly: false,
        verificationMaxDuration: 180,
      },
    }

    expect(redactShopifyTokensInValue(value)).toEqual({
      config: {
        overriddenEnvironmentVariables: [
          {isSecret: true, key: 'PRIVATE_API_TOKEN', value: '*****'},
          {isSecret: true, key: 'SESSION', value: 'Bearer *****'},
        ],
        workerOnly: false,
        verificationMaxDuration: 180,
      },
    })
  })

  test('leaves the original value unchanged', () => {
    const value = {headers: ['X-Shopify-Access-Token: shpat_fake_token']}

    redactShopifyTokensInValue(value)

    expect(value).toEqual({headers: ['X-Shopify-Access-Token: shpat_fake_token']})
  })

  test('copies a value that refers to itself', () => {
    const value: {token: string; self?: unknown} = {token: 'shpat_fake_token'}
    value.self = value

    const redacted = redactShopifyTokensInValue(value)

    expect(redacted.token).toBe('*****')
    expect(redacted.self).toBe(redacted)
  })
})
