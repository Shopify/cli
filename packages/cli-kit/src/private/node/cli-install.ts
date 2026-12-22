import {parseJSON} from '../../public/common/json.js'
import {fileExists, fileExistsSync, readFile, readFileSync} from '../../public/node/fs.js'
import {dirname, isSubpath, joinPath, normalizePath, resolvePath, sniffForPath} from '../../public/node/path.js'
import {realpathSync} from 'node:fs'

// The folders on a script's path that hold a project's dependencies: `node_modules`, and the folders of a Yarn
// project's `.yarn` folder that hold packages. Yarn 1 keeps the links to its global packages in `~/.yarn/bin`, which
// isn't a project's.
export const dependencyFolderPattern = /\/(?:node_modules|\.yarn\/(?:cache|unplugged|__virtual__))\//

// A package in a Yarn Plug'n'Play archive. Yarn installs packages that way only for a project, though the archive can
// be in Yarn's shared cache, outside the project.
export const plugNPlayArchivePattern = /\.zip\/node_modules\//

// The files that Yarn Plug'n'Play writes in a project's root folder: `.pnp.cjs`, or `.pnp.js` before Yarn 3.
const plugNPlayFiles = ['.pnp.cjs', '.pnp.js']

// The top-level key of a `.yarnrc.yml` file that names the folder that Yarn unplugs packages into instead of
// `.yarn/unplugged`, and the rest of its line.
export const unpluggedFolderSettingPattern = /^pnpUnpluggedFolder:(.*)$/m

/** A launch of the CLI: the paths of its script, and what names the project that it runs for. */
export interface ProjectLaunch {
  /** The paths of the running script, such as `process.argv[1]`. */
  scriptPaths: string[]
  /** The arguments of the process, which can name the project in `--path`. */
  argv: string[]
  env: NodeJS.ProcessEnv
  /** The process's current folder. */
  workingDirectory: string
}

/** A project folder that the CLI runs for, inside a folder whose dependencies the CLI's script runs from. */
interface DependencyProject {
  projectDirectory: string
  dependenciesDirectory: string
}

/**
 * The launch of the current process.
 *
 * @param argv - The arguments of the process.
 * @returns The launch.
 */
export function currentLaunch(argv: string[] = process.argv): ProjectLaunch {
  return {
    scriptPaths: argv[1] ? [argv[1]] : [],
    argv,
    env: process.env,
    // Not cwd(), which prefers INIT_CWD: a package manager runs the CLI in the folder of the project that it runs it
    // for, and names the folder that it started from, such as the root of a workspace, in INIT_CWD.
    // eslint-disable-next-line @shopify/cli/no-process-cwd
    workingDirectory: process.cwd(),
  }
}

/**
 * Whether the CLI runs as a project's dependency: its script runs from the dependencies of a folder that holds a
 * project folder of the launch, or from a Yarn Plug'n'Play archive. Such a CLI runs exactly the version that the
 * project installed, and only an explicit `shopify upgrade` changes it.
 *
 * @param launch - The paths, arguments, environment and folder of the launch.
 * @returns True for a project's dependency.
 */
export function runsAsProjectDependency(launch: ProjectLaunch): boolean {
  const runsFromArchive = withRealPaths(launch.scriptPaths).some((scriptPath) =>
    plugNPlayArchivePattern.test(scriptPath),
  )
  return runsFromArchive || dependencyProjects(launch).length > 0
}

/**
 * The project folders of a launch that run the CLI as a dependency, each with a folder that holds it and the
 * dependencies that the script runs from. The folder of `--path` or `SHOPIFY_FLAG_PATH` comes first, unless left out,
 * then the process's folder, which a package manager sets to the project that it runs the CLI for, and then INIT_CWD,
 * the folder that the package manager started from.
 *
 * @param launch - The paths, arguments, environment and folder of the launch.
 * @param options - With `includePathFlag: false`, leaves out the folder of `--path` or `SHOPIFY_FLAG_PATH`, as a command
 * without a `--path` flag must: a `SHOPIFY_FLAG_PATH` that the user set for other commands can name another project.
 * @returns The project folders, possibly none, best first.
 */
