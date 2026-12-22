import {
  aclAccounts,
  closablePrivateRealPath,
  closeToOtherUsers,
  folderOthersCanWrite,
  privateRealPath,
  protectsEntriesOfUser,
} from './private-directory.js'
import {inTemporaryDirectory, mkdir} from '../../public/node/fs.js'
import {joinPath} from '../../public/node/path.js'
import {exec} from '../../public/node/system.js'
import {describe, expect, test, vi} from 'vitest'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import {tmpdir, userInfo} from 'node:os'

// The real unlinkSync, which a test makes fail once: without root, no portable way makes a removal fail.
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {...actual, unlinkSync: vi.fn(actual.unlinkSync)}
})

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
 * The accounts that the entries of a listing allow to change the files and folders it lists, all together.
 *
 * @param output - The output of `ls -lde`.
 * @param pathCount - The number of files and folders that `ls` listed.
 * @returns The accounts, or undefined when the listing can't be read.
 */
function accountsAllowedToChange(output: string, pathCount: number): string[] | undefined {
  return aclAccounts(output, pathCount)?.flatMap(({change}) => change)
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

/**
 * Creates a folder in the system's temporary folder and removes it afterwards. The checks start from it instead of
 * from the root folder, so that its permissions and those of the folders inside it decide.
 *
 * @param callback - Receives the real path of the folder.
 * @returns What `callback` returns.
 */
async function inCheckedTemporaryDirectory<T>(callback: (directory: string) => Promise<T>): Promise<T> {
  const directory = realpathSync(mkdtempSync(joinPath(tmpdir(), 'private-directory-')))
  try {
    chmodSync(directory, 0o755)
    return await callback(directory)
  } finally {
    rmSync(directory, {recursive: true, force: true})
  }
}

describe.skipIf(process.platform === 'win32')('privateRealPath', () => {
  test('accepts a folder that only the user can open', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const directory = joinPath(root, 'binaries')
      mkdirSync(directory, {mode: 0o700})

      expect(privateRealPath(directory, {root})).toBe(directory)
    })
  })

  test('rejects a folder when no folder on its path is one that only the user can open', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const directory = joinPath(root, 'binaries')
      mkdirSync(directory, {mode: 0o755})

      expect(privateRealPath(directory, {root})).toBeUndefined()
    })
  })

  test('accepts anything inside a folder that only the user can open, whatever its permissions', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const cache = joinPath(root, 'cache')
      const binaries = joinPath(cache, 'binaries')
      await mkdir(binaries)
      chmodSync(cache, 0o700)
      chmodSync(binaries, 0o777)

      expect(privateRealPath(binaries, {root})).toBe(binaries)
    })
  })

  test('rejects a folder that other users could replace, through a parent that they can write to', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const shared = joinPath(root, 'shared')
      const binaries = joinPath(shared, 'binaries')
      await mkdir(binaries)
      chmodSync(binaries, 0o700)

      for (const mode of [0o777, 0o775, 0o2775, 0o757, 0o1777, 0o1775]) {
        chmodSync(shared, mode)
        expect(privateRealPath(binaries, {root})).toBeUndefined()
      }
      chmodSync(shared, 0o755)
      expect(privateRealPath(binaries, {root})).toBe(binaries)
    })
  })

  test('checks the real path of a symbolic link', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const shared = joinPath(root, 'shared')
      const binaries = joinPath(shared, 'binaries')
      const link = joinPath(root, 'binaries-link')
      await mkdir(binaries)
      symlinkSync(binaries, link)
      chmodSync(binaries, 0o700)

      chmodSync(shared, 0o755)
      expect(privateRealPath(link, {root})).toBe(binaries)
      chmodSync(shared, 0o777)
      expect(privateRealPath(link, {root})).toBeUndefined()
    })
  })

  test('rejects a missing folder', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      expect(privateRealPath(joinPath(root, 'missing'), {root})).toBeUndefined()
    })
  })

  test('rejects a folder outside the folder that the checks start from', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      await inCheckedTemporaryDirectory(async (elsewhere) => {
        const directory = joinPath(elsewhere, 'binaries')
        mkdirSync(directory, {mode: 0o700})

        expect(privateRealPath(directory, {root})).toBeUndefined()
      })
    })
  })

  test('checks the real folders above a folder whose name holds a backslash', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      // `a\b` is one folder that others can write to, not `b` inside the closed folder `a`.
      const closed = `${root}/a`
      const open = `${root}/a\\b`
      const binaries = `${open}/binaries`
      mkdirSync(closed)
      mkdirSync(binaries, {recursive: true})
      chmodSync(closed, 0o700)
      chmodSync(open, 0o777)

      expect(privateRealPath(binaries, {root})).toBeUndefined()
    })
  })

  test('rejects a folder whose real path holds a backslash, which the paths inside it would read as a separator', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const binaries = `${root}/a\\b`
      const link = joinPath(root, 'binaries-link')
      mkdirSync(binaries)
      symlinkSync(binaries, link)
      chmodSync(binaries, 0o700)

      expect(privateRealPath(link, {root})).toBeUndefined()
    })
  })

  test('checks every folder from the root folder, so a folder in a shared temporary folder is rejected', () => {
    // Everyone can create files in /tmp, so no folder in it counts, whatever its own permissions.
    const directory = realpathSync(mkdtempSync('/tmp/private-directory-'))
    try {
      chmodSync(directory, 0o700)

      expect(privateRealPath(directory)).toBeUndefined()
    } finally {
      rmSync(directory, {recursive: true, force: true})
    }
  })

  test.skipIf(process.platform !== 'darwin')(
    'accepts a folder whose access control lists on macOS only deny rights, or only give the user rights',
    async () => {
      await inCheckedTemporaryDirectory(async (root) => {
        const cache = joinPath(root, 'cache')
        const binaries = joinPath(cache, 'binaries')
        await mkdir(binaries)
        chmodSync(cache, 0o700)
        expect(privateRealPath(binaries, {root})).toBe(binaries)

        try {
          await addACLEntry(cache, 'everyone deny delete')
          await addACLEntry(binaries, 'everyone deny delete')
          expect(privateRealPath(binaries, {root})).toBe(binaries)

          await addACLEntry(binaries, `user:${userInfo().username} allow add_file,add_subdirectory,delete_child`)
          expect(privateRealPath(binaries, {root})).toBe(binaries)
        } finally {
          await removeACLs(cache, binaries)
        }
      })
    },
  )

  test.skipIf(process.platform !== 'darwin')(
    'rejects a folder when an access control list on macOS lets another account write to it, or to a folder above it',
    async () => {
      await inCheckedTemporaryDirectory(async (root) => {
        const cache = joinPath(root, 'cache')
        const binaries = joinPath(cache, 'binaries')
        await mkdir(binaries)
        chmodSync(cache, 0o700)

        try {
          await addACLEntry(binaries, 'group:everyone allow write,add_file')
          expect(privateRealPath(binaries, {root})).toBeUndefined()

          await removeACLs(binaries)
          await addACLEntry(cache, 'group:everyone allow write,add_file')
          expect(privateRealPath(binaries, {root})).toBeUndefined()
        } finally {
          await removeACLs(cache, binaries)
        }
      })
    },
  )

  test.skipIf(process.platform !== 'darwin')(
    'checks the folders below a folder that only the user can open when an access control list on macOS lets another account search it',
    async () => {
      await inCheckedTemporaryDirectory(async (root) => {
        // Given: a folder that its group can write to, inside one that only the user can open
        const cache = joinPath(root, 'cache')
        const vendor = joinPath(cache, 'vendor')
        const binaries = joinPath(vendor, 'binaries')
        await mkdir(binaries)
        chmodSync(cache, 0o700)
        chmodSync(vendor, 0o775)
        expect(privateRealPath(binaries, {root})).toBe(binaries)

        try {
          // When: another account can search the folder that only the user can open
          await addACLEntry(cache, 'group:everyone allow search')

          // Then
          expect(privateRealPath(binaries, {root})).toBeUndefined()

          // When: only the user can open a folder below it
          chmodSync(vendor, 0o700)

          // Then
          expect(privateRealPath(binaries, {root})).toBe(binaries)
        } finally {
          await removeACLs(cache)
        }
      })
    },
  )

  test.skipIf(process.platform !== 'darwin')(
    'accepts a folder whose access control list on macOS lets another account search a folder above the one that only the user can open',
    async () => {
      await inCheckedTemporaryDirectory(async (root) => {
        // Given: a folder like the home folder, which others can search anyway, above one that only the user can open
        const home = joinPath(root, 'home')
        const library = joinPath(home, 'Library')
        const binaries = joinPath(library, 'binaries')
        await mkdir(binaries)
        chmodSync(home, 0o750)
        chmodSync(library, 0o700)

        try {
          // When
          await addACLEntry(home, 'group:everyone allow search')

          // Then
          expect(privateRealPath(binaries, {root})).toBe(binaries)
        } finally {
          await removeACLs(home)
        }
      })
    },
  )
})

