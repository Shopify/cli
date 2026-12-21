import {
  cleanHeader,
  hasReservedMultipartParam,
  storefrontReplaceTemplatesParams,
  stripReservedFormBody,
  stripReservedQueryParams,
  stripReservedSearchParams,
} from './storefront-utils.js'
import {DevServerRenderContext} from './types.js'
import {describe, test, expect} from 'vitest'

const context: DevServerRenderContext = {
  method: 'GET',
  path: '/products/1',
  themeId: '123',
  query: [],
  headers: {
    'Content-Length': '100',
    'X-Special-Header': '200',
    cookie: 'theme_cookie=abc;',
    Cookie: 'theme_cookie=def;',
  },
  replaceTemplates: {},
  sectionId: '',
}

describe('storefrontFormData', () => {
  test("returns the params string with correct mappings for section's content", () => {
    // Given
    const ctx = {
      ...context,
      replaceTemplates: {
        'sections/announcement-bar.liquid': '<h1>Content</h1>',
      },
    }

    // When
    const formData = storefrontReplaceTemplatesParams(ctx)

    // Then
    const formDataContent = formData.toString()
    expect(formDataContent).toEqual(
      'replace_templates%5Bsections%2Fannouncement-bar.liquid%5D=%3Ch1%3EContent%3C%2Fh1%3E&_method=GET',
    )
  })

  test("returns the params string with correct mappings for apps's content", () => {
    // Given
    const ctx = {
      ...context,
      replaceExtensionTemplates: {
        'blocks/hello.liquid': 'Hello',
        'snippets/world.liquid': 'World',
      },
    }

    // When
    const formData = storefrontReplaceTemplatesParams(ctx)

    // Then
    const formDataContent = formData.toString()
    expect(formDataContent).toEqual(
      'replace_extension_templates%5Bblocks%5D%5Bblocks%2Fhello.liquid%5D=Hello&replace_extension_templates%5Bsnippets%5D%5Bsnippets%2Fworld.liquid%5D=World&_method=GET',
    )
  })

  test('handles empty sections record as expected', () => {
    // Given
    const ctx = {
      ...context,
      replaceTemplates: {},
    }

    // When
    const formData = storefrontReplaceTemplatesParams(ctx)

    // Then
    const formDataContent = formData.toString()
    expect(formDataContent).toEqual('_method=GET')
  })

  test('handles different HTTP method as expected', () => {
    // Given
    const ctx: DevServerRenderContext = {
      ...context,
      method: 'POST',
    }

    // When
    const formData = storefrontReplaceTemplatesParams(ctx)

    // Then
    const formDataContent = formData.toString()
    expect(formDataContent).toEqual('_method=POST')
  })
})

describe('cleanHeader', () => {
  test('removes lowercase cookie, authorization, and any case-variant of x-http-method-override', () => {
    const headers: Record<string, string> = {
      cookie: 'a=1',
      Cookie: 'b=2',
      authorization: 'Bearer old',
      Authorization: 'Bearer current',
      'x-http-method-override': 'GET',
      'X-HTTP-Method-Override': 'DELETE',
      'X-Http-Method-Override': 'PUT',
      Accept: 'application/json',
    }

    const cleaned = cleanHeader(headers)

    expect(cleaned).toEqual({
      Cookie: 'b=2',
      Authorization: 'Bearer current',
      Accept: 'application/json',
    })
  })
})

describe('stripReservedQueryParams', () => {
  test('removes reserved template rendering and _method params while keeping normal params', () => {
    const input: [string, string][] = [
      ['q', 'shirt'],
      ['replace_templates[sections/header.liquid]', 'a'],
      ['REPLACE_TEMPLATES[sections/footer.liquid]', 'b'],
      ['replace_extension_templates[blocks][blocks/hello.liquid]', 'c'],
      ['_method', 'POST'],
      ['_METHOD', 'PUT'],
      ['sort_by', 'price'],
    ]

    expect(stripReservedQueryParams(input)).toEqual([
      ['q', 'shirt'],
      ['sort_by', 'price'],
    ])
  })
})

