import {nonEmptyString, truncate} from './proto-json.js'

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Returns a pseudonym for the token used to authenticate the command.
 * The user ID derived from the token has extra characters after a UUID-shaped prefix. The pseudonym is the prefix only.
 *
 * @param userId - The user ID of the command analytics payload.
 * @returns The pseudonym, or `undefined` when the user ID has no UUID-shaped prefix.
 */
export function credentialPseudonymId(userId: string): string | undefined {
  const prefix = userId.slice(0, 36)
  return uuidPattern.test(prefix) ? prefix : undefined
}

export function urlOriginAndPath(value: unknown): string | undefined {
  if (!nonEmptyString(value) || !URL.canParse(value)) return undefined
  const url = new URL(value)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
  return truncate(`${url.origin}${url.pathname}`, 2048)
}

// The start of a URL in free text: a scheme, then `://`.
const urlStart = /[a-z][a-z\d+.-]*:\/\//gi
// Quotes, closing brackets and punctuation at the end of a URL in free text usually belong to the text around the URL.
const closingPunctuation = /[)\]}>"'`.,;:!?]*$/

/**
 * Cuts each URL in free text to its scheme, host and path. The user name, password, query string and fragment of a
 * URL can hold credentials or tokens.
 *
 * - A URL that does not parse becomes `<url>`.
 * - Quotes, closing brackets and punctuation at the end of a URL stay in the text, so a quoted URL stays quoted.
 * - The end of each URL is found as `urlEnd` describes. A URL with a query string or a fragment runs to the end of the
 *   text, so the text after it is dropped.
 *
 * @param text - Free text, such as an error message.
 * @param textWasCut - Whether a length limit cut the end of the text. A URL at the end of a cut text becomes `<url>`.
 *   A cut inside the credentials can leave a URL that still parses, with part of the user name as its host or part of
 *   a numeric password as its port.
 * @returns The text with every URL cut to its scheme, host and path.
 */
export function withUrlsRedacted(text: string, textWasCut = false): string {
  let redacted = ''
  let copiedUpTo = 0
  for (const start of text.matchAll(urlStart)) {
    if (start.index < copiedUpTo) continue
    const end = urlEnd(text, start.index + start[0].length)
    const url = text.slice(start.index, end)
    redacted += text.slice(copiedUpTo, start.index) + (textWasCut && end === text.length ? '<url>' : redactedUrl(url))
    copiedUpTo = end
  }
  return redacted + text.slice(copiedUpTo)
}

/**
 * Finds the end of a URL in free text. The user name, the password, the query string and the fragment of a URL can
 * hold whitespace, quotes and brackets, so none of these characters always ends a URL.
 *
 * - The user name and the password end at the last `@` before the first `/`, `?` or `#` after `://`. When that `@`
 *   exists, the URL runs past any whitespace before it, to the end of the word that holds the `@`.
 * - Nothing marks the end of a query string or a fragment, so a URL with either one runs to the end of the text.
 * - Any other URL ends at the next whitespace. A path can also hold whitespace, but the redacted URL keeps its path, so
 *   the text after whitespace in a path is no more private than the path itself.
 *
 * @param text - Free text.
 * @param afterScheme - The index in the text just after the `://` of the URL.
 * @returns The index in the text where the URL ends.
 */
function urlEnd(text: string, afterScheme: number): number {
  const rest = text.slice(afterScheme)
  const authorityLength = rest.search(/[/?#]/)
  const authority = authorityLength === -1 ? rest : rest.slice(0, authorityLength)
  const lastWordStart = authority.lastIndexOf('@') + 1
  const lastWordLength = rest.slice(lastWordStart).search(/\s/)
  const end = lastWordLength === -1 ? text.length : afterScheme + lastWordStart + lastWordLength
  return /[?#]/.test(text.slice(afterScheme, end)) ? text.length : end
}

function redactedUrl(url: string): string {
  const closing = closingPunctuation.exec(url)?.[0] ?? ''
  const candidate = url.slice(0, url.length - closing.length)
  if (!URL.canParse(candidate)) return `<url>${closing}`
  const parsed = new URL(candidate)
  return `${parsed.protocol}//${parsed.host}${parsed.pathname}${closing}`
}

// The schema classifies the error message, so the event carries the message as the command reported it, cut to 4,096.
export function truncatedErrorMessage(errorMessage: string | null | undefined): string | undefined {
  return typeof errorMessage === 'string' ? truncate(errorMessage, 4096) : undefined
}

// Some commands withhold their error messages, because those messages can quote user data. A failure of such a command
// sends an empty string. The empty string keeps the field set on every failure, and an unset field means success.
export function withheldErrorMessage(errorMessage: string | null | undefined): string | undefined {
  return typeof errorMessage === 'string' ? '' : undefined
}
