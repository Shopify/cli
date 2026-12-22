import {
  aclAccounts,
  installationKind,
  isBunPath,
  isHomebrewInstallation,
  isPnpmInstallation,
  isPnpmPath,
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
import {
  homeFolderIsOpen,
  homeFolderTakesPrivateFolders,
  inOpenTemporaryDirectory,
  inPrivateTemporaryDirectory,
  inSharedTemporaryDirectory,
  privateTemporaryDirectoriesAvailable,
  writeInstalledCopy,
  writePointer,
} from './testing/installed-copies.js'
import {bunPaths, otherPaths, pnpmPaths} from './testing/package-manager-paths.js'
import {inTemporaryDirectory, mkdir, readFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {exec} from '@shopify/cli-kit/node/system'
import {describe, expect, test} from 'vitest'
import {chmodSync, mkdirSync, realpathSync, statSync, symlinkSync} from 'node:fs'
import {userInfo} from 'node:os'

// Whether everyone can create files in /tmp, as on Linux and macOS.
const tmpIsShared = process.platform !== 'win32' && (statSync('/tmp').mode & 0o002) !== 0

// What macOS's `ls -lde` prints for the folders down to the user's cache folder. macOS gives the home folder and its
// standard folders an entry that denies everyone the right to delete them.
const cacheFolderLines = [
  'drwxr-xr-x  20 root  wheel   640 Jan  2 03:04 /',
  'drwxr-xr-x   5 root  admin   160 Jan  2 03:04 /Users',
  'drwxr-x---+ 40 dev   staff  1280 Mar  4 05:06 /Users/dev',
  ' 0: group:everyone deny delete',
  'drwx------@ 70 dev   staff  2240 Jan  2 03:04 /Users/dev/Library',
  ' 0: group:everyone deny delete',
  'drwx------+ 120 dev  staff  3840 Mar  4 05:06 /Users/dev/Library/Caches',
  ' 0: group:everyone deny delete',
]
// The line of the CLI's folder in the cache folder.
const cliFolderLine = 'drwx------+  3 dev  staff    96 Mar  4 05:06 /Users/dev/Library/Caches/shopify-cli-nodejs'

function listing(lines: string[]): string {
  return `${lines.join('\n')}\n`
}

/**
 * The accounts that the entries of a listing allow to change the folders it lists, all together.
 *
 * @param output - The output of `ls -lde`.
 * @param folderCount - The number of folders that `ls` listed.
 * @returns The accounts, or undefined when the listing can't be read.
 */
function accountsAllowedToChange(output: string, folderCount: number): string[] | undefined {
  return aclAccounts(output, folderCount)?.flatMap(({change}) => change)
}

/**
 * Adds an entry to the access control list of a folder, with macOS's `chmod +a`.
 *
 * @param folder - The folder.
 * @param entry - The entry, such as `everyone deny delete`.
 */
async function addACLEntry(folder: string, entry: string): Promise<void> {
  await exec('/bin/chmod', ['+a', entry, folder])
}

/**
 * Removes the access control lists of folders, so that the folders can be removed: an entry that denies everyone the
 * right to delete a folder applies to its owner too.
 *
 * @param folders - The folders.
 */
async function removeACLs(...folders: string[]): Promise<void> {
  await exec('/bin/chmod', ['-N', ...folders])
}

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
  test.skipIf(!homeFolderTakesPrivateFolders)('accepts a folder that only the user can open', async () => {
    await inOpenTemporaryDirectory(async (directory) => {
      chmodSync(directory, 0o700)

      expect(privateRealPath(directory)).toBe(directory)
    })
  })

  test.skipIf(!homeFolderIsOpen)(
    'rejects a folder when no folder on its path is one that only the user can open',
    async () => {
      await inOpenTemporaryDirectory(async (directory) => {
        chmodSync(directory, 0o755)

        expect(privateRealPath(directory)).toBeUndefined()
      })
    },
  )

  test.skipIf(!homeFolderTakesPrivateFolders)(
    'accepts anything inside a folder that only the user can open, whatever its permissions',
    async () => {
      await inOpenTemporaryDirectory(async (directory) => {
        const installs = joinPath(directory, 'installs')
        const platform = joinPath(installs, 'linux-x64')
        await mkdir(platform)
        chmodSync(directory, 0o755)
        chmodSync(installs, 0o700)
        chmodSync(platform, 0o777)

        expect(privateRealPath(platform)).toBe(platform)
      })
    },
  )

  test.skipIf(!homeFolderIsOpen)(
    'rejects a folder that other users could change, through a parent that they can write to',
    async () => {
      await inOpenTemporaryDirectory(async (directory) => {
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
    },
  )

  test.skipIf(!homeFolderIsOpen)(
    'rejects a parent that others can write to, also when its sticky bit stops them from removing folders',
    async () => {
      await inOpenTemporaryDirectory(async (directory) => {
        const installs = joinPath(directory, 'installs')
        await mkdir(installs)
        chmodSync(installs, 0o700)

        for (const mode of [0o1777, 0o1775]) {
          chmodSync(directory, mode)
          expect(privateRealPath(installs)).toBeUndefined()
        }
      })
    },
  )

  test.skipIf(!tmpIsShared)(
    'rejects a folder below one that everyone can write to, such as /tmp, even when only the user can open it',
    async () => {
      await inSharedTemporaryDirectory(async (directory) => {
        const installs = joinPath(directory, 'installs')
        await mkdir(installs)
        chmodSync(directory, 0o700)
        chmodSync(installs, 0o700)

        expect(privateRealPath(directory)).toBeUndefined()
        expect(privateRealPath(installs)).toBeUndefined()
      })
    },
  )

  test.skipIf(!homeFolderIsOpen)('checks the real path of a symbolic link', async () => {
    await inOpenTemporaryDirectory(async (directory) => {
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
    await inOpenTemporaryDirectory(async (directory) => {
      expect(privateRealPath(joinPath(directory, 'missing'))).toBeUndefined()
    })
  })

  test.skipIf(!homeFolderIsOpen)('checks the real folders above a folder whose name holds a backslash', async () => {
    await inOpenTemporaryDirectory(async (directory) => {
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
    await inOpenTemporaryDirectory(async (directory) => {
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

describe.skipIf(process.platform !== 'darwin' || !privateTemporaryDirectoriesAvailable)(
  'privateRealPath with access control lists on macOS',
  () => {
    test('accepts a folder whose access control lists only deny rights, or only give the user rights', async () => {
      await inPrivateTemporaryDirectory(async (directory) => {
        const installs = joinPath(directory, 'installs')
        await mkdir(installs)
        const realInstalls = realpathSync.native(installs)
        expect(privateRealPath(installs)).toBe(realInstalls)

        try {
          await addACLEntry(directory, 'everyone deny delete')
          await addACLEntry(installs, 'everyone deny delete')
          expect(privateRealPath(installs)).toBe(realInstalls)

          await addACLEntry(installs, `user:${userInfo().username} allow add_file,add_subdirectory,delete_child`)
          expect(privateRealPath(installs)).toBe(realInstalls)
        } finally {
          await removeACLs(directory, installs)
        }
      })
    })

    test('rejects a folder when an access control list lets another account write to it, or to a folder above it', async () => {
      await inPrivateTemporaryDirectory(async (directory) => {
        const installs = joinPath(directory, 'installs')
        await mkdir(installs)

        try {
          await addACLEntry(installs, 'group:everyone allow write,add_file')
          expect(privateRealPath(installs)).toBeUndefined()

          await removeACLs(installs)
          await addACLEntry(directory, 'group:everyone allow write,add_file')
          expect(privateRealPath(installs)).toBeUndefined()
        } finally {
          await removeACLs(directory, installs)
        }
      })
    })
  },
)

describe.skipIf(process.platform !== 'darwin' || !homeFolderIsOpen)(
  'privateRealPath with access control lists that let other accounts search folders on macOS',
  () => {
    test('checks the folders below a folder that only the user can open when another account can search it', async () => {
      await inOpenTemporaryDirectory(async (directory) => {
        // Given: a folder that its group can write to, inside one that only the user can open
        const installs = joinPath(directory, 'installs')
        const platform = joinPath(installs, 'darwin-arm64')
        await mkdir(platform)
        chmodSync(directory, 0o700)
        chmodSync(installs, 0o775)
        expect(privateRealPath(platform)).toBe(platform)

        try {
          // When: another account can search the folder that only the user can open
          await addACLEntry(directory, 'group:everyone allow search')

          // Then
          expect(privateRealPath(platform)).toBeUndefined()

          // When: only the user can open a folder below it
          chmodSync(installs, 0o700)

          // Then
          expect(privateRealPath(platform)).toBe(platform)
        } finally {
          await removeACLs(directory)
        }
      })
    })

    test('accepts a folder below one that only the user can open, when another account can search a folder above that', async () => {
      await inOpenTemporaryDirectory(async (directory) => {
        // Given: a folder like the home folder, which its group can search anyway, above one that only the user can open
        const library = joinPath(directory, 'Library')
        const installs = joinPath(library, 'installs')
        await mkdir(installs)
        chmodSync(directory, 0o750)
        chmodSync(library, 0o700)

        try {
          // When
          await addACLEntry(directory, 'group:everyone allow search')

          // Then
          expect(privateRealPath(installs)).toBe(installs)
        } finally {
          await removeACLs(directory)
        }
      })
    })
  },
)

describe('aclAccounts', () => {
  test('finds none in the entries that deny everyone the right to delete the folders of the home folder', () => {
    expect(accountsAllowedToChange(listing(cacheFolderLines), 5)).toStrictEqual([])
  })

  test.each([
    ['another account', ' 0: user:other allow add_file', 'user:other'],
    ['a group', ' 0: group:staff allow list,add_file,search,delete_child', 'group:staff'],
    ['everyone', ' 0: group:everyone allow writesecurity,chown', 'group:everyone'],
    [
      'an account without a name',
      ' 0: 1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D allow add_subdirectory',
      '1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D',
    ],
    [
      'a group, in an inherited entry',
      ' 0: group:staff inherited allow list,add_file,search,file_inherit,directory_inherit',
      'group:staff',
    ],
  ])('finds the account that an entry allows to change a folder: %s', (_case, entry, account) => {
    const lines = [...cacheFolderLines, cliFolderLine, entry]

    expect(accountsAllowedToChange(listing(lines), 6)).toStrictEqual([account])
  })

  test("finds the user's own entries, inherited or not", () => {
    const lines = [
      ...cacheFolderLines,
      cliFolderLine,
      ' 0: user:dev allow add_file,add_subdirectory,delete_child',
      ' 1: user:dev inherited allow list,add_file,search,file_inherit,directory_inherit',
    ]

    expect(accountsAllowedToChange(listing(lines), 6)).toStrictEqual(['user:dev', 'user:dev'])
  })

  test('finds none in entries that only deny rights or only allow reading and searching', () => {
    const lines = [
      ...cacheFolderLines,
      cliFolderLine,
      ' 0: group:staff deny add_file,delete_child',
      ' 1: 1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D allow search',
      ' 2: group:everyone inherited allow list,search,readattr,readextattr,readsecurity,file_inherit',
    ]

    expect(accountsAllowedToChange(listing(lines), 6)).toStrictEqual([])
  })

  test('finds each account that an entry allows to change a folder, among several entries of several folders', () => {
    const lines = [
      ...cacheFolderLines.slice(0, 3),
      ' 0: group:everyone deny delete',
      ' 1: group:admin allow list,search,delete_child',
      ...cacheFolderLines.slice(4),
      cliFolderLine,
      ' 0: group:everyone deny delete',
      ' 1: user:dev allow add_file',
      ' 2: user:other inherited allow list,writeattr,file_inherit',
    ]

    expect(accountsAllowedToChange(listing(lines), 6)).toStrictEqual(['group:admin', 'user:dev', 'user:other'])
  })

  test('finds, for each folder, the accounts that an entry allows to search it, but not to change it', () => {
    const lines = [
      ...cacheFolderLines.slice(0, 3),
      ' 0: group:everyone deny delete',
      ' 1: 1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D allow search',
      ...cacheFolderLines.slice(4),
      cliFolderLine,
      ' 0: group:staff inherited allow list,search,file_inherit,directory_inherit',
      ' 1: user:dev allow search',
      ' 2: group:everyone deny search',
    ]

    expect(aclAccounts(listing(lines), 6)).toStrictEqual([
      {change: [], search: []},
      {change: [], search: []},
      {change: [], search: ['1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D']},
      {change: [], search: []},
      {change: [], search: []},
      {change: [], search: ['group:staff', 'user:dev']},
    ])
  })

  test.each([
    ['no output', ''],
    ['an error', 'ls: /Users/dev/Library/Caches/shopify-cli-nodejs: No such file or directory\n'],
    ['the usage of an ls without -e', 'usage: ls [-ABCFGHLOPRSTUWabcdfghiklmnopqrstuwx1%] [file ...]\n'],
    ['fewer folders than were listed', listing(cacheFolderLines.slice(0, 4))],
    ['an entry of an unknown kind', listing([...cacheFolderLines, cliFolderLine, ' 0: group:staff audit add_file'])],
    ['a file instead of a folder', listing([...cacheFolderLines, '-rw-r--r--   1 dev  staff     0 Mar  4 05:06 file'])],
    ['an entry before any folder', listing([' 0: group:staff allow add_file', ...cacheFolderLines])],
  ])("reads nothing from %s, so the folders aren't trusted", (_case, output) => {
    expect(accountsAllowedToChange(output, 5)).toBeUndefined()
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

describe('isPnpmPath', () => {
  test.each(pnpmPaths)('recognizes %s', (_case, path) => {
    expect(isPnpmPath(path)).toBe(true)
  })

  test.each(otherPaths)('returns false for %s', (_case, path) => {
    expect(isPnpmPath(path)).toBe(false)
  })
})

describe('isBunPath', () => {
  test.each(bunPaths)('recognizes %s', (_case, path) => {
    expect(isBunPath(path)).toBe(true)
  })

  test.each([...pnpmPaths, ...otherPaths.filter(([name]) => name !== 'Bun')])('returns false for %s', (_case, path) => {
    expect(isBunPath(path)).toBe(false)
  })
})

describe('installationKind', () => {
  test.each([
    ['Nix', ['nix', 'store', 'a1b2c3-shopify-cli-5.2.0']],
    ['Guix', ['gnu', 'store', 'a1b2c3-shopify-cli-5.2.0']],
  ])("recognizes an installation in %s's store, also through a link", async (_store, storeFolders) => {
    await inTemporaryDirectory(async (directory) => {
      const installed = joinPath(directory, ...storeFolders, 'lib', 'node_modules', '@shopify', 'cli')
      await mkdir(installed)
      const link = joinPath(directory, 'profile-cli')
      symlinkSync(installed, link, 'junction')

      expect(installationKind(installed, {})).toBe('package-store')
      expect(installationKind(link, {})).toBe('package-store')
    })
  })

  test("recognizes a package in Bun's global folder, also through a link", async () => {
    await inTemporaryDirectory(async (directory) => {
      const installed = joinPath(directory, '.bun', 'install', 'global', 'node_modules', '@shopify', 'cli')
      await mkdir(installed)
      const link = joinPath(directory, 'linked-cli')
      symlinkSync(installed, link, 'junction')

      expect(installationKind(installed, {})).toBe('bun')
      expect(installationKind(link, {})).toBe('bun')
    })
  })

  test("recognizes Bun by the link in its bin folder that ran the CLI, when the package's real path doesn't show it", async () => {
    await inTemporaryDirectory(async (directory) => {
      const installed = joinPath(directory, 'node_modules', '@shopify', 'cli')
      await mkdir(installed)

      expect(installationKind(installed, {}, joinPath(directory, '.bun', 'bin', 'shopify'))).toBe('bun')
      expect(installationKind(installed, {}, joinPath(directory, 'bin', 'shopify'))).toBeUndefined()
    })
  })

  test("recognizes Homebrew by its formula's variable or its Cellar, and pnpm by its store", async () => {
    await inTemporaryDirectory(async (directory) => {
      const cellar = joinPath(directory, 'Cellar', 'shopify-cli', '5.2.0', 'libexec', 'lib', 'node_modules', '@shopify')
      const store = joinPath(directory, 'global', '5', '.pnpm', '@shopify+cli@5.2.0', 'node_modules', '@shopify')
      await mkdir(joinPath(cellar, 'cli'))
      await mkdir(joinPath(store, 'cli'))

      expect(installationKind(joinPath(directory, 'missing'), {SHOPIFY_HOMEBREW_FORMULA: 'shopify-cli'})).toBe(
        'homebrew',
      )
      expect(installationKind(joinPath(cellar, 'cli'), {})).toBe(process.platform === 'win32' ? undefined : 'homebrew')
      expect(installationKind(joinPath(store, 'cli'), {})).toBe('pnpm')
    })
  })

  test('returns undefined for another installation, also in a folder whose name ends in store, or a missing one', async () => {
    await inTemporaryDirectory(async (directory) => {
      const installed = joinPath(directory, 'nixstore', 'lib', 'node_modules', '@shopify', 'cli')
      await mkdir(installed)

      expect(installationKind(installed, {})).toBeUndefined()
      expect(installationKind(joinPath(directory, 'missing'), {})).toBeUndefined()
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
