import {
  CREDENTIAL_FLAGS,
  redactCredentialFlagArgumentValuesInText,
  redactCredentialFlagArguments,
  redactCredentialFlagValues,
  redactCredentialFlagsInSerializedJson,
  redactShopifyTokens,
  redactShopifyTokensInValue,
} from './redact.js'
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

describe('redactCredentialFlagArguments', () => {
  test('masks whole values that hold spaces, quotes and backslashes in both flag forms', () => {
    const args = [
      '--client-secret',
      'synthetic secret with spaces',
      '--client-secret=synthetic secret with spaces',
      '--password',
      'synthetic"quoted"\\value',
      '--password=synthetic"quoted"\\value',
      '--store-password',
      "synthetic 'single' quotes",
      '--graphiql-key=synthetic key',
      '--signup',
      'synthetic signup token',
    ]

    expect(redactCredentialFlagArguments(args)).toEqual([
      '--client-secret',
      '*****',
      '--client-secret=*****',
      '--password',
      '*****',
      '--password=*****',
      '--store-password',
      '*****',
      '--graphiql-key=*****',
      '--signup',
      '*****',
    ])
  })

  test('keeps the other arguments, empty values and a credential flag that follows a flag with no value', () => {
    const args = ['--path', 'my theme', '--password', '', '--client-secret', '--client-secret', 'synthetic', '--json']

    expect(redactCredentialFlagArguments(args)).toEqual([
      '--path',
      'my theme',
      '--password',
      '',
      '--client-secret',
      '--client-secret',
      '*****',
      '--json',
    ])
  })

  test('masks a value that starts with two dashes and keeps a flag whose name only starts with a credential flag', () => {
    const args = ['--password', '--synthetic-value', '--password-file', 'theme.txt', '--passwords=list']

    expect(redactCredentialFlagArguments(args)).toEqual([
      '--password',
      '*****',
      '--password-file',
      'theme.txt',
      '--passwords=list',
    ])
  })

  test('leaves the original arguments unchanged', () => {
    const args = ['--client-secret', 'synthetic secret']

    redactCredentialFlagArguments(args)

    expect(args).toEqual(['--client-secret', 'synthetic secret'])
  })
})

describe('redactCredentialFlagArgumentValuesInText', () => {
  test('replaces each credential value of the arguments wherever it occurs in the text', () => {
    const args = ['--client-secret', 'synthetic secret', '--password=synthetic (password)', '--path', 'theme']

    const redacted = redactCredentialFlagArgumentValuesInText(
      'Nonexistent flags: --client-secret synthetic secret, --password=synthetic (password)\nsynthetic secret again',
      args,
    )

    expect(redacted).toBe('Nonexistent flags: --client-secret *****, --password=*****\n***** again')
  })

  test('replaces a value that holds another value whole', () => {
    const args = ['--password', 'synthetic', '--client-secret', 'synthetic secret']

    expect(redactCredentialFlagArgumentValuesInText('Invalid secret: synthetic secret', args)).toBe(
      'Invalid secret: *****',
    )
  })

  test('keeps a text with no credential values unchanged', () => {
    const args = ['--path', 'theme', '--password', '']

    expect(redactCredentialFlagArgumentValuesInText('Could not find the theme', args)).toBe('Could not find the theme')
  })
})

describe('redactCredentialFlagValues', () => {
  test('masks the whole value of each credential key and keeps the other keys', () => {
    const flags = {
      store: 'example.myshopify.com',
      password: 'synthetic"quoted"password',
      'client-secret': 'synthetic\\backslash',
      'store-password': 'synthetic\\"mixed',
      'graphiql-key': 12345,
      signup: ['synthetic', 'token'],
      SHOPIFY_FLAG_CLIENT_SECRET: 'synthetic',
      theme: ['live', 'development'],
      'allow-live': true,
    }

    expect(redactCredentialFlagValues(flags)).toEqual({
      store: 'example.myshopify.com',
      password: '*****',
      'client-secret': '*****',
      'store-password': '*****',
      'graphiql-key': '*****',
      signup: '*****',
      SHOPIFY_FLAG_CLIENT_SECRET: '*****',
      theme: ['live', 'development'],
      'allow-live': true,
    })
  })

  test('leaves the original value unchanged', () => {
    const flags = {password: 'synthetic password'}

    redactCredentialFlagValues(flags)

    expect(flags).toEqual({password: 'synthetic password'})
  })
})

describe('redactCredentialFlagsInSerializedJson', () => {
  test.each(CREDENTIAL_FLAGS)(
    'masks the flag $name and its environment variables and keeps the text valid JSON',
    ({name, environmentVariables}) => {
      const keys = [name, ...environmentVariables]
      const json = JSON.stringify({
        message: `--${name} "synthetic quoted" --${name}='synthetic single' --${name}=synthetic\\bare --${name}-file a.txt`,
        flags: JSON.stringify(Object.fromEntries(keys.map((key) => [key, 'synthetic']))),
        ...Object.fromEntries(keys.map((key) => [key, 'synthetic'])),
      })

      const redacted = JSON.parse(redactCredentialFlagsInSerializedJson(json))

      expect(redacted).toEqual({
        message: `--${name} ***** --${name}=***** --${name}=***** --${name}-file a.txt`,
        flags: JSON.stringify(Object.fromEntries(keys.map((key) => [key, '*****']))),
        ...Object.fromEntries(keys.map((key) => [key, '*****'])),
      })
    },
  )
})
