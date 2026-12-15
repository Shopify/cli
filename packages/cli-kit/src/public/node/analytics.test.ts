import {
  reportAnalyticsEvent,
  sendAnalyticsEventFromStdin,
  recordTiming,
  recordError,
  recordRetry,
  recordEvent,
} from './analytics.js'
import * as os from './os.js'
import {
  alwaysLogAnalytics,
  analyticsDisabled,
  ciPlatform,
  cloudEnvironment,
  isDevelopment,
  isShopify,
  isUnitTest,
  macAddress,
  themeToken,
} from './context/local.js'
import {inTemporaryDirectory, touchFile, mkdir, writeFile} from './fs.js'
import {joinPath, dirname} from './path.js'
import {MONORAIL_COMMAND_TOPIC, publishMonorailEvent} from './monorail.js'
import {mockAndCaptureOutput} from './testing/output.js'
import {addPublicMetadata, addSensitiveMetadata} from './metadata.js'
import {loadEnvironment} from './environments.js'
import {encodeToml} from './toml/codec.js'
import {sendErrorToBugsnag} from './error-handler.js'
import {hashString, nonRandomUUID, randomUUID} from './crypto.js'
import {exec, isInsideContainer, readStdinString} from './system.js'
import {fetch} from './http.js'
import {LocalStorage} from './local-storage.js'
import * as store from '../../private/node/analytics/storage.js'
import {startAnalytics} from '../../private/node/analytics.js'
import {reportingRateLimit} from '../../private/node/constants.js'
import {CREDENTIAL_FLAGS} from '../../private/node/analytics/redact.js'
import {CLI_KIT_VERSION} from '../common/version.js'
import {setLastSeenAuthMethod, setLastSeenUserIdAfterAuth} from '../../private/node/session.js'
import {setCurrentSessionId, type ConfSchema} from '../../private/node/conf-store.js'
import {EVENT_COLLECTOR_URL, publishEventCollectorEvent} from '../../private/node/analytics/event-collector/index.js'
import {eventCollectorAnalyticsEnabled} from '../../private/node/analytics/event-collector/opt-in.js'
import {test, expect, describe, vi, beforeEach, afterEach, MockedFunction} from 'vitest'
import type BaseCommand from './base-command.js'

vi.mock('./context/local.js')
vi.mock('./os.js')
vi.mock('../../store.js')
vi.mock('../../private/node/analytics/storage.js')
vi.mock('../../public/node/crypto.js')
vi.mock('../../version.js')
vi.mock('./monorail.js')
vi.mock('../../private/node/analytics/event-collector/index.js')
vi.mock('../../private/node/analytics/event-collector/opt-in.js')
vi.mock('./cli.js')
vi.mock('./error-handler.js')
vi.mock('./system.js')
vi.mock('./http.js')

function restoreEnvVariable(key: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[key]
  } else {
    process.env[key] = value
  }
}

