import {
  isHomebrewInstallation,
  isPnpmInstallation,
  cliPackageDirectory,
  installsDirectory,
  isQuarantined,
  platformInstallsDirectory,
  privateRealPath,
  quarantine,
  readInstallRecord,
  readPointer,
  versionDirectory,
} from './installs.js'
import {inSharedTemporaryDirectory, writeInstalledCopy, writePointer} from './testing/installed-copies.js'
import {inTemporaryDirectory, mkdir, readFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'
import {chmodSync, mkdirSync, realpathSync, symlinkSync} from 'node:fs'

describe('installsDirectory', () => {
  test('uses the cache folder of macOS', () => {
    expect(installsDirectory({}, 'darwin', '/Users/dev')).toBe('/Users/dev/Library/Caches/shopify-cli-nodejs/installs')
  })

  test('uses the local application data folder of Windows', () => {
    expect(installsDirectory({LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local'}, 'win32', 'C:\\Users\\dev')).toBe(
      'C:/Users/dev/AppData/Local/shopify-cli-nodejs/Cache/installs',
    )
    expect(installsDirectory({}, 'win32', 'C:\\Users\\dev')).toBe(
      'C:/Users/dev/AppData/Local/shopify-cli-nodejs/Cache/installs',
    )
  })

  test('uses the XDG cache folder on Linux', () => {
    expect(installsDirectory({XDG_CACHE_HOME: '/var/cache/dev'}, 'linux', '/home/dev')).toBe(
      '/var/cache/dev/shopify-cli-nodejs/installs',
    )
    expect(installsDirectory({XDG_CACHE_HOME: ' '}, 'linux', '/home/dev')).toBe(
      '/home/dev/.cache/shopify-cli-nodejs/installs',
    )
  })

  test('uses the folder that the environment variable names', () => {
    expect(installsDirectory({SHOPIFY_CLI_INSTALLS_DIRECTORY: '/tmp/installs'}, 'darwin', '/Users/dev')).toBe(
      '/tmp/installs',
    )
  })

  test('ignores relative folders, which would depend on the current folder', () => {
    expect(installsDirectory({SHOPIFY_CLI_INSTALLS_DIRECTORY: 'installs'}, 'darwin', '/Users/dev')).toBe(
      '/Users/dev/Library/Caches/shopify-cli-nodejs/installs',
    )
    expect(installsDirectory({XDG_CACHE_HOME: '.cache'}, 'linux', '/home/dev')).toBe(
      '/home/dev/.cache/shopify-cli-nodejs/installs',
    )
    expect(installsDirectory({LOCALAPPDATA: 'AppData'}, 'win32', 'C:\\Users\\dev')).toBe(
      'C:/Users/dev/AppData/Local/shopify-cli-nodejs/Cache/installs',
    )
  })

  test('ignores a Windows path on other systems, where it is relative', () => {
    expect(installsDirectory({XDG_CACHE_HOME: 'C:\\cache'}, 'linux', '/home/dev')).toBe(
      '/home/dev/.cache/shopify-cli-nodejs/installs',
    )
    expect(installsDirectory({SHOPIFY_CLI_INSTALLS_DIRECTORY: 'C:\\installs'}, 'darwin', '/Users/dev')).toBe(
      '/Users/dev/Library/Caches/shopify-cli-nodejs/installs',
    )
  })
})

describe.skipIf(process.platform === 'win32')('privateRealPath', () => {
  test('accepts a folder that only the user can open', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
      chmodSync(directory, 0o700)

      expect(privateRealPath(directory)).toBe(directory)
    })
  })

  test('rejects a folder when no folder on its path is one that only the user can open', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
      chmodSync(directory, 0o755)

      expect(privateRealPath(directory)).toBeUndefined()
    })
  })

  test('accepts anything inside a folder that only the user can open, whatever its permissions', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
      const installs = joinPath(directory, 'installs')
      const platform = joinPath(installs, 'linux-x64')
      await mkdir(platform)
      chmodSync(directory, 0o755)
      chmodSync(installs, 0o700)
      chmodSync(platform, 0o777)

      expect(privateRealPath(platform)).toBe(platform)
    })
  })

  test('rejects a folder that other users could replace, through a parent that they can write to', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
      const installs = joinPath(directory, 'installs')
      await mkdir(installs)
      chmodSync(installs, 0o700)

      for (const mode of [0o777, 0o775, 0o2775, 0o757]) {
        chmodSync(directory, mode)
        expect(privateRealPath(installs)).toBeUndefined()
      }
      chmodSync(directory, 0o755)
      expect(privateRealPath(installs)).toBe(installs)
    })
  })

  test('accepts a parent that others can write to when its sticky bit stops them from replacing folders', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
      const installs = joinPath(directory, 'installs')
      await mkdir(installs)
      chmodSync(installs, 0o700)
      chmodSync(directory, 0o1777)

      expect(privateRealPath(installs)).toBe(installs)
    })
  })

  test('checks the real path of a symbolic link', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
      const shared = joinPath(directory, 'shared')
      const installs = joinPath(shared, 'installs')
      const link = joinPath(directory, 'installs-link')
      await mkdir(installs)
      symlinkSync(installs, link)
      chmodSync(installs, 0o700)
      chmodSync(directory, 0o755)

      chmodSync(shared, 0o755)
      expect(privateRealPath(link)).toBe(installs)
      chmodSync(shared, 0o777)
      expect(privateRealPath(link)).toBeUndefined()
    })
  })

  test('rejects a missing folder', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
      expect(privateRealPath(joinPath(directory, 'missing'))).toBeUndefined()
    })
  })

  test('checks the real folders above a folder whose name holds a backslash', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
      // `a\b` is one folder that others can write to, not `b` inside the closed folder `a`.
      const closed = `${directory}/a`
      const open = `${directory}/a\\b`
      const installs = `${open}/installs`
      mkdirSync(closed)
      mkdirSync(installs, {recursive: true})
      chmodSync(directory, 0o755)
      chmodSync(closed, 0o700)
      chmodSync(open, 0o777)

      expect(privateRealPath(installs)).toBeUndefined()
    })
  })

  test('rejects a folder whose real path holds a backslash, which the paths inside it would read as a separator', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
      const installs = `${directory}/a\\b`
      const link = joinPath(directory, 'installs-link')
      mkdirSync(installs)
      symlinkSync(installs, link)
      chmodSync(directory, 0o755)
      chmodSync(installs, 0o700)

      expect(privateRealPath(link)).toBeUndefined()
    })
  })
})

