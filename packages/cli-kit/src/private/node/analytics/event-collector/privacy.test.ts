import {credentialPseudonymId, withUrlsRedacted} from './privacy.js'
import {nonRandomUserId} from './test-helpers.js'
import {describe, expect, test, vi} from 'vitest'

vi.mock('../../../../public/node/http.js')

describe('credentialPseudonymId', () => {
  test('keeps the UUID-shaped prefix of a token-derived user ID', () => {
    expect(credentialPseudonymId(nonRandomUserId)).toBe('11111111-2222-3333-4444-555555555555')
  })

  test('is undefined for a user ID without a UUID-shaped prefix', () => {
    expect(credentialPseudonymId('unknown')).toBeUndefined()
  })
})

describe('withUrlsRedacted', () => {
  test('cuts each URL in the text to its scheme, host and path', () => {
    expect(
      withUrlsRedacted(
        'POST https://user:sample-password@example.com:8080/notify failed, then http://example.org/a?b=c#part',
      ),
    ).toBe('POST https://example.com:8080/notify failed, then http://example.org/a')
  })

  test('keeps the path of a URL of another scheme and drops its credentials', () => {
    expect(
      withUrlsRedacted("open 'file:///Users/sample-user/theme/config.json' and ftp://user:pass@example.com/x"),
    ).toBe("open 'file:///Users/sample-user/theme/config.json' and ftp://example.com/x")
  })

  test('replaces a URL that does not parse', () => {
    expect(withUrlsRedacted('failed at https://user:sample-pa')).toBe('failed at <url>')
  })

  test('ends a URL without a query or a fragment at whitespace, so a quote in its password does not end it', () => {
    expect(
      withUrlsRedacted(
        `failed: https://sample-user:sample-pass'word@example.com/notify and "https://example.com/a" then`,
      ),
    ).toBe('failed: https://example.com/notify and "https://example.com/a" then')
  })

  test('runs a URL past whitespace in its user name or password', () => {
    expect(
      withUrlsRedacted(
        'Request cannot be constructed from a URL that includes credentials: https://sample-user:sample pass@example.com/notify?token=sample-token',
      ),
    ).toBe('Request cannot be constructed from a URL that includes credentials: https://example.com/notify')
    expect(withUrlsRedacted('https://sample-user:sample pass@example.com/notify failed')).toBe(
      'https://example.com/notify failed',
    )
    expect(withUrlsRedacted('https://sample user:sample-pass@example.com/notify failed')).toBe(
      'https://example.com/notify failed',
    )
  })

  test('ends a URL with whitespace in its path at that whitespace, because the redacted URL keeps its path', () => {
    expect(withUrlsRedacted('POST https://example.com/hooks/sample part failed')).toBe(
      'POST https://example.com/hooks/sample part failed',
    )
  })

  test('runs a URL with a query or a fragment to the end of the text, because both can hold whitespace', () => {
    expect(withUrlsRedacted('failed: https://example.com/a?token=sample token and more')).toBe(
      'failed: https://example.com/a',
    )
    expect(withUrlsRedacted('failed: https://example.com/a?q="x"&token=sample-token then')).toBe(
      'failed: https://example.com/a',
    )
    expect(withUrlsRedacted('failed: https://example.com/a#sample part, then https://example.org/b')).toBe(
      'failed: https://example.com/a',
    )
    expect(withUrlsRedacted('failed: https://example.com/a?token=sample\ntoken')).toBe('failed: https://example.com/a')
  })

  test('keeps the quotes, brackets and punctuation that close a URL in the text', () => {
    expect(withUrlsRedacted('"https://example.com/a" failed (see <https://example.org/b?c=d>).')).toBe(
      '"https://example.com/a" failed (see <https://example.org/b>).',
    )
  })

  test('replaces a URL at the end of a text that a length bound cut', () => {
    expect(withUrlsRedacted('https://example.com/a, then https://sample-user:1234', true)).toBe(
      'https://example.com/a, then <url>',
    )
    expect(withUrlsRedacted('failed: https://example.com/a?token=sample-token, then more', true)).toBe('failed: <url>')
  })

  test('leaves text without a URL unchanged', () => {
    const text = "ENOENT: no such file or directory, open 'C:\\Users\\Other Person\\theme'"
    expect(withUrlsRedacted(text)).toBe(text)
  })
})