export function dependencyProjects(launch: ProjectLaunch, {includePathFlag = true} = {}): DependencyProject[] {
  const dependenciesDirectories = withRealPaths(launch.scriptPaths).flatMap(dependencyRoots)
  return projectDirectories(launch, includePathFlag).flatMap((projectDirectory) =>
    dependenciesDirectories
      .filter((dependenciesDirectory) => isSubpath(dependenciesDirectory, projectDirectory))
      .map((dependenciesDirectory) => ({projectDirectory, dependenciesDirectory})),
  )
}

/**
 * Whether the script of a launch, as given or by its real path, is inside a folder.
 *
 * @param launch - The paths, arguments, environment and folder of the launch.
 * @param directory - The folder.
 * @returns True when the script is inside the folder.
 */
export function runsFromDirectory(launch: ProjectLaunch, directory: string): boolean {
  return withRealPaths(launch.scriptPaths).some((scriptPath) => isSubpath(directory, scriptPath))
}

function projectDirectories({argv, env, workingDirectory}: ProjectLaunch, includePathFlag: boolean): string[] {
  // Commands read their --path flag from SHOPIFY_FLAG_PATH too, and resolve it from the process's folder.
  const pathFlag = includePathFlag ? (sniffForPath(argv) ?? env.SHOPIFY_FLAG_PATH?.trim()) : undefined
  const initialDirectory = env.INIT_CWD?.trim()
  return withRealPaths([
    ...(pathFlag ? [resolvePath(workingDirectory, pathFlag)] : []),
    workingDirectory,
    ...(initialDirectory ? [resolvePath(workingDirectory, initialDirectory)] : []),
  ])
}

/**
 * The folders whose dependencies a script runs from: each folder that holds one of the dependency folders on the
 * script's path, and the Yarn Plug'n'Play project that unplugs the script into a folder that the project configures.
 *
 * @param scriptPath - A normalized script path.
 * @returns The folders that hold dependency folders, outermost first, then the Yarn project.
 */
function dependencyRoots(scriptPath: string): string[] {
  const roots: string[] = []
  const segmentPattern = new RegExp(dependencyFolderPattern, 'g')
  for (let match = segmentPattern.exec(scriptPath); match; match = segmentPattern.exec(scriptPath)) {
    roots.push(scriptPath.slice(0, match.index) || '/')
  }
  const unpluggingProject = projectThatUnplugs(scriptPath)
  return unpluggingProject ? [...roots, unpluggingProject] : roots
}

/**
 * The Yarn Plug'n'Play project that unplugs a script into a folder that the project configures, such as
 * `vendor/unplugged` at the root of a workspace, instead of `.yarn/unplugged`: the nearest folder above the script that
 * holds a Plug'n'Play file, which is the project's root folder, when the `pnpUnpluggedFolder` setting of the
 * `.yarnrc.yml` file there names a folder that holds the script. Yarn resolves a relative setting from the folder of the
 * `.yarnrc.yml` file that holds it, and allows an absolute path.
 *
 * @param scriptPath - A normalized script path.
 * @returns The project's root folder, or undefined.
 */
function projectThatUnplugs(scriptPath: string): string | undefined {
  const projectDirectory = plugNPlayProjectDirectory(dirname(scriptPath))
  if (projectDirectory === undefined) return undefined
  const unpluggedFolder = configuredUnpluggedFolder(projectDirectory)
  return unpluggedFolder && isSubpath(unpluggedFolder, scriptPath) ? projectDirectory : undefined
}

/**
 * The nearest folder, from a folder up, that holds a Plug'n'Play file.
 *
 * @param directory - A normalized folder.
 * @returns The folder, or undefined when there's none.
 */
function plugNPlayProjectDirectory(directory: string): string | undefined {
  for (let candidate = directory; ; candidate = dirname(candidate)) {
    if (plugNPlayFiles.some((file) => fileExistsSync(joinPath(candidate, file)))) return candidate
    if (dirname(candidate) === candidate) return undefined
  }
}

/**
 * The folder that a Yarn project's `.yarnrc.yml` file names in its `pnpUnpluggedFolder` setting: the value of the
 * top-level key, without a comment or quotes, resolved from the project's root folder.
 *
 * @param projectDirectory - The project's root folder.
 * @returns The folder, or undefined when the file doesn't set it or can't be read.
 */
