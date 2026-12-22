import {
  errorHandler,
  cleanStackFrameFilePath,
  addBugsnagMetadata,
  sendErrorToBugsnag,
  registerCleanBugsnagErrorsFromWithinPlugins,
} from './error-handler.js'
import * as metadata from './metadata.js'
import {analyticsDisabled, ciPlatform, cloudEnvironment, isUnitTest, macAddress} from './context/local.js'
import {mockAndCaptureOutput} from './testing/output.js'
import * as error from './error.js'
import {hashString} from './crypto.js'
import {isLocalEnvironment} from '../../private/node/context/service.js'
import {getLastSeenUserIdAfterAuth} from '../../private/node/session.js'
import {GraphQLClientError} from '../../private/node/api/headers.js'
import {AnonymousErrorReport} from '../../private/node/analytics/anonymous-error-report.js'

import {settings} from '@oclif/core'
import Bugsnag, {Breadcrumb, Device, Event, OnErrorCallback} from '@bugsnag/js'
import {beforeEach, describe, expect, test, vi} from 'vitest'

const onNotify = vi.fn()
const capturedEventHandler = vi.fn()
let lastBugsnagEvent: Event | undefined
let breadcrumbsOfNextBugsnagEvent: Breadcrumb[] = []
let clientMetadataOfNextBugsnagEvent: {[section: string]: {[key: string]: unknown}} = {}
// The Node client describes the machine before the report's own callback runs.
let deviceOfNextBugsnagEvent: Device = {}

vi.mock('process')
vi.mock('@bugsnag/js', async (importOriginal) => {
  const {default: realBugsnag} = await importOriginal<typeof import('@bugsnag/js')>()
  const RealEvent = (realBugsnag as unknown as {Event: typeof Event}).Event
  return {
    default: {
      Event: RealEvent,
      notify: (reportedError: any, eventHandler: any, callback: any) => {
        onNotify(reportedError)
        // A real event, with the breadcrumbs and the metadata that the client merges into each event
        const event = RealEvent.create(
          reportedError,
          true,
          {unhandled: false, severity: 'warning', severityReason: {type: 'handledException'}},
          'notify()',
          0,
        )
        event.breadcrumbs = breadcrumbsOfNextBugsnagEvent
        event.device = deviceOfNextBugsnagEvent
        Object.entries(clientMetadataOfNextBugsnagEvent).forEach(([section, values]) => {
          event.addMetadata(section, values)
        })
        vi.spyOn(event, 'setUser')
        vi.spyOn(event, 'addMetadata')
        eventHandler(event)
        capturedEventHandler(event)
        lastBugsnagEvent = event
        callback(null)
      },
      isStarted: () => true,
      addOnError: vi.fn(),
    },
  }
})
vi.mock('./cli.js')
vi.mock('./context/local.js')
vi.mock('../../public/node/crypto.js')
vi.mock('../../private/node/context/service.js')
vi.mock('../../private/node/session.js')
vi.mock('@oclif/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@oclif/core')>()),
  settings: {
    debug: false,
  },
  Interfaces: {},
}))

beforeEach(() => {
  vi.mocked(ciPlatform).mockReturnValue({isCI: true, name: 'vitest', metadata: {}})
  vi.mocked(macAddress).mockResolvedValue('macAddress')
  vi.mocked(cloudEnvironment).mockReturnValue({platform: 'localhost', editor: false})
  vi.mocked(hashString).mockReturnValue('hashed-macaddress')
  vi.mocked(isUnitTest).mockReturnValue(true)
  onNotify.mockClear()
  capturedEventHandler.mockClear()
  lastBugsnagEvent = undefined
  breadcrumbsOfNextBugsnagEvent = []
  clientMetadataOfNextBugsnagEvent = {}
  deviceOfNextBugsnagEvent = {}
  vi.mocked(settings).debug = false
  vi.mocked(isLocalEnvironment).mockReturnValue(false)
  vi.mocked(getLastSeenUserIdAfterAuth).mockResolvedValue('test-user-id-123')
})

