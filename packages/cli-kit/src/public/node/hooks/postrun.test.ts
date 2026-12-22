import {autoUpgradeIfNeeded, hook} from './postrun.js'
import {mockAndCaptureOutput, withCapturedStandardStreams} from '../testing/output.js'
import {
  getOutputUpdateCLIReminder,
  hasBlockingAutoUpgradeNotification,
  runCLIUpgrade,
  versionToAutoUpgrade,
  warnIfUpgradeAvailable,
} from '../upgrade.js'
import {isMajorVersionChange, availableHomebrewCLIVersion, globalCLIVersion} from '../version.js'
import {inferPackageManagerForGlobalCLI, getHomebrewCLIFormula, currentProcessIsGlobal} from '../is-global.js'
import {addPublicMetadata} from '../metadata.js'
import {ExternalError} from '../error.js'
import {reportAnalyticsEvent} from '../analytics.js'
import {sendErrorToBugsnag} from '../error-handler.js'
import {inTemporaryDirectory} from '../fs.js'
import {LocalStorage} from '../local-storage.js'
import {exec} from '../system.js'
import {outputResult, outputWarn, unstyled} from '../output.js'
import {commandEventOutputSchema, runWithCommandEventsForCommand} from '../command-events.js'
import {CLI_KIT_VERSION} from '../../common/version.js'
import {runAtMinimumInterval, type ConfSchema} from '../../../private/node/conf-store.js'
import {autoUpgradeNoticeKey, upgradeNoticeInterval, upgradeNoticeKey} from '../../../private/node/constants.js'
import {runsFromPackageRunner} from '../../../private/node/cli-install.js'
import {AnonymousErrorReport} from '../../../private/node/analytics/anonymous-error-report.js'
import {recordJsonOutputChoice} from '../../../private/node/json-output-choice.js'
import {SemVer} from 'semver'
import {describe, expect, test, vi, beforeEach, afterEach} from 'vitest'

vi.mock('../upgrade.js', async (importOriginal) => {
  const actual: any = await importOriginal()
  return {
    ...actual,
    runCLIUpgrade: vi.fn(),
    getOutputUpdateCLIReminder: vi.fn(),
    versionToAutoUpgrade: vi.fn(),
    warnIfUpgradeAvailable: vi.fn().mockResolvedValue(undefined),
    hasBlockingAutoUpgradeNotification: vi.fn().mockResolvedValue(false),
  }
})

vi.mock('../version.js', async (importOriginal) => {
  const actual: any = await importOriginal()
  return {
    ...actual,
    isMajorVersionChange: vi.fn(),
    availableHomebrewCLIVersion: vi.fn(),
    globalCLIVersion: vi.fn(),
  }
})

vi.mock('../system.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../system.js')>()),
  exec: vi.fn(),
}))

vi.mock('../is-global.js', async (importOriginal) => {
  const actual: any = await importOriginal()
  return {
    ...actual,
    inferPackageManagerForGlobalCLI: vi.fn(),
    getHomebrewCLIFormula: vi.fn(),
    currentProcessIsGlobal: vi.fn(() => true),
  }
})

vi.mock('../../../private/node/cli-install.js', () => ({
  runsFromPackageRunner: vi.fn(() => false),
}))

vi.mock('../analytics.js', () => ({
  reportAnalyticsEvent: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../error-handler.js', () => ({
  sendErrorToBugsnag: vi.fn().mockResolvedValue({reported: true}),
}))

vi.mock('./deprecations.js', () => ({
  postrun: vi.fn(),
}))

vi.mock('../metadata.js', async (importOriginal) => {
  const actual: any = await importOriginal()
  return {
    ...actual,
    addPublicMetadata: vi.fn().mockResolvedValue(undefined),
  }
})

// Always execute the task so the rate limit doesn't interfere with tests
vi.mock('../../../private/node/conf-store.js', async (importOriginal) => {
  const actual: any = await importOriginal()
  return {
    ...actual,
    runAtMinimumInterval: vi.fn(async (_key: string, _interval: object, task: () => Promise<void>) => {
      await task()
      return true
    }),
  }
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  mockAndCaptureOutput().clear()
  vi.mocked(addPublicMetadata).mockClear()
  vi.mocked(reportAnalyticsEvent).mockClear()
  vi.mocked(hasBlockingAutoUpgradeNotification).mockResolvedValue(false)
  // A command's choice of JSON output holds for the rest of the process.
  delete (globalThis as {[key: symbol]: unknown})[Symbol.for('shopify.cli.json-output')]
})

