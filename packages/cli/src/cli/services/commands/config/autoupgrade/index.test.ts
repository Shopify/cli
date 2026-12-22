import {
  configureAutoUpgrade,
  getAutoUpgradeStatus,
  removeStaleAutoUpgradeOffFile,
  restoreAutoUpgradeOffFile,
} from './index.js'
import * as upgrade from '@shopify/cli-kit/node/upgrade'
import {LocalStorage} from '@shopify/cli-kit/node/local-storage'
import {chmod, fileExists, inTemporaryDirectory, mkdir, readFile, writeFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {AbortError} from '@shopify/cli-kit/node/error'
import {mockAndCaptureOutput} from '@shopify/cli-kit/node/testing/output'
import {afterEach, expect, test, vi} from 'vitest'
import {statSync, symlinkSync} from 'node:fs'

afterEach(() => {
  mockAndCaptureOutput().clear()
})

// Spies replace these on the module, so keep the real ones to store the preference in a test's own settings.
const {getAutoUpgradeEnabled, setAutoUpgradeEnabled} = upgrade

function storePreferenceIn(directory: string) {
  const storage = new LocalStorage<{sessionStore: string; autoUpgradeEnabled?: boolean}>({cwd: directory})
  vi.spyOn(upgrade, 'getAutoUpgradeEnabled').mockImplementation(() => getAutoUpgradeEnabled(storage))
  vi.spyOn(upgrade, 'setAutoUpgradeEnabled').mockImplementation((enabled) => setAutoUpgradeEnabled(enabled, storage))
  return storage
}

test('returns the default preference and persists each configured value without presenting output', async () => {
  await inTemporaryDirectory(async (directory) => {
    const storage = storePreferenceIn(directory)
    const output = mockAndCaptureOutput()

    const installsRoot = joinPath(directory, 'installs')
    expect(getAutoUpgradeStatus(installsRoot)).toEqual({enabled: true})

    for (const enabled of [false, true]) {
      expect(configureAutoUpgrade(enabled, installsRoot)).toEqual({enabled})
      expect(getAutoUpgradeStatus(installsRoot)).toEqual({enabled})
      const reloadedStorage = new LocalStorage<{sessionStore: string; autoUpgradeEnabled?: boolean}>({cwd: directory})
      expect(reloadedStorage.get('autoUpgradeEnabled')).toBe(enabled)
    }

    expect(output.info()).toBe('')
    expect(output.warn()).toBe('')
  })
})

test("tells the launcher to run the package manager's version while auto-upgrade is off", async () => {
  await inTemporaryDirectory(async (directory) => {
    vi.spyOn(upgrade, 'setAutoUpgradeEnabled').mockImplementation(() => {})
    const installsRoot = joinPath(directory, 'installs')

    configureAutoUpgrade(false, installsRoot)
    await expect(fileExists(joinPath(installsRoot, 'auto-upgrade-off'))).resolves.toBe(true)

    configureAutoUpgrade(true, installsRoot)
    await expect(fileExists(joinPath(installsRoot, 'auto-upgrade-off'))).resolves.toBe(false)
  })
})

test("reports auto-upgrade off while the launcher's file turns it off", async () => {
  await inTemporaryDirectory(async (directory) => {
    vi.spyOn(upgrade, 'getAutoUpgradeEnabled').mockReturnValue(true)
    const installsRoot = joinPath(directory, 'installs')
    await mkdir(installsRoot)
    await writeFile(joinPath(installsRoot, 'auto-upgrade-off'), '')

    expect(getAutoUpgradeStatus(installsRoot)).toEqual({enabled: false})
  })
})

// Windows doesn't make a folder read-only with its mode, and root writes to read-only folders.
test.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
  "keeps auto-upgrade off, and says why, when the launcher's file can't be removed",
  async () => {
    await inTemporaryDirectory(async (directory) => {
      const storage = storePreferenceIn(directory)
      const installsRoot = joinPath(directory, 'installs')
      configureAutoUpgrade(false, installsRoot)
      // For example, the folder of installed versions became read-only.
      await chmod(installsRoot, 0o500)
      try {
        const turnOn = () => configureAutoUpgrade(true, installsRoot)

        // An AbortError, because a folder the user can't write to is a problem with the machine, not a bug.
        expect(turnOn).toThrow(AbortError)
        expect(turnOn).toThrow("Couldn't turn on auto-upgrade for the launcher: EACCES")
        expect(getAutoUpgradeStatus(installsRoot)).toEqual({enabled: false})
        expect(storage.get('autoUpgradeEnabled')).toBe(false)
      } finally {
        await chmod(installsRoot, 0o700)
      }
    })
  },
)

