import {isSet} from './utilities.js'
import {isTerminalInteractive} from '../../../public/node/context/local.js'

// CI systems that may not set `CI`, or set it to a value that isn't a usual truthy one: Azure Pipelines, Jenkins,
// TeamCity, AWS CodeBuild, Bamboo, AppVeyor, Google Cloud Build and GoCD.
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

/**
 * Whether the CLI runs unattended: in a CI system, or without an interactive terminal, as in scripts, pipes and AI
 * agents. The CLI then neither upgrades itself nor shows update notices and notifications: an upgrade would change a
 * build from one day to the next, and their output would mix with output that other programs read.
 *
 * @param env - The environment variables of the current process.
 * @returns True when the CLI runs unattended.
 */
export function runsUnattended(env = process.env): boolean {
  return runsInCI(env) || !isTerminalInteractive()
}

/**
 * Whether a CI system runs the CLI: `CI` has a value other than a false one, or a CI system that may not set it, or not
 * to a usual truthy value, says so in its own variable. The launcher of `@shopify/cli` keeps a copy of this rule.
 *
 * @param env - The environment variables of the current process.
 * @returns True in CI.
 */
export function runsInCI(env: NodeJS.ProcessEnv): boolean {
  const ci = env.CI?.trim().toLowerCase()
  if (ci && !notCIValues.includes(ci)) return true
  return ciEnvironmentVariables.some((name) => isSet(env[name]))
}