describe.skipIf(process.platform === 'win32')('closeToOtherUsers', () => {
  /**
   * Creates `cache/binaries` in a folder, both folders open to other users but not writable by them, with an entry
   * that only the user can change and entries that other users could have changed.
   *
   * @param root - The folder.
   * @returns The binaries folder.
   */
  function openBinariesFolderIn(root: string): string {
    const cache = joinPath(root, 'cache')
    const binaries = joinPath(cache, 'binaries')
    mkdirSync(binaries, {recursive: true})
    chmodSync(cache, 0o755)
    chmodSync(binaries, 0o755)
    writeFileSync(joinPath(binaries, 'kept'), '')
    chmodSync(joinPath(binaries, 'kept'), 0o755)
    writeFileSync(joinPath(binaries, 'changeable'), '')
    chmodSync(joinPath(binaries, 'changeable'), 0o775)
    mkdirSync(joinPath(binaries, 'leftover.download'))
    writeFileSync(joinPath(binaries, 'leftover.download', 'file'), '')
    chmodSync(joinPath(binaries, 'leftover.download'), 0o777)
    symlinkSync(joinPath(root, 'elsewhere'), joinPath(binaries, 'link'))
    return binaries
  }

  test('closes a folder that other users can open, when no other user can change it or the folders above it', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const binaries = openBinariesFolderIn(root)
      expect(privateRealPath(binaries, {root})).toBeUndefined()

      expect(closeToOtherUsers(binaries, {root})).toBe(binaries)

      expect((statSync(binaries).mode & 0o777).toString(8)).toBe('700')
      expect(readdirSync(binaries)).toEqual(['kept'])
      expect(privateRealPath(binaries, {root})).toBe(binaries)
    })
  })

  test.each([
    ['750', '750'],
    ['775', '755'],
    ['720', '720'],
  ])(
    "leaves a folder with mode %s at mode %s, which the checks don't trust, when its cleanup fails, and closes it once a cleanup succeeds",
    async (mode, modeAfterFailedCleanup) => {
      await inCheckedTemporaryDirectory(async (root) => {
        const binaries = joinPath(root, 'binaries')
        mkdirSync(binaries)
        writeFileSync(joinPath(binaries, 'kept'), '')
        writeFileSync(joinPath(binaries, 'changeable'), '')
        chmodSync(binaries, parseInt(mode, 8))
        chmodSync(joinPath(binaries, 'kept'), 0o755)
        chmodSync(joinPath(binaries, 'changeable'), 0o775)
        vi.mocked(unlinkSync).mockImplementationOnce(() => {
          throw new Error('EPERM: operation not permitted')
        })

        expect(closeToOtherUsers(binaries, {root})).toBeUndefined()

        expect((statSync(binaries).mode & 0o777).toString(8)).toBe(modeAfterFailedCleanup)
        expect(privateRealPath(binaries, {root})).toBeUndefined()

        expect(closeToOtherUsers(binaries, {root})).toBe(binaries)

        expect((statSync(binaries).mode & 0o777).toString(8)).toBe('700')
        expect(readdirSync(binaries)).toEqual(['kept'])
        expect(privateRealPath(binaries, {root})).toBe(binaries)
      })
    },
  )

  test('leaves a folder alone when another user could change a folder above it', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const binaries = openBinariesFolderIn(root)
      chmodSync(joinPath(root, 'cache'), 0o777)

      expect(closeToOtherUsers(binaries, {root})).toBeUndefined()

      expect((statSync(binaries).mode & 0o777).toString(8)).toBe('755')
      expect(readdirSync(binaries).sort()).toEqual(['changeable', 'kept', 'leftover.download', 'link'])
    })
  })

  test.skipIf(process.platform !== 'darwin').each([
    ['it', 'cache/binaries'],
    ['a folder above it', 'cache'],
  ])(
    'leaves a folder alone when an access control list on macOS lets another account write to %s',
    async (_case, folderInRoot) => {
      await inCheckedTemporaryDirectory(async (root) => {
        const binaries = openBinariesFolderIn(root)
        const folder = joinPath(root, folderInRoot)

        try {
          await addACLEntry(folder, 'group:everyone allow write,add_file')

          expect(closablePrivateRealPath(binaries, {root})).toBeUndefined()
          expect(closeToOtherUsers(binaries, {root})).toBeUndefined()

          expect((statSync(binaries).mode & 0o777).toString(8)).toBe('755')
          expect(readdirSync(binaries).sort()).toEqual(['changeable', 'kept', 'leftover.download', 'link'])
        } finally {
          await removeACLs(folder)
        }
      })
    },
  )

  test.skipIf(process.platform !== 'darwin')(
    'closes a folder whose access control lists on macOS only deny rights',
    async () => {
      await inCheckedTemporaryDirectory(async (root) => {
        const binaries = openBinariesFolderIn(root)
        const cache = joinPath(root, 'cache')

        try {
          await addACLEntry(cache, 'everyone deny delete')
          await addACLEntry(binaries, 'everyone deny delete')

          expect(closeToOtherUsers(binaries, {root})).toBe(binaries)

          expect((statSync(binaries).mode & 0o777).toString(8)).toBe('700')
          expect(readdirSync(binaries)).toEqual(['kept'])
          expect(privateRealPath(binaries, {root})).toBe(binaries)
        } finally {
          await removeACLs(cache, binaries)
        }
      })
    },
  )

  test.skipIf(process.platform !== 'darwin')(
    "doesn't read or close a folder when an access control list on macOS lets another account search a folder that the cleanup would remove",
    async () => {
      await inCheckedTemporaryDirectory(async (root) => {
        // Given: a folder that others can write to, which the cleanup removes, and whose list lets everyone search it
        const binaries = openBinariesFolderIn(root)
        const leftover = joinPath(binaries, 'leftover.download')

        try {
          await addACLEntry(leftover, 'group:everyone allow search')

          // When
          const got = closeToOtherUsers(binaries, {root})

          // Then: the cleanup stops at that folder, and the folder isn't trusted
          expect(got).toBeUndefined()
          expect(readdirSync(leftover)).toEqual(['file'])
          expect(privateRealPath(binaries, {root})).toBeUndefined()
        } finally {
          await removeACLs(leftover)
        }
      })
    },
  )

  test('leaves a folder alone when the path names a symbolic link to it', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const binaries = openBinariesFolderIn(root)
      const link = joinPath(root, 'binaries-link')
      symlinkSync(binaries, link)

      expect(closeToOtherUsers(link, {root})).toBeUndefined()

      expect((statSync(binaries).mode & 0o777).toString(8)).toBe('755')
      expect(readdirSync(binaries).sort()).toEqual(['changeable', 'kept', 'leftover.download', 'link'])
    })
  })

  test('leaves a folder alone when a folder on its path is a symbolic link', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const binaries = openBinariesFolderIn(root)
      const linkedCache = joinPath(root, 'cache-link')
      symlinkSync(joinPath(root, 'cache'), linkedCache)
      const throughLink = joinPath(linkedCache, 'binaries')

      expect(closablePrivateRealPath(throughLink, {root})).toBeUndefined()
      expect(closeToOtherUsers(throughLink, {root})).toBeUndefined()

      expect((statSync(binaries).mode & 0o777).toString(8)).toBe('755')
      expect(readdirSync(binaries).sort()).toEqual(['changeable', 'kept', 'leftover.download', 'link'])
    })
  })

  test('removes a folder of the user that others can write to, with the files and folders in it, and closes the folder', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const binaries = openBinariesFolderIn(root)
      const nested = joinPath(binaries, 'leftover.download', 'nested')
      mkdirSync(joinPath(nested, 'deeper'), {recursive: true})
      writeFileSync(joinPath(nested, 'file'), '')
      writeFileSync(joinPath(nested, 'deeper', 'file'), '')
      chmodSync(nested, 0o777)

      expect(closeToOtherUsers(binaries, {root})).toBe(binaries)

      expect((statSync(binaries).mode & 0o777).toString(8)).toBe('700')
      expect(readdirSync(binaries)).toEqual(['kept'])
    })
  })

  test('leaves a folder that others can write to without their read and search permissions when its removal fails, so that the next cleanup removes it', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const binaries = joinPath(root, 'binaries')
      const leftover = joinPath(binaries, 'leftover.download')
      mkdirSync(leftover, {recursive: true})
      writeFileSync(joinPath(binaries, 'kept'), '')
      writeFileSync(joinPath(leftover, 'file'), '')
      symlinkSync(joinPath(root, 'elsewhere'), joinPath(leftover, 'link'))
      chmodSync(binaries, 0o755)
      chmodSync(joinPath(binaries, 'kept'), 0o755)
      chmodSync(leftover, 0o775)
      vi.mocked(unlinkSync).mockImplementationOnce(() => {
        throw new Error('EPERM: operation not permitted')
      })

      expect(closeToOtherUsers(binaries, {root})).toBeUndefined()

      expect(privateRealPath(binaries, {root})).toBeUndefined()
      expect((statSync(leftover).mode & 0o777).toString(8)).toBe('720')

      expect(closeToOtherUsers(binaries, {root})).toBe(binaries)

      expect((statSync(binaries).mode & 0o777).toString(8)).toBe('700')
      expect(readdirSync(binaries)).toEqual(['kept'])
    })
  })

  test('removes the links in a folder that others can write to, without following them', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const binaries = openBinariesFolderIn(root)
      const target = joinPath(root, 'target')
      mkdirSync(target)
      writeFileSync(joinPath(target, 'file'), '')
      symlinkSync(target, joinPath(binaries, 'leftover.download', 'folder-link'))
      symlinkSync(joinPath(target, 'file'), joinPath(binaries, 'leftover.download', 'file-link'))

      expect(closeToOtherUsers(binaries, {root})).toBe(binaries)

      expect(readdirSync(binaries)).toEqual(['kept'])
      expect(readdirSync(target)).toEqual(['file'])
    })
  })

  test.skipIf(process.getuid?.() === 0)(
    "removes a folder of the user that others can write to, even with folders in it that can't be changed or listed",
    async () => {
      await inCheckedTemporaryDirectory(async (root) => {
        const binaries = openBinariesFolderIn(root)
        const readOnly = joinPath(binaries, 'leftover.download', 'read-only')
        const unlisted = joinPath(binaries, 'leftover.download', 'unlisted')
        for (const folder of [readOnly, unlisted]) {
          mkdirSync(folder)
          writeFileSync(joinPath(folder, 'file'), '')
        }
        chmodSync(readOnly, 0o500)
        chmodSync(unlisted, 0o300)
        try {
          expect(closeToOtherUsers(binaries, {root})).toBe(binaries)

          expect(readdirSync(binaries)).toEqual(['kept'])
          expect(privateRealPath(binaries, {root})).toBe(binaries)
        } finally {
          for (const folder of [readOnly, unlisted]) if (existsSync(folder)) chmodSync(folder, 0o700)
        }
      })
    },
  )

  test.skipIf(process.getuid?.() === 0)('refuses a folder of another user', () => {
    // Only checks, without changing anything: the folder belongs to root, and so does the root folder above it.
    expect(closablePrivateRealPath('/usr')).toBeUndefined()
  })

  test('removes an entry whose name holds a backslash, and nothing that the name would lead to with the backslash read as a separator', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const binaries = openBinariesFolderIn(root)
      // A folder of the user next to the binaries folder, which its group can write to.
      const sibling = joinPath(root, 'cache', 'sibling')
      mkdirSync(sibling)
      chmodSync(sibling, 0o775)
      // One entry that others can write to, whose name would lead to the sibling with the backslash read as a separator.
      const entry = `${binaries}/..\\sibling`
      writeFileSync(entry, '')
      chmodSync(entry, 0o666)

      expect(closeToOtherUsers(binaries, {root})).toBe(binaries)

      expect(existsSync(sibling)).toBe(true)
      expect(readdirSync(binaries)).toEqual(['kept'])
    })
  })
})

