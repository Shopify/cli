/**
 * Decides which version of the CLI runs: the one the package manager installed, or a newer installed copy.
 */
import {
  autoUpgradeOffFile,
  cliPackageDirectory,
  installsDirectory,
  isQuarantined,
  privateRealPath,
  readInstallRecord,
  readPointer,
  versionDirectory,
  type InstallPointer,
} from './installs.js'
import {compareVersions, isReleaseVersion, majorVersion, satisfiesComparatorSets} from './versions.js'
import {isTruthy} from '@shopify/cli-kit/node/context/utilities'
import {dirname, isSubpath, joinPath, normalizePath, resolvePath, sniffForPath} from '@shopify/cli-kit/node/path'
import {existsSync, readdirSync, readFileSync, realpathSync} from 'node:fs'

/** Runs the version that the package manager installed, ignoring installed copies of newer versions, as auto-upgrade off does. */
const noAutoUpgradeEnvironmentVariable = 'SHOPIFY_CLI_NO_AUTO_UPGRADE'

// CI systems that may not set `CI`, or set it to a value that isn't a usual truthy one: Azure Pipelines, Jenkins,
// TeamCity, AWS CodeBuild, Bamboo, AppVeyor, Google Cloud Build and GoCD. cli-kit's runsInCI checks the same ones.
export const ciEnvironmentVariables = [
  'TF_BUILD',
  'JENKINS_URL',
  'TEAMCITY_VERSION',
  'CODEBUILD_BUILD_ID',
  'bamboo_buildKey',
  'APPVEYOR',
  'BUILDER_OUTPUT',
  'GO_PIPELINE_LABEL',
]

// Values of `CI` that say it isn't CI. Any other value, such as `True` or `woodpecker`, says it is.
export const notCIValues = ['0', 'false', 'no']

// The temporary installs of package runners: npx (`_npx/<hash>`), pnpm dlx (`dlx/<hash>/<id>`, or `dlx-<pid>` in older
// versions), yarn dlx (`dlx-<pid>`) and bunx (`bunx-<uid>-<package>` on Windows and before Bun 1.5, otherwise
// `.bunx-<uid>/<package>` in Bun's cache, wherever `BUN_INSTALL_CACHE_DIR` puts it, or in the temporary folder), each
// holding the package in its `node_modules`. cli-kit's runsFromPackageRunner recognizes the same ones.
export const packageRunnerPattern =
  /\/(?:_npx\/[\da-f]+|dlx\/[\da-z]+\/[^/]+|dlx-\d+|(?:bunx-\d+-|\.bunx-\d+\/)(?:@[^/]+\/)?[^/]+)\/node_modules\//

// The layout of the store of pnpm 11 and later, from which its `dlx` runs a package.
export const pnpmStorePattern = /\/v\d+\/links\/@[^/]*\/[^/]+\/\d[^/]*\/[\da-f]+\/node_modules\//

// The configuration files of an app, `shopify.app.toml` or `shopify.app.<name>.toml`, and of a Hydrogen project.
// cli-kit's getProjectDir looks for the same files.
const projectFilePattern = /^(?:shopify\.app(?:\..*)?\.toml|hydrogen\.config\.[jt]s)$/

// The files that Yarn Plug'n'Play writes in a project's root folder: `.pnp.cjs`, or `.pnp.js` before Yarn 3.
const plugNPlayFiles = ['.pnp.cjs', '.pnp.js']

// The top-level key of a `.yarnrc.yml` file that names the folder that Yarn unplugs packages into instead of
// `.yarn/unplugged`, and the rest of its line.
const unpluggedFolderSettingPattern = /^pnpUnpluggedFolder:(.*)$/m

type InstalledOnlyReason = 'opted-out' | 'turned-off' | 'ci' | 'pre-release' | 'package-runner' | 'project-dependency'

interface LaunchSituation {
  /** The version that the package manager installed. */
  installedVersion: string
  /** The path of the launcher script that runs. */
  launcherPath: string
  argv: string[]
  env: NodeJS.ProcessEnv
  /** The process's current folder. */
  workingDirectory: string
}

/**
 * Says why the installed version must run even if a newer copy is installed, or undefined when a newer copy may run.
 * Copies are for installations that the CLI upgrades itself: global installations outside CI. A project's dependency
 * and a package runner's temporary install run exactly the version that the project or the user asked for.
 *
 * @param situation - The version, paths, arguments and environment of this launch.
 * @returns The reason, or undefined.
 */
