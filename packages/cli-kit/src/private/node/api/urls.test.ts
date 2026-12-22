import {sanitizeURL, sanitizeURLsInText} from './urls.js'
import {test, expect, describe} from 'vitest'

describe('sanitizeURL', () => {
  test('sanitizes subject_token query parameter', () => {
    // Given
    const url = 'https://example.com?subject_token=abc123'

    // When
    const sanitizedUrl = sanitizeURL(url)

    // Then
    expect(sanitizedUrl).toBe('https://example.com/?subject_token=****')
  })

  test('sanitizes token query parameter', () => {
    // Given
    const url = 'https://example.com?token=abc123'

    // When
    const sanitizedUrl = sanitizeURL(url)

    // Then
    expect(sanitizedUrl).toBe('https://example.com/?token=****')
  })

  test('sanitizes multiple query parameters', () => {
    // Given
    const url = 'https://example.com?subject_token=abc123&token=def456'

    // When
    const sanitizedUrl = sanitizeURL(url)

    // Then
    expect(sanitizedUrl).toBe('https://example.com/?subject_token=****&token=****')
  })

  test('leaves other query parameters unchanged', () => {
    // Given
    const url = 'https://example.com?subject_token=abc123&other_param=def456'

    // When
    const sanitizedUrl = sanitizeURL(url)

    // Then
    expect(sanitizedUrl).toBe('https://example.com/?subject_token=****&other_param=def456')
  })

  test.each([
    'access_token',
    'refresh_token',
    'id_token',
    'subject_token',
    'actor_token',
    'device_code',
    'client_secret',
    'code',
    'token',
    'X-Goog-Signature',
  ])('sanitizes %s query parameter', (param) => {
    // Given
    const url = `https://example.com?${param}=secret-value`

    // When
    const sanitizedUrl = sanitizeURL(url)

    // Then
    expect(sanitizedUrl).toBe(`https://example.com/?${param}=****`)
  })

  test('sanitizes the signature of a signed upload URL and keeps its other parameters', () => {
    // Given
    const url =
      'https://storage.example/app-bundle.br?X-Goog-Algorithm=GOOG4-RSA-SHA256&X-Goog-Credential=uploader%40example.iam.gserviceaccount.com%2F20240101%2Fauto%2Fstorage%2Fgoog4_request&X-Goog-Date=20240101T000000Z&X-Goog-Expires=3600&X-Goog-SignedHeaders=host&X-Goog-Signature=0123456789abcdef'

    // When
    const sanitizedUrl = sanitizeURL(url)

    // Then
    expect(sanitizedUrl).toBe(url.replace('X-Goog-Signature=0123456789abcdef', 'X-Goog-Signature=****'))
  })

  test('sanitizes all sensitive query parameters together', () => {
    // Given
    const url = 'https://example.com?access_token=a&refresh_token=b&device_code=c&subject_token=d&other=keep'

    // When
    const sanitizedUrl = sanitizeURL(url)

    // Then
    expect(sanitizedUrl).toBe(
      'https://example.com/?access_token=****&refresh_token=****&device_code=****&subject_token=****&other=keep',
    )
  })
})

describe('sanitizeURLsInText', () => {
  test('masks sensitive query parameters in URLs embedded in error messages', () => {
    // Given
    const message =
      'request to https://storage.example/app-bundle.br?X-Goog-Expires=3600&X-Goog-Signature=0123456789abcdef failed, reason: socket hang up'

    // When
    const sanitized = sanitizeURLsInText(message)

    // Then
    expect(sanitized).toBe(
      'request to https://storage.example/app-bundle.br?X-Goog-Expires=3600&X-Goog-Signature=**** failed, reason: socket hang up',
    )
  })

  test('leaves URLs without sensitive query parameters unchanged', () => {
    // Given
    const message = 'request to https://example.com failed, reason: socket hang up'

    // When
    const sanitized = sanitizeURLsInText(message)

    // Then
    expect(sanitized).toBe(message)
  })

  test('preserves trailing punctuation outside a sensitive URL', () => {
    // Given
    const message = 'Failed to fetch https://storage.example/app-bundle.br?X-Goog-Signature=0123456789abcdef.'

    // When
    const sanitized = sanitizeURLsInText(message)

    // Then
    expect(sanitized).toBe('Failed to fetch https://storage.example/app-bundle.br?X-Goog-Signature=****.')
  })
})
