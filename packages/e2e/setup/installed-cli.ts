/* eslint-disable no-restricted-imports */
import {AuthSetupError} from './auth-diagnostics.js'
import {execa} from 'execa'
import * as fs from 'fs'
import * as path from 'path'

/**
 * An installed CLI upgrades itself after any command run without CI when a newer release of its major
 * is cached, which would replace the CLI under test. The login and the `app dev` specs clear CI, so
 * global auth turns auto-upgrade off for the whole run.
 */

interface InstalledCliOptions {
  /** The installed CLI's `bin/run.js`. */
  cliBin: string
  processEnv: NodeJS.ProcessEnv
  /** Exists while a developer's own setting is off for a run and has to be turned back on. */
  restorePath: string
}

/**
 * Whether the CLI's config lives in the run's own directories. env-paths reads XDG_CONFIG_HOME only on
 * Linux; on macOS and Windows the CLI's config is the user's own.
 */
export function cliConfigIsIsolated(platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'linux'
}

/** The reason for a failed installed-CLI command: the command and its exit code, never its output. */
export function installedCliFailureReason(command: string, error: unknown): string {
  const exitCode = typeof error === 'object' && error !== null ? (error as {exitCode?: unknown}).exitCode : undefined
  return typeof exitCode === 'number' ? `${command}-exit-${exitCode}` : `${command}-failed`
}

async function runInstalledCli(
  {cliBin, processEnv}: Pick<InstalledCliOptions, 'cliBin' | 'processEnv'>,
  args: string[],
  command: string,
): Promise<string> {
  try {
    const {stdout} = await execa('node', [cliBin, ...args], {env: processEnv})
    return stdout
  } catch (error) {
    throw new AuthSetupError('installed-cli', installedCliFailureReason(command, error))
  }
}

/** Reads `config autoupgrade status --json`, which prints `{"enabled": <boolean>}`. */
export function parseAutoUpgradeEnabled(stdout: string): boolean {
  const match = /"enabled"\s*:\s*(true|false)/.exec(stdout)
  if (!match) throw new AuthSetupError('installed-cli', 'autoupgrade-status-unreadable')
  return match[1] === 'true'
}

/**
 * Turns the installed CLI's auto-upgrade off. Where the config is the developer's own and the setting
 * is on, it first leaves a marker so `restoreInstalledCliAutoUpgrade` turns it back on after the run.
 * A marker left by an interrupted run already records the setting from before it.
 */
export async function disableInstalledCliAutoUpgrade({
  platform = process.platform,
  ...options
}: InstalledCliOptions & {platform?: NodeJS.Platform}): Promise<void> {
  if (!cliConfigIsIsolated(platform) && !fs.existsSync(options.restorePath)) {
    const status = await runInstalledCli(options, ['config', 'autoupgrade', 'status', '--json'], 'autoupgrade-status')
    if (parseAutoUpgradeEnabled(status)) {
      fs.mkdirSync(path.dirname(options.restorePath), {recursive: true})
      fs.writeFileSync(options.restorePath, '')
    }
  }
  await runInstalledCli(options, ['config', 'autoupgrade', 'off'], 'autoupgrade-off')
}

/** Turns the installed CLI's auto-upgrade back on if `disableInstalledCliAutoUpgrade` left a marker. */
export async function restoreInstalledCliAutoUpgrade(options: InstalledCliOptions): Promise<void> {
  if (!fs.existsSync(options.restorePath)) return
  // With CI unset, the command's own postrun would upgrade the CLI as soon as the setting is on.
  await runInstalledCli(
    {...options, processEnv: {...options.processEnv, CI: '1'}},
    ['config', 'autoupgrade', 'on'],
    'autoupgrade-on',
  )
  fs.rmSync(options.restorePath, {force: true})
}
