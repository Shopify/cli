import {runsUnattended} from './unattended.js'
import {isTerminalInteractive} from '../../../public/node/context/local.js'
import {isCI} from '../../../public/node/system.js'
import {beforeEach, describe, expect, test, vi} from 'vitest'

vi.mock('../../../public/node/context/local.js')
vi.mock('../../../public/node/system.js')

describe('runsUnattended', () => {
  beforeEach(() => {
    vi.mocked(isCI).mockReturnValue(false)
    vi.mocked(isTerminalInteractive).mockReturnValue(true)
  })

  test('returns false in an interactive terminal outside CI', () => {
    expect(runsUnattended({})).toBe(false)
  })

  test('returns true when CI is set', () => {
    vi.mocked(isCI).mockReturnValue(true)

    expect(runsUnattended({})).toBe(true)
  })

  test.each([
    ['Azure Pipelines', {TF_BUILD: 'True'}],
    ['Jenkins', {JENKINS_URL: 'https://jenkins.example.com/'}],
    ['TeamCity', {TEAMCITY_VERSION: '2025.11'}],
    ['AWS CodeBuild', {CODEBUILD_BUILD_ID: 'project:1'}],
    ['Bamboo', {bamboo_buildKey: 'PROJ-PLAN-JOB1'}],
  ])('returns true in %s, which does not set CI', (_system, env) => {
    expect(runsUnattended(env)).toBe(true)
  })

  test('returns true without an interactive terminal, as in scripts, pipes and AI agents', () => {
    vi.mocked(isTerminalInteractive).mockReturnValue(false)

    expect(runsUnattended({})).toBe(true)
  })
})