describe('privateRealPath on Windows', () => {
  test("accepts a folder in the user's AppData\\Local folder only", async () => {
    await inTemporaryDirectory(async (directory) => {
      const profile = joinPath(directory, 'profile')
      const installs = joinPath(profile, 'AppData', 'Local', 'shopify-cli-nodejs', 'Cache', 'installs')
      // A folder elsewhere in the profile can be shared with other accounts.
      const sharedInProfile = joinPath(profile, 'Shared', 'installs')
      const elsewhere = joinPath(directory, 'shared', 'installs')
      await mkdir(installs)
      await mkdir(sharedInProfile)
      await mkdir(elsewhere)

      expect(privateRealPath(installs, 'win32', profile)).toBe(realpathSync.native(installs))
      expect(privateRealPath(sharedInProfile, 'win32', profile)).toBeUndefined()
      expect(privateRealPath(elsewhere, 'win32', profile)).toBeUndefined()
    })
  })

  test('accepts nothing when the profile has no AppData\\Local folder', async () => {
    await inTemporaryDirectory(async (directory) => {
      const profile = joinPath(directory, 'profile')
      const installs = joinPath(profile, 'installs')
      await mkdir(installs)

      expect(privateRealPath(installs, 'win32', profile)).toBeUndefined()
    })
  })
})

describe('platformInstallsDirectory', () => {
  test('names the platform and the architecture', () => {
    expect(platformInstallsDirectory('/cache/installs', {platform: 'darwin', arch: 'x64'})).toBe(
      '/cache/installs/darwin-x64',
    )
  })

  test("keeps a pnpm installation's copies apart", () => {
    expect(platformInstallsDirectory('/cache/installs', {pnpm: true, platform: 'linux', arch: 'x64'})).toBe(
      '/cache/installs/linux-x64-pnpm',
    )
  })
})

describe('isPnpmInstallation', () => {
  test("recognizes a package in pnpm's store, also through the link in its global folder", async () => {
    await inTemporaryDirectory(async (directory) => {
      const store = joinPath(directory, 'global', '5', 'node_modules', '.pnpm', '@shopify+cli@5.2.0', 'node_modules')
      await mkdir(joinPath(store, '@shopify', 'cli'))
      const link = joinPath(directory, 'global', '5', 'node_modules', '@shopify')
      symlinkSync(joinPath(store, '@shopify'), link)

      expect(isPnpmInstallation(joinPath(store, '@shopify', 'cli'))).toBe(true)
      expect(isPnpmInstallation(joinPath(link, 'cli'))).toBe(true)
    })
  })

  test('returns false for another installation', async () => {
    await inTemporaryDirectory(async (directory) => {
      const installed = joinPath(directory, 'lib', 'node_modules', '@shopify', 'cli')
      await mkdir(installed)

      expect(isPnpmInstallation(installed)).toBe(false)
    })
  })
})

