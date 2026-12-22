import {ciEnvironmentVariables, notCIValues, runsInCI, runsUnattended} from './unattended.js'
import {isTerminalInteractive} from '../../../public/node/context/local.js'
import {beforeEach, describe, expect, test, vi} from 'vitest'

vi.mock('../../../public/node/context/local.js')

describe('runsUnattended', () => {
  beforeEach(() => {
    vi.mocked(isTerminalInteractive).mockReturnValue(true)
  })

  test('returns false in an interactive terminal outside CI', () => {
    expect(runsUnattended({})).toBe(false)
  })

  test('returns true in CI, as the environment it gets says', () => {
    expect(runsUnattended({CI: 'true'})).toBe(true)
    expect(runsUnattended({CI: 'True'})).toBe(true)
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

describe('runsInCI', () => {
  test.each([
    ['CI=true', {CI: 'true'}],
    ['CI=1', {CI: '1'}],
    ['CI=True, as AppVeyor sets it', {CI: 'True'}],
    ['CI=woodpecker, as Woodpecker sets it', {CI: 'woodpecker'}],
    ['AppVeyor', {APPVEYOR: 'True'}],
    ['Google Cloud Build, which does not set CI', {BUILDER_OUTPUT: '/builder/outputs'}],
    ['GoCD, which does not set CI', {GO_PIPELINE_LABEL: '42'}],
  ])('returns true for %s', (_case, env) => {
    expect(runsInCI(env)).toBe(true)
  })

  test.each([
    ['CI=false', {CI: 'false'}],
    ['CI=FALSE', {CI: 'FALSE'}],
    ['CI=0', {CI: '0'}],
    ['CI=no', {CI: 'no'}],
    ['an empty CI', {CI: ''}],
    ['blank variables', {CI: ' ', JENKINS_URL: ' '}],
    ['no CI variables', {}],
  ])('returns false for %s', (_case, env) => {
    expect(runsInCI(env)).toBe(false)
  })

  test.each(ciEnvironmentVariables)('returns true when %s is set, without CI', (name) => {
    expect(runsInCI({[name]: 'x'})).toBe(true)
  })

  test.each(notCIValues)('returns false for CI=%s, also in capitals', (value) => {
    expect(runsInCI({CI: value})).toBe(false)
    expect(runsInCI({CI: value.toUpperCase()})).toBe(false)
  })
})
