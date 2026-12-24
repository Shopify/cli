import {zod} from '@shopify/cli-kit/node/schema'

const FULFILLMENT_OPTIONS_KEY = 'fulfillment_options'
const SUPPORTED_DESTINATION_TYPES_KEY = 'supported_destination_types'
const DESTINATION_TYPES = ['MailingAddress', 'Location', 'PickupPointArea']

type FulfillmentOptionsErrorCode =
  | 'not_a_table'
  | 'unknown_key'
  | 'missing_field'
  | 'not_a_list'
  | 'empty'
  | 'not_a_string'
  | 'unknown_type'
  | 'duplicate'
  | 'ungrouped_declaration'
  | 'target_level_declaration'

interface FulfillmentOptionsError {
  code: FulfillmentOptionsErrorCode
  path: (string | number)[]
}

// The codes and paths are the ones that Shopify gives when it checks this table, so a deploy fails here with the
// error that publication would give. A message never repeats a value of the configuration.
const errorMessages: {[code in FulfillmentOptionsErrorCode]: string} = {
  not_a_table: 'must be a table',
  unknown_key: 'is not a known key',
  missing_field: 'is required',
  not_a_list: 'must be a list of destination types',
  empty: 'must name at least one destination type',
  not_a_string: 'must be a destination type name',
  unknown_type: `must be one of ${DESTINATION_TYPES.join(', ')}`,
  duplicate: 'names a destination type that is already listed',
  ungrouped_declaration: `must be declared in the extension's \`${FULFILLMENT_OPTIONS_KEY}\` table`,
  target_level_declaration: `must be declared in the extension's \`${FULFILLMENT_OPTIONS_KEY}\` table, not on a target`,
}

function errorMessage(code: FulfillmentOptionsErrorCode): string {
  return `${errorMessages[code]} (${code})`
}

function isTable(value: unknown): value is {[key: string]: unknown} {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  )
}

function destinationTypeErrors(destinationTypes: unknown[]): FulfillmentOptionsError[] {
  const listed = new Set<string>()
  return destinationTypes.flatMap((destinationType, index): FulfillmentOptionsError[] => {
    const path = [SUPPORTED_DESTINATION_TYPES_KEY, index]
    if (typeof destinationType !== 'string') return [{code: 'not_a_string', path}]
    if (!DESTINATION_TYPES.includes(destinationType)) return [{code: 'unknown_type', path}]
    if (listed.has(destinationType)) return [{code: 'duplicate', path}]

    listed.add(destinationType)
    return []
  })
}

function fulfillmentOptionsErrors(table: unknown): FulfillmentOptionsError[] {
  if (!isTable(table)) return [{code: 'not_a_table', path: []}]

  const errors = Object.keys(table)
    .filter((key) => key !== SUPPORTED_DESTINATION_TYPES_KEY)
    .map((key): FulfillmentOptionsError => ({code: 'unknown_key', path: [key]}))
  const fieldPath = [SUPPORTED_DESTINATION_TYPES_KEY]
  const destinationTypes = table[SUPPORTED_DESTINATION_TYPES_KEY]

  if (!(SUPPORTED_DESTINATION_TYPES_KEY in table)) return [...errors, {code: 'missing_field', path: fieldPath}]
  if (!Array.isArray(destinationTypes)) return [...errors, {code: 'not_a_list', path: fieldPath}]
  if (destinationTypes.length === 0) return [...errors, {code: 'empty', path: fieldPath}]

  return [...errors, ...destinationTypeErrors(destinationTypes)]
}

/**
 * The extension's `fulfillment_options` table, kept as written so that a deploy sends the same destination types in
 * the same order.
 */
export const FulfillmentOptionsSchema = zod.unknown().superRefine((table, context) => {
  fulfillmentOptionsErrors(table).forEach(({code, path}) => {
    context.addIssue({code: zod.ZodIssueCode.custom, path, message: errorMessage(code)})
  })
})

/**
 * A key that belongs in the extension's `fulfillment_options` table: any value written in this place is an error.
 *
 * @param code - The error code for this place.
 * @returns An optional schema that refuses any value.
 */
export function misplacedDeclarationSchema(code: 'ungrouped_declaration' | 'target_level_declaration') {
  return zod.never({invalid_type_error: errorMessage(code)}).optional()
}