export function installedOnlyReason(situation: LaunchSituation): InstalledOnlyReason | undefined {
  const {installedVersion, launcherPath, argv, env, workingDirectory} = situation
  if (isTruthy(env[noAutoUpgradeEnvironmentVariable])) return 'opted-out'
  if (existsSync(autoUpgradeOffFile(installsDirectory(env)))) return 'turned-off'
  if (runsInCI(env)) return 'ci'
  if (!isReleaseVersion(installedVersion)) return 'pre-release'

  const scriptPaths = withRealPaths([argv[1], launcherPath].filter((path): path is string => Boolean(path)))
  if (scriptPaths.some(runsFromPackageRunner) || runsFromPnpmStore(argv[1])) return 'package-runner'

  // Commands read their --path flag from SHOPIFY_FLAG_PATH too, and resolve it from the process's folder. An npm
  // script runs in its project's folder and names the folder it started from in INIT_CWD.
  const pathFlag = sniffForPath(argv) ?? env.SHOPIFY_FLAG_PATH?.trim()
  const initialDirectory = env.INIT_CWD?.trim()
  const projectDirectories = withRealPaths([
    workingDirectory,
    ...(initialDirectory ? [resolvePath(workingDirectory, initialDirectory)] : []),
    ...(pathFlag ? [resolvePath(workingDirectory, pathFlag)] : []),
  ])
  const isProjectDependency = scriptPaths.some(
    (scriptPath) =>
      runsFromPlugNPlayArchive(scriptPath) ||
      dependencyRoots(scriptPath).some((root) =>
        projectDirectories.some((projectDirectory) => isSubpath(root, projectDirectory)),
      ),
  )
  if (isProjectDependency) return 'project-dependency'

  // As in cli-kit: the folder of a --path argument, not of SHOPIFY_FLAG_PATH, or else INIT_CWD or the process's folder.
  const commandDirectory = resolvePath(workingDirectory, sniffForPath(argv) ?? initialDirectory ?? workingDirectory)
  return runsFromAppOrHydrogenProject(scriptPaths, commandDirectory) ? 'project-dependency' : undefined
}

/**
 * Whether a CI system runs the CLI: `CI` has a value other than a false one, or a CI system that may not set it, or not
 * to a usual truthy value, says so in its own variable.
 *
 * @param env - The environment variables.
 * @returns True in CI.
 */
function runsInCI(env: NodeJS.ProcessEnv): boolean {
  const ci = env.CI?.trim().toLowerCase()
  if (ci && !notCIValues.includes(ci)) return true
  return ciEnvironmentVariables.some((name) => Boolean(env[name]?.trim()))
}

/** An installed copy of a newer version that may run. */
export interface InstalledCopy {
  version: string
  /** The folder of the installed version. */
  directory: string
  /** The folder of its `@shopify/cli` package. */
  cliDirectory: string
}

interface CopySearch {
  platformDirectory: string
  installedVersion: string
  nodeVersion: string
}

/**
 * The installed copies that may run, best first: the current version of the installed version's major and the one
 * before it, when they're newer than the installed version, complete, not quarantined, and support the running Node.
 * A newer version that the package manager installs wins over older copies, and a copy never runs in another major.
 * There are none when another user could change the folder of copies.
 *
 * @param search - Where copies are installed, the installed version and the running Node's version.
 * @returns The copies, possibly none, in the real path of the folder of copies.
 */
export function installedCopies({platformDirectory, installedVersion, nodeVersion}: CopySearch): InstalledCopy[] {
  const realPlatformDirectory = privateRealPath(platformDirectory)
  if (!realPlatformDirectory) return []
  const pointer: InstallPointer | undefined = readPointer(realPlatformDirectory, majorVersion(installedVersion))
  if (!pointer) return []
  const candidates = [pointer.version, pointer.previous].filter((version): version is string => Boolean(version))
  return [...new Set(candidates)]
    .filter(
      (version) =>
        majorVersion(version) === majorVersion(installedVersion) && compareVersions(version, installedVersion) > 0,
    )
    .map((version) => {
      const directory = versionDirectory(realPlatformDirectory, version)
      return {version, directory, cliDirectory: cliPackageDirectory(directory)}
    })
    .filter((copy) => isUsable(copy, nodeVersion))
}

