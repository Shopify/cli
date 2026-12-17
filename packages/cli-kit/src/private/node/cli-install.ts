import {parseJSON} from '../../public/common/json.js'
import {fileExists, readFile} from '../../public/node/fs.js'
import {dirname, isSubpath, joinPath, normalizePath, resolvePath} from '../../public/node/path.js'

/**
 * Returns the project that the CLI script is a dependency of: the folder that holds the
 * `node_modules` folder the script runs from. Package managers run a project's dependencies
 * from there, including those that a workspace hoists to its root.
 *
 * @param scriptPath - The path of the running CLI script, `process.argv[1]`.
 * @returns The project folder, or undefined when the script isn't inside a `node_modules` folder.
 */
export function dependencyProjectDirectory(scriptPath: string): string | undefined {
  const path = normalizePath(scriptPath)
  const nodeModulesIndex = path.indexOf('/node_modules/')
  if (nodeModulesIndex === -1) return undefined
  return path.slice(0, nodeModulesIndex) || '/'
}

/**
 * Whether the CLI runs from a package runner's temporary install, as `npx`, `npm exec`,
 * `pnpm dlx`, `yarn dlx` and `bunx` make. Upgrading a global installation from there would
 * install a CLI that the user never installed.
 *
 * @param scriptPath - The path of the running CLI script, `process.argv[1]`.
 * @returns True when the script runs from a package runner's temporary install.
 */
export function runsFromPackageRunner(scriptPath: string): boolean {
  return /\/(?:_npx|dlx|dlx-\d+|bunx-[^/]+)\//.test(normalizePath(scriptPath))
}

/**
 * Returns the nearest folder, from `directory` up to `projectDirectory`, whose package.json declares `dependency`. A
 * workspace can install a member's dependency in the `node_modules` of its root, so the member that declares it can be
 * below the folder that holds that `node_modules`.
 *
 * @param dependency - The name of the dependency.
 * @param directory - The folder to start from.
 * @param projectDirectory - The last folder to look in.
 * @returns The folder, or undefined when no package.json there declares the dependency.
 */
export async function nearestDirectoryDeclaring(
  dependency: string,
  directory: string,
  projectDirectory: string,
): Promise<string | undefined> {
  const candidates: string[] = []
  for (let candidate = resolvePath(directory); isSubpath(projectDirectory, candidate); candidate = dirname(candidate)) {
    candidates.push(candidate)
    if (dirname(candidate) === candidate) break
  }
  const declares = await Promise.all(candidates.map((candidate) => declaresDependency(candidate, dependency)))
  return candidates[declares.indexOf(true)]
}

async function declaresDependency(directory: string, dependency: string): Promise<boolean> {
  const packageJsonPath = joinPath(directory, 'package.json')
  if (!(await fileExists(packageJsonPath))) return false
  const {dependencies = {}, devDependencies = {}} = parseJSON<{
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }>(await readFile(packageJsonPath), packageJsonPath)
  return Boolean(dependencies[dependency] ?? devDependencies[dependency])
}