describe('errorHandler', async () => {
  test('finishes the execution without exiting the process when cancel execution exception is raised', async () => {
    // Given
    vi.spyOn(process, 'exit').mockResolvedValue(null as never)

    // When
    await errorHandler(new error.CancelExecution())

    // Then
    expect(process.exit).toBeCalledTimes(0)
  })

  test('finishes the execution without exiting the process and display a custom message when cancel execution exception is raised with a message', async () => {
    // Given
    vi.spyOn(process, 'exit').mockResolvedValue(null as never)
    const outputMock = mockAndCaptureOutput()

    // When
    await errorHandler(new error.CancelExecution('Custom message'))

    // Then
    expect(outputMock.info()).toMatch('✨  Custom message')
    expect(process.exit).toBeCalledTimes(0)
  })

  test('finishes the execution without exiting the process when AbortSilentError is raised', async () => {
    // Given
    vi.spyOn(process, 'exit').mockResolvedValue(null as never)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await errorHandler(new error.AbortSilentError())

    // Then
    expect(outputMock.info()).toBe('')
    expect(process.exit).toBeCalledTimes(0)
  })
})

describe('bugsnag stack cleaning', () => {
  test.each([
    ['dependency in relative path', 'cool-project/node_modules/deppy/foo/bar.ts', 'deppy/foo/bar.ts'],
    ['dependency in absolute path', '/Users/ju/Desktop/cool/node_modules/deppy/foo/bar.ts', 'deppy/foo/bar.ts'],
    ['plugin in project', 'node_modules/@plugin/name/foo/bar.ts', '@plugin/name/foo/bar.ts'],
    ['plugin outside project', '/global/node_modules/@plugin/global/foo/bar.ts', '@plugin/global/foo/bar.ts'],
    ['some relative path', 'users/own/code.ts', 'users/own/code.ts'],
    ['some absolute path', '/global/code.ts', '/global/code.ts'],
    [
      'plugin in a complex location',
      'node_modules/.something/@plugin+complex/@plugin/complex-path/foo/bar.ts',
      '@plugin/complex-path/foo/bar.ts',
    ],
  ])('%s', (_, path, result) => {
    expect(
      cleanStackFrameFilePath({
        currentFilePath: path,
        projectRoot: '/my/project',
        pluginLocations: [
          {
            name: '@plugin/name',
            pluginPath: '/my/project/node_modules/@plugin/name',
          },
          {
            name: '@plugin/global',
            pluginPath: '/global/node_modules/@plugin/global',
          },
          {
            name: '@plugin/complex-path',
            pluginPath: '/my/project/node_modules/.something/@plugin+complex/@plugin/complex-path',
          },
        ],
      }),
    ).toEqual(result)
  })
})

describe('bugsnag metadata', () => {
  test('includes public data', async () => {
    const event = {
      addMetadata: vi.fn(),
    }
    const mockConfig = {
      runHook: () => Promise.resolve({successes: []}),
      plugins: [],
    }
    await addBugsnagMetadata(event as any, mockConfig as any)
    expect(event.addMetadata).toHaveBeenCalled()
  })
})

describe('skips sending errors to Bugsnag', () => {
  test('when using local services', async () => {
    // Given
    vi.mocked(isLocalEnvironment).mockReturnValue(true)
    const mockOutput = mockAndCaptureOutput()
    const toThrow = new Error('In test')

    // When
    const res = await sendErrorToBugsnag(toThrow, 'unexpected_error')

    // Then
    expect(res.reported).toEqual(false)
    expect(res.error).toEqual(toThrow)
    expect(res.unhandled).toBeUndefined()
    expect(onNotify).not.toHaveBeenCalled()
    expect(mockOutput.debug()).toMatch('Skipping Bugsnag report')
  })

  test('when settings.debug is true', async () => {
    // Given
    vi.mocked(settings).debug = true
    const mockOutput = mockAndCaptureOutput()
    const toThrow = new Error('In test')

    // When
    const res = await sendErrorToBugsnag(toThrow, 'unexpected_error')

    // Then
    expect(res.reported).toEqual(false)
    expect(res.error).toEqual(toThrow)
    expect(res.unhandled).toBeUndefined()
    expect(onNotify).not.toHaveBeenCalled()
    expect(mockOutput.debug()).toMatch('Skipping Bugsnag report')
  })

  test('when error is expected', async () => {
    const mockOutput = mockAndCaptureOutput()
    const res = await sendErrorToBugsnag(new error.AbortError('In test'), 'expected_error')
    expect(res.reported).toEqual(false)
    expect(res.unhandled).toBeUndefined()
    expect(onNotify).not.toHaveBeenCalled()
    expect(mockOutput.debug()).toMatch('Skipping Bugsnag report for expected error')
  })
})