function isUsable(copy: InstalledCopy, nodeVersion: string): boolean {
  const record = readInstallRecord(copy.directory)
  if (record?.version !== copy.version) return false
  if (record.node && !satisfiesComparatorSets(nodeVersion, record.node)) return false
  if (isQuarantined(copy.directory)) return false
  return existsSync(joinPath(copy.cliDirectory, 'dist', 'launcher.js'))
}

/**
 * The folders whose dependencies a script runs from: each folder that holds a `node_modules` folder on the script's
 * path, or the folders of a Yarn project's `.yarn` folder that hold packages, and the Yarn Plug'n'Play project that
 * unplugs the script into a folder that the project configures. Yarn 1 keeps the links to its global packages in
 * `~/.yarn/bin`, which isn't a project's.
 *
 * @param scriptPath - A normalized script path.
 * @returns The folders that hold dependency folders, outermost first, then the Yarn project.
 */
function dependencyRoots(scriptPath: string): string[] {
  const roots: string[] = []
  const segmentPattern = /\/(?:node_modules|\.yarn\/(?:cache|unplugged|__virtual__))\//g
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
 * `.yarnrc.yml` file that holds it, and allows an absolute path. cli-kit's runsAsProjectDependency applies the same
 * rule.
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
    if (plugNPlayFiles.some((file) => existsSync(joinPath(candidate, file)))) return candidate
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
    configuration = readFileSync(joinPath(projectDirectory, '.yarnrc.yml'), 'utf8')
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
 * Normalizes paths, and adds the real path of each one that exists: through symbolic links, such as a link to a
 * project, the same folder has several paths.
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

function runsFromPackageRunner(scriptPath: string): boolean {
  return packageRunnerPattern.test(scriptPath)
}

/**
 * Whether the `dlx` of pnpm 11 or later runs the script: it runs a package straight from pnpm's store. Only the script
 * as it was run tells it from a global installation, which runs from a link outside the store, whose real path is in
 * the store.
 *
 * @param scriptPath - The path of the script as it was run, `process.argv[1]`.
 * @returns True for a script in pnpm's store.
 */
function runsFromPnpmStore(scriptPath: string | undefined): boolean {
  return scriptPath !== undefined && pnpmStorePattern.test(normalizePath(scriptPath))
}

/**
 * Whether a script runs from a package in a Yarn Plug'n'Play archive. Yarn installs packages that way only for a
 * project, though the archive can be in Yarn's shared cache, outside the project.
 *
 * @param scriptPath - A normalized script path.
 * @returns True for a script in such an archive.
 */
function runsFromPlugNPlayArchive(scriptPath: string): boolean {
  return /\.zip\/node_modules\//.test(scriptPath)
}

/**
 * Whether a script is inside the app or Hydrogen project that holds a folder. Yarn Plug'n'Play can unplug a project's
 * packages into a folder that the project configures, such as `vendor/unplugged`, which {@link dependencyRoots}
 * recognizes only when the `.yarnrc.yml` file of the project's root folder names it. Only app and Hydrogen projects
 * count: a global installation can be inside the home folder, which can hold a package.json. cli-kit's
 * currentProcessIsGlobal applies the same rule.
 *
 * @param scriptPaths - The normalized script paths, with their real paths.
 * @param directory - The folder whose project counts.
 * @returns True when a script is inside the project, by the project's path or its real path.
 */
function runsFromAppOrHydrogenProject(scriptPaths: string[], directory: string): boolean {
  const projectDirectory = appOrHydrogenProjectDirectory(directory)
  if (projectDirectory === undefined) return false
  return withRealPaths([projectDirectory]).some((projectPath) =>
    scriptPaths.some((scriptPath) => isSubpath(projectPath, scriptPath)),
  )
}

/**
 * The app or Hydrogen project that holds a folder: the nearest folder, from the folder up, that holds one of its
 * configuration files. cli-kit's getProjectDir finds the same folder.
 *
 * @param directory - A normalized absolute folder.
 * @returns The project's folder, or undefined when there's none or a folder can't be read.
 */
function appOrHydrogenProjectDirectory(directory: string): string | undefined {
  try {
    for (let candidate = directory; ; candidate = dirname(candidate)) {
      if (readdirSync(candidate).some((name) => projectFilePattern.test(name))) return candidate
      if (dirname(candidate) === candidate) return undefined
    }
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}
