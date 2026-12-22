import {
  Notification,
  fetchNotifications,
  fetchNotificationsInBackground,
  filterNotifications,
  showNotificationsIfNeeded,
} from './notifications-system.js'
import {renderError, renderInfo, renderWarning} from './ui.js'
import {fetch} from './http.js'
import {inTemporaryDirectory} from './fs.js'
import {LocalStorage} from './local-storage.js'
import {sniffForJson} from './path.js'
import {exec} from './system.js'
import {getCurrentCommandId} from './global-context.js'
import {cacheRetrieve, cacheStore, type ConfSchema} from '../../private/node/conf-store.js'
import {runsUnattended} from '../../private/node/context/unattended.js'
import {recordJsonOutputChoice} from '../../private/node/json-output-choice.js'
import {afterEach, describe, expect, test, vi} from 'vitest'

vi.mock('./ui.js')
vi.mock('../../private/node/conf-store.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../private/node/conf-store.js')>()),
  cacheRetrieve: vi.fn(),
  cacheStore: vi.fn(),
}))
vi.mock('./path.js')
vi.mock('./system.js')
vi.mock('./http.js')
vi.mock('./global-context.js', () => ({getCurrentCommandId: vi.fn(() => '')}))
// Interactive by default, with the real rule for CI systems.
vi.mock('../../private/node/context/unattended.js', () => ({runsUnattended: vi.fn(() => false)}))

const betweenVersins1and2: Notification = {
  id: 'betweenVersins1and2',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  minVersion: '1.0',
  maxVersion: '2.0',
}

const betweenDatesIn2000: Notification = {
  id: 'betweenDatesIn2000',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  minDate: '2000-01-01',
  maxDate: '2000-12-31',
}

const fromVersion1: Notification = {
  id: 'fromVersion1',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  minVersion: '1.0',
}

const upToVersion2: Notification = {
  id: 'upToVersion2',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  maxVersion: '2.0',
}

const fromDateJan2000: Notification = {
  id: 'fromDateJan2000',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  minDate: '2000-01-01',
}

const upToDateDec2000: Notification = {
  id: 'upToDateDec2000',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  maxDate: '2000-12-31',
}

const onlyForDevCommand: Notification = {
  id: 'onlyForDevCommand',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  commands: ['app:dev'],
}

const onlyForThemeSurface: Notification = {
  id: 'onlyForThemeSurface',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  surface: 'theme',
}

const unknownSurface: Notification = {
  id: 'unknownSurface',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  surface: 'unknown',
}

const extensionSurface: Notification = {
  id: 'extensionSurface',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
  surface: 'ui-extension',
}

const showOnce: Notification = {
  id: 'showOnce',
  message: 'message',
  type: 'info',
  frequency: 'once',
  ownerChannel: 'channel',
}

const showOnceADay: Notification = {
  id: 'showOnceADay',
  message: 'message',
  type: 'info',
  frequency: 'once_a_day',
  ownerChannel: 'channel',
}

const showOnceAWeek: Notification = {
  id: 'showOnceAWeek',
  message: 'message',
  type: 'info',
  frequency: 'once_a_week',
  ownerChannel: 'channel',
}

const showAlways: Notification = {
  id: 'showAlways',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
}

const infoNotification: Notification = {
  id: 'infoNotification',
  message: 'message',
  type: 'info',
  frequency: 'always',
  ownerChannel: 'channel',
}

const errorNotification: Notification = {
  id: 'errorNotification',
  message: 'message',
  type: 'error',
  frequency: 'always',
  ownerChannel: 'channel',
}

const warningNotification: Notification = {
  id: 'warningNotification',
  message: 'message',
  type: 'warning',
  frequency: 'always',
  ownerChannel: 'channel',
}

const defaultInput = [
  betweenVersins1and2,
  betweenDatesIn2000,
  fromVersion1,
  upToVersion2,
  fromDateJan2000,
  upToDateDec2000,
  onlyForDevCommand,
  onlyForThemeSurface,
  unknownSurface,
  extensionSurface,
]