describe('sends errors to Bugsnag', () => {
  test('processes Error instances as unhandled', async () => {
    const toThrow = new Error('In test')
    capturedEventHandler.mockClear()

    const res = await sendErrorToBugsnag(toThrow, 'unexpected_error')
    expect(res.reported).toEqual(true)
    expect(res.unhandled).toEqual(true)

    const {error} = res as any

    expect(error.stack).toMatch(/^Error: In test/)
    expect(error.stack).not.toEqual(toThrow.stack)
    expect(onNotify).toHaveBeenCalledWith(res.error)
  })

  test('redacts Shopify credentials from the reported message and stack', async () => {
    const toThrow = new Error('Invalid value "shpat_fake_token" for header "X-Shopify-Access-Token"')

    const res = await sendErrorToBugsnag(toThrow, 'unexpected_error')

    expect(res.reported).toEqual(true)
    const {error} = res as any
    expect(error.message).toEqual('Invalid value "*****" for header "X-Shopify-Access-Token"')
    expect(error.stack).toMatch(/^Error: Invalid value "\*\*\*\*\*" for header "X-Shopify-Access-Token"\n/)
    expect(error.stack).not.toContain('shpat_')
    expect(onNotify).toHaveBeenCalledWith(error)
  })

  test('redacts Shopify credentials from string errors', async () => {
    const res = await sendErrorToBugsnag('Wrong password shptka_fake_password', 'unexpected_error')

    expect(res.reported).toEqual(true)
    const {error} = res as any
    expect(error.message).toEqual('Wrong password *****')
    expect(error.stack).not.toContain('shptka_')
  })

  test('redacts Shopify credentials from the console output in the breadcrumbs', async () => {
    breadcrumbsOfNextBugsnagEvent = [
      {
        message: 'Console output',
        type: 'log',
        timestamp: new Date(),
        metadata: {severity: 'warn', '[0]': '╭─ error ─╮\n│ Invalid value "shpat_fake_token" for header │'},
      },
      {
        message: 'Request sent',
        type: 'request',
        timestamp: new Date(),
        metadata: {request: {headers: {'X-Shopify-Access-Token': 'shpat_fake_token'}}},
      },
    ]
    const clientBreadcrumbs = breadcrumbsOfNextBugsnagEvent

    await sendErrorToBugsnag(new Error('Invalid value "shpat_fake_token" for header'), 'unexpected_error')

    expect(lastBugsnagEvent!.breadcrumbs).toEqual([
      expect.objectContaining({
        message: 'Console output',
        metadata: {severity: 'warn', '[0]': '╭─ error ─╮\n│ Invalid value "*****" for header │'},
      }),
      expect.objectContaining({
        message: 'Request sent',
        metadata: {request: {headers: {'X-Shopify-Access-Token': '*****'}}},
      }),
    ])
    expect(clientBreadcrumbs[1]!.metadata).toEqual({request: {headers: {'X-Shopify-Access-Token': 'shpat_fake_token'}}})
  })

  test('builds the grouping hash from the message without its Shopify tokens', async () => {
    await metadata.addSensitiveMetadata(() => ({
      commandStartOptions: {startTime: Date.now(), startCommand: 'theme push', startArgs: []},
    }))

    await sendErrorToBugsnag(
      new Error('Invalid value "shpat_fake_token_value" for header "X-Shopify-Access-Token"'),
      'unexpected_error',
    )

    expect(lastBugsnagEvent!.groupingHash).toEqual('theme:authentication:invalid-value-for-header-x-shopify-access')
    expect(lastBugsnagEvent!.groupingHash).not.toMatch(/shpat|fake|token-value/)
  })

  test('redacts Shopify credentials from the metadata and the error message of the report', async () => {
    const pluginMetadata = {
      overriddenEnvironmentVariables: [{isSecret: true, key: 'PRIVATE_API_TOKEN', value: 'shpat_fake_token'}],
    }
    clientMetadataOfNextBugsnagEvent = {config: pluginMetadata}

    await sendErrorToBugsnag(new Error('Request failed with atkn_2.fake-identity_token'), 'unexpected_error')

    expect(lastBugsnagEvent!.errors[0]!.errorMessage).toEqual('Request failed with *****')
    expect(lastBugsnagEvent!.getMetadata('config')).toEqual({
      overriddenEnvironmentVariables: [{isSecret: true, key: 'PRIVATE_API_TOKEN', value: '*****'}],
    })
    const report = JSON.stringify(lastBugsnagEvent)
    expect(report).not.toContain('shpat_')
    expect(report).not.toContain('atkn_')
    expect(pluginMetadata.overriddenEnvironmentVariables[0]!.value).toEqual('shpat_fake_token')
  })

  test('reports an anonymous error without the console output, the user, the machine or the command', async () => {
    breadcrumbsOfNextBugsnagEvent = [
      {
        message: 'Console output',
        type: 'log',
        timestamp: new Date(),
        metadata: {severity: 'warn', '[0]': 'Current account: someone@example.com'},
      },
    ]
    deviceOfNextBugsnagEvent = {
      hostname: 'someones-laptop',
      osName: 'darwin (arm64)',
      osVersion: '24.1.0',
      runtimeVersions: {node: '22.20.0'},
      totalMemory: 17179869184,
      freeMemory: 1073741824,
      time: new Date(0),
    }
    clientMetadataOfNextBugsnagEvent = {
      Environment: {env_device_id: 'hashed-macaddress', env_auth_method: 'device_auth'},
      Command: {command: 'auth login'},
    }
    await metadata.addSensitiveMetadata(() => ({
      commandStartOptions: {startTime: Date.now(), startCommand: 'auth login', startArgs: []},
    }))
    // A real report keeps stack frames outside the CLI's packages as they are, such as in the user's home folder.
    const failure = new AnonymousErrorReport('Auto-upgrade failed: Error: Command failed', {package_manager: 'npm'})
    failure.stack = `Error: ${failure.message}\n    at upgrade (/home/someone/.npm-global/lib/node_modules/@shopify/cli/dist/upgrade.js:1:2)`

    const res = await sendErrorToBugsnag(failure, 'unexpected_error')

    expect(res.reported).toEqual(true)
    const report = JSON.parse(JSON.stringify(lastBugsnagEvent))
    expect(report.breadcrumbs).toEqual([])
    expect(report.device).toEqual({
      osName: 'darwin (arm64)',
      osVersion: '24.1.0',
      runtimeVersions: {node: '22.20.0'},
      time: new Date(0).toISOString(),
    })
    expect(report.user).toEqual({})
    expect(report.metaData).toEqual({details: {package_manager: 'npm'}})
    expect(report.exceptions[0].message).toEqual('Auto-upgrade failed: Error: Command failed')
    expect(report.exceptions[0].stacktrace[0].file).toEqual('@shopify/cli/dist/upgrade.js')
    expect(JSON.stringify(report)).not.toMatch(/someone|hashed-macaddress|test-user-id-123|auth login/)
  })

  test.each([
    ['a link to a checkout of the CLI', '/home/someone/code/cli/packages/cli/dist/upgrade.js', 'dist/upgrade.js'],
    ['a file outside any package', '/home/someone/scripts/start.js', 'start.js'],
    ['a Windows file with a lowercase drive letter', 'c:/Users/someone/scripts/start.js', 'start.js'],
  ])('reports an anonymous error with the paths of %s cut down to the file', async (_, path, expected) => {
    const failure = new AnonymousErrorReport('Auto-upgrade failed', {package_manager: 'npm'})
    failure.stack = `Error: ${failure.message}\n    at upgrade (${path}:1:2)`

    await sendErrorToBugsnag(failure, 'unexpected_error')

    const report = JSON.parse(JSON.stringify(lastBugsnagEvent))
    expect(report.exceptions[0].stacktrace[0].file).toEqual(expected)
    expect(JSON.stringify(report)).not.toMatch(/someone/)
  })

  test('keeps a frame path that already names the package, so that the source maps still apply', async () => {
    // The cleanup that the CLI registers for its plugins turns frames into the package's own paths first.
    const failure = new AnonymousErrorReport('Auto-upgrade failed', {package_manager: 'npm'})
    failure.stack = `Error: ${failure.message}\n    at upgrade (@shopify/cli/dist/chunk-ABC.js:1:2)`

    await sendErrorToBugsnag(failure, 'unexpected_error')

    const report = JSON.parse(JSON.stringify(lastBugsnagEvent))
    expect(report.exceptions[0].stacktrace[0].file).toEqual('@shopify/cli/dist/chunk-ABC.js')
  })

  test('groups an anonymous error without the command that ran', async () => {
    // A theme command succeeded, then its upgrade failed with an error that has a category of its own.
    await metadata.addSensitiveMetadata(() => ({
      commandStartOptions: {startTime: Date.now(), startCommand: 'theme push', startArgs: []},
    }))
    const failure = new AnonymousErrorReport('Auto-upgrade failed: ENOENT: no such file or directory', {
      package_manager: 'npm',
    })

    await sendErrorToBugsnag(failure, 'unexpected_error')

    expect(lastBugsnagEvent!.groupingHash).toBeUndefined()
    expect(JSON.stringify(lastBugsnagEvent)).not.toMatch(/theme/)
  })

  test('sends no anonymous error while the user turned analytics off', async () => {
    vi.mocked(analyticsDisabled).mockReturnValue(true)

    const res = await sendErrorToBugsnag(new AnonymousErrorReport('Auto-upgrade failed'), 'unexpected_error')

    expect(res.reported).toEqual(false)
    expect(onNotify).not.toHaveBeenCalled()
  })

  test('keeps sending other errors with their details while analytics are off', async () => {
    vi.mocked(analyticsDisabled).mockReturnValue(true)
    deviceOfNextBugsnagEvent = {hostname: 'someones-laptop', osName: 'darwin (arm64)'}

    const res = await sendErrorToBugsnag(new Error('boom'), 'unexpected_error')

    expect(res.reported).toEqual(true)
    expect(lastBugsnagEvent!.device).toEqual({hostname: 'someones-laptop', osName: 'darwin (arm64)'})
  })

  test('processes string instances', async () => {
    const res = await sendErrorToBugsnag('In test' as any, 'unexpected_error')
    expect(res.reported).toEqual(true)
    const {error} = res as any
    expect(error.stack).toMatch(/^Error: In test/)
    expect(onNotify).toHaveBeenCalledWith(res.error)
  })

  test.each([null, undefined, {}, {message: 'nope'}])('deals with strange things to throw %s', async (throwable) => {
    const res = await sendErrorToBugsnag(throwable, 'unexpected_error')
    expect(res.reported).toEqual(false)
    expect(onNotify).not.toHaveBeenCalled()
  })

  test('do not throw an error if Bugsnag fails, but just log it', async () => {
    // Given
    onNotify.mockImplementationOnce(() => {
      throw new Error('Bugsnag is down')
    })
    const toThrow = new Error('In test')
    const mockOutput = mockAndCaptureOutput()

    // When
    const res = await sendErrorToBugsnag(toThrow, 'unexpected_error')

    // Then
    expect(res.reported).toEqual(false)
    expect(res.error).toEqual(toThrow)
    expect(mockOutput.debug()).toMatch('Error reporting to Bugsnag: Error: Bugsnag is down')
  })

  test('sets user ID from getLastSeenUserIdAfterAuth when reporting to Bugsnag', async () => {
    // Given
    capturedEventHandler.mockClear()
    const testUserId = 'specific-test-user-id'
    vi.mocked(getLastSeenUserIdAfterAuth).mockResolvedValue(testUserId)
    const toThrow = new Error('In test')

    // When
    const res = await sendErrorToBugsnag(toThrow, 'unexpected_error')

    // Then
    expect(res.reported).toEqual(true)
    expect(capturedEventHandler).toHaveBeenCalled()

    const mockEvent = capturedEventHandler.mock.calls[0]![0]
    expect(mockEvent.setUser).toHaveBeenCalledWith(testUserId)
    expect(mockEvent.severity).toEqual('error')
    expect(mockEvent.unhandled).toEqual(true)
  })

  test('handles missing user ID gracefully', async () => {
    // Given
    capturedEventHandler.mockClear()
    vi.mocked(getLastSeenUserIdAfterAuth).mockResolvedValue('unknown')
    const toThrow = new Error('In test')

    // When
    const res = await sendErrorToBugsnag(toThrow, 'unexpected_error')

    // Then
    expect(res.reported).toEqual(true)
    expect(capturedEventHandler).toHaveBeenCalled()

    const mockEvent = capturedEventHandler.mock.calls[0]![0]
    expect(mockEvent.setUser).toHaveBeenCalledWith(undefined)
  })

  test('attaches custom metadata with allowed slice_name when startCommand is present', async () => {
    await metadata.addSensitiveMetadata(() => ({
      commandStartOptions: {startTime: Date.now(), startCommand: 'app dev', startArgs: []},
    }))

    await sendErrorToBugsnag(new Error('boom'), 'unexpected_error')

    expect(lastBugsnagEvent).toBeDefined()
    expect(lastBugsnagEvent!.addMetadata).toHaveBeenCalledWith('custom', {slice_name: 'app'})
  })

  test('does not attach custom slice_name when startCommand is missing', async () => {
    await metadata.addSensitiveMetadata(() => ({
      commandStartOptions: {startTime: Date.now(), startCommand: undefined as unknown as string, startArgs: []},
    }))

    await sendErrorToBugsnag(new Error('boom'), 'unexpected_error')

    expect(lastBugsnagEvent).toBeDefined()
    const calls = (lastBugsnagEvent!.addMetadata as any).mock.calls as any[]
    const customCall = calls.find(([section]: [string]) => section === 'custom')
    expect(customCall).toBeUndefined()
  })

  test('defaults slice_name to cli when first word not allowed', async () => {
    await metadata.addSensitiveMetadata(() => ({
      commandStartOptions: {startTime: Date.now(), startCommand: 'version', startArgs: []},
    }))

    await sendErrorToBugsnag(new Error('boom'), 'unexpected_error')

    expect(lastBugsnagEvent).toBeDefined()
    expect(lastBugsnagEvent!.addMetadata).toHaveBeenCalledWith('custom', {slice_name: 'cli'})
  })

  test('sets a structured groupingHash and error_grouping metadata for a typed API error', async () => {
    await metadata.addSensitiveMetadata(() => ({
      commandStartOptions: {startTime: Date.now(), startCommand: 'theme dev', startArgs: []},
    }))
    const apiError = new GraphQLClientError('Forbidden', 403, [{extensions: {code: 'ACCESS_DENIED'}}])

    await sendErrorToBugsnag(apiError, 'unexpected_error')

    expect(lastBugsnagEvent).toBeDefined()
    expect(lastBugsnagEvent!.groupingHash).toEqual('theme:permission:http-403-access-denied')
    expect(lastBugsnagEvent!.addMetadata).toHaveBeenCalledWith('error_grouping', {
      slice_name: 'theme',
      category: 'permission',
      http_status: 403,
      error_code: 'ACCESS_DENIED',
      error_class: 'GraphQLClientError',
    })
  })

  test('emits message-derived signals and category in metadata for a flattened API error', async () => {
    await metadata.addSensitiveMetadata(() => ({
      commandStartOptions: {startTime: Date.now(), startCommand: 'theme dev', startArgs: []},
    }))
    // A 5xx the API layer flattened into an AbortError: the structured status field is gone, but it
    // is recoverable from the message and must still reach both the hash and the metadata.
    const flattened = new Error('The request responded unsuccessfully with the HTTP status 503')

    await sendErrorToBugsnag(flattened, 'unexpected_error')

    expect(lastBugsnagEvent!.groupingHash).toEqual('theme:server:http-503')
    expect(lastBugsnagEvent!.addMetadata).toHaveBeenCalledWith('error_grouping', {
      slice_name: 'theme',
      category: 'server',
      http_status: 503,
      error_code: undefined,
      error_class: 'Error',
    })
  })

  test('leaves groupingHash unset for an unknown error but still tags error_grouping metadata', async () => {
    await metadata.addSensitiveMetadata(() => ({
      commandStartOptions: {startTime: Date.now(), startCommand: 'app dev', startArgs: []},
    }))

    await sendErrorToBugsnag(new Error('something nobody has categorized'), 'unexpected_error')

    expect(lastBugsnagEvent).toBeDefined()
    expect(lastBugsnagEvent!.groupingHash).toBeUndefined()
    expect(lastBugsnagEvent!.addMetadata).toHaveBeenCalledWith('error_grouping', {
      slice_name: 'app',
      category: undefined,
      http_status: undefined,
      error_code: undefined,
      error_class: 'Error',
    })
  })
})