describe('postrun hook', () => {
  test('reports the command, with the auto-upgrade decision, before the upgrade replaces the CLI files', async () => {
    const config = {plugins: new Map(), runHook: vi.fn()} as any
    const Command = {id: 'app dev'} as any
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.100.0')
    vi.mocked(isMajorVersionChange).mockReturnValue(false)
    vi.mocked(runCLIUpgrade).mockResolvedValue(undefined)

    await hook.call({} as any, {config, Command} as any)

    expect(runCLIUpgrade).toHaveBeenCalledWith({autoupgrade: true, version: '3.100.0'})
    expect(reportAnalyticsEvent).toHaveBeenCalledWith({config, exitMode: 'ok'})
    expect(vi.mocked(reportAnalyticsEvent).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(runCLIUpgrade).mock.invocationCallOrder[0]!,
    )
    const metadataCalls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
    const acceptedCall = metadataCalls.findIndex((metadata) => 'env_auto_upgrade_accepted' in metadata)
    expect(metadataCalls[acceptedCall]).toEqual({env_auto_upgrade_accepted: true})
    expect(vi.mocked(addPublicMetadata).mock.invocationCallOrder[acceptedCall]!).toBeLessThan(
      vi.mocked(reportAnalyticsEvent).mock.invocationCallOrder[0]!,
    )
  })
})