/**
 * Represents a test case
 * @param input - the initial notifications received from remote
 * @param comamndId - The current command being executed
 * @param veresion - The current version of the CLI
 * @param date - The current date for the user
 * @param output - The expected filtered notifications
 */
interface TestCase {
  name: string
  input: Notification[]
  commandId: string
  version: string
  date: string
  surfaces?: string[]
  output: Notification[]
}

const testCases: TestCase[] = [
  {
    name: 'Only for app:info command, excludes notifications for explicit commands',
    input: defaultInput,
    commandId: 'app:info',
    version: '1.0.0',
    date: '2000-02-01',
    output: [betweenVersins1and2, betweenDatesIn2000, fromVersion1, upToVersion2, fromDateJan2000, upToDateDec2000],
  },
  {
    name: 'Notifications for version 2.1.0',
    input: defaultInput,
    commandId: 'app:info',
    version: '2.1.0',
    date: '2000-02-01',
    output: [betweenDatesIn2000, fromVersion1, fromDateJan2000, upToDateDec2000],
  },
  {
    name: 'Notifications for year 9999',
    input: defaultInput,
    commandId: 'app:info',
    version: '1.0.0',
    date: '9999-02-01',
    output: [betweenVersins1and2, fromVersion1, upToVersion2, fromDateJan2000],
  },
  {
    name: 'Notifications for version 1.5, in year 1990',
    input: defaultInput,
    commandId: 'app:info',
    version: '1.5.0',
    date: '1990-02-01',
    output: [betweenVersins1and2, fromVersion1, upToVersion2, upToDateDec2000],
  },
  {
    name: 'Notifications for version 2.1, and year 2024 and dev command',
    input: defaultInput,
    commandId: 'app:dev',
    version: '2.1.0',
    date: '2024-02-01',
    output: [fromVersion1, fromDateJan2000, onlyForDevCommand],
  },
  {
    name: 'Notifications for theme surface',
    input: defaultInput,
    commandId: 'theme:dev',
    version: '2.1.0',
    date: '2024-02-01',
    output: [fromVersion1, fromDateJan2000, onlyForThemeSurface],
  },
  {
    name: 'Notifications for unknown surface is never shown',
    input: defaultInput,
    commandId: 'version',
    version: '2.1.0',
    date: '2024-02-01',
    output: [fromVersion1, fromDateJan2000],
  },
  {
    name: 'Notifications for extension type surface is shown',
    input: defaultInput,
    commandId: 'version',
    version: '2.1.0',
    date: '2024-02-01',
    surfaces: ['ui-extension', 'function'],
    output: [extensionSurface],
  },
]

afterEach(() => {
  // Restore Date mock
  vi.useRealTimers()
  // A command's choice of JSON output holds for the rest of the process.
  delete (globalThis as {[key: symbol]: unknown})[Symbol.for('shopify.cli.json-output')]
})

// Runs `run` with the cache functions reading and writing a real cache in a temporary directory.
async function withCache(run: () => void | Promise<void>) {
  const actual = await vi.importActual<typeof import('../../private/node/conf-store.js')>(
    '../../private/node/conf-store.js',
  )
  await inTemporaryDirectory(async (cwd) => {
    const config = new LocalStorage<ConfSchema>({cwd})
    vi.mocked(cacheRetrieve).mockImplementation((key) => actual.cacheRetrieve(key, config))
    vi.mocked(cacheStore).mockImplementation((key, value) => actual.cacheStore(key, value, config))
    await run()
  })
}

