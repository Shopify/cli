// Query-string parameter names that may carry sensitive credentials and must
// not be written to logs, verbose debug output, or any other user-visible
// destination. Covers OAuth 2.0 / device-authorization / token-exchange
// parameters, and the signature of a Google Cloud Storage signed URL, such as
// the upload URL of an app bundle, which lets anyone who has it write the file.
const SENSITIVE_QUERY_PARAMS = [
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
]

function hasSensitiveQueryParams(parsedUrl: URL): boolean {
  return SENSITIVE_QUERY_PARAMS.some((param) => parsedUrl.searchParams.has(param))
}

/**
 * Removes the sensitive data from the url and outputs them as a string.
 * @param url - HTTP headers.
 * @returns A sanitized version of the url as a string.
 */
export function sanitizeURL(url: string): string {
  const parsedUrl = new URL(url)
  for (const param of SENSITIVE_QUERY_PARAMS) {
    if (parsedUrl.searchParams.has(param)) {
      parsedUrl.searchParams.set(param, '****')
    }
  }
  return parsedUrl.toString()
}

/**
 * Masks sensitive query parameters in http(s) URLs embedded in free text, such
 * as a FetchError message or stack trace, leaving other URLs and text intact.
 * @param text - Text that may contain URLs with sensitive query parameters.
 * @returns The text with sensitive query parameters in embedded URLs masked.
 */
export function sanitizeURLsInText(text: string): string {
  return text.replace(/https?:\/\/[^\s"'<>`]+/gi, (match) => {
    const trimmed = match.replace(/[.,;:!?)\]]+$/, '')
    const suffix = match.slice(trimmed.length)
    if (!URL.canParse(trimmed)) return match
    const parsedUrl = new URL(trimmed)
    if (!hasSensitiveQueryParams(parsedUrl)) return match
    return `${sanitizeURL(trimmed)}${suffix}`
  })
}
