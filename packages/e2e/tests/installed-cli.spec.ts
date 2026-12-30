/* eslint-disable no-restricted-imports */
import {
  cliConfigIsIsolated,
  disableInstalledCliAutoUpgrade,
  installedCliFailureReason,
  parseAutoUpgradeEnabled,
  restoreInstalledCliAutoUpgrade,
} from '../setup/installed-cli.js'
import {AuthSetupError} from '../setup/auth-diagnostics.js'
import {expect, test} from '@playwright/test'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

/** A stand-in for an installed CLI's `bin/run.js` that keeps its auto-upgrade setting in a file. */
const STAND_IN_CLI = `
import * as fs from 'fs'
const args = process.argv.slice(2)
fs.appendFileSync(process.env.STAND_IN_LOG, JSON.stringify({args, ci: process.env.CI ?? null}) + '\\n')
const command = args.join(' ')
if (command === process.env.STAND_IN_FAIL_COMMAND) {
  process.stderr.write('token=output-that-must-not-leak\\n')
  process.exit(Number(process.env.STAND_IN_EXIT_CODE))
}
const state = JSON.parse(fs.readFileSync(process.env.STAND_IN_STATE, 'utf8'))
if (command === 'config autoupgrade status --json') {
  process.stdout.write(JSON.stringify({enabled: state.enabled}) + '\\n')
} else if (command === 'config autoupgrade off' || command === 'config autoupgrade on') {
  fs.writeFileSync(process.env.STAND_IN_STATE, JSON.stringify({enabled: command.endsWith('on')}))
} else {
  process.exit(64)
}
`

function standInCli({
  enabled,
  failCommand = '',
  exitCode = 1,
}: {
  enabled: boolean
  failCommand?: string
  exitCode?: number
}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-installed-cli-'))
  const cliBin = path.join(directory, 'run.mjs')
  const statePath = path.join(directory, 'state.json')
  const logPath = path.join(directory, 'calls.log')
  fs.writeFileSync(cliBin, STAND_IN_CLI)
  fs.writeFileSync(statePath, JSON.stringify({enabled}))
  fs.writeFileSync(logPath, '')
  return {
    directory,
    options: {
      cliBin,
      restorePath: path.join(directory, '.e2e-tmp', 'restore-installed-cli-autoupgrade'),
      processEnv: {
        ...process.env,
        CI: '1',
        STAND_IN_STATE: statePath,
        STAND_IN_LOG: logPath,
        STAND_IN_FAIL_COMMAND: failCommand,
        STAND_IN_EXIT_CODE: String(exitCode),
      },
    },
    calls: (): {args: string[]; ci: string | null}[] =>
      fs
        .readFileSync(logPath, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line)),
    enabled: (): boolean => JSON.parse(fs.readFileSync(statePath, 'utf8')).enabled,
  }
}

const statusCall = ['config', 'autoupgrade', 'status', '--json']
const offCall = ['config', 'autoupgrade', 'off']
const onCall = ['config', 'autoupgrade', 'on']