describe('filterNotifications', () => {
  test.each(testCases)('Filter for %name', ({input, commandId, version, date, surfaces, output}) => {
    // When
    const result = filterNotifications(input, commandId, surfaces, new Date(date), version)

    // Then
    expect(result).toEqual(output)
  })

  test('Filter for frequency with always', async () => {
    // Given
    const current = new Date('2020-01-15T00:00:00.000Z')
    const yesterday = new Date('2020-01-14T08:00:00.000Z')
    vi.setSystemTime(current)
    vi.mocked(cacheRetrieve).mockReturnValue({value: yesterday.getTime().toString(), timestamp: 0})

    // When
    const result = filterNotifications([showAlways], 'version')

    // Then
    expect(result).toEqual([showAlways])
  })

  test('Filter for frequency with once', async () => {
    // Given
    const current = new Date('2020-01-15T00:00:00.000Z')
    vi.setSystemTime(current)
    vi.mocked(cacheRetrieve).mockReturnValueOnce(undefined)
    vi.mocked(cacheRetrieve).mockReturnValueOnce({value: current.getTime().toString(), timestamp: 0})

    // When/Then
    const result = filterNotifications([showOnce], 'version')
    expect(result).toEqual([showOnce])
    const result2 = filterNotifications([showOnce], 'version')
    expect(result2).toEqual([])
  })

  test('Filter for frequency with once_a_day', async () => {
    // Given
    const current = new Date('2020-01-15T08:00:00.000Z')
    const yesterday = new Date('2020-01-14T00:00:00.000Z')
    vi.setSystemTime(current)
    vi.mocked(cacheRetrieve).mockReturnValueOnce({value: yesterday.getTime().toString(), timestamp: 0})
    vi.mocked(cacheRetrieve).mockReturnValueOnce({value: current.getTime().toString(), timestamp: 0})

    // When/Then
    const result = filterNotifications([showOnceADay], 'version')
    expect(result).toEqual([showOnceADay])
    const result2 = filterNotifications([showOnceADay], 'version')
    expect(result2).toEqual([])
  })

  test('Filter for frequency with once_a_week', async () => {
    // Given
    const current = new Date('2020-01-15T08:00:00.000Z')
    const yesterday = new Date('2020-01-14T08:00:00.000Z')
    const lastWeek = new Date('2020-01-03T00:00:00.000Z')
    vi.setSystemTime(current)
    vi.mocked(cacheRetrieve).mockReturnValueOnce({value: lastWeek.getTime().toString(), timestamp: 0})
    vi.mocked(cacheRetrieve).mockReturnValueOnce({value: yesterday.getTime().toString(), timestamp: 0})

    // When/Then
    const result = filterNotifications([showOnceAWeek], 'version')
    expect(result).toEqual([showOnceAWeek])
    const result2 = filterNotifications([showOnceAWeek], 'version')
    expect(result2).toEqual([])
  })

  test.each([showOnceADay, showOnceAWeek])(
    'Filter for frequency $frequency shows a notification last shown in the future, as after the system clock moves back',
    async (notification) => {
      await withCache(async () => {
        // Given
        vi.setSystemTime(new Date('2020-01-22T08:00:00.000Z'))
        cacheStore(`notification-${notification.id}`, Date.now().toString())
        vi.setSystemTime(new Date('2020-01-15T08:00:00.000Z'))

        // When
        const result = filterNotifications([notification], 'version')

        // Then
        expect(result).toEqual([notification])
      })
    },
  )
})