describe.skipIf(process.platform === 'win32')('folderOthersCanWrite', () => {
  test('names the first folder on the path that its group or others can write to', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const groupWritable = joinPath(root, 'cache')
      const worldWritable = joinPath(groupWritable, 'shared')
      const binaries = joinPath(worldWritable, 'binaries')
      mkdirSync(binaries, {recursive: true})
      chmodSync(groupWritable, 0o775)
      chmodSync(worldWritable, 0o777)
      chmodSync(binaries, 0o700)

      expect(folderOthersCanWrite(binaries, {root})).toBe(groupWritable)
    })
  })

  test('names none when only the user can change what is in the folder', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const closed = joinPath(root, 'closed')
      const open = joinPath(closed, 'open')
      mkdirSync(open, {recursive: true})
      chmodSync(closed, 0o700)
      chmodSync(open, 0o777)

      expect(folderOthersCanWrite(open, {root})).toBeUndefined()
    })
  })

  test('names none for a missing folder', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      expect(folderOthersCanWrite(joinPath(root, 'missing'), {root})).toBeUndefined()
    })
  })
})

describe.skipIf(process.platform === 'win32')('protectsEntriesOfUser', () => {
  test('accepts a folder when no other user can write to it or to the folders above it', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const directory = joinPath(root, 'temporary')
      mkdirSync(directory)
      chmodSync(directory, 0o755)

      expect(protectsEntriesOfUser(directory, {root})).toBe(true)
    })
  })

  test('rejects a folder when others can write to it or to a folder above it, unless that folder is sticky', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const shared = joinPath(root, 'shared')
      const directory = joinPath(shared, 'temporary')
      mkdirSync(directory, {recursive: true})
      chmodSync(directory, 0o755)

      for (const mode of [0o777, 0o775, 0o757, 0o2777]) {
        chmodSync(shared, mode)
        expect(protectsEntriesOfUser(shared, {root})).toBe(false)
        expect(protectsEntriesOfUser(directory, {root})).toBe(false)
      }
      for (const mode of [0o1777, 0o1775]) {
        chmodSync(shared, mode)
        expect(protectsEntriesOfUser(shared, {root})).toBe(true)
        expect(protectsEntriesOfUser(directory, {root})).toBe(true)
      }
    })
  })

  test('accepts anything inside a folder of the user that only the user can open', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const closed = joinPath(root, 'closed')
      const open = joinPath(closed, 'open')
      mkdirSync(open, {recursive: true})
      chmodSync(closed, 0o700)
      chmodSync(open, 0o777)

      expect(protectsEntriesOfUser(open, {root})).toBe(true)
    })
  })

  test('rejects a path through a symbolic link, and a path that holds a backslash', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      const directory = joinPath(root, 'temporary')
      const link = joinPath(root, 'temporary-link')
      const backslashed = `${root}/a\\b`
      mkdirSync(directory)
      mkdirSync(backslashed)
      chmodSync(directory, 0o755)
      chmodSync(backslashed, 0o755)
      symlinkSync(directory, link)

      expect(protectsEntriesOfUser(link, {root})).toBe(false)
      expect(protectsEntriesOfUser(backslashed, {root})).toBe(false)
    })
  })

  test('rejects a missing folder, and a folder outside the folder that the checks start from', async () => {
    await inCheckedTemporaryDirectory(async (root) => {
      await inCheckedTemporaryDirectory(async (elsewhere) => {
        expect(protectsEntriesOfUser(joinPath(root, 'missing'), {root})).toBe(false)
        expect(protectsEntriesOfUser(elsewhere, {root})).toBe(false)
      })
    })
  })

  test.skipIf(process.platform !== 'darwin')(
    'rejects a folder when an access control list on macOS lets another account remove its entries, and accepts one that only denies rights',
    async () => {
      await inCheckedTemporaryDirectory(async (root) => {
        const directory = joinPath(root, 'temporary')
        mkdirSync(directory)
        chmodSync(directory, 0o755)

        try {
          await addACLEntry(directory, 'everyone deny delete')
          expect(protectsEntriesOfUser(directory, {root})).toBe(true)

          await addACLEntry(directory, 'group:everyone allow delete_child')
          expect(protectsEntriesOfUser(directory, {root})).toBe(false)
        } finally {
          await removeACLs(directory)
        }
      })
    },
  )

  test.skipIf(process.platform !== 'darwin')(
    'checks the folders below a folder that only the user can open when an access control list on macOS lets another account search it',
    async () => {
      await inCheckedTemporaryDirectory(async (root) => {
        // Given: a folder that its group can write to, and that isn't sticky, inside one that only the user can open
        const closed = joinPath(root, 'closed')
        const directory = joinPath(closed, 'temporary')
        await mkdir(directory)
        chmodSync(closed, 0o700)
        chmodSync(directory, 0o775)
        expect(protectsEntriesOfUser(directory, {root})).toBe(true)

        try {
          // When
          await addACLEntry(closed, 'group:everyone allow search')

          // Then
          expect(protectsEntriesOfUser(directory, {root})).toBe(false)
        } finally {
          await removeACLs(closed)
        }
      })
    },
  )
})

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

  test('finds the account that an entry allows to change a file, and none that only reads or runs it', () => {
    const fileLine = '-rwxr-xr-x+  1 dev  staff  1024 Mar  4 05:06 /Users/dev/Library/Caches/shopify-cli-nodejs/tool'
    const lines = [
      fileLine,
      ' 0: group:staff deny delete',
      ' 1: user:other allow read,execute,readattr',
      ' 2: group:everyone inherited allow write',
    ]

    expect(accountsAllowedToChange(listing(lines), 1)).toStrictEqual(['group:everyone'])
    expect(accountsAllowedToChange(listing(lines.slice(0, 3)), 1)).toStrictEqual([])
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
    [
      'a symbolic link instead of a folder',
      listing([
        ...cacheFolderLines.slice(0, 6),
        'lrwxr-xr-x   1 dev  staff    12 Mar  4 05:06 /Users/dev/Library/Caches -> /Volumes/x',
      ]),
    ],
    ['more folders than were listed', listing([...cacheFolderLines, cliFolderLine])],
    ['an entry before any folder', listing([' 0: group:staff allow add_file', ...cacheFolderLines])],
  ])("reads nothing from %s, so the folders aren't trusted", (_case, output) => {
    expect(accountsAllowedToChange(output, 5)).toBeUndefined()
  })
})

