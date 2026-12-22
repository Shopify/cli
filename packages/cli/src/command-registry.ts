/**
 * Manifest-based lazy command loader.
 *
 * Reads the oclif manifest to discover which package owns each command, then
 * derives the entry point from the command ID using a naming convention:
 *   dist/cli/commands/\{id with : replaced by /\}.js
 *
 * This lets us dynamically import ONLY the specific command file instead of
 * loading every command from the package index.
 *
 * Commands from external plugins (cli-hydrogen, oclif plugins) fall back to
 * importing the full package.
 */
import {loadPartOfCLI} from './launcher/running-copy.js'
import {dirname, joinPath, moduleDirectory} from '@shopify/cli-kit/node/path'
import {existsSync, readFileSync} from 'fs'
import {fileURLToPath, pathToFileURL} from 'url'

interface ManifestCommand {
  customPluginName?: string
  pluginName?: string
}

let cachedCommands: Record<string, ManifestCommand> | undefined

/**
 * Reads the commands of the CLI's oclif manifest, once per process.
 *
 * @returns The manifest's commands by ID.
 * @throws When the manifest is missing or damaged.
 */
export function getManifestCommands(): Record<string, ManifestCommand> {
  if (!cachedCommands) {
    const manifestPath = joinPath(moduleDirectory(import.meta.url), '..', 'oclif.manifest.json')
    cachedCommands = parseManifestCommands(readFileSync(manifestPath, 'utf8'))
  }
  return cachedCommands
}

/**
 * Parses the commands of an oclif manifest.
 *
 * @param manifest - The contents of the manifest.
 * @returns The manifest's commands by ID.
 * @throws When the manifest isn't JSON or lists no commands.
 */
export function parseManifestCommands(manifest: string): Record<string, ManifestCommand> {
  const commands: unknown = (JSON.parse(manifest) as {commands?: unknown} | null)?.commands
  if (typeof commands !== 'object' || commands === null || Array.isArray(commands)) {
    throw new Error('The oclif manifest lists no commands.')
  }
  return commands as Record<string, ManifestCommand>
}

const packageDirCache = new Map<string, string>()

function resolvePackageDir(packageName: string): string {
  let dir = packageDirCache.get(packageName)
  if (!dir) {
    // Resolve the main entry (respects the "import" condition in exports)
    // then walk up to find the package root directory.
    dir = dirname(fileURLToPath(import.meta.resolve(packageName)))
    while (dir !== dirname(dir)) {
      try {
        const pkg = JSON.parse(readFileSync(joinPath(dir, 'package.json'), 'utf8'))
        if (pkg.name === packageName) break
      } catch (error: unknown) {
        if (error instanceof SyntaxError) {
          dir = dirname(dir)
          continue
        }
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          dir = dirname(dir)
          continue
        }
        throw error
      }
      dir = dirname(dir)
    }
    packageDirCache.set(packageName, dir)
  }
  return dir
}

const entryPointOverrides: Record<string, string> = {
  'demo:watcher': 'dist/cli/commands/app/demo/watcher.js',
  'kitchen-sink': 'dist/cli/commands/kitchen-sink/index.js',
  'doctor-release': 'dist/cli/commands/doctor-release/doctor-release.js',
  'doctor-release:theme': 'dist/cli/commands/doctor-release/theme/index.js',
}

function entryPointForCommand(id: string): string {
  return entryPointOverrides[id] ?? `dist/cli/commands/${id.replace(/:/g, '/')}.js`
}

const packagesWithPerFileLoading = new Set(['@shopify/cli', '@shopify/app', '@shopify/store', '@shopify/theme'])

const cliRoot = joinPath(moduleDirectory(import.meta.url), '..')

/**
 * Load a command class by its ID.
 *
 * Looks up the command in the oclif manifest to find the owning package,
 * derives the file path from the command ID, and imports only that file.
 * Falls back to importing the full package for external plugins.
 *
 * @param id - The command's ID.
 * @param root - The folder of the CLI's package, whose bundle holds the files of the commands that load per file.
 * @returns The command class, or undefined for oclif to load the command from the CLI's command index.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadCommand(id: string, root = cliRoot): Promise<any | undefined> {
  return loadPartOfCLI(async () => {
    const entry = getManifestCommands()[id]
    if (!entry) return undefined

    const packageName = entry.customPluginName ?? entry.pluginName
    if (!packageName) return undefined

    if (packagesWithPerFileLoading.has(packageName)) {
      const command = await loadCommandPerFile(id, packageName, root)
      // The command index names the package that owns each command, which analytics reports; a command loaded from its
      // own file gets the same name from the manifest.
      if (command && entry.customPluginName && !Object.prototype.hasOwnProperty.call(command, 'customPluginName')) {
        command.customPluginName = entry.customPluginName
      }
      return command
    }

    return loadCommandFromPackage(id, packageName)
  })
}

/**
 * Resolve the package directory that contains the command file.
 * In bundled builds, esbuild places all command files in the CLI's own dist/,
 * so we check there first. In development the file only exists in the owning
 * package's dist/, so we fall through to resolvePackageDir.
 */
function resolveCommandRoot(id: string, packageName: string, root: string): string {
  const entryPoint = entryPointForCommand(id)
  const localPath = joinPath(root, entryPoint)
  if (existsSync(localPath)) return root
  return resolvePackageDir(packageName)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadCommandPerFile(id: string, packageName: string, root: string): Promise<any | undefined> {
  const entryPoint = entryPointForCommand(id)
  const commandRoot = resolveCommandRoot(id, packageName, root)
  const modulePath = pathToFileURL(joinPath(commandRoot, entryPoint)).href
  const module = await import(modulePath)
  return module.default
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadCommandFromPackage(id: string, packageName: string): Promise<any | undefined> {
  if (packageName === '@shopify/cli-hydrogen') {
    const {COMMANDS} = await import('@shopify/cli-hydrogen')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (COMMANDS as any)?.[id]
  }

  if (packageName === '@oclif/plugin-commands') {
    const {commands} = await import('@oclif/plugin-commands')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (commands as any)[id]
  }

  if (packageName === '@oclif/plugin-plugins') {
    const {commands} = await import('@oclif/plugin-plugins')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (commands as any)[id]
  }

  if (packageName === '@shopify/plugin-did-you-mean') {
    const {DidYouMeanCommands} = await import('@shopify/plugin-did-you-mean')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (DidYouMeanCommands as any)[id]
  }

  return undefined
}