describe('showNotificationsIfNeeded', () => {
  test('shows only the notifications that stop a command in a CI system that sets no CI variable, such as Jenkins', async () => {
    // Given: such a system runs unattended
    const notifications = [errorNotification, infoNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})
    vi.mocked(runsUnattended).mockReturnValue(true)

    // When
    const shown = showNotificationsIfNeeded(undefined, {
      SHOPIFY_UNIT_TEST: 'false',
      JENKINS_URL: 'https://ci.example.com/',
    })

    // Then
    await expect(shown).rejects.toThrow()
    expect(renderError).toHaveBeenCalled()
    expect(renderInfo).not.toHaveBeenCalled()
  })

  test('an info notification triggers a renderInfo call', async () => {
    // Given
    const notifications = [infoNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(renderInfo).toHaveBeenCalled()
  })

  test('a warning notification triggers a renderWarning call', async () => {
    // Given
    const notifications = [warningNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(renderWarning).toHaveBeenCalled()
  })

  test('info and warning notifications show from the cache, without a fetch of the feed', async () => {
    // Given
    const notifications = [infoNotification, warningNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(renderInfo).toHaveBeenCalled()
    expect(renderWarning).toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  test('an error notification triggers a renderError call and throws an error', async () => {
    // Given
    const notifications = [errorNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})

    // When
    await expect(showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})).rejects.toThrowError()

    // Then
    expect(renderError).toHaveBeenCalled()
  })

  test('notifications are skipped on CI', async () => {
    // Given
    const notifications = [infoNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false', CI: 'true'})

    // Then
    expect(renderInfo).not.toHaveBeenCalled()
  })

  test('notifications are skipped in unattended runs, such as without an interactive terminal', async () => {
    // Given
    const notifications = [infoNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})
    vi.mocked(runsUnattended).mockReturnValue(true)

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(renderInfo).not.toHaveBeenCalled()
  })

  test('an error notification still stops the command in unattended runs', async () => {
    // Given
    const notifications = [errorNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})
    vi.mocked(runsUnattended).mockReturnValue(true)

    // When
    await expect(showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})).rejects.toThrowError()

    // Then
    expect(renderError).toHaveBeenCalled()
  })

  test('only error notifications show in unattended runs, and the others stay for an interactive run', async () => {
    // Given
    const notifications = [warningNotification, errorNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})
    vi.mocked(runsUnattended).mockReturnValue(true)

    // When
    await expect(showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})).rejects.toThrowError()

    // Then
    expect(renderWarning).not.toHaveBeenCalled()
    expect(renderError).toHaveBeenCalled()
    expect(cacheStore).not.toHaveBeenCalledWith('notification-warningNotification', expect.anything())
  })

  test('error notifications are skipped on CI', async () => {
    // Given
    const notifications = [errorNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})
    vi.mocked(runsUnattended).mockReturnValue(true)

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false', CI: 'true'})

    // Then
    expect(renderError).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  test('notifications are skipped on tests', async () => {
    // Given
    const notifications = [infoNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'true'})

    // Then
    expect(renderInfo).not.toHaveBeenCalled()
  })

  test('notifications are skipped when using --json flag', async () => {
    // Given
    const notifications = [infoNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})
    vi.mocked(sniffForJson).mockReturnValue(true)

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(renderInfo).not.toHaveBeenCalled()
  })

  test('notifications are skipped when using SHOPIFY_FLAG_JSON', async () => {
    // Given
    const notifications = [infoNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false', SHOPIFY_FLAG_JSON: 'true'})

    // Then
    expect(renderInfo).not.toHaveBeenCalled()
  })

  test('notifications are skipped when the command chose JSON output without --json', async () => {
    // Given
    const notifications = [infoNotification]
    vi.mocked(cacheRetrieve).mockReturnValue({value: JSON.stringify({notifications}), timestamp: 0})
    recordJsonOutputChoice()

    // When
    await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(renderInfo).not.toHaveBeenCalled()
  })

  describe('when a cached error notification would stop the command', () => {
    const notificationsKey = 'notifications-https://cdn.shopify.com/static/cli/notifications.json'
    const extensionStop: Notification = {...errorNotification, surface: 'ui-extension'}
    const feedResponse = (notifications: Notification[]) =>
      ({status: 200, text: () => Promise.resolve(JSON.stringify({notifications}))}) as any

    test('lets the command run if the fetched feed dropped a stop for an extension type, and caches that feed', async () => {
      await withCache(async () => {
        // Given
        cacheStore(notificationsKey, JSON.stringify({notifications: [extensionStop]}))
        vi.mocked(fetch).mockResolvedValue(feedResponse([]))

        // When
        await showNotificationsIfNeeded(['ui-extension'], {SHOPIFY_UNIT_TEST: 'false'})

        // Then
        expect(renderError).not.toHaveBeenCalled()
        expect(cacheRetrieve(notificationsKey)?.value).toEqual(JSON.stringify({notifications: []}))
      })
    })

    test('lets the command run if the fetched feed dropped a stop for the command', async () => {
      await withCache(async () => {
        // Given
        vi.mocked(getCurrentCommandId).mockReturnValue('theme:list')
        const commandStop: Notification = {...errorNotification, commands: ['theme:list']}
        cacheStore(notificationsKey, JSON.stringify({notifications: [commandStop]}))
        vi.mocked(fetch).mockResolvedValue(feedResponse([]))

        // When
        await showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})

        // Then
        expect(renderError).not.toHaveBeenCalled()
      })
    })

    test('stops the command if the fetched feed still has the stop, and shows the fetched one', async () => {
      await withCache(async () => {
        // Given
        cacheStore(notificationsKey, JSON.stringify({notifications: [extensionStop]}))
        vi.mocked(fetch).mockResolvedValue(feedResponse([{...extensionStop, message: 'message from the fetched feed'}]))

        // When
        const shown = showNotificationsIfNeeded(['ui-extension'], {SHOPIFY_UNIT_TEST: 'false'})

        // Then
        await expect(shown).rejects.toThrowError()
        expect(renderError).toHaveBeenCalledOnce()
        expect(renderError).toHaveBeenCalledWith(expect.objectContaining({body: 'message from the fetched feed'}))
      })
    })

    test('stops the command when the matching stop comes after two other notifications', async () => {
      await withCache(async () => {
        // Given: two notifications to show come before the stop, and only two notifications show per command.
        const notifications = [infoNotification, warningNotification, errorNotification]
        cacheStore(notificationsKey, JSON.stringify({notifications}))
        vi.mocked(fetch).mockResolvedValue(feedResponse(notifications))

        // When
        const shown = showNotificationsIfNeeded(undefined, {SHOPIFY_UNIT_TEST: 'false'})

        // Then
        await expect(shown).rejects.toThrowError()
        expect(renderError).toHaveBeenCalledOnce()
      })
    })

    test('stops the command if fetching the feed fails', async () => {
      await withCache(async () => {
        // Given
        cacheStore(notificationsKey, JSON.stringify({notifications: [extensionStop]}))
        vi.mocked(fetch).mockRejectedValue(new Error('The operation was aborted due to timeout'))

        // When
        const shown = showNotificationsIfNeeded(['ui-extension'], {SHOPIFY_UNIT_TEST: 'false'})

        // Then
        await expect(shown).rejects.toThrowError()
        expect(renderError).toHaveBeenCalledOnce()
      })
    })
  })
})

