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

interface CredentialFlag {
  /** The name of the flag, without its leading dashes. */
  name: string
  /** The environment variables that set the flag. */
  environmentVariables: string[]
}

/**
 * The flags whose values are credentials or one-time tokens, and the environment variables that set them.
 *
 * Every mask of a credential flag in this file comes from this table, so a flag that is added here is masked on each
 * path. Each name must hold only letters, digits, dashes and underscores: the patterns below use the names as they are.
 */
export const CREDENTIAL_FLAGS: ReadonlyArray<CredentialFlag> = [
  {name: 'password', environmentVariables: ['SHOPIFY_CLI_THEME_TOKEN', 'SHOPIFY_FLAG_PASSWORD']},
  {name: 'store-password', environmentVariables: ['SHOPIFY_FLAG_STORE_PASSWORD']},
  {name: 'client-secret', environmentVariables: ['SHOPIFY_FLAG_CLIENT_SECRET']},
  {name: 'graphiql-key', environmentVariables: ['SHOPIFY_FLAG_GRAPHIQL_KEY']},
  {name: 'signup', environmentVariables: ['SHOPIFY_FLAG_SIGNUP']},
]

const CREDENTIAL_FLAG_NAMES = CREDENTIAL_FLAGS.map(({name}) => name)
const CREDENTIAL_FLAG_ARGUMENTS = new Set(CREDENTIAL_FLAG_NAMES.map((name) => `--${name}`))
const CREDENTIAL_FLAG_KEYS = new Set(
  CREDENTIAL_FLAGS.flatMap(({name, environmentVariables}) => [name, ...environmentVariables]),
)
const REDACTED_VALUE = '*****'

// `--flag value` or `--flag=value` in a serialized JSON text. A value can be a quoted text with its quotes escaped, a
// text in single quotes, or a bare value in which a JSON escape is part of the value. A value after whitespace is
// never a credential flag.
const CREDENTIAL_FLAG_NAME_ALTERNATIVES = CREDENTIAL_FLAG_NAMES.join('|')
const SERIALIZED_CREDENTIAL_FLAG_ARGUMENT_PATTERN = new RegExp(
  String.raw`(--(?:${CREDENTIAL_FLAG_NAME_ALTERNATIVES})(?:=|\s+(?!--(?:${CREDENTIAL_FLAG_NAME_ALTERNATIVES})(?![\w-]))))(?:\\"[^"\\]*\\"|'[^']*'|(?:\\.|[^\s"\\])+)`,
  'g',
)
// A JSON property named after a credential flag or after an environment variable that sets one, in a serialized JSON
// text or in a JSON text that is serialized again.
const SERIALIZED_CREDENTIAL_FLAG_KEY_PATTERN = new RegExp(
  String.raw`((?:${[...CREDENTIAL_FLAG_KEYS].join('|')})\\?":\\?")[^"\\]*`,
  'g',
)

function isCredentialFlagArgument(arg: string | undefined): boolean {
  return arg !== undefined && CREDENTIAL_FLAG_ARGUMENTS.has(arg)
}

// The value that a command-line argument gives to a credential flag, in the `--flag=value` form or as the argument
// after `--flag`. A value is never one of the credential flags, so a flag with no value cannot hide the value of the
// next one.
function credentialFlagValue(arg: string, previousArg: string | undefined): string | undefined {
  const separatorIndex = arg.indexOf('=')
  if (separatorIndex !== -1 && isCredentialFlagArgument(arg.slice(0, separatorIndex))) {
    return arg.slice(separatorIndex + 1)
  }
  if (isCredentialFlagArgument(previousArg) && !isCredentialFlagArgument(arg)) return arg
  return undefined
}

/**
 * Returns a copy of command-line arguments in which the value of each credential flag, such as `--password` or
 * `--client-secret`, is `*****`, in the `--flag value` and the `--flag=value` forms.
 *
 * The shell removes the quotes around a value before the CLI receives it, so a value can hold spaces. Use it before
 * the arguments are joined into one text, so that the whole value is masked. An empty value holds no credential and
 * stays empty.
 *
 * @param args - The command-line arguments.
 * @returns The arguments with each credential value replaced.
 */
export function redactCredentialFlagArguments(args: string[]): string[] {
  return args.map((arg, index) => {
    const value = credentialFlagValue(arg, args[index - 1])
    return value ? `${arg.slice(0, arg.length - value.length)}${REDACTED_VALUE}` : arg
  })
}

/**
 * Replaces each value that command-line arguments give to a credential flag with `*****` wherever it occurs in a
 * text.
 *
 * Use it on free text that can repeat the command line, such as an error message. There a value that holds spaces
 * has no quotes around it, so no pattern can tell where it ends.
 *
 * @param text - The text to redact.
 * @param args - The command-line arguments.
 * @returns The text with each credential value replaced.
 */
export function redactCredentialFlagArgumentValuesInText(text: string, args: string[]): string {
  return (
    args
      .map((arg, index) => credentialFlagValue(arg, args[index - 1]))
      .filter((value): value is string => Boolean(value))
      // A longer value first, so that a value that holds another one is replaced whole.
      .sort((first, second) => second.length - first.length)
      .reduce((redacted, value) => redacted.replaceAll(value, REDACTED_VALUE), text)
  )
}

/**
 * Returns a deep copy of a value in which every property named after a credential flag, such as `password` or
 * `client-secret`, or after the environment variable that sets one, holds `*****`.
 *
 * Use it on flag values that leave the user's machine, such as the flags of an environment file, before they are
 * serialized: a mask on the serialized text can stop at an escaped backslash or quote. The original value stays as it
 * is, because the command still reads it.
 *
 * @param value - The value to redact.
 * @returns The redacted copy.
 */
export function redactCredentialFlagValues<T>(value: T): T {
  return cloneDeepWith(value, (item: unknown, key: PropertyKey | undefined) =>
    typeof key === 'string' && CREDENTIAL_FLAG_KEYS.has(key) && item !== undefined && item !== null
      ? REDACTED_VALUE
      : undefined,
  ) as T
}

/**
 * Replaces the value of each credential flag in a serialized JSON text with `*****`: after `--flag` or `--flag=`, and
 * as the value of a property that is named after the flag or after an environment variable that sets it.
 *
 * Use it on a serialized payload as a fallback, after the masks that know each whole value. A quoted value arrives
 * with its quotes escaped, and the patterns match that escaped form first. In a bare value, a JSON escape is part of
 * the value. So a value is never masked only halfway, and the text stays valid JSON. A flag with an empty value
 * cannot take the next credential flag as its value.
 *
 * @param json - The serialized JSON text to redact.
 * @returns The text with each credential flag value replaced.
 */
export function redactCredentialFlagsInSerializedJson(json: string): string {
  return json
    .replace(SERIALIZED_CREDENTIAL_FLAG_ARGUMENT_PATTERN, `$1${REDACTED_VALUE}`)
    .replace(SERIALIZED_CREDENTIAL_FLAG_KEY_PATTERN, `$1${REDACTED_VALUE}`)
}