describe('autoUpgradeIfNeeded', () => {
  test('checks release notices even when no same-major update is available', async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue(undefined)

    await autoUpgradeIfNeeded()

    expect(warnIfUpgradeAvailable).toHaveBeenCalledOnce()
    expect(runCLIUpgrade).not.toHaveBeenCalled()
  })

  test('checks release notices before installing a same-major update', async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.91.0')
    vi.mocked(runCLIUpgrade).mockResolvedValue(undefined)

    await autoUpgradeIfNeeded()

    expect(warnIfUpgradeAvailable).toHaveBeenCalledOnce()
    expect(runCLIUpgrade).toHaveBeenCalledWith({autoupgrade: true, version: '3.91.0'})
    expect(vi.mocked(warnIfUpgradeAvailable).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(runCLIUpgrade).mock.invocationCallOrder[0]!,
    )
  })

  test('checks release notices even when the daily automatic upgrade attempt is skipped', async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.91.0')
    vi.mocked(runAtMinimumInterval).mockResolvedValue(false)

    await autoUpgradeIfNeeded()

    expect(warnIfUpgradeAvailable).toHaveBeenCalledOnce()
    expect(runCLIUpgrade).not.toHaveBeenCalled()
  })

  test('runs the upgrade when versionToAutoUpgrade returns a version', async () => {
    // Given
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.91.0')
    vi.mocked(runCLIUpgrade).mockResolvedValue()

    // When
    await autoUpgradeIfNeeded()

    // Then
    expect(runCLIUpgrade).toHaveBeenCalledWith({autoupgrade: true, version: '3.91.0'})
    expect(availableHomebrewCLIVersion).not.toHaveBeenCalled()
  })

  test('falls back to warning when the upgrade fails', async () => {
    // Given
    const outputMock = mockAndCaptureOutput()
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.91.0')
    vi.mocked(runCLIUpgrade).mockRejectedValue(new Error('upgrade failed'))
    const installReminder = '💡 Version 3.91.0 available! Run `npm install @shopify/cli@latest`'
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue(installReminder)

    // When
    await autoUpgradeIfNeeded()

    // Then
    expect(outputMock.warn()).toMatch(installReminder)
  })

  test('reports a failed upgrade anonymously, with the package manager', async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.91.0')
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(runCLIUpgrade).mockRejectedValue(new Error('upgrade failed'))
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('upgrade reminder')

    await autoUpgradeIfNeeded()

    expect(sendErrorToBugsnag).toHaveBeenCalledOnce()
    const [reported, exitMode] = vi.mocked(sendErrorToBugsnag).mock.calls[0]!
    expect(reported).toBeInstanceOf(AnonymousErrorReport)
    expect(reported).toMatchObject({message: 'Auto-upgrade failed', details: {package_manager: 'npm'}})
    expect(exitMode).toEqual('unexpected_error')
  })

  test('reports the code of a system error that failed the upgrade, without its message', async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.91.0')
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    const failure = Object.assign(new Error("EACCES: permission denied, mkdir '/home/someone/.npm-global/lib'"), {
      code: 'EACCES',
    })
    vi.mocked(runCLIUpgrade).mockRejectedValue(failure)
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('upgrade reminder')

    await autoUpgradeIfNeeded()

    const [reported] = vi.mocked(sendErrorToBugsnag).mock.calls[0]!
    expect(reported).toMatchObject({
      message: 'Auto-upgrade failed',
      details: {package_manager: 'npm', error_code: 'EACCES'},
    })
  })

  test('skips the fallback reminder when the command chose JSON output, and still reports the failure', async () => {
    recordJsonOutputChoice()
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.91.0')
    vi.mocked(runCLIUpgrade).mockRejectedValue(new Error('upgrade failed'))
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('upgrade reminder')

    await autoUpgradeIfNeeded()

    expect(mockAndCaptureOutput().warn()).toBe('')
    expect(mockAndCaptureOutput().debug()).toContain('Auto-upgrade failed: Error: upgrade failed')
    expect(sendErrorToBugsnag).toHaveBeenCalledOnce()
  })

  describe('a successful upgrade', () => {
    /**
     * Sets up the real upgrade to the next minor version, with a stand-in npm that prints its progress to stdout. The
     * stand-in is a real process. Streams that the CLI lets it inherit are the CLI's own stdout and stderr, which the
     * test captures.
     *
     * @returns The version that the upgrade installs.
     */
    async function setUpUpgrade(): Promise<string> {
      const version = new SemVer(CLI_KIT_VERSION).inc('minor').version
      const upgrade = await vi.importActual<typeof import('../upgrade.js')>('../upgrade.js')
      const system = await vi.importActual<typeof import('../system.js')>('../system.js')
      // Tests run with the variable that marks a development build, which doesn't upgrade itself.
      vi.stubEnv('SHOPIFY_CLI_ENV', undefined)
      vi.mocked(runCLIUpgrade).mockImplementation(upgrade.runCLIUpgrade)
      vi.mocked(versionToAutoUpgrade).mockReturnValue(version)
      vi.mocked(isMajorVersionChange).mockReturnValue(false)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
      vi.mocked(globalCLIVersion).mockResolvedValue(version)
      vi.mocked(exec).mockImplementation(async (_command, _args, options) => {
        const inherited = options?.stdio === 'inherit'
        await system.exec(process.execPath, ['-e', "process.stdout.write('added 1 package\\n')"], {
          stdout: inherited ? process.stdout : options?.stdout,
          stderr: inherited ? process.stderr : options?.stderr,
        })
      })
      return version
    }

    test('keeps the JSON result alone on stdout when the command chose JSON output', async () => {
      const version = await setUpUpgrade()

      await withCapturedStandardStreams(async ({stdout, stderr}) => {
        // As in the CLI, the hook runs in the scope that the arguments select, which is text for `-o json`.
        await runWithCommandEventsForCommand(['-o', 'json'], async () => {
          recordJsonOutputChoice()
          outputResult(JSON.stringify({valid: true}))
          await autoUpgradeIfNeeded()
        })

        expect(JSON.parse(stdout())).toEqual({valid: true})
        const events = stderr()
          .trim()
          .split('\n')
          .map((line) => commandEventOutputSchema.validate(JSON.parse(line)))
        expect(events).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              type: 'diagnostic',
              message: expect.stringContaining(`(${CLI_KIT_VERSION} → ${version})`),
            }),
            expect.objectContaining({type: 'diagnostic', message: 'added 1 package\n'}),
            expect.objectContaining({
              type: 'diagnostic',
              message: expect.stringContaining(`You're now on version ${version}.`),
            }),
          ]),
        )
      })
    })

    test('leaves the package manager on the terminal when the command chose text output', async () => {
      const version = await setUpUpgrade()

      await withCapturedStandardStreams(async ({stdout, stderr}) => {
        await runWithCommandEventsForCommand(['-o', 'text'], () => autoUpgradeIfNeeded())

        expect(stdout()).toBe('added 1 package\n')
        expect(unstyled(stderr())).toContain(`You're now on version ${version}.`)
      })
    })
  })

  test("skips a project's local CLI without using up the daily upgrade attempt", async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.91.0')
    vi.mocked(currentProcessIsGlobal).mockReturnValue(false)

    await autoUpgradeIfNeeded()

    expect(runCLIUpgrade).not.toHaveBeenCalled()
    expect(runAtMinimumInterval).not.toHaveBeenCalled()
    expect(hasBlockingAutoUpgradeNotification).not.toHaveBeenCalled()
    const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
    expect(calls).toEqual([{env_auto_upgrade_skipped_reason: 'local_dependency'}])
  })

  test("skips a package runner's temporary install, which has no global CLI to upgrade", async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.91.0')
    vi.mocked(runsFromPackageRunner).mockReturnValue(true)

    await autoUpgradeIfNeeded()

    expect(runCLIUpgrade).not.toHaveBeenCalled()
    expect(runAtMinimumInterval).not.toHaveBeenCalled()
    const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
    expect(calls).toEqual([{env_auto_upgrade_skipped_reason: 'package_runner'}])
  })

  describe('Homebrew', () => {
    beforeEach(async () => {
      const {isMajorVersionChange: actualIsMajorVersionChange} =
        await vi.importActual<typeof import('../version.js')>('../version.js')
      vi.mocked(isMajorVersionChange).mockImplementation(actualIsMajorVersionChange)
      vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('homebrew')
      vi.mocked(getHomebrewCLIFormula).mockReturnValue('shopify-cli')
      vi.mocked(versionToAutoUpgrade).mockReturnValue(new SemVer(CLI_KIT_VERSION).inc('patch').version)
    })

    test('guides unversioned installs to the maintained major when the default formula moves on', async () => {
      const nextMajor = new SemVer(CLI_KIT_VERSION).inc('major').version
      const currentMajor = new SemVer(CLI_KIT_VERSION).major
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(nextMajor)
      vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Major version available')

      await autoUpgradeIfNeeded()

      expect(runCLIUpgrade).not.toHaveBeenCalled()
      expect(mockAndCaptureOutput().warn()).toContain(`brew install shopify-cli@${currentMajor}`)
      expect(mockAndCaptureOutput().warn()).toContain(`shopify${currentMajor}`)
      expect(hasBlockingAutoUpgradeNotification).not.toHaveBeenCalled()
      const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
      expect(calls).toContainEqual(expect.objectContaining({env_auto_upgrade_skipped_reason: 'major_version'}))
    })

    test.each(['shopify-cli', `shopify-cli@${new SemVer(CLI_KIT_VERSION).major}`])(
      "shows the new-major notice for the %s formula in the slot of the upgrade attempt's notices",
      async (formula) => {
        vi.mocked(getHomebrewCLIFormula).mockReturnValue(formula)
        vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(new SemVer(CLI_KIT_VERSION).inc('major').version)
        vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Major version available')

        await autoUpgradeIfNeeded()

        expect(runAtMinimumInterval).toHaveBeenCalledWith(
          autoUpgradeNoticeKey,
          upgradeNoticeInterval,
          expect.any(Function),
        )
        expect(mockAndCaptureOutput().warn()).not.toBe('')
      },
    )

    test('shows the new-major notice after the reminder on the same day, each at most once per interval', async () => {
      await inTemporaryDirectory(async (directory) => {
        const storage = new LocalStorage<ConfSchema>({cwd: directory})
        const {runAtMinimumInterval: actualRunAtMinimumInterval, timeIntervalToMilliseconds} = await vi.importActual<
          typeof import('../../../private/node/conf-store.js')
        >('../../../private/node/conf-store.js')
        vi.mocked(runAtMinimumInterval).mockImplementation((key, interval, task) =>
          actualRunAtMinimumInterval(key, interval, task, storage),
        )
        vi.mocked(warnIfUpgradeAvailable).mockImplementation(async () => {
          await runAtMinimumInterval(upgradeNoticeKey, upgradeNoticeInterval, async () =>
            outputWarn('Release reminder'),
          )
        })
        vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(new SemVer(CLI_KIT_VERSION).inc('major').version)
        // Every command attempts the upgrade, so only the notice's own slot can hold the notice back.
        vi.stubEnv('SHOPIFY_CLI_FORCE_AUTO_UPGRADE', '1')
        const interval = timeIntervalToMilliseconds(upgradeNoticeInterval)
        const start = new Date('2026-01-01T00:00:00Z').getTime()
        vi.useFakeTimers({toFake: ['Date']})
        const warningsAt = async (time: number) => {
          vi.setSystemTime(time)
          mockAndCaptureOutput().clear()
          await autoUpgradeIfNeeded()
          return mockAndCaptureOutput().warn()
        }
        const reminderAndNotice = [
          'Release reminder',
          expect.stringContaining(`brew install shopify-cli@${new SemVer(CLI_KIT_VERSION).major}`),
        ]

        expect((await warningsAt(start)).split('\n')).toEqual(reminderAndNotice)
        await expect(warningsAt(start + interval - 1)).resolves.toBe('')
        expect((await warningsAt(start + interval)).split('\n')).toEqual(reminderAndNotice)
        expect(runCLIUpgrade).not.toHaveBeenCalled()
      })
    })

    test('skips the new-major notice while its interval runs, and still skips the upgrade', async () => {
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(new SemVer(CLI_KIT_VERSION).inc('major').version)
      vi.mocked(runAtMinimumInterval).mockImplementation(async (key, _interval, task) => {
        if (key !== 'auto-upgrade') return false
        await task()
        return true
      })

      await autoUpgradeIfNeeded()

      expect(mockAndCaptureOutput().warn()).toBe('')
      expect(runCLIUpgrade).not.toHaveBeenCalled()
      const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
      expect(calls).toContainEqual({env_auto_upgrade_skipped_reason: 'major_version'})
    })

    test('skips the new-major notice with --json, and still skips the upgrade', async () => {
      vi.stubEnv('SHOPIFY_FLAG_JSON', '1')
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(new SemVer(CLI_KIT_VERSION).inc('major').version)
      vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Major version available')

      await autoUpgradeIfNeeded()

      expect(mockAndCaptureOutput().warn()).toBe('')
      expect(runAtMinimumInterval).not.toHaveBeenCalledWith(autoUpgradeNoticeKey, expect.anything(), expect.anything())
      expect(runCLIUpgrade).not.toHaveBeenCalled()
      const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
      expect(calls).toContainEqual({env_auto_upgrade_skipped_reason: 'major_version'})
    })

    test('skips the new-major notice when the command chose JSON output without --json', async () => {
      recordJsonOutputChoice()
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(new SemVer(CLI_KIT_VERSION).inc('major').version)
      vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Major version available')

      await autoUpgradeIfNeeded()

      expect(mockAndCaptureOutput().warn()).toBe('')
      expect(runCLIUpgrade).not.toHaveBeenCalled()
    })

    test('rejects an unexpected major from a versioned formula', async () => {
      const currentMajor = new SemVer(CLI_KIT_VERSION).major
      const nextMajor = new SemVer(CLI_KIT_VERSION).inc('major').version
      vi.mocked(getHomebrewCLIFormula).mockReturnValue(`shopify-cli@${currentMajor}`)
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(nextMajor)
      vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Major version available')

      await autoUpgradeIfNeeded()

      expect(runCLIUpgrade).not.toHaveBeenCalled()
      expect(getOutputUpdateCLIReminder).toHaveBeenCalledWith(nextMajor, true)
    })

    test('uses the available formula version for the upgrade', async () => {
      const availableVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(availableVersion)
      vi.mocked(runCLIUpgrade).mockResolvedValue(undefined)

      await autoUpgradeIfNeeded()

      expect(runCLIUpgrade).toHaveBeenCalledWith({autoupgrade: true, version: availableVersion})
      const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
      expect(calls).toContainEqual({env_auto_upgrade_accepted: true})
    })

    test('uses the checked formula version in the failure hint', async () => {
      const availableVersion = new SemVer(CLI_KIT_VERSION).inc('minor').version
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(availableVersion)
      vi.mocked(runCLIUpgrade).mockRejectedValue(new Error('upgrade failed'))
      vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Upgrade reminder')

      await autoUpgradeIfNeeded()

      expect(getOutputUpdateCLIReminder).toHaveBeenCalledWith(availableVersion)
    })

    test('reports a failed upgrade without the command that failed, which can name a private tap', async () => {
      const outputMock = mockAndCaptureOutput()
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(new SemVer(CLI_KIT_VERSION).inc('minor').version)
      // The package manager's error names the command and its arguments, such as the formula of a private tap.
      const formula = 'example-org/private-tap/shopify-cli'
      vi.mocked(runCLIUpgrade).mockRejectedValue(
        new ExternalError(`Command failed with exit code 1: brew upgrade ${formula}`, 'brew', ['upgrade', formula]),
      )
      vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Upgrade reminder')

      await autoUpgradeIfNeeded()

      expect(sendErrorToBugsnag).toHaveBeenCalledOnce()
      const [reported] = vi.mocked(sendErrorToBugsnag).mock.calls[0]!
      expect(reported).toBeInstanceOf(AnonymousErrorReport)
      const {message, details, stack} = reported as AnonymousErrorReport
      expect(message).toEqual('Auto-upgrade failed')
      expect(details).toEqual({package_manager: 'homebrew'})
      expect(stack).not.toMatch(/example-org|private-tap/)
      expect(outputMock.debug()).toContain(`brew upgrade ${formula}`)
    })

    test('skips the upgrade when the formula version is unavailable', async () => {
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(undefined)

      await autoUpgradeIfNeeded()

      expect(runCLIUpgrade).not.toHaveBeenCalled()
      expect(hasBlockingAutoUpgradeNotification).not.toHaveBeenCalled()
      const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
      expect(calls).toContainEqual(
        expect.objectContaining({env_auto_upgrade_skipped_reason: 'homebrew_version_unavailable'}),
      )
    })

    test('skips the upgrade when the formula has no newer version yet', async () => {
      vi.mocked(availableHomebrewCLIVersion).mockResolvedValue(CLI_KIT_VERSION)

      await autoUpgradeIfNeeded()

      expect(runCLIUpgrade).not.toHaveBeenCalled()
      const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
      expect(calls).toContainEqual(
        expect.objectContaining({env_auto_upgrade_skipped_reason: 'homebrew_already_up_to_date'}),
      )
    })
  })

  test('does nothing when versionToAutoUpgrade returns undefined', async () => {
    // Given
    vi.mocked(versionToAutoUpgrade).mockReturnValue(undefined)

    // When
    await autoUpgradeIfNeeded()

    // Then
    expect(runCLIUpgrade).not.toHaveBeenCalled()
  })

  test('shows warning instead of upgrading for a major version change', async () => {
    // Given
    const outputMock = mockAndCaptureOutput()
    vi.mocked(versionToAutoUpgrade).mockReturnValue('4.0.0')
    vi.mocked(isMajorVersionChange).mockReturnValue(true)
    const installReminder = '💡 Version 4.0.0 available! Run `npm install @shopify/cli@latest`'
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue(installReminder)

    // When
    await autoUpgradeIfNeeded()

    // Then
    expect(runCLIUpgrade).not.toHaveBeenCalled()
    expect(getOutputUpdateCLIReminder).toHaveBeenCalledWith('4.0.0', true)
    expect(outputMock.warn()).toMatch(installReminder)
  })

  test("shows the major notice in the slot of the upgrade attempt's notices", async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('4.0.0')
    vi.mocked(isMajorVersionChange).mockReturnValue(true)
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Major version available')

    await autoUpgradeIfNeeded()

    expect(runAtMinimumInterval).toHaveBeenCalledWith(autoUpgradeNoticeKey, upgradeNoticeInterval, expect.any(Function))
    expect(mockAndCaptureOutput().warn()).toBe('Major version available')
  })

  test('skips the major notice while its interval runs', async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('4.0.0')
    vi.mocked(isMajorVersionChange).mockReturnValue(true)
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Major version available')
    vi.mocked(runAtMinimumInterval).mockImplementation(async (key, _interval, task) => {
      if (key !== 'auto-upgrade') return false
      await task()
      return true
    })

    await autoUpgradeIfNeeded()

    expect(mockAndCaptureOutput().warn()).toBe('')
    expect(runCLIUpgrade).not.toHaveBeenCalled()
  })

  test('skips the major notice with --json, and still records why it skipped the upgrade', async () => {
    vi.stubEnv('SHOPIFY_FLAG_JSON', '1')
    vi.mocked(versionToAutoUpgrade).mockReturnValue('4.0.0')
    vi.mocked(isMajorVersionChange).mockReturnValue(true)
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Major version available')

    await autoUpgradeIfNeeded()

    expect(mockAndCaptureOutput().warn()).toBe('')
    expect(runAtMinimumInterval).not.toHaveBeenCalledWith(autoUpgradeNoticeKey, expect.anything(), expect.anything())
    expect(runCLIUpgrade).not.toHaveBeenCalled()
    const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
    expect(calls).toContainEqual({env_auto_upgrade_skipped_reason: 'major_version'})
  })

  test('skips the major notice when the command chose JSON output without --json', async () => {
    recordJsonOutputChoice()
    vi.mocked(versionToAutoUpgrade).mockReturnValue('4.0.0')
    vi.mocked(isMajorVersionChange).mockReturnValue(true)
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('Major version available')

    await autoUpgradeIfNeeded()

    expect(mockAndCaptureOutput().warn()).toBe('')
    expect(runCLIUpgrade).not.toHaveBeenCalled()
  })

  test('records skipped_reason for major version bump', async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('4.0.0')
    vi.mocked(isMajorVersionChange).mockReturnValue(true)
    vi.mocked(getOutputUpdateCLIReminder).mockReturnValue('upgrade reminder')

    await autoUpgradeIfNeeded()

    const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
    expect(calls).toContainEqual(
      expect.objectContaining({
        env_auto_upgrade_skipped_reason: 'major_version',
      }),
    )
    // Notifications should not be queried on the major-version skip path.
    expect(hasBlockingAutoUpgradeNotification).not.toHaveBeenCalled()
  })

  test('records that the upgrade was accepted once every check passes', async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.100.0')
    vi.mocked(isMajorVersionChange).mockReturnValue(false)
    vi.mocked(inferPackageManagerForGlobalCLI).mockReturnValue('npm')
    vi.mocked(runCLIUpgrade).mockResolvedValue(undefined)

    await autoUpgradeIfNeeded()

    const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
    expect(calls).toEqual([{env_auto_upgrade_accepted: true}])
  })

  test('silently skips the upgrade when a blocking autoupgrade notification is active', async () => {
    const outputMock = mockAndCaptureOutput()
    vi.mocked(versionToAutoUpgrade).mockReturnValue('3.100.0')
    vi.mocked(isMajorVersionChange).mockReturnValue(false)
    vi.mocked(hasBlockingAutoUpgradeNotification).mockResolvedValue(true)

    await autoUpgradeIfNeeded()

    expect(runCLIUpgrade).not.toHaveBeenCalled()
    expect(outputMock.warn()).toBe('')
    expect(outputMock.info()).toBe('')
    const calls = vi.mocked(addPublicMetadata).mock.calls.map((call) => call[0]())
    expect(calls).toContainEqual(expect.objectContaining({env_auto_upgrade_skipped_reason: 'blocked_by_notification'}))
  })

  test('does not query notifications when there is no version to upgrade to', async () => {
    vi.mocked(versionToAutoUpgrade).mockReturnValue(undefined)

    await autoUpgradeIfNeeded()

    expect(hasBlockingAutoUpgradeNotification).not.toHaveBeenCalled()
  })
})