describe('fetchNotificationsInBackground', () => {
  test('does nothing for the init command', async () => {
    // Given / When
    fetchNotificationsInBackground('init', ['shopify', 'create-app'], {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(exec).not.toHaveBeenCalled()
  })

  test('does nothing for the notifications list command', async () => {
    // Given / When
    fetchNotificationsInBackground('notifications:list', ['shopify', 'notifications', 'list'], {
      SHOPIFY_UNIT_TEST: 'false',
    })

    // Then
    expect(exec).not.toHaveBeenCalled()
  })

  test('calls the current Shopify entry point with the canonical Node executable', async () => {
    // Given / When
    fetchNotificationsInBackground('theme:list', ['/path/to/node', '/path/to/shopify', 'theme', 'list'], {
      SHOPIFY_UNIT_TEST: 'false',
    })

    // Then
    expect(exec).toHaveBeenCalledWith(
      process.execPath,
      ['/path/to/shopify', 'notifications', 'list', '--ignore-errors'],
      expect.anything(),
    )
  })
})

describe('fetchNotificationsInBackground rate limit', () => {
  const attemptKey = 'notifications-fetch-attempt-https://cdn.shopify.com/static/cli/notifications.json'
  const argv = ['/path/to/node', '/path/to/shopify', 'theme', 'list']

  test('starts a fetch in a CI system that sets no CI variable, such as Jenkins, so that the notifications that stop a command reach it', async () => {
    // Given
    vi.mocked(cacheRetrieve).mockReturnValue(undefined)

    // When
    fetchNotificationsInBackground('theme:list', argv, {
      SHOPIFY_UNIT_TEST: 'false',
      JENKINS_URL: 'https://ci.example.com/',
    })

    // Then
    expect(exec).toHaveBeenCalledOnce()
  })

  test('starts no fetch within an hour of the last one, also when it failed', async () => {
    // Given
    vi.mocked(cacheRetrieve).mockImplementation((key) =>
      key === attemptKey ? {value: '', timestamp: Date.now() - 59 * 60 * 1000} : undefined,
    )

    // When
    fetchNotificationsInBackground('theme:list', argv, {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(exec).not.toHaveBeenCalled()
  })

  test('records the attempt before it starts a fetch an hour after the last one', async () => {
    // Given
    vi.mocked(cacheRetrieve).mockImplementation((key) =>
      key === attemptKey ? {value: '', timestamp: Date.now() - 61 * 60 * 1000} : undefined,
    )

    // When
    fetchNotificationsInBackground('theme:list', argv, {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(cacheStore).toHaveBeenCalledWith(attemptKey, '')
    expect(vi.mocked(cacheStore).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(exec).mock.invocationCallOrder[0]!,
    )
  })

  test('starts a fetch when the last attempt is dated in the future, as after the system clock moves back', async () => {
    await withCache(async () => {
      // Given
      vi.setSystemTime(vi.getRealSystemTime() + 24 * 60 * 60 * 1000)
      fetchNotificationsInBackground('theme:list', argv, {SHOPIFY_UNIT_TEST: 'false'})
      vi.setSystemTime(vi.getRealSystemTime())
      vi.mocked(exec).mockClear()

      // When
      fetchNotificationsInBackground('theme:list', argv, {SHOPIFY_UNIT_TEST: 'false'})
      fetchNotificationsInBackground('theme:list', argv, {SHOPIFY_UNIT_TEST: 'false'})

      // Then
      expect(exec).toHaveBeenCalledOnce()
    })
  })

  test('starts a fetch in unattended runs, so that error notifications reach them', async () => {
    // Given
    vi.mocked(runsUnattended).mockReturnValue(true)

    // When
    fetchNotificationsInBackground('theme:list', argv, {SHOPIFY_UNIT_TEST: 'false'})

    // Then
    expect(cacheStore).toHaveBeenCalledWith(attemptKey, '')
    expect(exec).toHaveBeenCalled()
  })

  test('starts no fetch on CI', async () => {
    // Given
    vi.mocked(runsUnattended).mockReturnValue(true)

    // When
    fetchNotificationsInBackground('theme:list', argv, {SHOPIFY_UNIT_TEST: 'false', CI: 'true'})

    // Then
    expect(exec).not.toHaveBeenCalled()
  })
})

describe('fetchNotifications', () => {
  const defaultUrl = 'https://cdn.shopify.com/static/cli/notifications.json'

  test.each([
    'https://my-secure-repo.com/notifications.json',
    // Loopback hosts are allowed over plain http so notifications can be tested locally.
    'http://127.0.0.1:8082/notifications.json',
    'http://localhost:8082/notifications.json',
    'http://[::1]:8082/notifications.json',
  ])('uses the provided URL when SHOPIFY_CLI_NOTIFICATIONS_URL is %s', async (allowedUrl) => {
    // Given
    vi.stubEnv('SHOPIFY_CLI_NOTIFICATIONS_URL', allowedUrl)
    vi.mocked(fetch).mockResolvedValue({
      status: 200,
      text: () => Promise.resolve(JSON.stringify({notifications: []})),
    } as any)

    // When
    await fetchNotifications()

    // Then
    expect(fetch).toHaveBeenCalledWith(allowedUrl, undefined, expect.anything())
    vi.unstubAllEnvs()
  })

  test.each([
    'http://malicious.com/notifications.json',
    // Lookalike hosts must not be mistaken for loopback ones.
    'http://127.0.0.1.malicious.com/notifications.json',
    'http://localhost.malicious.com/notifications.json',
    'http://malicious.com/#@127.0.0.1/notifications.json',
    'ftp://127.0.0.1/notifications.json',
    'not-a-url',
  ])('uses the default URL when SHOPIFY_CLI_NOTIFICATIONS_URL is %s', async (rejectedUrl) => {
    // Given
    vi.stubEnv('SHOPIFY_CLI_NOTIFICATIONS_URL', rejectedUrl)
    vi.mocked(fetch).mockResolvedValue({
      status: 200,
      text: () => Promise.resolve(JSON.stringify({notifications: []})),
    } as any)

    // When
    await fetchNotifications()

    // Then
    expect(fetch).toHaveBeenCalledWith(defaultUrl, undefined, expect.anything())
    vi.unstubAllEnvs()
  })
})