test.describe('installed CLI auto-upgrade', () => {
  test('only Linux keeps the CLI config in the run directories', () => {
    expect(cliConfigIsIsolated('linux')).toBe(true)
    expect(cliConfigIsIsolated('darwin')).toBe(false)
    expect(cliConfigIsIsolated('win32')).toBe(false)
  })

  test('turns auto-upgrade off without reading it where the config is isolated', async () => {
    const cli = standInCli({enabled: true})
    try {
      await disableInstalledCliAutoUpgrade({...cli.options, platform: 'linux'})

      expect(cli.calls().map((call) => call.args)).toEqual([offCall])
      expect(cli.enabled()).toBe(false)
      expect(fs.existsSync(cli.options.restorePath)).toBe(false)
    } finally {
      fs.rmSync(cli.directory, {recursive: true, force: true})
    }
  })

  test("turns a developer's setting back on after the run, with CI set", async () => {
    const cli = standInCli({enabled: true})
    // The login and the app dev specs clear CI; turning the setting on must not upgrade the CLI there and then.
    const options = {...cli.options, processEnv: {...cli.options.processEnv, CI: ''}}
    try {
      await disableInstalledCliAutoUpgrade({...options, platform: 'darwin'})

      expect(cli.calls().map((call) => call.args)).toEqual([statusCall, offCall])
      expect(cli.enabled()).toBe(false)
      expect(fs.existsSync(options.restorePath)).toBe(true)

      await restoreInstalledCliAutoUpgrade(options)

      expect(cli.calls().at(-1)).toEqual({args: onCall, ci: '1'})
      expect(cli.enabled()).toBe(true)
      expect(fs.existsSync(options.restorePath)).toBe(false)
    } finally {
      fs.rmSync(cli.directory, {recursive: true, force: true})
    }
  })

  test('leaves a setting that was already off alone', async () => {
    const cli = standInCli({enabled: false})
    try {
      await disableInstalledCliAutoUpgrade({...cli.options, platform: 'win32'})
      await restoreInstalledCliAutoUpgrade(cli.options)

      expect(cli.calls().map((call) => call.args)).toEqual([statusCall, offCall])
      expect(cli.enabled()).toBe(false)
      expect(fs.existsSync(cli.options.restorePath)).toBe(false)
    } finally {
      fs.rmSync(cli.directory, {recursive: true, force: true})
    }
  })

  test('keeps the setting from before an interrupted run', async () => {
    // The interrupted run turned the setting off and never got to turn it back on.
    const cli = standInCli({enabled: false})
    fs.mkdirSync(path.dirname(cli.options.restorePath), {recursive: true})
    fs.writeFileSync(cli.options.restorePath, '')
    try {
      await disableInstalledCliAutoUpgrade({...cli.options, platform: 'darwin'})

      expect(cli.calls().map((call) => call.args)).toEqual([offCall])
      expect(fs.existsSync(cli.options.restorePath)).toBe(true)

      await restoreInstalledCliAutoUpgrade(cli.options)

      expect(cli.enabled()).toBe(true)
      expect(fs.existsSync(cli.options.restorePath)).toBe(false)
    } finally {
      fs.rmSync(cli.directory, {recursive: true, force: true})
    }
  })

  test('reports a failing installed CLI by its command and exit code, never its output', async () => {
    const cli = standInCli({enabled: true, failCommand: offCall.join(' '), exitCode: 3})
    try {
      const error = await disableInstalledCliAutoUpgrade({...cli.options, platform: 'linux'}).catch((caught) => caught)

      expect(error).toBeInstanceOf(AuthSetupError)
      expect(error).toMatchObject({stage: 'installed-cli', reason: 'autoupgrade-off-exit-3', retryable: false})
      expect(error.message).toBe('[e2e][auth] failed stage=installed-cli reason=autoupgrade-off-exit-3')
    } finally {
      fs.rmSync(cli.directory, {recursive: true, force: true})
    }
  })

  test("stops before turning auto-upgrade off when the setting can't be read", async () => {
    const cli = standInCli({enabled: true, failCommand: statusCall.join(' '), exitCode: 2})
    try {
      const error = await disableInstalledCliAutoUpgrade({...cli.options, platform: 'darwin'}).catch((caught) => caught)

      expect(error).toMatchObject({stage: 'installed-cli', reason: 'autoupgrade-status-exit-2'})
      expect(cli.calls().map((call) => call.args)).toEqual([statusCall])
      expect(cli.enabled()).toBe(true)
      expect(fs.existsSync(cli.options.restorePath)).toBe(false)
    } finally {
      fs.rmSync(cli.directory, {recursive: true, force: true})
    }
  })

  test('names a command that ended without an exit code', () => {
    expect(installedCliFailureReason('autoupgrade-off', new Error('spawn node ENOENT'))).toBe('autoupgrade-off-failed')
    expect(installedCliFailureReason('autoupgrade-on', {exitCode: undefined, signal: 'SIGTERM'})).toBe(
      'autoupgrade-on-failed',
    )
    expect(installedCliFailureReason('autoupgrade-on', undefined)).toBe('autoupgrade-on-failed')
  })

  test('reads the status JSON, and refuses output without it', () => {
    expect(parseAutoUpgradeEnabled('{"enabled":true}')).toBe(true)
    expect(parseAutoUpgradeEnabled('{\n  "enabled": false\n}\n')).toBe(false)
    expect(() => parseAutoUpgradeEnabled('Auto-upgrade is on')).toThrow(
      new AuthSetupError('installed-cli', 'autoupgrade-status-unreadable'),
    )
  })
})
