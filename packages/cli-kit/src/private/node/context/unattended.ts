import {isSet} from './utilities.js'
import {isTerminalInteractive} from '../../../public/node/context/local.js'
import {isCI} from '../../../public/node/system.js'

// CI systems that don't set `CI`: Azure Pipelines, Jenkins, TeamCity, AWS CodeBuild and Bamboo.
const ciEnvironmentVariables = ['TF_BUILD', 'JENKINS_URL', 'TEAMCITY_VERSION', 'CODEBUILD_BUILD_ID', 'bamboo_buildKey']

/**
 * Whether the CLI runs unattended: in a CI system, or without an interactive terminal, as in scripts, pipes and AI
 * agents. The CLI then neither upgrades itself nor shows update notices and notifications: an upgrade would change a
 * build from one day to the next, and their output would mix with output that other programs read.
 *
 * @param env - The environment variables of the current process.
 * @returns True when the CLI runs unattended.
 */
export function runsUnattended(env = process.env): boolean {
  return isCI() || ciEnvironmentVariables.some((name) => isSet(env[name])) || !isTerminalInteractive()
}
