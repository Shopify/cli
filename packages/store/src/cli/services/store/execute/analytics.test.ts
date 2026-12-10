import {recordGraphqlExecuteFlags, recordGraphqlOperationType, recordParsedGraphqlOperationType} from './analytics.js'
import {addSensitiveMetadata, getAllSensitiveMetadata} from '@shopify/cli-kit/node/metadata'
import {beforeEach, describe, expect, test} from 'vitest'
import {parse, type OperationDefinitionNode} from 'graphql'

beforeEach(async () => {
  await addSensitiveMetadata(() => ({graphqlExecute: undefined}))
})

describe('recordGraphqlExecuteFlags', () => {
  test.each([
    {
      name: 'an inline query without variables',
      flags: {query: 'query { shop { id } }', 'allow-mutations': false},
      recorded: {query_source: 'inline', variables_used: false, allow_mutations_flag_used: false},
    },
    {
      name: 'a query file with a variable file',
      flags: {'query-file': '/tmp/operation.graphql', 'variable-file': '/tmp/variables.json'},
      recorded: {query_source: 'file', variables_used: true},
    },
    {
      name: 'inline variables',
      flags: {query: '{ shop { id } }', variables: '{"id":1}', 'allow-mutations': true},
      recorded: {query_source: 'inline', variables_used: true, allow_mutations_flag_used: true},
    },
    {
      name: 'variables given several times',
      flags: {query: '{ shop { id } }', variables: ['{"id":1}', '{"id":2}']},
      recorded: {query_source: 'inline', variables_used: true},
    },
    {
      name: 'no variables given as a list',
      flags: {'query-file': '/tmp/operation.graphql', variables: []},
      recorded: {query_source: 'file', variables_used: false},
    },
    {
      name: 'an empty inline query',
      flags: {query: ''},
      recorded: {query_source: 'inline', variables_used: false},
    },
  ])('records $name, and never the values', async ({flags, recorded}) => {
    await recordGraphqlExecuteFlags(flags)

    expect(getAllSensitiveMetadata().graphqlExecute).toEqual(recorded)
  })
})

describe('recordGraphqlOperationType', () => {
  test.each([
    {name: 'a named query', operation: 'query Shop { shop { name } }', kind: 'query'},
    {name: 'a query in shorthand', operation: '{ shop { name } }', kind: 'query'},
    {
      name: 'a mutation',
      operation: 'mutation { productDelete(input: {id: "1"}) { deletedProductId } }',
      kind: 'mutation',
    },
    {
      name: 'a query with a fragment',
      operation: 'query { shop { ...Name } } fragment Name on Shop { name }',
      kind: 'query',
    },
    {name: 'a subscription', operation: 'subscription { productUpdated { id } }', kind: 'unknown'},
    {name: 'two operations', operation: 'query A { shop { id } } mutation B { shop { id } }', kind: 'unknown'},
    {name: 'only a fragment', operation: 'fragment Name on Shop { name }', kind: 'unknown'},
    {name: 'invalid syntax', operation: 'query { shop {', kind: 'unknown'},
    {name: 'an empty document', operation: '', kind: 'unknown'},
  ])('records $name as $kind', async ({operation, kind}) => {
    await recordGraphqlOperationType(operation)

    expect(getAllSensitiveMetadata().graphqlExecute).toEqual({operation_type: kind})
  })

  test('keeps what was recorded from the flags, and never records the operation', async () => {
    await recordGraphqlExecuteFlags({'query-file': '/tmp/operation.graphql', 'allow-mutations': true})

    await recordGraphqlOperationType('mutation Secret { shop { id } }')

    expect(getAllSensitiveMetadata().graphqlExecute).toEqual({
      query_source: 'file',
      variables_used: false,
      allow_mutations_flag_used: true,
      operation_type: 'mutation',
    })
    expect(JSON.stringify(getAllSensitiveMetadata())).not.toContain('Secret')
  })
})

describe('recordParsedGraphqlOperationType', () => {
  function operationDefinition(operation: string): OperationDefinitionNode {
    return parse(operation).definitions[0] as OperationDefinitionNode
  }

  test.each([
    {name: 'a query', operation: () => operationDefinition('query Shop { shop { name } }'), kind: 'query'},
    {
      name: 'a mutation',
      operation: () => operationDefinition('mutation { shopUpdate { shop { id } } }'),
      kind: 'mutation',
    },
    {
      name: 'a subscription',
      operation: () => operationDefinition('subscription { productUpdated { id } }'),
      kind: 'unknown',
    },
    {name: 'no operation', operation: () => undefined, kind: 'unknown'},
  ])('records $name as $kind', async ({operation, kind}) => {
    await recordParsedGraphqlOperationType(operation())

    expect(getAllSensitiveMetadata().graphqlExecute).toEqual({operation_type: kind})
  })
})