describe('isHomebrewInstallation', () => {
  test("recognizes the variable that Homebrew's formula sets", async () => {
    await inTemporaryDirectory(async (directory) => {
      expect(isHomebrewInstallation(directory, {SHOPIFY_HOMEBREW_FORMULA: 'shopify-cli'})).toBe(true)
    })
  })

  // Homebrew runs on macOS and Linux only, so no Windows path counts as its Cellar.
  test.skipIf(process.platform === 'win32')(
    "recognizes an installation in Homebrew's Cellar, also through a link",
    async () => {
      await inTemporaryDirectory(async (directory) => {
        const cellar = joinPath(
          directory,
          'Cellar',
          'shopify-cli',
          '5.2.0',
          'libexec',
          'lib',
          'node_modules',
          '@shopify',
          'cli',
        )
        await mkdir(cellar)
        const link = joinPath(directory, 'opt-shopify-cli')
        symlinkSync(cellar, link)

        expect(isHomebrewInstallation(cellar, {})).toBe(true)
        expect(isHomebrewInstallation(link, {})).toBe(true)
      })
    },
  )

  test('returns false for another installation', async () => {
    await inTemporaryDirectory(async (directory) => {
      expect(isHomebrewInstallation(joinPath(directory, 'lib', 'node_modules', '@shopify', 'cli'), {})).toBe(false)
    })
  })
})

describe('readPointer', () => {
  test('reads the current and previous versions', async () => {
    await inTemporaryDirectory(async (directory) => {
      await writePointer(directory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})

      expect(readPointer(directory, 5)).toStrictEqual({version: '5.4.1', previous: '5.4.0'})
      expect(readPointer(directory, 4)).toBeUndefined()
    })
  })

  test.each([
    ['another schema', {schema: 2, version: '5.4.1'}],
    ['a version that is a path', {schema: 1, version: '../../../etc'}],
    ['a pre-release', {schema: 1, version: '5.4.1-nightly'}],
    ['an array', ['5.4.1']],
  ])('ignores %s', async (_name, content) => {
    await inTemporaryDirectory(async (directory) => {
      await writePointer(directory, 5, content)

      expect(readPointer(directory, 5)).toBeUndefined()
    })
  })

  test('drops a previous version that is not a release', async () => {
    await inTemporaryDirectory(async (directory) => {
      await writePointer(directory, 5, {schema: 1, version: '5.4.1', previous: '../5.4.0'})

      expect(readPointer(directory, 5)).toStrictEqual({version: '5.4.1', previous: undefined})
    })
  })
})

describe('readInstallRecord', () => {
  test('reads the version and the Node range', async () => {
    await inTemporaryDirectory(async (directory) => {
      const node = [[['>=', '22.20.0']]]
      const versionFolder = await writeInstalledCopy(directory, '5.4.1', {record: {schema: 1, version: '5.4.1', node}})

      expect(readInstallRecord(versionFolder)).toStrictEqual({version: '5.4.1', node})
    })
  })

  test('reads a record without a Node range', async () => {
    await inTemporaryDirectory(async (directory) => {
      const versionFolder = await writeInstalledCopy(directory, '5.4.1', {
        record: {schema: 1, version: '5.4.1', node: null},
      })

      expect(readInstallRecord(versionFolder)).toStrictEqual({version: '5.4.1'})
    })
  })

  test.each([
    ['a missing record', undefined],
    ['another schema', {schema: 2, version: '5.4.1'}],
    ['a Node range that is a string', {schema: 1, version: '5.4.1', node: '>=22'}],
    ['a malformed comparator', {schema: 1, version: '5.4.1', node: [[['>=']]]}],
  ])('rejects %s', async (_name, record) => {
    await inTemporaryDirectory(async (directory) => {
      const versionFolder = versionDirectory(directory, '5.4.1')
      if (record) await writeInstalledCopy(directory, '5.4.1', {record})

      expect(readInstallRecord(versionFolder)).toBeUndefined()
    })
  })
})

describe('quarantine', () => {
  test('marks the version with the error that stopped it', async () => {
    await inTemporaryDirectory(async (directory) => {
      const versionFolder = await writeInstalledCopy(directory, '5.4.1')
      expect(isQuarantined(versionFolder)).toBe(false)

      quarantine(versionFolder, Object.assign(new Error('Cannot find module'), {code: 'ERR_MODULE_NOT_FOUND'}))

      expect(isQuarantined(versionFolder)).toBe(true)
      const marker = JSON.parse(await readFile(joinPath(versionFolder, 'quarantined')))
      expect(marker).toMatchObject({code: 'ERR_MODULE_NOT_FOUND', message: 'Cannot find module'})
    })
  })

  test("doesn't throw when the folder is gone", async () => {
    await inTemporaryDirectory(async (directory) => {
      expect(() => quarantine(joinPath(directory, 'missing'), new Error('boom'))).not.toThrow()
    })
  })
})

describe('cliPackageDirectory', () => {
  test('is the @shopify/cli package of the npm prefix', () => {
    expect(cliPackageDirectory('/installs/versions/5.4.1')).toBe('/installs/versions/5.4.1/node_modules/@shopify/cli')
  })
})