describe('event tracking', () => {
  const currentDate = new Date(Date.UTC(2022, 1, 1, 10, 0, 0))
  let publishEventMock: MockedFunction<typeof publishMonorailEvent>
  let publishEventCollectorMock: MockedFunction<typeof publishEventCollectorEvent>
  let execMock: MockedFunction<typeof exec>
  const installId = '0f8fad5b-d9cb-469f-a165-70867728950e'

  beforeEach(() => {
    vi.setSystemTime(currentDate)
    vi.mocked(isShopify).mockResolvedValue(false)
    vi.mocked(isDevelopment).mockReturnValue(false)
    vi.mocked(analyticsDisabled).mockReturnValue(false)
    vi.mocked(ciPlatform).mockReturnValue({isCI: false})
    vi.mocked(macAddress).mockResolvedValue('macAddress')
    vi.mocked(hashString).mockReturnValue('hashed-macaddress')
    vi.mocked(randomUUID).mockReturnValue(installId)
    vi.mocked(isUnitTest).mockReturnValue(true)
    vi.mocked(cloudEnvironment).mockReturnValue({platform: 'localhost', editor: false})
    vi.mocked(os.platformAndArch).mockReturnValue({platform: 'darwin', arch: 'arm64'})
    vi.mocked(isInsideContainer).mockReturnValue(false)
    publishEventMock = vi.mocked(publishMonorailEvent).mockReturnValue(Promise.resolve({type: 'ok'}))
    publishEventCollectorMock = vi.mocked(publishEventCollectorEvent).mockResolvedValue({type: 'ok'})
    vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(false)
    execMock = vi.mocked(exec).mockResolvedValue(undefined)
  })

  afterEach(async () => {
    vi.useRealTimers()
    setLastSeenUserIdAfterAuth('', undefined)
    await addSensitiveMetadata(() => ({
      graphqlExecute: undefined,
      commandLineFlagNames: undefined,
      environmentFileFlagNames: undefined,
    }))
  })

  async function inProjectWithFile(
    file: string,
    execute: (args: string[], storage: LocalStorage<ConfSchema>) => Promise<void>,
  ): Promise<void> {
    await inTemporaryDirectory(async (tmpDir) => {
      const packageJsonPath = joinPath(tmpDir, `web/${file}`)
      await mkdir(dirname(packageJsonPath))
      await touchFile(packageJsonPath)
      await execute(['--path', tmpDir], new LocalStorage<ConfSchema>({cwd: joinPath(tmpDir, 'local-storage')}))
    })
  }

  async function sendReportedAnalyticsPayload(): Promise<void> {
    expect(execMock).toHaveBeenCalledOnce()
    expect(execMock.mock.calls[0]![0]).toBe(process.execPath)
    const execArgs = execMock.mock.calls[0]![1]
    expect(execArgs.slice(1)).toEqual(['send-analytics'])

    const payloadInput = execMock.mock.calls[0]![2]?.input
    if (payloadInput === undefined) throw new Error('Expected send-analytics to receive stdin input')

    vi.mocked(readStdinString).mockResolvedValueOnce(payloadInput)
    await sendAnalyticsEventFromStdin()
  }

  test('sends analytics in-process on Windows', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'info', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})

      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'expected_error'})

      // Then
      expect(execMock).not.toHaveBeenCalled()
      expect(publishEventMock).toHaveBeenCalledOnce()
    })
  })

  test('does not wait for the analytics process on non-Windows platforms', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'info', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})

      let resolveAnalyticsProcess: () => void = () => {}
      const analyticsProcess = new Promise<void>((resolve) => {
        resolveAnalyticsProcess = resolve
      })
      execMock.mockReturnValueOnce(analyticsProcess)

      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'expected_error'})

      // Then
      expect(execMock).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.objectContaining({background: true, input: expect.any(String)}),
      )
      resolveAnalyticsProcess()
      await sendReportedAnalyticsPayload()
    })
  })

  test('sends analytics in-process in CI', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'info', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(ciPlatform).mockReturnValue({isCI: true, name: 'github', metadata: {}})

      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'})

      // Then
      expect(execMock).not.toHaveBeenCalled()
      expect(publishEventMock).toHaveBeenCalledOnce()
    })
  })

  test('sends analytics in-process inside a container', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'info', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(isInsideContainer).mockReturnValue(true)

      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'})

      // Then
      expect(execMock).not.toHaveBeenCalled()
      expect(publishEventMock).toHaveBeenCalledOnce()
    })
  })

  test('sends analytics in-process when required by the command', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'init'}
      const commandClass = {requiresSyncAnalytics: true} as unknown as typeof BaseCommand
      await startAnalytics({commandContent, args, commandClass, currentTime: currentDate.getTime() - 100})
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'})

      // Then
      expect(execMock).not.toHaveBeenCalled()
      expect(publishEventMock).toHaveBeenCalledOnce()
    })
  })

  test('sends the Monorail payload to the event collector when opted in', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const commandContent = {command: 'info', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventCollectorMock).toHaveBeenCalledOnce()
      const [, monorailPublic, monorailSensitive] = publishEventMock.mock.calls[0]!
      expect(publishEventCollectorMock).toHaveBeenCalledWith({
        public: monorailPublic,
        sensitive: monorailSensitive,
        eventCollector: {device_install_id: installId},
      })
    })
  })

  test('sends the same Monorail payload whether the event collector write is off or on', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const commandContent = {command: 'info', topic: 'app'}
      vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      const monorailCall = (index: number) => {
        const [topic, publicData, sensitiveData] = publishEventMock.mock.calls[index]!
        return {
          topic,
          publicData,
          sensitiveData: {...sensitiveData, metadata: JSON.parse(String(sensitiveData.metadata))},
        }
      }

      // When
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)

      // Then
      expect(publishEventMock).toHaveBeenCalledTimes(2)
      expect(publishEventCollectorMock).toHaveBeenCalledOnce()
      expect(monorailCall(1)).toStrictEqual(monorailCall(0))
    })
  })

  test('logs only the names of the event collector fields in verbose output', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const loggedInUserId = '0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0'
      setCurrentSessionId(loggedInUserId, storage)
      setLastSeenUserIdAfterAuth('73491055', 'store_admin_user')
      await startAnalytics({
        commandContent: {command: 'info', topic: 'app'},
        args,
        currentTime: currentDate.getTime() - 100,
      })
      vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)

      // Then
      expect(publishEventCollectorMock).toHaveBeenCalledOnce()
      expect(outputMock.debug()).toContain('event collector fields: device_install_id, logged_in_user_id, user_id_kind')
      expect(outputMock.debug()).not.toContain(installId)
      expect(outputMock.debug()).not.toContain(loggedInUserId)
    })
  })

  test('sends the account logged in to the CLI to the event collector only, when a store user ID replaced it', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const loggedInUserId = '0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0'
      setCurrentSessionId(loggedInUserId, storage)
      setLastSeenUserIdAfterAuth('73491055', 'store_admin_user')
      const commandContent = {command: 'execute', topic: 'store'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(false)
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const [, monorailPublic, monorailSensitive] = publishEventMock.mock.calls[0]!
      expect(monorailPublic.user_id).toBe('73491055')
      expect(JSON.stringify(publishEventMock.mock.calls[0])).not.toContain(loggedInUserId)
      expect(JSON.stringify(publishEventMock.mock.calls[0])).not.toContain('store_admin_user')
      expect(publishEventCollectorMock).toHaveBeenCalledWith({
        public: monorailPublic,
        sensitive: monorailSensitive,
        eventCollector: {
          device_install_id: installId,
          logged_in_user_id: loggedInUserId,
          user_id_kind: 'store_admin_user',
        },
      })
    })
  })

  test('does not read the account logged in to the CLI unless opted in to the event collector', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      setCurrentSessionId('0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0', storage)
      setLastSeenUserIdAfterAuth('73491055', 'store_admin_user')
      const commandContent = {command: 'execute', topic: 'store'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)

      // Then
      const payloadInput = execMock.mock.calls[0]![2]?.input
      expect(JSON.parse(payloadInput!).payload).not.toHaveProperty('eventCollector')
    })
  })

  test('sends the kind of the user ID to the event collector only', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      setLastSeenUserIdAfterAuth('73491055', 'preview_store_shop')
      const commandContent = {command: 'execute', topic: 'store'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(false)
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const [, monorailPublic, monorailSensitive] = publishEventMock.mock.calls[0]!
      expect(monorailPublic.user_id).toBe('73491055')
      expect(JSON.stringify(publishEventMock.mock.calls[0])).not.toContain('preview_store_shop')
      expect(JSON.stringify(publishEventMock.mock.calls[0])).not.toContain('userIdKind')
      expect(publishEventCollectorMock).toHaveBeenCalledWith({
        public: monorailPublic,
        sensitive: monorailSensitive,
        eventCollector: {device_install_id: installId, user_id_kind: 'preview_store_shop'},
      })
    })
  })

  test('labels the token pseudonym as a credential when a token variable replaces a recorded store user ID', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      setLastSeenUserIdAfterAuth('73491055', 'store_admin_user')
      vi.mocked(themeToken).mockReturnValue('theme-token')
      vi.mocked(nonRandomUUID).mockReturnValue('7c9e6679-7425-40de-944b-e07fc1f90ae7')
      const commandContent = {command: 'execute', topic: 'store'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(false)
      await sendReportedAnalyticsPayload()

      // Then
      const [, monorailPublic, monorailSensitive] = publishEventMock.mock.calls[0]!
      expect(nonRandomUUID).toHaveBeenCalledWith('theme-token')
      expect(monorailPublic.user_id).toBe('7c9e6679-7425-40de-944b-e07fc1f90ae7')
      expect(publishEventCollectorMock).toHaveBeenCalledWith({
        public: monorailPublic,
        sensitive: monorailSensitive,
        eventCollector: {
          device_install_id: installId,
          user_id_kind: 'credential',
          credential_auth_method: 'custom_app_token',
        },
      })
    })
  })

  test('stores the CLI installation ID only when opted in to the event collector', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const commandContent = {command: 'info', topic: 'app'}
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)

      // Then
      expect(storage.get('cliInstallId')).toBeUndefined()
      expect(JSON.parse(execMock.mock.calls[0]![2]!.input!).payload).not.toHaveProperty('eventCollector')

      // When
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)

      // Then
      expect(storage.get('cliInstallId')).toBe(installId)
    })
  })

  test('sends the stored CLI installation ID to the event collector in CI', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      storage.set('cliInstallId', '3f2504e0-4f89-41d3-9a0c-0305e82c3301')
      vi.mocked(ciPlatform).mockReturnValue({isCI: true, name: 'github', metadata: {}})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      const commandContent = {command: 'info', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)

      // Then
      expect(execMock).not.toHaveBeenCalled()
      expect(randomUUID).not.toHaveBeenCalled()
      expect(publishEventCollectorMock).toHaveBeenCalledWith(
        expect.objectContaining({eventCollector: {device_install_id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301'}}),
      )
    })
  })

  test('sends how a GraphQL operation was run to the event collector only', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const commandContent = {command: 'bulk execute', topic: 'store'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      await addSensitiveMetadata(() => ({
        graphqlExecute: {
          query_source: 'inline',
          variables_used: true,
          allow_mutations_flag_used: true,
          operation_type: 'mutation',
        },
      }))
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(false)
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const [, monorailPublic, monorailSensitive] = publishEventMock.mock.calls[0]!
      expect(JSON.stringify(publishEventMock.mock.calls[0])).not.toMatch(
        /graphqlExecute|graphql_execute|operation_type|query_source/,
      )
      expect(publishEventCollectorMock).toHaveBeenCalledWith({
        public: monorailPublic,
        sensitive: monorailSensitive,
        eventCollector: {
          device_install_id: installId,
          graphql_execute: {
            query_source: 'inline',
            variables_used: true,
            allow_mutations_flag_used: true,
            operation_type: 'mutation',
          },
        },
      })
    })
  })

  test('sends the names of the flags that oclif parsed to the event collector only', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const commandContent = {command: 'push', topic: 'theme'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      await addSensitiveMetadata(() => ({
        commandLineFlagNames: ['path', 'environment'],
        environmentFileFlagNames: ['store', 'password'],
      }))
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(false)
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const [, monorailPublic, monorailSensitive] = publishEventMock.mock.calls[0]!
      expect(JSON.stringify(publishEventMock.mock.calls[0])).not.toMatch(
        /commandLineFlagNames|environmentFileFlagNames|command_line_flags|environment_file_flags/,
      )
      expect(publishEventCollectorMock).toHaveBeenCalledWith({
        public: monorailPublic,
        sensitive: monorailSensitive,
        eventCollector: {
          device_install_id: installId,
          command_line_flags: ['path', 'environment'],
          environment_file_flags: ['store', 'password'],
        },
      })
    })
  })

  test('tells the event collector only that a command withholds its error messages', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const commandContent = {command: 'execute', topic: 'store'}
      const commandClass = {withholdsErrorMessageFromAnalytics: true} as unknown as typeof BaseCommand
      await startAnalytics({commandContent, args, commandClass, currentTime: currentDate.getTime() - 100})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent(
        {config, exitMode: 'expected_error', errorMessage: 'Invalid JSON in --variables flag'},
        storage,
      )
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(false)
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const [, monorailPublic, monorailSensitive] = publishEventMock.mock.calls[0]!
      expect(JSON.stringify(publishEventMock.mock.calls[0])).not.toMatch(/withholds/i)
      expect(monorailSensitive).toMatchObject({error_message: 'Invalid JSON in --variables flag'})
      expect(publishEventCollectorMock).toHaveBeenCalledWith({
        public: monorailPublic,
        sensitive: monorailSensitive,
        eventCollector: {device_install_id: installId, withholds_error_message: true},
      })
    })
  })

  test('sends nothing about a GraphQL operation unless opted in to the event collector', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const commandContent = {command: 'execute', topic: 'store'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      await addSensitiveMetadata(() => ({
        graphqlExecute: {query_source: 'inline', allow_mutations_flag_used: false, operation_type: 'query'},
      }))
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)

      // Then
      const payloadInput = execMock.mock.calls[0]![2]?.input
      expect(JSON.parse(payloadInput!).payload).not.toHaveProperty('eventCollector')
      expect(payloadInput).not.toMatch(/graphqlExecute|graphql_execute|operation_type|query_source/)
    })
  })

  test('passes the event collector opt-in to the background analytics process', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const commandContent = {command: 'info', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)
      expect(publishEventCollectorMock).not.toHaveBeenCalled()
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(false)
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventCollectorMock).toHaveBeenCalledOnce()
      const [, monorailPublic, monorailSensitive] = publishEventMock.mock.calls[0]!
      expect(publishEventCollectorMock).toHaveBeenCalledWith({
        public: monorailPublic,
        sensitive: monorailSensitive,
        eventCollector: {device_install_id: installId},
      })
    })
  })

  test('does not send to the event collector unless opted in', async () => {
    await inProjectWithFile('package.json', async (args, storage) => {
      // Given
      const commandContent = {command: 'info', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any

      // When
      await reportAnalyticsEvent({config, exitMode: 'ok'}, storage)
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventCollectorMock).not.toHaveBeenCalled()
    })
  })

  test('does not send to the event collector when the background process gets no opt-in decision', async () => {
    // Given
    const payload = {public: {command: 'info', cli_version: CLI_KIT_VERSION}, sensitive: {args: ''}}
    vi.mocked(readStdinString).mockResolvedValueOnce(
      JSON.stringify({payload, skipMonorailAnalytics: false, skipMetricAnalytics: false}),
    )

    // When
    await sendAnalyticsEventFromStdin()

    // Then
    expect(publishEventMock).toHaveBeenCalledOnce()
    expect(publishEventCollectorMock).not.toHaveBeenCalled()
    expect(sendErrorToBugsnag).not.toHaveBeenCalled()
  })

  describe('when the event collector fails', () => {
    type FetchResponse = Awaited<ReturnType<typeof fetch>>
    const failures = [
      {
        name: 'times out',
        failCollectorRequest: () =>
          vi
            .mocked(fetch)
            .mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError')),
        debugMessage:
          'Failed to report usage analytics to the event collector: The operation was aborted due to timeout',
      },
      {
        name: 'rejects the event with a client error',
        failCollectorRequest: () =>
          vi.mocked(fetch).mockResolvedValue({status: 400, statusText: 'Bad Request'} as FetchResponse),
        debugMessage: 'Failed to report usage analytics to the event collector: 400 Bad Request',
      },
      {
        name: 'answers with a server error',
        failCollectorRequest: () =>
          vi.mocked(fetch).mockResolvedValue({status: 503, statusText: 'Service Unavailable'} as FetchResponse),
        debugMessage: 'Failed to report usage analytics to the event collector: 503 Service Unavailable',
      },
    ]

    async function sendToTheEventCollector(): Promise<void> {
      const actual = await vi.importActual<typeof import('../../private/node/analytics/event-collector/index.js')>(
        '../../private/node/analytics/event-collector/index.js',
      )
      publishEventCollectorMock.mockImplementation(actual.publishEventCollectorEvent)
      vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
    }

    function expectMonorailToGetTheCommandEvent(command: string): void {
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventCollectorMock).toHaveBeenCalledOnce()
      const source = publishEventCollectorMock.mock.calls[0]![0]
      expect(source.public.command).toBe(command)
      expect(publishEventMock).toHaveBeenCalledWith(MONORAIL_COMMAND_TOPIC, source.public, source.sensitive)
      expect(fetch).toHaveBeenCalledOnce()
      expect(vi.mocked(fetch).mock.calls[0]![0]).toBe(EVENT_COLLECTOR_URL)
    }

    test.each(failures)(
      'still sends to Monorail in-process when the collector $name',
      async ({name, failCollectorRequest, debugMessage}) => {
        await inProjectWithFile('package.json', async (args, storage) => {
          // Given
          const command = `foreground ${name}`
          await startAnalytics({
            commandContent: {command, topic: 'app'},
            args,
            currentTime: currentDate.getTime() - 100,
          })
          vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})
          await sendToTheEventCollector()
          failCollectorRequest()
          const outputMock = mockAndCaptureOutput()
          outputMock.clear()
          const exitCode = process.exitCode
          const config = {
            runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
            plugins: [],
          } as any

          // When
          await expect(reportAnalyticsEvent({config, exitMode: 'ok'}, storage)).resolves.toBeUndefined()

          // Then
          expectMonorailToGetTheCommandEvent(command)
          expect(outputMock.debug()).toContain(debugMessage)
          expect(sendErrorToBugsnag).not.toHaveBeenCalled()
          expect(process.exitCode).toBe(exitCode)
        })
      },
    )

    test.each(failures)(
      'still sends to Monorail in the background process when the collector $name',
      async ({name, failCollectorRequest, debugMessage}) => {
        await inProjectWithFile('package.json', async (args, storage) => {
          // Given
          const command = `background ${name}`
          await startAnalytics({
            commandContent: {command, topic: 'app'},
            args,
            currentTime: currentDate.getTime() - 100,
          })
          await sendToTheEventCollector()
          failCollectorRequest()
          const outputMock = mockAndCaptureOutput()
          outputMock.clear()
          const exitCode = process.exitCode
          const config = {
            runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
            plugins: [],
          } as any

          // When
          await expect(reportAnalyticsEvent({config, exitMode: 'ok'}, storage)).resolves.toBeUndefined()
          vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(false)
          await sendReportedAnalyticsPayload()

          // Then
          expectMonorailToGetTheCommandEvent(command)
          expect(outputMock.debug()).toContain(debugMessage)
          expect(outputMock.debug()).not.toContain('Failed to send analytics in background')
          expect(sendErrorToBugsnag).not.toHaveBeenCalled()
          expect(process.exitCode).toBe(exitCode)
        })
      },
    )

    test('still sends to the collector when Monorail fails', async () => {
      await inProjectWithFile('package.json', async (args, storage) => {
        // Given
        const command = 'monorail failure'
        await startAnalytics({commandContent: {command, topic: 'app'}, args, currentTime: currentDate.getTime() - 100})
        vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})
        await sendToTheEventCollector()
        vi.mocked(fetch).mockResolvedValue({status: 200} as FetchResponse)
        publishEventMock.mockResolvedValue({type: 'error', message: 'Failed to report usage analytics: 500'})
        const outputMock = mockAndCaptureOutput()
        outputMock.clear()
        const config = {
          runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
          plugins: [],
        } as any

        // When
        await expect(reportAnalyticsEvent({config, exitMode: 'ok'}, storage)).resolves.toBeUndefined()

        // Then
        expectMonorailToGetTheCommandEvent(command)
        expect(outputMock.debug()).toContain('Analytics event sent to the event collector')
        expect(sendErrorToBugsnag).not.toHaveBeenCalled()
      })
    })

    test('still sends to Monorail when the event is too large for the collector', async () => {
      await inProjectWithFile('package.json', async (args, storage) => {
        // Given
        const command = 'oversized event'
        await startAnalytics({commandContent: {command, topic: 'app'}, args, currentTime: currentDate.getTime() - 100})
        vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})
        await sendToTheEventCollector()
        vi.mocked(fetch).mockResolvedValue({status: 200} as FetchResponse)
        // An event over the size limit always keeps the access scopes and the deployed configuration sections.
        const longList = (count: number) =>
          JSON.stringify(Array.from({length: count}, (_, index) => `${index}-${'\u65E5'.repeat(124)}`))
        const oversized = {
          app_scopes: longList(500),
          cmd_deploy_config_modules_breakdown: longList(200),
          cmd_deploy_config_modules_updated: longList(200),
          cmd_deploy_config_modules_added: longList(200),
          cmd_deploy_config_modules_deleted: longList(200),
        }
        const outputMock = mockAndCaptureOutput()
        outputMock.clear()
        const exitCode = process.exitCode
        // The app plug-in reports these fields through the `public_command_metadata` hook.
        const config = {
          runHook: vi
            .fn()
            .mockImplementation(async (event: string) =>
              event === 'public_command_metadata'
                ? {successes: [{result: oversized, plugin: {name: '@shopify/cli'}}], failures: []}
                : {successes: [], failures: []},
            ),
          plugins: [],
        } as any

        // When
        await expect(reportAnalyticsEvent({config, exitMode: 'ok'}, storage)).resolves.toBeUndefined()

        // Then
        expect(publishEventMock).toHaveBeenCalledOnce()
        expect(publishEventCollectorMock).toHaveBeenCalledOnce()
        const source = publishEventCollectorMock.mock.calls[0]![0]
        expect(publishEventMock).toHaveBeenCalledWith(MONORAIL_COMMAND_TOPIC, source.public, source.sensitive)
        expect(source.public).toMatchObject(oversized)
        expect(fetch).not.toHaveBeenCalled()
        expect(outputMock.debug()).toContain(
          'Command event not sent to the event collector: it is larger than 300000 bytes',
        )
        expect(sendErrorToBugsnag).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(exitCode)
      })
    })
    test('still completes the Monorail write when the event collector code fails to load', async () => {
      await inProjectWithFile('package.json', async (args, storage) => {
        // Given
        const command = 'event collector import failure'
        await startAnalytics({commandContent: {command, topic: 'app'}, args, currentTime: currentDate.getTime() - 100})
        vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})
        vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
        let monorailWriteCompleted = false
        publishEventMock.mockImplementation(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10))
          monorailWriteCompleted = true
          return {type: 'ok'}
        })
        const eventCollectorModulePath = '../../private/node/analytics/event-collector/index.js'
        const eventCollectorModule = await import(eventCollectorModulePath)
        vi.doMock(eventCollectorModulePath, () => {
          throw new Error('Cannot load the event collector code')
        })
        const outputMock = mockAndCaptureOutput()
        outputMock.clear()
        const exitCode = process.exitCode
        const config = {
          runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
          plugins: [],
        } as any

        // When
        try {
          await expect(reportAnalyticsEvent({config, exitMode: 'ok'}, storage)).resolves.toBeUndefined()
        } finally {
          vi.doMock(eventCollectorModulePath, () => eventCollectorModule)
        }

        // Then
        expect(monorailWriteCompleted).toBe(true)
        expect(publishEventMock).toHaveBeenCalledOnce()
        expect(publishEventMock.mock.calls[0]![1].command).toBe(command)
        expect(publishEventCollectorMock).not.toHaveBeenCalled()
        expect(outputMock.debug()).toContain('Failed to report usage analytics to the event collector:')
        expect(sendErrorToBugsnag).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(exitCode)
      })
    })

    test('still sends to Monorail, and skips the event collector, when the CLI installation ID cannot be stored', async () => {
      await inProjectWithFile('package.json', async (args, storage) => {
        // Given
        const command = 'installation ID write failure'
        await startAnalytics({commandContent: {command, topic: 'app'}, args, currentTime: currentDate.getTime() - 100})
        vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})
        vi.mocked(eventCollectorAnalyticsEnabled).mockReturnValue(true)
        const storeValue = storage.set.bind(storage)
        vi.spyOn(storage, 'set').mockImplementation((key, value) => {
          if (key === 'cliInstallId') throw new Error('EACCES: permission denied')
          storeValue(key, value)
        })
        const outputMock = mockAndCaptureOutput()
        outputMock.clear()
        const exitCode = process.exitCode
        const config = {
          runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
          plugins: [],
        } as any

        // When
        await expect(reportAnalyticsEvent({config, exitMode: 'ok'}, storage)).resolves.toBeUndefined()

        // Then
        expect(publishEventMock).toHaveBeenCalledOnce()
        expect(publishEventMock.mock.calls[0]![1].command).toBe(command)
        expect(publishEventCollectorMock).not.toHaveBeenCalled()
        expect(outputMock.debug()).toContain('Skipping the event collector write: EACCES: permission denied')
        expect(sendErrorToBugsnag).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(exitCode)
      })
    })
  })

  describe('the analytics policy', () => {
    type FetchResponse = Awaited<ReturnType<typeof fetch>>
    type Delivery = 'in-process' | 'in the background process'
    const deliveries: Delivery[] = ['in-process', 'in the background process']
    const policyVariables = [
      'SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS',
      'SHOPIFY_CLI_ALWAYS_LOG_ANALYTICS',
      'SHOPIFY_CLI_NO_ANALYTICS',
      'OPT_OUT_INSTRUMENTATION',
      'DO_NOT_TRACK',
      'SHOPIFY_CLI_ENV',
    ]
    const optOuts = [
      {variable: 'SHOPIFY_CLI_NO_ANALYTICS', value: '1'},
      {variable: 'OPT_OUT_INSTRUMENTATION', value: 'true'},
      {variable: 'DO_NOT_TRACK', value: '1'},
      {variable: 'SHOPIFY_CLI_ENV', value: 'development'},
    ]
    const optOutsByDelivery = optOuts.flatMap((optOut) => deliveries.map((delivery) => ({...optOut, delivery})))

    beforeEach(async () => {
      for (const variable of policyVariables) vi.stubEnv(variable, undefined)
      const local = await vi.importActual<typeof import('./context/local.js')>('./context/local.js')
      vi.mocked(analyticsDisabled).mockImplementation(local.analyticsDisabled)
      vi.mocked(alwaysLogAnalytics).mockImplementation(local.alwaysLogAnalytics)
      const eventCollector = await vi.importActual<
        typeof import('../../private/node/analytics/event-collector/index.js')
      >('../../private/node/analytics/event-collector/index.js')
      const optIn = await vi.importActual<typeof import('../../private/node/analytics/event-collector/opt-in.js')>(
        '../../private/node/analytics/event-collector/opt-in.js',
      )
      vi.mocked(eventCollectorAnalyticsEnabled).mockImplementation(optIn.eventCollectorAnalyticsEnabled)
      publishEventCollectorMock.mockImplementation(eventCollector.publishEventCollectorEvent)
      vi.mocked(fetch).mockResolvedValue({status: 200} as FetchResponse)
    })

    afterEach(() => {
      vi.unstubAllEnvs()
    })

    function collectorRequests() {
      return vi.mocked(fetch).mock.calls.filter(([url]) => url === EVENT_COLLECTOR_URL)
    }

    function collectorCommandEvent(): {[key: string]: unknown} {
      const requests = collectorRequests()
      expect(requests).toHaveLength(1)
      const body = JSON.parse(requests[0]![1]!.body as string) as {events: {payload: {[key: string]: unknown}}[]}
      expect(body.events).toHaveLength(1)
      return body.events[0]!.payload
    }

    async function reportCommand(
      command: string,
      delivery: Delivery,
      options: {
        exitMode?: 'ok' | 'expected_error' | 'unexpected_error'
        errorMessage?: string
        themeEvents?: {name: string; timestamp: number}[]
        storage?: LocalStorage<ConfSchema>
      } = {},
    ): Promise<void> {
      await inProjectWithFile('package.json', async (args, storage) => {
        const topic = options.themeEvents ? 'theme' : 'app'
        await startAnalytics({commandContent: {command, topic}, args, currentTime: currentDate.getTime() - 100})
        if (options.themeEvents) {
          const themeEvents = JSON.stringify(options.themeEvents)
          await addPublicMetadata(() => ({cmd_theme_events: themeEvents}))
        }
        if (delivery === 'in-process') {
          vi.mocked(os.platformAndArch).mockReturnValue({platform: 'windows', arch: 'arm64'})
        }
        const config = {
          runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
          plugins: [],
        } as any

        await reportAnalyticsEvent(
          {config, exitMode: options.exitMode ?? 'ok', errorMessage: options.errorMessage},
          options.storage ?? storage,
        )

        if (delivery === 'in-process') {
          expect(execMock).not.toHaveBeenCalled()
        } else if (execMock.mock.calls.length > 0) {
          await sendReportedAnalyticsPayload()
        }
      })
    }

    function expectBothWrites(): void {
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(collectorRequests()).toHaveLength(1)
    }

    function expectNoWrites(): void {
      expect(execMock).not.toHaveBeenCalled()
      expect(publishEventMock).not.toHaveBeenCalled()
      expect(publishEventCollectorMock).not.toHaveBeenCalled()
      expect(fetch).not.toHaveBeenCalled()
    }

    test.each(deliveries)('sends to both destinations when opted in and nothing opts out (%s)', async (delivery) => {
      // Given
      vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', '1')

      // When
      await reportCommand(`policy both ${delivery}`, delivery)

      // Then
      expectBothWrites()
    })

    test.each(optOutsByDelivery)(
      'sends to neither destination when $variable is set ($delivery)',
      async ({variable, value, delivery}) => {
        // Given
        vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', '1')
        vi.stubEnv(variable, value)

        // When
        await reportCommand(`policy opt-out ${variable} ${delivery}`, delivery)

        // Then
        expectNoWrites()
      },
    )

    test.each(optOutsByDelivery)(
      'sends to both destinations when analytics are always logged, even with $variable set ($delivery)',
      async ({variable, value, delivery}) => {
        // Given
        vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', '1')
        vi.stubEnv('SHOPIFY_CLI_ALWAYS_LOG_ANALYTICS', '1')
        vi.stubEnv(variable, value)

        // When
        await reportCommand(`policy always-log ${variable} ${delivery}`, delivery)

        // Then
        expectBothWrites()
      },
    )

    test.each(deliveries)(
      'sends only to Monorail when analytics are always logged but the event collector is not opted in (%s)',
      async (delivery) => {
        // Given
        vi.stubEnv('SHOPIFY_CLI_ALWAYS_LOG_ANALYTICS', '1')
        vi.stubEnv('SHOPIFY_CLI_NO_ANALYTICS', '1')

        // When
        await reportCommand(`policy always-log without opt-in ${delivery}`, delivery)

        // Then
        expect(publishEventMock).toHaveBeenCalledOnce()
        expect(fetch).not.toHaveBeenCalled()
      },
    )

    const notOptedIn = [undefined, '', '0', 'false', 'no'].flatMap((value) =>
      deliveries.map((delivery) => ({value, delivery})),
    )
    test.each(notOptedIn)(
      'never sends a request to the event collector when the opt-in is $value ($delivery)',
      async ({value, delivery}) => {
        // Given
        vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', value)

        // When
        await reportCommand(`policy opt-in ${String(value)} ${delivery}`, delivery)

        // Then
        expect(publishEventMock).toHaveBeenCalledOnce()
        expect(fetch).not.toHaveBeenCalled()
      },
    )

    test.each(deliveries)('sends to neither destination over the rate limit (%s)', async (delivery) => {
      await inTemporaryDirectory(async (cwd) => {
        // Given
        vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', '1')
        const storage = new LocalStorage<ConfSchema>({cwd})
        const now = Date.now()
        storage.set('cache', {
          'rate-limited-occurrences-report-analytics-event': {
            value: Array<number>(reportingRateLimit.limit).fill(now),
            timestamp: now,
          },
        })
        const outputMock = mockAndCaptureOutput()
        outputMock.clear()

        // When
        await reportCommand(`policy rate limit ${delivery}`, delivery, {storage})

        // Then
        expect(outputMock.debug()).toContain('Skipping command analytics due to rate limiting')
        expectNoWrites()
      })
    })

    test('sends a command at most once to each destination', async () => {
      // Given
      vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', '1')
      const monorail = await vi.importActual<typeof import('./monorail.js')>('./monorail.js')
      publishEventMock.mockImplementation(monorail.publishMonorailEvent)
      const command = 'policy once per command'

      // When
      await reportCommand(command, 'in-process')
      await reportCommand(command, 'in-process')

      // Then
      expect(publishEventMock).toHaveBeenCalledTimes(2)
      expect(publishEventCollectorMock).toHaveBeenCalledTimes(2)
      expect(fetch).toHaveBeenCalledTimes(2)
      expect(collectorRequests()).toHaveLength(1)
    })

    const errorMessages = [
      {outcome: 'a success', exitMode: 'ok' as const, errorMessage: undefined},
      {outcome: 'a failure', exitMode: 'unexpected_error' as const, errorMessage: 'Permission denied'},
      {outcome: 'a failure with an empty message', exitMode: 'expected_error' as const, errorMessage: ''},
    ].flatMap((errorCase) => deliveries.map((delivery) => ({...errorCase, delivery})))
    test.each(errorMessages)(
      'sends the error message of $outcome to both destinations ($delivery)',
      async ({outcome, exitMode, errorMessage, delivery}) => {
        // Given
        vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', '1')

        // When
        await reportCommand(`policy error message ${outcome} ${delivery}`, delivery, {exitMode, errorMessage})

        // Then
        expectBothWrites()
        const monorailSensitive = publishEventMock.mock.calls[0]![2]
        const commandEvent = collectorCommandEvent()
        expect(commandEvent.succeeded).toBe(errorMessage === undefined)
        if (errorMessage === undefined) {
          expect(monorailSensitive).not.toHaveProperty('error_message')
          expect(commandEvent).not.toHaveProperty('error_message')
        } else {
          expect(monorailSensitive.error_message).toBe(errorMessage)
          expect(commandEvent.error_message).toBe(errorMessage)
        }
      },
    )

    test.each(deliveries)('redacts the error message the same way for both destinations (%s)', async (delivery) => {
      // Given
      vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', '1')
      const errorMessage =
        'Could not use shptka_s3cr3t for https://shop.myshopify.com/admin/oauth/authorize?signup=s1gn4tur3&state=xyz'

      // When
      await reportCommand(`policy redaction ${delivery}`, delivery, {exitMode: 'unexpected_error', errorMessage})

      // Then
      expectBothWrites()
      const redacted = 'Could not use ***** for https://shop.myshopify.com/admin/oauth/authorize?signup=*****&state=xyz'
      expect(publishEventMock.mock.calls[0]![2].error_message).toBe(redacted)
      expect(collectorCommandEvent().error_message).toBe(redacted)
      expect(collectorRequests()[0]![1]!.body).not.toMatch(/s3cr3t|s1gn4tur3/)
    })

    test.each(deliveries)('sends the same error message to both writes (%s)', async (delivery) => {
      // Given
      vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', '1')
      const errorMessage = "ENOENT: open '/Users/sample-user/theme/a.liquid' and '/home/other/theme'"

      // When
      await reportCommand(`policy home directory ${delivery}`, delivery, {exitMode: 'unexpected_error', errorMessage})

      // Then
      expectBothWrites()
      expect(publishEventMock.mock.calls[0]![2].error_message).toBe(errorMessage)
      expect(collectorCommandEvent().error_message).toBe(errorMessage)
    })

    test.each(deliveries)(
      'sends error and retry names without their text to the event collector only (%s)',
      async (delivery) => {
        // Given
        vi.stubEnv('SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS', '1')
        const themeEvents = [
          {name: 'error:network:http-503-service-unavailable', timestamp: 1643709599950},
          {name: 'retry:network-retry:socket hang up:attempt:1', timestamp: 1643709599960},
        ]

        // When
        await reportCommand(`policy theme event names ${delivery}`, delivery, {themeEvents})

        // Then
        expectBothWrites()
        expect(publishEventMock.mock.calls[0]![1].cmd_theme_events).toBe(JSON.stringify(themeEvents))
        expect(collectorCommandEvent().theme_details).toMatchObject({
          event_count: 2,
          events: [{name: 'error:network'}, {name: 'retry:network-retry:attempt:1'}],
        })
      },
    )
  })

  test('skips send-analytics before building a payload', async () => {
    // Given
    await startAnalytics({commandContent: {command: 'send-analytics'}, args: []})
    const config = {
      runHook: vi.fn(() => {
        throw new Error('Analytics hooks should not run')
      }),
      plugins: [],
    } as any

    // When
    await reportAnalyticsEvent({config, exitMode: 'ok'})

    // Then
    expect(config.runHook).not.toHaveBeenCalled()
    expect(execMock).not.toHaveBeenCalled()
    expect(publishEventMock).not.toHaveBeenCalled()
  })

  test('reports invalid analytics JSON received from stdin', async () => {
    // Given
    vi.mocked(readStdinString).mockResolvedValueOnce('{invalid')
    const outputMock = mockAndCaptureOutput()

    // When
    await sendAnalyticsEventFromStdin()

    // Then
    expect(outputMock.debug()).toContain('Failed to send analytics in background')
    expect(publishEventMock).not.toHaveBeenCalled()
    expect(sendErrorToBugsnag).toHaveBeenCalledOnce()
    expect(sendErrorToBugsnag).toHaveBeenCalledWith(expect.any(Error), 'expected_error')
  })

  test('sends the expected data to Monorail with cached app info', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'app', alias: 'alias'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      setLastSeenAuthMethod('partners_token')
      setLastSeenUserIdAfterAuth('cached-user-id', 'account')

      // Log some timings from the command, confirm that submitted timings are always rounded down
      await addPublicMetadata(() => ({
        cmd_all_timing_network_ms: 30.00001,
        cmd_all_timing_prompts_ms: 20,
      }))

      // When
      const pluginsMap = new Map()
      pluginsMap.set('@shopify/built-in', {})
      pluginsMap.set('a-custom-plugin', {})
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: pluginsMap,
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()
      // Then
      const version = CLI_KIT_VERSION
      const expectedPayloadPublic = {
        command: commandContent.command,
        cmd_all_alias_used: commandContent.alias,
        cmd_all_topic: commandContent.topic,
        time_start: 1643709599900,
        time_end: 1643709600000,
        total_time: 100,
        success: true,
        uname: 'darwin arm64',
        cli_version: version,
        ruby_version: '',
        node_version: process.version.replace('v', ''),
        is_employee: false,
        env_plugin_installed_any_custom: true,
        env_plugin_installed_shopify: JSON.stringify(['@shopify/built-in']),
        env_device_id: 'hashed-macaddress',
        env_cloud: 'localhost',
        cmd_all_exit: 'ok',
        cmd_all_timing_active_ms: 49,
        cmd_all_timing_network_ms: 30,
        cmd_all_timing_prompts_ms: 20,
        user_id: 'cached-user-id',
        env_auth_method: 'partners_token',
      }
      const expectedPayloadSensitive = {
        args: args.join(' '),
        metadata: expect.anything(),
        env_plugin_installed_all: JSON.stringify(['@shopify/built-in', 'a-custom-plugin']),
      }
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventMock.mock.calls[0]![1]).toMatchObject(expectedPayloadPublic)
      expect(publishEventMock.mock.calls[0]![2]).toMatchObject(expectedPayloadSensitive)
    })
  })

  test('uses a recorded command end time when reporting after postrun work', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'app'}
      const startTime = currentDate.getTime() - 100
      const commandEndTime = currentDate.getTime()
      await startAnalytics({commandContent, args, currentTime: startTime})
      await addSensitiveMetadata(() => ({
        commandStartOptions: {
          startTime,
          endTime: commandEndTime,
          startCommand: commandContent.command,
          startArgs: args,
        },
      }))
      vi.setSystemTime(new Date(commandEndTime + 60000))

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventMock.mock.calls[0]![1]).toMatchObject({
        time_start: startTime,
        time_end: commandEndTime,
        total_time: 100,
      })
    })
  })

  test('sends the expected data to Monorail when there is an error message', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      setLastSeenUserIdAfterAuth('cached-user-id', 'account')

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, errorMessage: 'Permission denied', exitMode: 'unexpected_error'})
      await sendReportedAnalyticsPayload()

      // Then
      const version = CLI_KIT_VERSION
      const expectedPayloadPublic = {
        command: commandContent.command,
        time_start: 1643709599900,
        time_end: 1643709600000,
        total_time: 100,
        success: false,
        uname: 'darwin arm64',
        cli_version: version,
        ruby_version: '',
        node_version: process.version.replace('v', ''),
        is_employee: false,
        user_id: 'cached-user-id',
      }
      const expectedPayloadSensitive = {
        args: args.join(' '),
        error_message: 'Permission denied',
        metadata: expect.anything(),
      }
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventMock.mock.calls[0]![1]).toMatchObject(expectedPayloadPublic)
      expect(publishEventMock.mock.calls[0]![2]).toMatchObject(expectedPayloadSensitive)
    })
  })

  test('does not send passwords to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'app'}
      const argsWithPassword = args.concat(['--password', 'shptka_abc123', '--store-password', 'store-secret'])
      await startAnalytics({commandContent, args: argsWithPassword, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      const expectedPayloadSensitive = {
        args: expect.stringMatching(/.*password \*\*\*\*\*.*store-password \*\*\*\*\*/),
        metadata: expect.anything(),
      }
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventMock.mock.calls[0]![2]).toMatchObject(expectedPayloadSensitive)
    })
  })

  test('does not send Shopify access tokens to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const accessToken = 'shpat_fake_token'
      const commandContent = {command: 'dev', topic: 'theme'}
      const argsWithPassword = args.concat(['--password', accessToken])
      await startAnalytics({commandContent, args: argsWithPassword, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({
        config,
        errorMessage: `Invalid value "${accessToken}" for header "X-Shopify-Access-Token"`,
        exitMode: 'unexpected_error',
      })
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.args).toContain('--password *****')
      expect(sensitivePayload.error_message).toBe('Invalid value "*****" for header "X-Shopify-Access-Token"')
      expect(JSON.stringify(publishEventMock.mock.calls[0])).not.toContain('shpat_')
    })
  })

  test('does not send theme passwords or app client secrets passed as command arguments to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'push', topic: 'theme'}
      const argsWithCredentials = args.concat([
        '--password',
        'shpat_synthetic0admin0token',
        '--password=synthetic-theme-access-password',
        '--client-secret',
        'synthetic-client-secret-one',
        '--client-secret=synthetic-client-secret-two',
      ])
      await startAnalytics({commandContent, args: argsWithCredentials, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.args).toContain(
        '--password ***** --password=***** --client-secret ***** --client-secret=*****',
      )
      expect(JSON.stringify(sensitivePayload)).not.toContain('synthetic')
    })
  })

  test('does not send theme passwords or app client secrets quoted in an error message to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'trigger', topic: 'app webhook'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({
        config,
        errorMessage: 'Command failed: shopify app webhook trigger --client-secret "synthetic secret" --password x1',
        exitMode: 'unexpected_error',
      })
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.error_message).toBe(
        'Command failed: shopify app webhook trigger --client-secret ***** --password *****',
      )
    })
  })

  test('does not send theme password or app client secret environment flags to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      const commandContent = {command: 'push', topic: 'theme'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      await addSensitiveMetadata(() => ({
        environmentFlags: JSON.stringify({
          store: 'example.myshopify.com',
          password: 'shpat_synthetic0admin0token',
          'client-secret': 'synthetic-client-secret',
        }),
      }))

      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventMock.mock.calls[0]![2]).toMatchObject({
        cmd_all_environment_flags: JSON.stringify({
          store: 'example.myshopify.com',
          password: '*****',
          'client-secret': '*****',
        }),
      })
    })
  })

  test('does not send environment variables that carry theme passwords or app client secrets to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      const commandContent = {command: 'push', topic: 'theme'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      await addSensitiveMetadata(() => ({
        environmentFlags: JSON.stringify({
          SHOPIFY_CLI_THEME_TOKEN: 'synthetic-theme-token',
          SHOPIFY_FLAG_PASSWORD: 'synthetic-theme-password',
          SHOPIFY_FLAG_CLIENT_SECRET: 'synthetic-client-secret',
        }),
      }))

      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventMock.mock.calls[0]![2]).toMatchObject({
        cmd_all_environment_flags: JSON.stringify({
          SHOPIFY_CLI_THEME_TOKEN: '*****',
          SHOPIFY_FLAG_PASSWORD: '*****',
          SHOPIFY_FLAG_CLIENT_SECRET: '*****',
        }),
      })
    })
  })

  test('does not send a custom GraphiQL key to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'app'}
      const argsWithKey = args.concat(['--graphiql-key', 'synthetic-key-one', '--graphiql-key=synthetic-key-two'])
      await startAnalytics({commandContent, args: argsWithKey, currentTime: currentDate.getTime() - 100})
      await addSensitiveMetadata(() => ({
        environmentFlags: JSON.stringify({
          'graphiql-key': 'synthetic-key-three',
          SHOPIFY_FLAG_GRAPHIQL_KEY: 'synthetic-key-four',
        }),
      }))

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.args).toContain('--graphiql-key ***** --graphiql-key=*****')
      expect(sensitivePayload).toMatchObject({
        cmd_all_environment_flags: JSON.stringify({
          'graphiql-key': '*****',
          SHOPIFY_FLAG_GRAPHIQL_KEY: '*****',
        }),
      })
      expect(JSON.stringify(sensitivePayload)).not.toContain('synthetic')
    })
  })

  test('does not let an empty flag value hide the next redacted flag from redaction', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'push', topic: 'theme'}
      const argsWithEmptyValues = args.concat([
        '--password',
        '',
        '--store-password',
        'synthetic-store-password',
        '--store-password',
        '',
        '--client-secret',
        'synthetic-client-secret',
        '--client-secret',
        '',
        '--graphiql-key',
        'synthetic-graphiql-key',
        '--graphiql-key',
        '',
        '--signup',
        'synthetic-signup-token',
        '--signup',
        '',
        '--password',
        'shpat_synthetic0admin0token',
      ])
      await startAnalytics({commandContent, args: argsWithEmptyValues, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.args).toContain(
        [
          '--password  --store-password *****',
          '--store-password  --client-secret *****',
          '--client-secret  --graphiql-key *****',
          '--graphiql-key  --signup *****',
          '--signup  --password *****',
        ].join(' '),
      )
      expect(JSON.stringify(sensitivePayload)).not.toContain('synthetic')
    })
  })

  test('does not send credential values that start with two dashes to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'theme'}
      const argsWithDashedValues = args.concat([
        '--store-password',
        '--synthetic-storefront-password',
        '--password',
        '--synthetic-theme-password',
        '--client-secret',
        '--synthetic-client-secret',
        '--graphiql-key',
        '--synthetic-graphiql-key',
      ])
      await startAnalytics({commandContent, args: argsWithDashedValues, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.args).toContain(
        '--store-password ***** --password ***** --client-secret ***** --graphiql-key *****',
      )
      expect(JSON.stringify(sensitivePayload)).not.toContain('synthetic')
    })
  })

  test('does not send part of a credential argument that holds spaces to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'trigger', topic: 'app webhook'}
      const argsWithSpacedValues = args.concat([
        '--client-secret',
        'synthetic leakedone',
        '--client-secret=synthetic leakedtwo',
        '--password',
        'synthetic leakedthree',
        '--password=synthetic leakedfour',
      ])
      await startAnalytics({commandContent, args: argsWithSpacedValues, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({
        config,
        errorMessage: 'Nonexistent flags: --client-secret=synthetic leakedtwo, --password=synthetic leakedfour',
        exitMode: 'expected_error',
      })
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.args).toBe(
        `--path ${args[1]} --client-secret ***** --client-secret=***** --password ***** --password=*****`,
      )
      expect(sensitivePayload.error_message).toBe('Nonexistent flags: --client-secret=***** --password=*****')
      expect(JSON.stringify(sensitivePayload)).not.toMatch(/synthetic|leaked/)
    })
  })

  test('does not send part of a credential from an environment file to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'push', topic: 'theme'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      const environmentFilePath = joinPath(args[1]!, 'shopify.theme.toml')
      await writeFile(
        environmentFilePath,
        encodeToml({
          environments: {
            production: {
              store: 'example.myshopify.com',
              password: 'synthetic"quoted"password',
              'client-secret': 'synthetic\\backslash',
              'store-password': 'synthetic\\"mixed',
            },
          },
        }),
      )
      await loadEnvironment('production', 'shopify.theme.toml', {from: args[1]})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(JSON.parse(sensitivePayload.cmd_all_environment_flags as string)).toEqual({
        store: 'example.myshopify.com',
        password: '*****',
        'client-secret': '*****',
        'store-password': '*****',
      })
      expect(JSON.stringify(sensitivePayload)).not.toMatch(/synthetic|quoted|backslash|mixed/)
    })
  })

  // One case for each entry of the table that both the structured masks and the fallback patterns come from.
  describe.each(CREDENTIAL_FLAGS)('the credential flag $name', ({name, environmentVariables}) => {
    const environmentKeys = [name, ...environmentVariables]
    const maskedEnvironmentFlags = Object.fromEntries(environmentKeys.map((key) => [key, '*****']))

    test('is masked whole in the arguments, the error message and an environment file', async () => {
      await inProjectWithFile('package.json', async (args) => {
        // Given
        const commandContent = {command: 'push', topic: 'theme'}
        const argsWithCredentials = args.concat([`--${name}`, 'synthetic value one', `--${name}=synthetic "value" two`])
        await startAnalytics({commandContent, args: argsWithCredentials, currentTime: currentDate.getTime() - 100})
        const environmentFilePath = joinPath(args[1]!, 'shopify.theme.toml')
        const environmentFlags = Object.fromEntries(environmentKeys.map((key) => [key, `synthetic\\"${key}\\value`]))
        await writeFile(environmentFilePath, encodeToml({environments: {production: environmentFlags}}))
        await loadEnvironment('production', 'shopify.theme.toml', {from: args[1]})

        // When
        const config = {
          runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
          plugins: [],
        } as any
        await reportAnalyticsEvent({
          config,
          errorMessage: `Nonexistent flags: --${name}=synthetic "value" two`,
          exitMode: 'expected_error',
        })
        await sendReportedAnalyticsPayload()

        // Then
        expect(publishEventMock).toHaveBeenCalledOnce()
        const sensitivePayload = publishEventMock.mock.calls[0]![2]
        expect(sensitivePayload.args).toBe(`--path ${args[1]} --${name} ***** --${name}=*****`)
        expect(sensitivePayload.error_message).toBe(`Nonexistent flags: --${name}=*****`)
        expect(JSON.parse(sensitivePayload.cmd_all_environment_flags as string)).toEqual(maskedEnvironmentFlags)
        expect(JSON.stringify(sensitivePayload)).not.toContain('synthetic')
      })
    })

    test('is masked by the fallback patterns where the arguments do not hold the value', async () => {
      await inProjectWithFile('package.json', async (args) => {
        // Given
        const commandContent = {command: 'push', topic: 'theme'}
        await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
        await addSensitiveMetadata(() => ({
          environmentFlags: JSON.stringify(Object.fromEntries(environmentKeys.map((key) => [key, `synthetic-${key}`]))),
        }))

        // When
        const config = {
          runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
          plugins: [],
        } as any
        await reportAnalyticsEvent({
          config,
          errorMessage: `Command failed: shopify theme push --${name} synthetic-one --${name}=synthetic-two`,
          exitMode: 'unexpected_error',
        })
        await sendReportedAnalyticsPayload()

        // Then
        expect(publishEventMock).toHaveBeenCalledOnce()
        const sensitivePayload = publishEventMock.mock.calls[0]![2]
        expect(sensitivePayload.error_message).toBe(
          `Command failed: shopify theme push --${name} ***** --${name}=*****`,
        )
        expect(JSON.parse(sensitivePayload.cmd_all_environment_flags as string)).toEqual(maskedEnvironmentFlags)
        expect(JSON.stringify(sensitivePayload)).not.toContain('synthetic')
      })
    })
  })

  test('does not send store password environment flags to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      const commandContent = {command: 'dev', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      await addSensitiveMetadata(() => ({
        environmentFlags: JSON.stringify({'store-password': 'store-secret'}),
      }))

      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventMock.mock.calls[0]![2]).toMatchObject({
        cmd_all_environment_flags: JSON.stringify({'store-password': '*****'}),
      })
    })
  })

  test('does not send signup JWTs passed as command arguments to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const signupJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzdG9yZSJ9.s1gn4tur3'
      const commandContent = {command: 'stripe-auth', topic: 'store'}
      const argsWithSignup = args.concat(['--signup', signupJwt, '--scopes', `--signup=${signupJwt}`])
      await startAnalytics({commandContent, args: argsWithSignup, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.args).toContain('--signup *****')
      expect(sensitivePayload.args).toContain('--signup=*****')
      expect(JSON.stringify(sensitivePayload)).not.toContain('s1gn4tur3')
    })
  })

  test('does not send signup JWTs that were quoted on the command line to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const signupJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzdG9yZSJ9.s1gn4tur3'
      const commandContent = {command: 'stripe-auth', topic: 'store'}
      const argsWithSignup = args.concat(['--signup', `"${signupJwt}"`])
      await startAnalytics({commandContent, args: argsWithSignup, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.args).toContain('--signup *****')
      expect(JSON.stringify(sensitivePayload)).not.toContain('s1gn4tur3')
    })
  })

  test('does not send signup environment flags to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      const commandContent = {command: 'stripe-auth', topic: 'store'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})
      await addSensitiveMetadata(() => ({
        environmentFlags: JSON.stringify({signup: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzdG9yZSJ9.s1gn4tur3'}),
      }))

      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventMock.mock.calls[0]![2]).toMatchObject({
        cmd_all_environment_flags: JSON.stringify({signup: '*****'}),
      })
    })
  })

  test('does not send signup credentials carried in an authorization URL to Monorail', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'stripe-auth', topic: 'store'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({
        config,
        errorMessage:
          'Could not open https://shop.myshopify.com/admin/oauth/authorize?client_id=abc&signup=eyJhbGciOiJIUzI1NiJ9.s1gn4tur3&state=xyz',
        exitMode: 'unexpected_error',
      })
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.error_message).toContain('signup=*****&state=xyz')
      expect(JSON.stringify(sensitivePayload)).not.toContain('s1gn4tur3')
    })
  })

  test('sends URLs whose path merely mentions signup without redacting them', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({
        config,
        errorMessage: 'Create an account at https://partners.shopify.com/signup and retry with from_signup=true',
        exitMode: 'unexpected_error',
      })
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      expect(publishEventMock.mock.calls[0]![2].error_message).toBe(
        'Create an account at https://partners.shopify.com/signup and retry with from_signup=true',
      )
    })
  })

  test('sends analytics when a redacted flag value was quoted on the command line', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'app'}
      const argsWithPassword = args.concat(['--store-password', '"store secret"'])
      await startAnalytics({commandContent, args: argsWithPassword, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})
      await sendReportedAnalyticsPayload()

      // Then
      expect(publishEventMock).toHaveBeenCalledOnce()
      const sensitivePayload = publishEventMock.mock.calls[0]![2]
      expect(sensitivePayload.args).toContain('--store-password *****')
      expect(JSON.stringify(sensitivePayload)).not.toContain('store secret')
    })
  })

  test('sends only allowlisted Shopify environment variables in sensitive payload', async () => {
    const originalShopifyInvokedBy = process.env.SHOPIFY_INVOKED_BY
    const originalShopifyCliAgent = process.env.SHOPIFY_CLI_AGENT
    const originalShopifyCliAgentInfo = process.env.SHOPIFY_CLI_AGENT_INFO
    const originalShopifyCliAgentIds = process.env.SHOPIFY_CLI_AGENT_IDS
    const originalShopifySomethingKey = process.env.SHOPIFY_SOMETHING_KEY
    process.env.SHOPIFY_INVOKED_BY = 'shopify-function-test-helpers'
    process.env.SHOPIFY_CLI_AGENT = 'test-agent'
    process.env.SHOPIFY_CLI_AGENT_INFO = 'n:test-agent|v:1.0.0|p:test-provider|m:test-model'
    process.env.SHOPIFY_CLI_AGENT_IDS = 's:session-id|r:run-id|i:instance-id'
    process.env.SHOPIFY_SOMETHING_KEY = '123'

    try {
      await inProjectWithFile('package.json', async (args) => {
        const commandContent = {command: 'dev', topic: 'app'}
        await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})

        // When
        const config = {
          runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
          plugins: [],
        } as any
        await reportAnalyticsEvent({config, exitMode: 'ok'})
        await sendReportedAnalyticsPayload()

        // Then
        const sensitivePayload = publishEventMock.mock.calls[0]![2]
        expect(publishEventMock).toHaveBeenCalledOnce()
        expect(sensitivePayload).toHaveProperty('env_shopify_variables')
        expect(sensitivePayload.env_shopify_variables).toBeDefined()

        const shopifyVars = JSON.parse(sensitivePayload.env_shopify_variables as string)
        expect(shopifyVars).toHaveProperty('SHOPIFY_INVOKED_BY', 'shopify-function-test-helpers')
        expect(shopifyVars).toHaveProperty('SHOPIFY_CLI_AGENT', 'test-agent')
        expect(shopifyVars).toHaveProperty(
          'SHOPIFY_CLI_AGENT_INFO',
          'n:test-agent|v:1.0.0|p:test-provider|m:test-model',
        )
        expect(shopifyVars).toHaveProperty('SHOPIFY_CLI_AGENT_IDS', 's:session-id|r:run-id|i:instance-id')
        expect(shopifyVars).not.toHaveProperty('SHOPIFY_SOMETHING_KEY')
      })
    } finally {
      restoreEnvVariable('SHOPIFY_INVOKED_BY', originalShopifyInvokedBy)
      restoreEnvVariable('SHOPIFY_CLI_AGENT', originalShopifyCliAgent)
      restoreEnvVariable('SHOPIFY_CLI_AGENT_INFO', originalShopifyCliAgentInfo)
      restoreEnvVariable('SHOPIFY_CLI_AGENT_IDS', originalShopifyCliAgentIds)
      restoreEnvVariable('SHOPIFY_SOMETHING_KEY', originalShopifySomethingKey)
    }
  })

  test('does nothing when analytics are disabled', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      vi.mocked(analyticsDisabled).mockReturnValueOnce(true)
      const commandContent = {command: 'dev', topic: 'app'}
      await startAnalytics({commandContent, args, currentTime: currentDate.getTime() - 100})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})

      // Then
      expect(publishMonorailEvent).not.toHaveBeenCalled()
    })
  })

  test('shows an error if something else fails', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'app'}
      vi.mocked(os.platformAndArch).mockImplementationOnce(() => {
        throw new Error('Boom!')
      })
      const outputMock = mockAndCaptureOutput()
      await startAnalytics({commandContent, args})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})

      // Then
      expect(outputMock.debug()).toMatch('Failed to report usage analytics: Boom!')
    })
  })

  test('reports telemetry failures to Bugsnag', async () => {
    await inProjectWithFile('package.json', async (args) => {
      // Given
      const commandContent = {command: 'dev', topic: 'app'}
      const telemetryError = new Error('OTLP endpoint unavailable')
      vi.mocked(os.platformAndArch).mockImplementationOnce(() => {
        throw telemetryError
      })
      vi.mocked(sendErrorToBugsnag).mockResolvedValue({
        error: telemetryError,
        reported: true,
        unhandled: false,
      })
      const outputMock = mockAndCaptureOutput()
      await startAnalytics({commandContent, args})

      // When
      const config = {
        runHook: vi.fn().mockResolvedValue({successes: [], failures: []}),
        plugins: [],
      } as any
      await reportAnalyticsEvent({config, exitMode: 'ok'})

      // Then
      expect(sendErrorToBugsnag).toHaveBeenCalledOnce()
      expect(sendErrorToBugsnag).toHaveBeenCalledWith(telemetryError, 'expected_error')
      expect(outputMock.debug()).toMatch('Failed to report usage analytics: OTLP endpoint unavailable')
    })
  })

  describe('recordTiming', () => {
    test('delegates to store.recordTiming', () => {
      // Given
      const eventName = 'test-timing-event'

      // When
      recordTiming(eventName)

      // Then
      expect(store.recordTiming).toHaveBeenCalledOnce()
      expect(store.recordTiming).toHaveBeenCalledWith(eventName)
    })

    test('passes through different event names correctly', () => {
      // When
      recordTiming('event-1')
      recordTiming('event-2')
      recordTiming('another-event')

      // Then
      expect(store.recordTiming).toHaveBeenCalledTimes(3)
      expect(store.recordTiming).toHaveBeenNthCalledWith(1, 'event-1')
      expect(store.recordTiming).toHaveBeenNthCalledWith(2, 'event-2')
      expect(store.recordTiming).toHaveBeenNthCalledWith(3, 'another-event')
    })
  })

  describe('recordError', () => {
    test('delegates to store.recordError with Error object', () => {
      // Given
      const error = new Error('Test error message')

      // When
      recordError(error)

      // Then
      expect(store.recordError).toHaveBeenCalledOnce()
      expect(store.recordError).toHaveBeenCalledWith(error)
    })

    test('delegates to store.recordError with string', () => {
      // Given
      const errorString = 'String error message'

      // When
      recordError(errorString)

      // Then
      expect(store.recordError).toHaveBeenCalledOnce()
      expect(store.recordError).toHaveBeenCalledWith(errorString)
    })

    test('delegates to store.recordError with arbitrary objects', () => {
      // Given
      const errorObj = {code: 'ERR_001', message: 'Custom error'}

      // When
      recordError(errorObj)

      // Then
      expect(store.recordError).toHaveBeenCalledOnce()
      expect(store.recordError).toHaveBeenCalledWith(errorObj)
    })

    test('passes through null and undefined', () => {
      // When
      recordError(null)
      recordError(undefined)

      // Then
      expect(store.recordError).toHaveBeenCalledTimes(2)
      expect(store.recordError).toHaveBeenNthCalledWith(1, null)
      expect(store.recordError).toHaveBeenNthCalledWith(2, undefined)
    })
  })

  describe('recordRetry', () => {
    test('delegates to store.recordRetry', () => {
      // Given
      const url = 'https://api.example.com/themes'
      const operation = 'upload'

      // When
      recordRetry(url, operation)

      // Then
      expect(store.recordRetry).toHaveBeenCalledOnce()
      expect(store.recordRetry).toHaveBeenCalledWith(url, operation)
    })

    test('passes through different URLs and operations', () => {
      // When
      recordRetry('https://api1.com', 'upload')
      recordRetry('https://api2.com', 'download')
      recordRetry('https://api3.com', 'sync')

      // Then
      expect(store.recordRetry).toHaveBeenCalledTimes(3)
      expect(store.recordRetry).toHaveBeenNthCalledWith(1, 'https://api1.com', 'upload')
      expect(store.recordRetry).toHaveBeenNthCalledWith(2, 'https://api2.com', 'download')
      expect(store.recordRetry).toHaveBeenNthCalledWith(3, 'https://api3.com', 'sync')
    })

    test('handles empty strings', () => {
      // When
      recordRetry('', '')

      // Then
      expect(store.recordRetry).toHaveBeenCalledOnce()
      expect(store.recordRetry).toHaveBeenCalledWith('', '')
    })
  })

  describe('recordEvent', () => {
    test('delegates to store.recordEvent', () => {
      // Given
      const eventName = 'custom-event'

      // When
      recordEvent(eventName)

      // Then
      expect(store.recordEvent).toHaveBeenCalledOnce()
      expect(store.recordEvent).toHaveBeenCalledWith(eventName)
    })

    test('passes through various event names', () => {
      // When
      recordEvent('theme-dev-started')
      recordEvent('file-watcher-connected')
      recordEvent('user-action:save')
      recordEvent('system-event:reload')

      // Then
      expect(store.recordEvent).toHaveBeenCalledTimes(4)
      expect(store.recordEvent).toHaveBeenNthCalledWith(1, 'theme-dev-started')
      expect(store.recordEvent).toHaveBeenNthCalledWith(2, 'file-watcher-connected')
      expect(store.recordEvent).toHaveBeenNthCalledWith(3, 'user-action:save')
      expect(store.recordEvent).toHaveBeenNthCalledWith(4, 'system-event:reload')
    })

    test('handles special characters in event names', () => {
      // When
      recordEvent('event:with:colons')
      recordEvent('event-with-dashes')
      recordEvent('event_with_underscores')
      recordEvent('event.with.dots')

      // Then
      expect(store.recordEvent).toHaveBeenCalledTimes(4)
    })
  })

  describe('public API integration', () => {
    test('all functions are properly exported and callable', () => {
      // When
      // Then
      expect(typeof recordTiming).toBe('function')
      expect(typeof recordError).toBe('function')
      expect(typeof recordRetry).toBe('function')
      expect(typeof recordEvent).toBe('function')
    })

    test('functions can be called in sequence', () => {
      // When
      recordEvent('operation-start')
      recordTiming('file-upload')
      recordRetry('https://api.example.com', 'upload')
      recordError(new Error('Upload failed'))
      recordTiming('file-upload')
      recordEvent('operation-end')

      // Then
      expect(store.recordEvent).toHaveBeenCalledTimes(2)
      expect(store.recordTiming).toHaveBeenCalledTimes(2)
      expect(store.recordRetry).toHaveBeenCalledTimes(1)
      expect(store.recordError).toHaveBeenCalledTimes(1)
    })
  })
})