test.each([
  ['the folder of installed versions', ['installs']],
  ['a folder above it', ['cache', 'installs']],
])(
  "says why it couldn't turn auto-upgrade off when a file is where %s goes",
  async (_where, [blockedFolder, ...insideIt]) => {
    await inTemporaryDirectory(async (directory) => {
      vi.spyOn(upgrade, 'setAutoUpgradeEnabled').mockImplementation(() => {})
      await writeFile(joinPath(directory, blockedFolder!), '')
      const installsRoot = joinPath(directory, blockedFolder!, ...insideIt)

      const turnOff = () => configureAutoUpgrade(false, installsRoot)

      expect(turnOff).toThrow(AbortError)
      expect(turnOff).toThrow("Couldn't turn off auto-upgrade for the launcher: ")
    })
  },
)

// Windows doesn't keep these permissions in a folder's mode.
test.skipIf(process.platform === 'win32')(
  'creates the folders it needs so that only the user can open them, whatever the umask',
  async () => {
    await inTemporaryDirectory(async (directory) => {
      vi.spyOn(upgrade, 'setAutoUpgradeEnabled').mockImplementation(() => {})
      const cache = joinPath(directory, 'cache')
      const installsRoot = joinPath(cache, 'shopify-cli-nodejs', 'installs')

      configureAutoUpgrade(false, installsRoot)

      for (const folder of [cache, joinPath(cache, 'shopify-cli-nodejs'), installsRoot]) {
        expect({folder, otherUsers: statSync(folder).mode & 0o077}).toEqual({folder, otherUsers: 0})
      }
    })
  },
)

test.skipIf(process.platform === 'win32')(
  "doesn't write through a link that someone else put where the auto-upgrade-off file goes",
  async () => {
    await inTemporaryDirectory(async (directory) => {
      vi.spyOn(upgrade, 'setAutoUpgradeEnabled').mockImplementation(() => {})
      const installsRoot = joinPath(directory, 'installs')
      const victim = joinPath(directory, 'victim.txt')
      await writeFile(victim, 'keep me')
      await mkdir(installsRoot)
      symlinkSync(victim, joinPath(installsRoot, 'auto-upgrade-off'))

      expect(() => configureAutoUpgrade(false, installsRoot)).toThrow()

      await expect(readFile(victim)).resolves.toBe('keep me')
    })
  },
)

// Windows doesn't make a folder read-only with its mode, and root writes to read-only folders.
test.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
  "keeps auto-upgrade on, and says why, when the launcher's file can't be created",
  async () => {
    await inTemporaryDirectory(async (directory) => {
      const storage = storePreferenceIn(directory)
      storage.set('autoUpgradeEnabled', true)
      const installsRoot = joinPath(directory, 'installs')
      await mkdir(installsRoot)
      // For example, the folder of installed versions is read-only.
      await chmod(installsRoot, 0o500)
      try {
        const turnOff = () => configureAutoUpgrade(false, installsRoot)
        const offFile = joinPath(installsRoot, 'auto-upgrade-off')

        // An AbortError, because a folder the user can't write to is a problem with the machine, not a bug.
        expect(turnOff).toThrow(AbortError)
        expect(turnOff).toThrow(
          `Couldn't turn off auto-upgrade for the launcher: EACCES: permission denied, open '${offFile}'`,
        )
        expect(turnOff).not.toThrow("isn't a file")
        // Without the file, the launcher can still run newer copies, so `status` still says on.
        expect(getAutoUpgradeStatus(installsRoot)).toEqual({enabled: true})
        expect(storage.get('autoUpgradeEnabled')).toBe(true)
      } finally {
        await chmod(installsRoot, 0o700)
      }
    })
  },
)