function configuredUnpluggedFolder(projectDirectory: string): string | undefined {
  let configuration: string
  try {
    configuration = readFileSync(joinPath(projectDirectory, '.yarnrc.yml')).toString()
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
  const value = unpluggedFolderSettingPattern
    .exec(configuration)?.[1]
    ?.replace(/(?:^|\s)#.*$/, '')
    .trim()
    .replace(/^(["'])(.*)\1$/, '$2')
  return value ? resolvePath(projectDirectory, value) : undefined
}

/**
 * Normalizes paths, and adds the real path of each one that exists: through symbolic links, such as the links of
 * pnpm's `node_modules` folders, the same folder has several paths.
 *
 * @param paths - The paths.
 * @returns The normalized paths and their real paths, each once.
 */
function withRealPaths(paths: string[]): string[] {
  const realPaths = paths.flatMap((path) => {
    try {
      return [realpathSync.native(path)]
      // eslint-disable-next-line no-catch-all/no-catch-all
    } catch {
      return []
    }
  })
  return [...new Set([...paths, ...realPaths].map(normalizePath))]
}

// The temporary installs of package runners: npx and `npm exec` (`_npx/<hash>`), pnpm dlx (`dlx/<hash>/<id>`, or
// `dlx-<pid>` in older versions), yarn dlx (`dlx-<pid>`) and bunx (`bunx-<uid>-<package>` on Windows and before Bun 1.5,
// otherwise `.bunx-<uid>/<package>` in Bun's cache, wherever `BUN_INSTALL_CACHE_DIR` puts it, or in the temporary
// folder), each holding the package in its `node_modules`. The launcher of `@shopify/cli` keeps a copy of this rule.
export const packageRunnerPattern =
  /\/(?:_npx\/[\da-f]+|dlx\/[\da-z]+\/[^/]+|dlx-\d+|(?:bunx-\d+-|\.bunx-\d+\/)(?:@[^/]+\/)?[^/]+)\/node_modules\//

// The layout of the store of pnpm 11 and later, from which its `dlx` runs a package.
export const pnpmStorePattern = /\/v\d+\/links\/@[^/]*\/[^/]+\/\d[^/]*\/[\da-f]+\/node_modules\//

// The folders that show which package manager installed a global CLI, matched as whole folder names.
export const packageManagerFolders = {
  // Its home folder and the `.pnpm` folder of pnpm 10 and earlier, or the layout of the store of later versions,
  // `<store>/v<n>/links/@<scope>/<name>/<version>/<hash>/node_modules`, whatever the store's folder is called.
  pnpm: /(?:^|\/)\.?pnpm(?:\/|$)|\/v\d+\/links\/@[^/]*\/[^/]+\/\d[^/]*\/[\da-f]+\/node_modules(?:\/|$)/,
  yarn: /(?:^|\/)\.?yarn(?:\/|$)/,
  // A folder named `.bun` or `bun`, or the layout of Bun's global folder, wherever Bun is installed.
  bun: /(?:^|\/)\.?bun(?:\/|$)|\/install\/global\/node_modules(?:\/|$)/,
}

/**
 * Whether the CLI runs from a package runner's temporary install, as `npx`, `npm exec`,
 * `pnpm dlx`, `yarn dlx` and `bunx` make, or from pnpm's store, where the `dlx` of pnpm 11 and
 * later runs packages. Upgrading a global installation from there would install a CLI that the
 * user never installed.
 *
 * @param scriptPath - The path of the running CLI script as it was run, `process.argv[1]`. Not its real path: a global
 * installation of pnpm 11 or later runs from a link outside pnpm's store, but its real path is in the store.
 * @returns True when the script runs from a package runner's temporary install.
 */
export function runsFromPackageRunner(scriptPath: string): boolean {
  const path = normalizePath(scriptPath)
  return packageRunnerPattern.test(path) || pnpmStorePattern.test(path)
}

/**
 * Whether a path runs through a folder of a package manager that installs global packages, compared by whole folder
 * names, so that a folder whose name only holds the package manager's name, such as `ubuntu`, doesn't count. The
 * launcher of `@shopify/cli` recognizes pnpm by the same folders.
 *
 * @param path - A path of the global CLI, such as its script or the link to it.
 * @param packageManager - The package manager.
 * @returns True when the path runs through one of the package manager's folders.
 */
export function pathNamesPackageManager(path: string, packageManager: keyof typeof packageManagerFolders): boolean {
  return packageManagerFolders[packageManager].test(normalizePath(path).toLowerCase())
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
