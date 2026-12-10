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

// The schema classifies the error message, so the event carries the message as the command reported it, cut to 4,096.
export function truncatedErrorMessage(errorMessage: string | null | undefined): string | undefined {
  return typeof errorMessage === 'string' ? truncate(errorMessage, 4096) : undefined
}

// Some commands withhold their error messages, because those messages can quote user data. A failure of such a command
// sends an empty string. The empty string keeps the field set on every failure, and an unset field means success.
export function withheldErrorMessage(errorMessage: string | null | undefined): string | undefined {
  return typeof errorMessage === 'string' ? '' : undefined
}