test('propagates a configuration write failure', async () => {
  await inTemporaryDirectory(async (directory) => {
    const error = new Error('Cannot save auto-upgrade preference.')
    vi.spyOn(upgrade, 'setAutoUpgradeEnabled').mockImplementation(() => {
      throw error
    })

    expect(() => configureAutoUpgrade(false, joinPath(directory, 'installs'))).toThrow(error)
  })
})

test('propagates a configuration read failure', () => {
  const error = new Error('Cannot read auto-upgrade preference.')
  vi.spyOn(upgrade, 'getAutoUpgradeEnabled').mockImplementation(() => {
    throw error
  })

  expect(() => getAutoUpgradeStatus()).toThrow(error)
})

test("restores the launcher's file while auto-upgrade is off, when the launcher found none", async () => {
  await inTemporaryDirectory(async (directory) => {
    const storage = storePreferenceIn(directory)
    storage.set('autoUpgradeEnabled', false)
    const installsRoot = joinPath(directory, 'installs')

    restoreAutoUpgradeOffFile(installsRoot)

    await expect(fileExists(joinPath(installsRoot, 'auto-upgrade-off'))).resolves.toBe(true)
    expect(getAutoUpgradeStatus(installsRoot)).toEqual({enabled: false})
  })
})

// Windows doesn't keep these permissions in a folder's mode.
test.skipIf(process.platform === 'win32')(
  "creates the folders of the launcher's file so that only the user can open them when it restores the file",
  async () => {
    await inTemporaryDirectory(async (directory) => {
      const storage = storePreferenceIn(directory)
      storage.set('autoUpgradeEnabled', false)
      const cache = joinPath(directory, 'cache')
      const installsRoot = joinPath(cache, 'installs')

      restoreAutoUpgradeOffFile(installsRoot)

      await expect(fileExists(joinPath(installsRoot, 'auto-upgrade-off'))).resolves.toBe(true)
      for (const folder of [cache, installsRoot]) {
        expect({folder, otherUsers: statSync(folder).mode & 0o077}).toEqual({folder, otherUsers: 0})
      }
    })
  },
)

test("leaves the launcher's folder alone while auto-upgrade is on", async () => {
  await inTemporaryDirectory(async (directory) => {
    storePreferenceIn(directory)
    const installsRoot = joinPath(directory, 'installs')

    restoreAutoUpgradeOffFile(installsRoot)

    await expect(fileExists(installsRoot)).resolves.toBe(false)
  })
})

test("doesn't throw when it can't write the launcher's file", async () => {
  await inTemporaryDirectory(async (directory) => {
    const storage = storePreferenceIn(directory)
    storage.set('autoUpgradeEnabled', false)
    // A file where the folder of installed versions would be.
    const installsRoot = joinPath(directory, 'installs')
    await writeFile(installsRoot, '')

    expect(() => restoreAutoUpgradeOffFile(installsRoot)).not.toThrow()
  })
})

test("removes the launcher's file while the saved preference is on, as an older CLI that turned auto-upgrade on leaves it", async () => {
  await inTemporaryDirectory(async (directory) => {
    const storage = storePreferenceIn(directory)
    storage.set('autoUpgradeEnabled', true)
    const installsRoot = joinPath(directory, 'installs')
    await mkdir(installsRoot)
    const offFile = joinPath(installsRoot, 'auto-upgrade-off')
    await writeFile(offFile, '')
    expect(getAutoUpgradeStatus(installsRoot)).toEqual({enabled: false})

    removeStaleAutoUpgradeOffFile(offFile)

    await expect(fileExists(offFile)).resolves.toBe(false)
    expect(getAutoUpgradeStatus(installsRoot)).toEqual({enabled: true})
  })
})

test("keeps the launcher's file while the saved preference is off", async () => {
  await inTemporaryDirectory(async (directory) => {
    const storage = storePreferenceIn(directory)
    storage.set('autoUpgradeEnabled', false)
    const offFile = joinPath(directory, 'auto-upgrade-off')
    await writeFile(offFile, '')

    removeStaleAutoUpgradeOffFile(offFile)

    await expect(fileExists(offFile)).resolves.toBe(true)
  })
})
