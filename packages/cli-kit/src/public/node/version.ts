import {captureOutput, exec} from './system.js'
import {getHomebrewCLIFormula} from './is-global.js'
import which from 'which'
import {satisfies, SemVer, valid} from 'semver'

const homebrewRefreshTimeoutMs = 30 * 1000

/**
 * Returns the version of the local dependency of the CLI if it's installed in the provided directory.
 *
 * @param directory - Path of the project to look for the dependency.
 * @returns The CLI version or undefined if the dependency is not installed.
 */
export async function localCLIVersion(directory: string): Promise<string | undefined> {
  try {
    const output = await captureOutput('npm', ['list', '@shopify/cli'], {cwd: directory})
    return output.match(/@shopify\/cli@([\w.-]*)/)?.[1]
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

/**
 * Returns the version of the globally installed CLI, only if it's greater than 3.59.0 (when the global CLI was introduced).
 * That's the version the package manager installed, even when its launcher would run a newer copy that the CLI
 * installed for itself.
 *
 * @param binary - The CLI command to locate and run.
 * @returns The version of the CLI if it is globally installed or undefined.
 */
export async function globalCLIVersion(binary = 'shopify'): Promise<string | undefined> {
  try {
    const env = {...process.env, SHOPIFY_CLI_NO_ANALYTICS: '1', SHOPIFY_CLI_NO_AUTO_UPGRADE: '1'}
    // Both execa and which find the project dependency. We need to exclude it.
    const shopifyBinaries = which.sync(binary, {all: true}).filter((path) => !path.includes('node_modules'))
    if (!shopifyBinaries[0]) return undefined
    const output = await captureOutput(shopifyBinaries[0], [], {env})
    const versionMatch = output.match(/@shopify\/cli\/([^\s]+)/)
    if (versionMatch && versionMatch[1]) {
      const version = versionMatch[1]
      if (satisfies(version, `>=3.59.0`) || isPreReleaseVersion(version)) {
        return version
      }
    }
    return undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

/**
 * Refreshes Homebrew metadata and returns the stable version of the running CLI's formula.
 *
 * @returns The available version, or undefined when the refresh fails or takes too long, or the formula cannot be read.
 */
export async function availableHomebrewCLIVersion(): Promise<string | undefined> {
  try {
    const options = {env: {HOMEBREW_NO_AUTO_UPDATE: '1'}}
    // The automatic upgrade hook waits for this refresh without showing output, so it must end.
    const refreshTimeout = AbortSignal.timeout(homebrewRefreshTimeoutMs)
    await exec('brew', ['update', '--quiet'], {...options, signal: refreshTimeout})
    if (refreshTimeout.aborted) return undefined
    const output = await captureOutput('brew', ['info', '--json=v2', getHomebrewCLIFormula()], options)
    const info: {formulae?: {versions?: {stable?: string}}[]} = JSON.parse(output)
    const version = info.formulae?.[0]?.versions?.stable
    return valid(version) ?? undefined
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

/**
 * Returns true if the given version is a pre-release version.
 * Meaning is a `nightly`, `snapshot`, or `experimental` version.
 *
 * @param version - The version to check.
 * @returns True if the version is a pre-release version.
 */
export function isPreReleaseVersion(version: string): boolean {
  return version.startsWith('0.0.0')
}

/**
 * Checks if there is a major version change between two versions.
 * Pre-release versions (0.0.0-*) are treated as not having a major version change.
 *
 * @param currentVersion - The current version.
 * @param newerVersion - The newer version to compare against.
 * @returns True if there is a major version change.
 */
export function isMajorVersionChange(currentVersion: string, newerVersion: string): boolean {
  if (isPreReleaseVersion(currentVersion) || isPreReleaseVersion(newerVersion)) return false
  const currentSemVer = new SemVer(currentVersion)
  const newerSemVer = new SemVer(newerVersion)
  return currentSemVer.major !== newerSemVer.major
}