describe('registerCleanBugsnagErrorsFromWithinPlugins', () => {
  test('redacts Shopify credentials from the events that plugins report on the shared Bugsnag client', async () => {
    const config = {runHook: vi.fn().mockResolvedValue({successes: [], failures: []}), plugins: new Map()}
    const bugsnagClient = Bugsnag as unknown as {Event: typeof Event; addOnError: (onError: OnErrorCallback) => void}
    await registerCleanBugsnagErrorsFromWithinPlugins(config as any)
    const onError = vi.mocked(bugsnagClient.addOnError).mock.lastCall![0]
    const event = bugsnagClient.Event.create(
      new Error('Deploy failed with atkn_fake_identity_token'),
      true,
      {unhandled: false, severity: 'warning', severityReason: {type: 'handledException'}},
      'notify()',
      0,
    )
    event.addMetadata('config', {overriddenEnvironmentVariables: [{key: 'TOKEN', value: 'shpat_fake_token'}]})
    event.errors[0]!.stacktrace[0]!.code = {'12': "const token = 'shpat_fake_token'"}

    await onError(event, () => {})

    expect(event.errors[0]!.errorMessage).toEqual('Deploy failed with *****')
    expect(event.errors[0]!.stacktrace[0]!.code).toEqual({'12': "const token = '*****'"})
    expect(event.getMetadata('config')).toEqual({overriddenEnvironmentVariables: [{key: 'TOKEN', value: '*****'}]})
  })

  test('redacts Shopify credentials from the Command section that the CLI adds to the events of plugins', async () => {
    await metadata.addPublicMetadata(() => ({cmd_theme_errors: 'Invalid value "shpat_fake_token" for header'}))
    const config = {runHook: vi.fn().mockResolvedValue({successes: [], failures: []}), plugins: new Map()}
    const bugsnagClient = Bugsnag as unknown as {Event: typeof Event; addOnError: (onError: OnErrorCallback) => void}
    await registerCleanBugsnagErrorsFromWithinPlugins(config as any)
    const onError = vi.mocked(bugsnagClient.addOnError).mock.lastCall![0]
    const event = bugsnagClient.Event.create(
      new Error('Theme upload failed'),
      true,
      {unhandled: false, severity: 'warning', severityReason: {type: 'handledException'}},
      'notify()',
      0,
    )

    await onError(event, () => {})

    expect(event.getMetadata('Command')).toEqual(
      expect.objectContaining({cmd_theme_errors: 'Invalid value "*****" for header'}),
    )
  })
})
