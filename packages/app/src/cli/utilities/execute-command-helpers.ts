import {linkedAppContext, LoadedAppContextOutput} from '../services/app-context.js'
import {storeContext} from '../services/store-context.js'
import {OrganizationStore} from '../models/organization.js'
import {resolveBulkOperationQuery} from '@shopify/cli-kit/node/api/bulk-operations'
import {addSensitiveMetadata, getAllSensitiveMetadata, type Sensitive} from '@shopify/cli-kit/node/metadata'
import {parse, type OperationDefinitionNode} from 'graphql'

interface AppStoreContextFlags {
  path: string
  'client-id'?: string
  reset: boolean
  config?: string
  store?: string
}

interface AppStoreContext {
  appContextResult: LoadedAppContextOutput
  store: OrganizationStore
}

interface ExecuteCommandFlags extends AppStoreContextFlags {
  query?: string
  'query-file'?: string
}

interface ExecuteContext extends AppStoreContext {
  query: string
}

interface GraphqlExecuteFlags {
  query?: string
  'query-file'?: string
  variables?: string | string[]
  'variable-file'?: string
}

/**
 * Prepares the app and store context for commands.
 * Sets up app linking and store selection without query handling.
 *
 * @param flags - Command flags containing configuration options.
 * @returns Context object containing app context and store information.
 */
export async function prepareAppStoreContext(flags: AppStoreContextFlags): Promise<AppStoreContext> {
  const appContextResult = await linkedAppContext({
    directory: flags.path,
    clientId: flags['client-id'],
    forceRelink: flags.reset,
    userProvidedConfigName: flags.config,
  })

  const store = await storeContext({
    appContextResult,
    storeFqdn: flags.store,
    forceReselectStore: flags.reset,
    storeTypes: ['APP_DEVELOPMENT', 'DEVELOPMENT', 'DEVELOPMENT_SUPERSET', 'PRODUCTION'],
  })

  return {appContextResult, store}
}

/**
 * Prepares the execution context for GraphQL operations.
 * Handles query input from flag or file, validates GraphQL syntax, and sets up app and store contexts.
 *
 * @param flags - Command flags containing configuration options.
 * @returns Context object containing query, app context, and store information.
 */
export async function prepareExecuteContext(flags: ExecuteCommandFlags): Promise<ExecuteContext> {
  let query: string
  try {
    query = await resolveBulkOperationQuery({query: flags.query, queryFile: flags['query-file']})
  } catch (error) {
    await recordGraphqlExecute({operation_type: 'unknown'})
    throw error
  }
  await recordGraphqlExecute({operation_type: graphqlOperationType(query)})

  const {appContextResult, store} = await prepareAppStoreContext(flags)

  return {query, appContextResult, store}
}

/**
 * Records for command analytics whether the operation comes from a flag or a file, and whether the user gives
 * variables. The function never records the operation, the variables or a file path.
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
  })
}

async function recordGraphqlExecute(data: Sensitive['graphqlExecute']): Promise<void> {
  await addSensitiveMetadata(() => ({graphqlExecute: {...getAllSensitiveMetadata().graphqlExecute, ...data}}))
}

function graphqlOperationType(query: string): 'query' | 'mutation' | 'unknown' {
  let document
  try {
    document = parse(query)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return 'unknown'
  }
  const operations = document.definitions.filter(
    (definition): definition is OperationDefinitionNode => definition.kind === 'OperationDefinition',
  )
  if (operations.length !== 1) return 'unknown'
  const kind = operations[0]?.operation
  return kind === 'query' || kind === 'mutation' ? kind : 'unknown'
}
