// The graphql-codegen plugin behind each generated `types.d.ts`: graphql-codegen-typescript-operation-types, with
// its `Scalars` type cut down to the scalars that the operations use.
//
// That plugin writes only the enums and input types the operations use, but every scalar the schema defines. The
// schemas come from the servers, so a scalar added there for something the CLI never queries would change these
// files and fail the "Check graphql-codegen has been run" job on every pull request until they were regenerated.
import {getNamedType, isInputObjectType, isScalarType, TypeInfo, visit, visitWithTypeInfo} from 'graphql'
import operationTypes from 'graphql-codegen-typescript-operation-types'

const BUILT_IN_SCALARS = new Set(['ID', 'String', 'Boolean', 'Int', 'Float'])

/**
 * The scalars that the documents' operations use: the types of the fields they select and of their variables,
 * and of every field, at any depth, of the input types their variables take, since the generated input types
 * list all their fields.
 *
 * @param {import('graphql').GraphQLSchema} schema
 * @param {{document?: import('graphql').DocumentNode}[]} documents
 * @returns {Set<string>}
 */
export function usedScalarNames(schema, documents) {
  const used = new Set()
  const visitedInputTypes = new Set()
  const collectInputType = (type) => {
    if (isScalarType(type)) {
      used.add(type.name)
    } else if (isInputObjectType(type) && !visitedInputTypes.has(type.name)) {
      visitedInputTypes.add(type.name)
      for (const field of Object.values(type.getFields())) collectInputType(getNamedType(field.type))
    }
  }
  const typeInfo = new TypeInfo(schema)
  const visitor = visitWithTypeInfo(typeInfo, {
    Field() {
      const type = getNamedType(typeInfo.getType())
      if (type && isScalarType(type)) used.add(type.name)
    },
    VariableDefinition() {
      const type = getNamedType(typeInfo.getInputType())
      if (type) collectInputType(type)
    },
  })
  for (const {document} of documents) {
    if (document) visit(document, visitor)
  }
  return used
}

/**
 * Removes from the generated `Scalars` type each entry, with its doc comment, whose scalar is neither built in
 * nor in `keep`.
 *
 * @param {string} content - The output of graphql-codegen-typescript-operation-types.
 * @param {Set<string>} keep
 * @returns {string}
 */
export function keepScalars(content, keep) {
  const lines = content.split('\n')
  const start = lines.indexOf('export type Scalars = {')
  if (start === -1) return content
  const end = lines.indexOf('};', start)
  const kept = []
  let comment = []
  for (const line of lines.slice(start + 1, end)) {
    const name = /^ {2}(\w+): \{/.exec(line)?.[1]
    if (name === undefined) {
      comment.push(line)
      continue
    }
    if (BUILT_IN_SCALARS.has(name) || keep.has(name)) kept.push(...comment, line)
    comment = []
  }
  return [...lines.slice(0, start + 1), ...kept, ...lines.slice(end)].join('\n')
}

/**
 * The plugin graphql-codegen calls, with the same arguments and configuration as
 * graphql-codegen-typescript-operation-types.
 *
 * @param {import('graphql').GraphQLSchema} schema
 * @param {{document?: import('graphql').DocumentNode}[]} documents
 * @param {object} config
 * @param {object} [info]
 * @returns {Promise<{content: string, prepend?: string[]}>}
 */
export async function plugin(schema, documents, config, info) {
  const output = await operationTypes.plugin(schema, documents, config, info)
  return {...output, content: keepScalars(output.content, usedScalarNames(schema, documents))}
}
