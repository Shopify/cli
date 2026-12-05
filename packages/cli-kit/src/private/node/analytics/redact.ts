import cloneDeepWith from 'lodash/cloneDeepWith.js'

// The public prefixes of Shopify access tokens, API secrets, Theme Access passwords and Identity
// access tokens. An Identity token can hold dots between its parts (`atkn_2.…`). A bare prefix with
// nothing after it holds no secret, so it stays. The value never takes a backslash or a quote, so
// redacting a serialized JSON string leaves it valid JSON.
const SHOPIFY_TOKEN_PATTERN = /shp(?:at|ca|pa|ss|rt|sb|tka|ua)_\w+|atkn_[\w~+/-]+(?:\.[\w~+/-]+)*=*/g

/**
 * Replaces every Shopify access token, API secret, Theme Access password and Identity access token
 * in a text with `*****`.
 *
 * Use it on any text that leaves the user's machine and can repeat a credential, such as an error
 * message, a stack trace or a serialized analytics payload.
 *
 * @param text - The text to redact.
 * @returns The text with each Shopify credential replaced.
 */
export function redactShopifyTokens(text: string): string {
  return text.replace(SHOPIFY_TOKEN_PATTERN, '*****')
}

/**
 * Returns a deep copy of a value in which every string has its Shopify credentials replaced with
 * `*****`, as {@link redactShopifyTokens} does.
 *
 * Use it on structured data that leaves the user's machine, such as the metadata of an error report.
 * The original value stays as it is, because other code can still read it.
 *
 * @param value - The value to redact.
 * @returns The redacted copy.
 */
export function redactShopifyTokensInValue<T>(value: T): T {
  return cloneDeepWith(value, (item: unknown) =>
    typeof item === 'string' ? redactShopifyTokens(item) : undefined,
  ) as T
}