describe('stripReservedSearchParams', () => {
  test('deletes reserved keys in-place from URLSearchParams', () => {
    const params = new URLSearchParams([
      ['q', 'hat'],
      ['replace_templates[sections/header.liquid]', 'content'],
      ['replace_extension_templates[blocks][blocks/hello.liquid]', 'content'],
      ['_method', 'GET'],
      ['page', '2'],
    ])

    stripReservedSearchParams(params)

    expect([...params.entries()]).toEqual([
      ['q', 'hat'],
      ['page', '2'],
    ])
  })
})

describe('stripReservedFormBody', () => {
  test('handles empty string without marking stripped', () => {
    expect(stripReservedFormBody('')).toEqual({body: '', stripped: false})
  })

  test('preserves normal urlencoded bodies with stripped=false', () => {
    const result = stripReservedFormBody('id=123&quantity=2')
    expect(result).toEqual({body: 'id=123&quantity=2', stripped: false})
  })

  test('removes reserved parameters from urlencoded bodies', () => {
    const raw =
      'id=123&replace_templates%5Bsections%2Fheader.liquid%5D=val&replace_extension_templates%5Bblocks%5D%5Bblocks%2Fhello.liquid%5D=val&_method=GET&quantity=1'

    const result = stripReservedFormBody(raw)

    expect(result.stripped).toBe(true)
    const parsed = new URLSearchParams(result.body)
    expect([...parsed.entries()]).toEqual([
      ['id', '123'],
      ['quantity', '1'],
    ])
  })

  test('handles invalid percent sequences safely without throwing', () => {
    const result = stripReservedFormBody('note=100%ZZ&replace_templates[sections/header.liquid]=bad%2')
    expect(result.stripped).toBe(true)
    const parsed = new URLSearchParams(result.body)
    expect(parsed.get('note')).toBe('100%ZZ')
    expect(parsed.has('replace_templates[sections/header.liquid]')).toBe(false)
  })

  test('respects allowedMethods for _method while still stripping disallowed methods and template parameters', () => {
    const allowedMethods = new Set(['put', 'patch'])

    const allowedResult = stripReservedFormBody('_method=+PUT+&country_code=CA', {allowedMethods})
    expect(allowedResult.stripped).toBe(false)
    expect(new URLSearchParams(allowedResult.body).get('_method')).toBe(' PUT ')

    const disallowedResult = stripReservedFormBody(
      '_method=GET&replace_templates[sections/header.liquid]=x&country_code=CA',
      {allowedMethods},
    )
    expect(disallowedResult.stripped).toBe(true)
    const parsed = new URLSearchParams(disallowedResult.body)
    expect(parsed.has('_method')).toBe(false)
    expect(parsed.has('replace_templates[sections/header.liquid]')).toBe(false)
    expect(parsed.get('country_code')).toBe('CA')
  })

  test('preserves semicolons and non-UTF-8 percent sequences when nothing is stripped', () => {
    expect(stripReservedFormBody('note=Leave at door;ring bell')).toEqual({
      body: 'note=Leave at door;ring bell',
      stripped: false,
    })
    expect(stripReservedFormBody('name=caf%E9')).toEqual({
      body: 'name=caf%E9',
      stripped: false,
    })
  })

  test('preserves unmodified segments when stripping a reserved parameter', () => {
    const result = stripReservedFormBody(
      'note=Leave at door;ring bell&name=caf%E9&replace_templates[sections/header.liquid]=val',
    )
    expect(result).toEqual({
      body: 'note=Leave at door;ring bell&name=caf%E9',
      stripped: true,
    })
  })

  test('strips semicolon-delimited reserved parameters', () => {
    const result = stripReservedFormBody('note=hello;replace_templates[sections/header.liquid]=val')
    expect(result).toEqual({
      body: 'note=hello',
      stripped: true,
    })
  })
})

