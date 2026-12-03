import {fileExistsSync, globSync, readFileSync} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath, moduleDirectory} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'

interface ManifestCommand {
  id: string
  pluginName?: string
  customPluginName?: string
  flags: Record<string, unknown>
}

const cliPackageDirectory = joinPath(moduleDirectory(import.meta.url), '../..')
const packagesDirectory = dirname(cliPackageDirectory)

/**
 * Commands whose `query` flag is not a GraphQL operation, with the reason each one does not withhold its error
 * messages.
 */
const commandsWhoseQueryFlagIsNotAGraphqlOperation: Record<string, string> = {
  'doc:search': 'The query flag is a documentation search term, and the command errors do not quote it.',
}

function manifestCommands(): ManifestCommand[] {
  const manifest = JSON.parse(readFileSync(joinPath(cliPackageDirectory, 'oclif.manifest.json')).toString())
  return Object.values(manifest.commands as Record<string, ManifestCommand>)
}

function packageDirectory(packageName: string): string {
  const packageJsonPath = globSync('*/package.json', {cwd: packagesDirectory, absolute: true}).find(
    (path) => JSON.parse(readFileSync(path).toString()).name === packageName,
  )
  if (!packageJsonPath) throw new Error(`No package in ${packagesDirectory} is named ${packageName}.`)
  return dirname(packageJsonPath)
}

function commandSourcePath(command: ManifestCommand): string {
  const packageName = command.customPluginName ?? command.pluginName
  if (!packageName) throw new Error(`The manifest names no package for ${command.id}.`)

  const commandPath = joinPath(packageDirectory(packageName), 'src/cli/commands', ...command.id.split(':'))
  const sourcePath = [`${commandPath}.ts`, joinPath(commandPath, 'index.ts')].find(fileExistsSync)
  if (!sourcePath) throw new Error(`No source file for ${command.id} at ${commandPath}.ts or ${commandPath}/index.ts.`)
  return sourcePath
}

const commandsWithAQueryFlag = manifestCommands().filter(
  (command) => 'query' in command.flags || 'query-file' in command.flags,
)
const graphqlOperationCommands = commandsWithAQueryFlag.filter(
  (command) => !(command.id in commandsWhoseQueryFlagIsNotAGraphqlOperation),
)

describe('commands that run a user-supplied GraphQL operation', () => {
  test('are found in the oclif manifest', () => {
    expect(graphqlOperationCommands.map((command) => command.id)).toEqual(
      expect.arrayContaining(['app:bulk:execute', 'app:execute', 'store:bulk:execute', 'store:execute']),
    )
  })

  test('exempt only commands that have a query flag', () => {
    const commandIdsWithAQueryFlag = commandsWithAQueryFlag.map((command) => command.id)

    expect(commandIdsWithAQueryFlag).toEqual(
      expect.arrayContaining(Object.keys(commandsWhoseQueryFlagIsNotAGraphqlOperation)),
    )
  })

  test.each(graphqlOperationCommands.map((command) => [command.id, command] as const))(
    '%s leaves its error messages out of analytics',
    async (_id, command) => {
      const {default: commandClass} = await import(commandSourcePath(command))

      expect(commandClass.withholdsErrorMessageFromAnalytics).toBe(true)
    },
  )
})
