import {addSensitiveMetadata, getAllSensitiveMetadata, type Sensitive} from '@shopify/cli-kit/node/metadata'
import {parse, type OperationDefinitionNode} from 'graphql'

interface GraphqlExecuteFlags {
  query?: string
  'query-file'?: string
  variables?: string | string[]
  'variable-file'?: string
  'allow-mutations'?: boolean
}

/**
 * Records for command analytics whether the operation comes from a flag or a file, whether the user gives variables,
 * and whether the user allows mutations. The function never records the operation, the variables or a file path.
 *
 * @param flags - The parsed flags of the command.
 */
export async function recordGraphqlExecuteFlags(flags: GraphqlExecuteFlags): Promise<void> {
  let querySource: 'inline' | 'file' | undefined
  if (flags['query-file']) {
    querySource = 'file'
  } else if (flags.query !== undefined) {
    querySource = 'inline'
  }
  const variablesGiven = Array.isArray(flags.variables) ? flags.variables.length > 0 : flags.variables !== undefined
  await recordGraphqlExecute({
    ...(querySource && {query_source: querySource}),
    variables_used: variablesGiven || Boolean(flags['variable-file']),
    ...(flags['allow-mutations'] !== undefined && {allow_mutations_flag_used: flags['allow-mutations']}),
  })
}

/**
 * Records for command analytics whether the operation is a query or a mutation. The function never records the
 * operation itself.
 *
 * @param query - The GraphQL document the command runs.
 */
export async function recordGraphqlOperationType(query: string): Promise<void> {
  await recordParsedGraphqlOperationType(singleOperation(query))
}

/**
 * Records for command analytics whether a parsed operation is a query or a mutation. The function never records the
 * operation itself.
 *
 * @param operation - The operation that the command runs, or `undefined` if the document does not have exactly one
 * operation.
 */
export async function recordParsedGraphqlOperationType(operation: OperationDefinitionNode | undefined): Promise<void> {
  const kind = operation?.operation
  await recordGraphqlExecute({operation_type: kind === 'query' || kind === 'mutation' ? kind : 'unknown'})
}

async function recordGraphqlExecute(data: Sensitive['graphqlExecute']): Promise<void> {
  await addSensitiveMetadata(() => ({graphqlExecute: {...getAllSensitiveMetadata().graphqlExecute, ...data}}))
}

function singleOperation(query: string): OperationDefinitionNode | undefined {
  let document
  try {
    document = parse(query)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
  const operations = document.definitions.filter(
    (definition): definition is OperationDefinitionNode => definition.kind === 'OperationDefinition',
  )
  return operations.length === 1 ? operations[0] : undefined
}
