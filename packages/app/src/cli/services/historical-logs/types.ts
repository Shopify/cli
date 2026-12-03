import {defineJsonOutputSchema, type InferJsonOutputSchema} from '@shopify/cli-kit/node/json-output-schema'
import {zod} from '@shopify/cli-kit/node/schema'

export const nativeLogRecord = zod
  .object({
    timestamp: zod.string().datetime().describe('Native API timestamp; fractional seconds are preserved.'),
    type: zod.string().describe('Native API enum, such as WEBHOOK or GRAPHQL_REQUEST.'),
    resultStatus: zod.string().nullable().optional(),
    shopMyshopifyDomain: zod.string().nullable(),
  })
  .passthrough()
  .describe('Native record JSON. All additional approved API fields are preserved without renaming or truncation.')

export const throttleStatus = zod
  .object({
    maximumAvailable: zod.number().describe('Credits in the throttle budget when it is full.'),
    currentlyAvailable: zod.number().describe('Credits available when the API answered.'),
    restoreRate: zod.number().describe('Credits restored per second.'),
  })
  .describe(
    'The throttle budget that your apps in the organization share. Included when the API returns it, so scripts can pace their searches.',
  )

export const logsOutput = defineJsonOutputSchema({
  name: 'HistoricalAppLogs',
  schema: zod
    .object({
      logs: zod.array(nativeLogRecord),
      ordering: zod
        .enum(['subset-timestamp-asc', 'timestamp-asc', 'timestamp-desc'])
        .describe(
          'subset-timestamp-asc sorts only the returned subset in the CLI, not necessarily the oldest or newest matches when the limit is reached. timestamp-asc and timestamp-desc request server sorting before the limit.',
        ),
      limitations: zod.array(zod.string()).describe('Empty when fewer than the requested limit are returned.'),
      throttleStatus: throttleStatus.optional(),
    })
    .strict(),
  definitions: {AppLogRecord: nativeLogRecord},
})

export type LogsResult = InferJsonOutputSchema<typeof logsOutput>