describe('hasReservedMultipartParam', () => {
  const boundary = '----TestBoundary5678'
  const contentType = `multipart/form-data; boundary=${boundary}`

  function buildMultipart(parts: string[]): Buffer {
    return Buffer.from([...parts.map((part) => `--${boundary}\r\n${part}`), `--${boundary}--\r\n`].join('\r\n'))
  }

  test('returns false for valid multipart without reserved params', () => {
    const body = buildMultipart([
      'Content-Disposition: form-data; name="id"\r\n\r\n12345',
      'Content-Disposition: form-data; name="quantity"\r\n\r\n1',
    ])

    expect(hasReservedMultipartParam(body, contentType)).toBe(false)
  })

  test('returns false for empty body when boundary is present', () => {
    expect(hasReservedMultipartParam(Buffer.alloc(0), contentType)).toBe(false)
  })

  test.each([
    ['replace_templates', 'Content-Disposition: form-data; name="replace_templates[sections/header.liquid]"'],
    ['uppercase REPLACE_TEMPLATES', 'Content-Disposition: form-data; name="REPLACE_TEMPLATES[sections/header.liquid]"'],
    [
      'replace_extension_templates',
      'Content-Disposition: form-data; name="replace_extension_templates[blocks][blocks/hello.liquid]"',
    ],
  ])('returns true for %s', (_label, dispositionHeader) => {
    const body = buildMultipart([`${dispositionHeader}\r\n\r\ncontent`])

    expect(hasReservedMultipartParam(body, contentType)).toBe(true)
  })

  test('handles _method according to allowedMethods', () => {
    const putBody = buildMultipart(['Content-Disposition: form-data; name="_method"\r\n\r\nput'])
    const getBody = buildMultipart(['Content-Disposition: form-data; name="_method"\r\n\r\nGET'])

    expect(hasReservedMultipartParam(putBody, contentType)).toBe(true)
    expect(hasReservedMultipartParam(putBody, contentType, {allowedMethods: new Set(['put', 'patch'])})).toBe(false)
    expect(hasReservedMultipartParam(getBody, contentType, {allowedMethods: new Set(['put', 'patch'])})).toBe(true)
  })

  test('fails closed when boundary is missing in content-type', () => {
    const body = buildMultipart(['Content-Disposition: form-data; name="id"\r\n\r\n1'])
    expect(hasReservedMultipartParam(body, 'multipart/form-data')).toBe(true)
  })

  test('fails closed when boundary is not found in body', () => {
    expect(hasReservedMultipartParam(Buffer.from('not a multipart payload'), contentType)).toBe(true)
  })

  test('scans parts after a mid-line close-delimiter sequence inside a part body', () => {
    const reservedAfterMidLineClose = Buffer.from(
      [
        `--${boundary}`,
        'Content-Disposition: form-data; name="x"',
        '',
        `x--${boundary}--junk`,
        `--${boundary}`,
        'Content-Disposition: form-data; name="replace_templates[sections/header.liquid]"',
        '',
        'content',
        `--${boundary}--`,
        '',
      ].join('\r\n'),
    )
    const normalAfterMidLineClose = Buffer.from(
      [
        `--${boundary}`,
        'Content-Disposition: form-data; name="x"',
        '',
        `x--${boundary}--junk`,
        `--${boundary}`,
        'Content-Disposition: form-data; name="y"',
        '',
        'content',
        `--${boundary}--`,
        '',
      ].join('\r\n'),
    )

    expect(hasReservedMultipartParam(reservedAfterMidLineClose, contentType)).toBe(true)
    expect(hasReservedMultipartParam(normalAfterMidLineClose, contentType)).toBe(false)
  })

  test('fails closed when content or additional parts follow a close delimiter', () => {
    const trailingContent = Buffer.from(
      [
        `--${boundary}--`,
        'Content-Disposition: form-data; name="replace_templates[sections/header.liquid]"',
        '',
        'content',
        `--${boundary}--`,
        '',
      ].join('\r\n'),
    )

    expect(hasReservedMultipartParam(trailingContent, contentType)).toBe(true)
  })
})
