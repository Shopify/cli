import assert from 'node:assert/strict'
import {test} from 'node:test'

import {buildSchema, parse} from 'graphql'

import {plugin} from './operation-types-plugin.js'

// The configuration graphql.config.ts gives the plugin, with the `omitObjectTypes` of its output.
const config = {enumsAsTypes: true, useTypeImports: true, omitObjectTypes: true}

const schemaSource = `
  "The ID of a selected field."
  scalar SelectedID
  scalar VariableURL
  scalar NestedJSON
  "A scalar that no operation uses."
  scalar Unused

  input Inner {
    payload: NestedJSON
  }

  input Outer {
    inner: Inner
    flag: Boolean
  }

  type Thing {
    id: SelectedID
    unused: Unused
  }

  type Query {
    thing(url: VariableURL, outer: Outer): Thing
  }
`

const documents = [
  {
    document: parse(`
      query Thing($url: VariableURL, $outer: Outer) {
        thing(url: $url, outer: $outer) {
          id
        }
      }
    `),
  },
]

async function scalarsBlock(source) {
  const {content} = await plugin(buildSchema(source), documents, config, {})
  return content.slice(content.indexOf('export type Scalars = {'), content.indexOf('\n};') + 3)
}

test('keeps the scalars of selected fields, variables and nested input fields, and the built-in ones', async () => {
  const block = await scalarsBlock(schemaSource)

  for (const name of ['ID', 'String', 'Boolean', 'Int', 'Float', 'SelectedID', 'VariableURL', 'NestedJSON']) {
    assert.match(block, new RegExp(`^  ${name}: \\{`, 'm'))
  }
  assert.doesNotMatch(block, /Unused/)
})

test('keeps the doc comment of a kept scalar and drops the one of a removed scalar', async () => {
  const block = await scalarsBlock(schemaSource)

  assert.match(block, /^ {2}\/\*\* The ID of a selected field\. \*\/\n {2}SelectedID: \{/m)
  assert.doesNotMatch(block, /no operation uses/)
})

test('a scalar added to the schema for a field no operation selects leaves the output unchanged', async () => {
  const before = await scalarsBlock(schemaSource)
  const after = await scalarsBlock(`${schemaSource}
    "A new server-side ID."
    scalar AddedID

    extend type Thing {
      added: AddedID
    }
  `)

  assert.equal(after, before)
})