describe('privateRealPath on Windows', () => {
  test("accepts a folder in the user's AppData\\Local folder only", async () => {
    await inTemporaryDirectory(async (directory) => {
      const profile = joinPath(directory, 'profile')
      const binaries = joinPath(profile, 'AppData', 'Local', 'shopify-cli-nodejs', 'Cache', 'vendor', 'binaries')
      // A folder elsewhere in the profile can be shared with other accounts.
      const sharedInProfile = joinPath(profile, 'Shared', 'binaries')
      const elsewhere = joinPath(directory, 'shared', 'binaries')
      await mkdir(binaries)
      await mkdir(sharedInProfile)
      await mkdir(elsewhere)

      expect(privateRealPath(binaries, {platform: 'win32', home: profile})).toBe(realpathSync.native(binaries))
      expect(privateRealPath(sharedInProfile, {platform: 'win32', home: profile})).toBeUndefined()
      expect(privateRealPath(elsewhere, {platform: 'win32', home: profile})).toBeUndefined()
    })
  })

  test('accepts nothing when the profile has no AppData\\Local folder', async () => {
    await inTemporaryDirectory(async (directory) => {
      const profile = joinPath(directory, 'profile')
      const binaries = joinPath(profile, 'binaries')
      await mkdir(binaries)

      expect(privateRealPath(binaries, {platform: 'win32', home: profile})).toBeUndefined()
    })
  })
})
