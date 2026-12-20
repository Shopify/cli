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
import {isSubpath, joinPath, normalizePath, resolvePath, sniffForPath} from '@shopify/cli-kit/node/path'
import {existsSync, realpathSync} from 'node:fs'

/** Runs the version that the package manager installed, ignoring installed copies of newer versions, as auto-upgrade off does. */
const noAutoUpgradeEnvironmentVariable = 'SHOPIFY_CLI_NO_AUTO_UPGRADE'

// CI systems that don't set `CI`: Azure Pipelines, Jenkins, TeamCity, AWS CodeBuild and Bamboo.
const ciEnvironmentVariables = ['TF_BUILD', 'JENKINS_URL', 'TEAMCITY_VERSION', 'CODEBUILD_BUILD_ID', 'bamboo_buildKey']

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
  if (isTruthy(env.CI) || ciEnvironmentVariables.some((name) => Boolean(env[name]?.trim()))) return 'ci'
  if (!isReleaseVersion(installedVersion)) return 'pre-release'

  const scriptPaths = withRealPaths([argv[1], launcherPath].filter((path): path is string => Boolean(path)))
  if (scriptPaths.some(runsFromPackageRunner)) return 'package-runner'

  // Commands read their --path flag from SHOPIFY_FLAG_PATH too, and resolve it from the process's folder. An npm
  // script runs in its project's folder and names the folder it started from in INIT_CWD.
  const pathFlag = sniffForPath(argv) ?? env.SHOPIFY_FLAG_PATH?.trim()
  const initialDirectory = env.INIT_CWD?.trim()
  const projectDirectories = withRealPaths([
    workingDirectory,
    ...(initialDirectory ? [resolvePath(workingDirectory, initialDirectory)] : []),
    ...(pathFlag ? [resolvePath(workingDirectory, pathFlag)] : []),
  ])
  const isProjectDependency = scriptPaths.some((scriptPath) =>
    dependencyRoots(scriptPath).some((root) =>
      projectDirectories.some((projectDirectory) => isSubpath(root, projectDirectory)),
    ),
  )
  return isProjectDependency ? 'project-dependency' : undefined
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
 * The folders whose dependencies a script runs from: each folder that holds a `node_modules` or Yarn `.yarn` folder
 * on the script's path.
 *
 * @param scriptPath - A normalized script path.
 * @returns The folders, outermost first.
 */
function dependencyRoots(scriptPath: string): string[] {
  const roots: string[] = []
  const segmentPattern = /\/(?:node_modules|\.yarn)\//g
  for (let match = segmentPattern.exec(scriptPath); match; match = segmentPattern.exec(scriptPath)) {
    roots.push(scriptPath.slice(0, match.index) || '/')
  }
  return roots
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
  return /\/(?:_npx|dlx|dlx-\d+|bunx-[^/]+)\//.test(scriptPath)
}
