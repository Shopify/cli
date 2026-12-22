import {
  isUsableDownloadedBinary,
  prepareDownloadedBinariesDirectory,
  removeInterruptedDownloads,
  temporaryDownloadPath,
} from './downloaded-binaries.js'
import {AbortError} from './error.js'
import {inTemporaryDirectory, mkdir, writeFile} from './fs.js'
import {LocalStorage} from './local-storage.js'
import {basename, joinPath, normalizePath} from './path.js'
import {exec} from './system.js'
import {mockAndCaptureOutput} from './testing/output.js'
import {runOnce, type ConfSchema} from '../../private/node/conf-store.js'
import {warnAboutTemporaryFolder} from '../../private/node/downloaded-binaries-warning.js'
import {privateRealPath} from '../../private/node/private-directory.js'
import {describe, expect, test, vi} from 'vitest'
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  lutimesSync,
  writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'

// The warning about the temporary folder is shown once, as the conf store records. The tests use a store of their own.
vi.mock('../../private/node/conf-store.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../private/node/conf-store.js')>()
  return {...original, runOnce: vi.fn()}
})

// Where no folder above the system's temporary folder is one that only the user can open, as with /tmp on Linux, no
// folder in it counts as one that only the user can change.
const temporaryFoldersArePrivate = privateRealPath(tmpdir()) !== undefined

/**
 * Records the warnings that are shown once in a conf store in a folder, as the CLI's own conf store would.
 *
 * @param directory - The folder of the conf store.
 */
async function recordOnceIn(directory: string): Promise<void> {
  const conf = await vi.importActual<typeof import('../../private/node/conf-store.js')>(
    '../../private/node/conf-store.js',
  )
  const store = new LocalStorage<ConfSchema>({cwd: directory})
  vi.mocked(runOnce).mockImplementation((key, task) => conf.runOnce(key, task, store))
}

/**
 * Creates a package's own `bin` folder in a folder.
 *
 * @param directory - The folder.
 * @param mode - The folder's mode.
 * @returns The real path of the package's folder.
 */
function packageBinIn(directory: string, mode = 0o755): string {
  const packageDirectory = joinPath(directory, 'package', 'bin')
  mkdirSync(packageDirectory, {recursive: true})
  chmodSync(packageDirectory, mode)
  return realpathSync.native(packageDirectory)
}

/**
 * Creates a folder in /tmp that everyone can write to, and removes it afterwards.
 *
 * @param callback - Receives the real path of the folder.
 * @returns What `callback` returns.
 */
async function inSharedDirectory<T>(callback: (directory: string) => Promise<T>): Promise<T> {
  const directory = realpathSync(mkdtempSync('/tmp/shopify-cli-shared-'))
  try {
    chmodSync(directory, 0o777)
    return await callback(directory)
  } finally {
    rmSync(directory, {recursive: true, force: true})
  }
}

/**
 * Points the system's temporary folder at a new folder that the test owns, so that the CLI's own folder for downloaded
 * binaries in it belongs to the test, and removes the folder afterwards.
 *
 * @param callback - Receives the real path of the folder.
 * @param parent - The folder to create it in.
 * @returns What `callback` returns.
 */
async function inTemporaryFolderOfTest<T>(
  callback: (temporaryFolder: string) => Promise<T>,
  parent = tmpdir(),
): Promise<T> {
  const temporaryFolder = realpathSync.native(mkdtempSync(joinPath(parent, 'shopify-cli-temporary-')))
  vi.stubEnv('TMPDIR', temporaryFolder)
  vi.stubEnv('TEMP', temporaryFolder)
  vi.stubEnv('TMP', temporaryFolder)
  try {
    return await callback(temporaryFolder)
  } finally {
    vi.unstubAllEnvs()
    rmSync(temporaryFolder, {recursive: true, force: true})
  }
}

/**
 * The CLI's own folder for downloaded binaries in a temporary folder: one for each user where the system has user IDs.
 *
 * @param temporaryFolder - The temporary folder.
 * @returns The path of the folder.
 */
function ownFolderIn(temporaryFolder: string): string {
  const userId = process.getuid?.()
  return joinPath(temporaryFolder, userId === undefined ? 'shopify-cli-binaries' : `shopify-cli-binaries-${userId}`)
}

function isPrivateFolderOfUser(directory: string): boolean {
  const stats = lstatSync(directory)
  return stats.isDirectory() && stats.uid === process.getuid?.() && (stats.mode & 0o777) === 0o700
}

/**
 * Makes a path for downloaded binaries whose folders can't be created, because a file is in the way.
 *
 * @param directory - The folder to make it in.
 * @returns The path.
 */
function uncreatableFolderIn(directory: string): string {
  const file = joinPath(directory, 'cache')
  writeFileSync(file, 'not a folder')
  return joinPath(file, 'binaries')
}

describe('prepareDownloadedBinariesDirectory', () => {
  test.skipIf(process.platform === 'win32')(
    'creates the missing folders of the path so that only the user can open them',
    async () => {
      await inTemporaryFolderOfTest(async () => {
        await inTemporaryDirectory(async (tmpDir) => {
          // Given
          const cache = joinPath(tmpDir, 'cache')
          const binaries = joinPath(cache, 'vendor', 'binaries')

          // When
          await prepareDownloadedBinariesDirectory(binaries)

          // Then
          for (const folder of [cache, joinPath(cache, 'vendor'), binaries]) {
            expect((statSync(folder).mode & 0o777).toString(8)).toBe('700')
          }
        })
      })
    },
  )

  test.skipIf(!temporaryFoldersArePrivate)('uses the folder when only the user can change it', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binaries = joinPath(tmpDir, 'vendor', 'binaries')

      // When
      const got = await prepareDownloadedBinariesDirectory(binaries)

      // Then
      expect(got).toBe(realpathSync.native(binaries))
    })
  })

  test.skipIf(process.platform === 'win32')(
    "uses the user's own folder in the temporary folder when other users could change the folder",
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        await inSharedDirectory(async (shared) => {
          // Given
          const binaries = joinPath(shared, 'binaries')

          // When
          const got = await prepareDownloadedBinariesDirectory(binaries)

          // Then
          expect(got).toBe(ownFolderIn(temporaryFolder))
          expect(isPrivateFolderOfUser(got)).toBe(true)
          await expect(prepareDownloadedBinariesDirectory(binaries)).resolves.toBe(got)
          await expect(prepareDownloadedBinariesDirectory(got)).resolves.toBe(got)
        })
      })
    },
  )

  test('keeps its folder in the temporary folder, and what is in it, for the processes that come after', async () => {
    await inTemporaryFolderOfTest(async (temporaryFolder) => {
      // Given
      const binaries = uncreatableFolderIn(temporaryFolder)
      const first = await prepareDownloadedBinariesDirectory(binaries)
      writeFileSync(joinPath(first, 'tool'), 'binary')

      // When
      vi.resetModules()
      const anotherProcess = await import('./downloaded-binaries.js')
      const got = await anotherProcess.prepareDownloadedBinariesDirectory(binaries)

      // Then
      expect(got).toBe(first)
      expect(readdirSync(got)).toEqual(['tool'])
    })
  })

  test.skipIf(process.platform === 'win32')(
    'uses one folder for preparations of the same folder that run at the same time',
    async () => {
      await inTemporaryFolderOfTest(async () => {
        await inSharedDirectory(async (shared) => {
          // Given
          const binaries = joinPath(shared, 'binaries')

          // When
          const got = await Promise.all([1, 2, 3, 4, 5].map(async () => prepareDownloadedBinariesDirectory(binaries)))

          // Then
          expect(new Set(got).size).toBe(1)
        })
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    'leaves a folder that other users can open alone when another user could change a folder above it',
    async () => {
      await inTemporaryFolderOfTest(async () => {
        await inSharedDirectory(async (shared) => {
          // Given
          const binaries = joinPath(shared, 'binaries')
          mkdirSync(binaries)
          chmodSync(binaries, 0o755)

          // When
          const got = await prepareDownloadedBinariesDirectory(binaries)

          // Then
          expect(got).not.toBe(binaries)
          expect((statSync(binaries).mode & 0o777).toString(8)).toBe('755')
        })
      })
    },
  )

  test("uses the user's own folder in the temporary folder when the folder cannot be created", async () => {
    await inTemporaryFolderOfTest(async (temporaryFolder) => {
      // When
      const got = await prepareDownloadedBinariesDirectory(uncreatableFolderIn(temporaryFolder))

      // Then
      expect(normalizePath(got)).toBe(normalizePath(ownFolderIn(temporaryFolder)))
      expect(existsSync(got)).toBe(true)
    })
  })

  test('creates its folder in the temporary folder again when it is gone', async () => {
    await inTemporaryFolderOfTest(async (temporaryFolder) => {
      // Given
      const binaries = uncreatableFolderIn(temporaryFolder)
      const ownFolder = ownFolderIn(temporaryFolder)
      await prepareDownloadedBinariesDirectory(binaries)
      rmSync(ownFolder, {recursive: true, force: true})

      // When
      const got = await prepareDownloadedBinariesDirectory(binaries)

      // Then
      expect(normalizePath(got)).toBe(normalizePath(ownFolder))
      expect(existsSync(got)).toBe(true)
    })
  })

  test.skipIf(process.platform === 'win32')(
    "uses a temporary folder that everyone can write to when it's sticky, as /tmp is",
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        // Given
        chmodSync(temporaryFolder, 0o1777)

        // When
        const got = await prepareDownloadedBinariesDirectory(uncreatableFolderIn(temporaryFolder))

        // Then
        expect(got).toBe(ownFolderIn(temporaryFolder))
        expect(isPrivateFolderOfUser(got)).toBe(true)
      }, '/tmp')
    },
  )

  test.skipIf(process.platform === 'win32')(
    "fails when everyone can write to the temporary folder and it isn't sticky",
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        // Given
        chmodSync(temporaryFolder, 0o777)

        // When
        const got = prepareDownloadedBinariesDirectory(uncreatableFolderIn(temporaryFolder))

        // Then
        await expect(got).rejects.toThrow(AbortError)
        expect(existsSync(ownFolderIn(temporaryFolder))).toBe(false)
      }, '/tmp')
    },
  )

  test.skipIf(process.platform === 'win32')(
    'fails when its folder in the temporary folder is one that other users can open',
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        // Given
        const ownFolder = ownFolderIn(temporaryFolder)
        mkdirSync(ownFolder)
        chmodSync(ownFolder, 0o755)

        // When
        const got = prepareDownloadedBinariesDirectory(uncreatableFolderIn(temporaryFolder))

        // Then
        await expect(got).rejects.toThrow(AbortError)
        expect((statSync(ownFolder).mode & 0o777).toString(8)).toBe('755')
      })
    },
  )

  test.skipIf(process.platform !== 'darwin').each([
    ['write to', 'group:everyone allow write,add_file'],
    ['search', 'group:everyone allow search'],
  ])(
    'fails when an access control list on macOS lets other accounts %s its folder in the temporary folder',
    async (_right, entry) => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        // Given
        const ownFolder = ownFolderIn(temporaryFolder)
        mkdirSync(ownFolder)
        chmodSync(ownFolder, 0o700)

        try {
          await exec('/bin/chmod', ['+a', entry, ownFolder])

          // When
          const got = prepareDownloadedBinariesDirectory(uncreatableFolderIn(temporaryFolder))

          // Then
          await expect(got).rejects.toThrow(AbortError)
        } finally {
          await exec('/bin/chmod', ['-N', ownFolder])
        }
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    'fails when a symbolic link is in place of its folder in the temporary folder',
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        // Given
        const elsewhere = joinPath(temporaryFolder, 'elsewhere')
        mkdirSync(elsewhere, {mode: 0o700})
        symlinkSync(elsewhere, ownFolderIn(temporaryFolder))

        // When
        const got = prepareDownloadedBinariesDirectory(uncreatableFolderIn(temporaryFolder))

        // Then
        await expect(got).rejects.toThrow(AbortError)
        expect(readdirSync(elsewhere)).toEqual([])
      })
    },
  )

  test('fails when the temporary folder is missing', async () => {
    await inTemporaryFolderOfTest(async (temporaryFolder) => {
      // Given
      const binaries = uncreatableFolderIn(temporaryFolder)
      const missing = joinPath(temporaryFolder, 'missing')
      vi.stubEnv('TMPDIR', missing)
      vi.stubEnv('TEMP', missing)
      vi.stubEnv('TMP', missing)

      // When
      const got = prepareDownloadedBinariesDirectory(binaries)

      // Then
      await expect(got).rejects.toThrow(AbortError)
      expect(existsSync(missing)).toBe(false)
    })
  })

  test.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    "fails when its folder can't be created in the temporary folder",
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        // Given
        const binaries = uncreatableFolderIn(temporaryFolder)
        chmodSync(temporaryFolder, 0o555)

        try {
          // When
          const got = prepareDownloadedBinariesDirectory(binaries)

          // Then
          await expect(got).rejects.toThrow(AbortError)
        } finally {
          chmodSync(temporaryFolder, 0o755)
        }
      })
    },
  )
})

describe("prepareDownloadedBinariesDirectory with the package's own folder", () => {
  test.skipIf(process.platform === 'win32')(
    "uses the package's own folder, without a warning, when other users could change the folder",
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        await inSharedDirectory(async (shared) => {
          // Given
          const output = mockAndCaptureOutput()
          output.clear()
          await recordOnceIn(joinPath(temporaryFolder, 'conf'))
          const packageDirectory = packageBinIn(temporaryFolder)

          // When
          const got = await prepareDownloadedBinariesDirectory(joinPath(shared, 'binaries'), {packageDirectory})

          // Then
          expect(got).toBe(packageDirectory)
          expect(output.warn()).toBe('')
        })
      })
    },
  )

  test.skipIf(process.platform !== 'darwin')(
    "uses the package's own folder, and leaves the folder as it is, when an access control list on macOS lets other accounts write to the folder",
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        await inTemporaryDirectory(async (tmpDir) => {
          // Given
          const packageDirectory = packageBinIn(temporaryFolder)
          const binaries = joinPath(tmpDir, 'vendor', 'binaries')
          mkdirSync(binaries, {recursive: true})
          writeFileSync(joinPath(binaries, 'tool'), 'binary')
          chmodSync(joinPath(binaries, 'tool'), 0o775)
          chmodSync(binaries, 0o755)

          try {
            await exec('/bin/chmod', ['+a', 'group:everyone allow write,add_file', binaries])

            // When
            const got = await prepareDownloadedBinariesDirectory(binaries, {packageDirectory})

            // Then
            expect(got).toBe(packageDirectory)
            expect((statSync(binaries).mode & 0o777).toString(8)).toBe('755')
            expect(readdirSync(binaries)).toEqual(['tool'])
          } finally {
            await exec('/bin/chmod', ['-N', binaries])
          }
        })
      })
    },
  )

  test.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    "uses the user's own folder in the temporary folder, with a warning the first time, when it can't write to the package's own folder",
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        await inSharedDirectory(async (shared) => {
          // Given
          const output = mockAndCaptureOutput()
          output.clear()
          await recordOnceIn(joinPath(temporaryFolder, 'conf'))
          const packageDirectory = packageBinIn(temporaryFolder, 0o555)
          const binaries = joinPath(shared, 'binaries')

          try {
            // When
            const got = await prepareDownloadedBinariesDirectory(binaries, {packageDirectory})
            const warnings = output.warn()
            output.clear()
            const again = await prepareDownloadedBinariesDirectory(binaries, {packageDirectory})

            // Then
            expect(got).toBe(ownFolderIn(temporaryFolder))
            expect(again).toBe(got)
            // The first folder on the cache's path that others can write to is the system's shared temporary folder, which
            // belongs to root: there's no chmod to suggest.
            const folder = realpathSync.native('/tmp')
            expect(warnings).toBe(
              `Other users can change ${folder}, so Shopify CLI keeps the binaries it downloads in ${got}, which the system clears. To keep them, set XDG_CACHE_HOME to a folder that only you can write to.`,
            )
            expect(output.warn()).toBe('')
          } finally {
            chmodSync(packageDirectory, 0o755)
          }
        })
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "fails when it can use neither the package's own folder nor the temporary folder",
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        await inSharedDirectory(async (shared) => {
          // Given
          chmodSync(temporaryFolder, 0o777)
          const packageDirectory = joinPath(temporaryFolder, 'missing', 'bin')

          // When
          const got = prepareDownloadedBinariesDirectory(joinPath(shared, 'binaries'), {packageDirectory})

          // Then
          await expect(got).rejects.toThrow(AbortError)
          expect(existsSync(packageDirectory)).toBe(false)
        })
      }, '/tmp')
    },
  )

  test.skipIf(process.platform === 'win32')(
    "keeps the binaries in the package's own folder for the processes that come after, and never closes that folder",
    async () => {
      await inTemporaryFolderOfTest(async (temporaryFolder) => {
        await inSharedDirectory(async (shared) => {
          // Given
          const packageDirectory = packageBinIn(temporaryFolder)
          writeFileSync(joinPath(packageDirectory, 'run.js'), '')
          chmodSync(joinPath(packageDirectory, 'run.js'), 0o775)
          const binaries = joinPath(shared, 'binaries')
          const first = await prepareDownloadedBinariesDirectory(binaries, {packageDirectory})
          writeFileSync(joinPath(first, 'tool'), 'binary')

          // When
          vi.resetModules()
          const anotherProcess = await import('./downloaded-binaries.js')
          const got = await anotherProcess.prepareDownloadedBinariesDirectory(binaries, {packageDirectory})
          const passedBack = await anotherProcess.prepareDownloadedBinariesDirectory(got, {packageDirectory})

          // Then
          expect(got).toBe(packageDirectory)
          expect(passedBack).toBe(packageDirectory)
          expect(readdirSync(packageDirectory).sort()).toEqual(['run.js', 'tool'])
          expect((statSync(packageDirectory).mode & 0o777).toString(8)).toBe('755')
        })
      })
    },
  )
})

describe.skipIf(process.platform === 'win32')('warnAboutTemporaryFolder', () => {
  const temporaryDirectory = '/tmp/shopify-cli-binaries-501'

  /**
   * Creates a folder in the system's temporary folder, open to others but not writable by them, and removes it
   * afterwards. The checks start from it, so that the permissions of the folders inside it decide.
   *
   * @param callback - Receives the real path of the folder.
   */
  async function inCheckedFolder(callback: (root: string) => Promise<void>): Promise<void> {
    const root = realpathSync.native(mkdtempSync(joinPath(tmpdir(), 'downloaded-binaries-warning-')))
    try {
      chmodSync(root, 0o755)
      await recordOnceIn(joinPath(root, 'conf'))
      await callback(root)
    } finally {
      rmSync(root, {recursive: true, force: true})
    }
  }

  /**
   * Creates `cache/binaries` in a folder.
   *
   * @param root - The folder.
   * @param cacheMode - The mode of the cache folder.
   * @returns The cache folder and the binaries folder.
   */
  function binariesIn(root: string, cacheMode: number): {cache: string; binaries: string} {
    const cache = joinPath(root, 'cache')
    const binaries = joinPath(cache, 'binaries')
    mkdirSync(binaries, {recursive: true})
    chmodSync(cache, cacheMode)
    return {cache, binaries}
  }

  test('names a folder that its group can write to, and suggests chmod g-w for it', async () => {
    await inCheckedFolder(async (root) => {
      // Given
      const output = mockAndCaptureOutput()
      output.clear()
      const {cache, binaries} = binariesIn(root, 0o775)

      // When
      warnAboutTemporaryFolder(binaries, temporaryDirectory, {root})

      // Then
      expect(output.warn()).toBe(
        `Other users can change ${cache}, so Shopify CLI keeps the binaries it downloads in ${temporaryDirectory}, which the system clears. To keep them, run \`chmod g-w ${cache}\` or set XDG_CACHE_HOME to a folder that only you can write to.`,
      )
    })
  })

  test.each([
    ['757', 0o757, 'o-w'],
    ['777', 0o777, 'go-w'],
  ])('suggests the chmod that stops others from writing to a folder of mode %s', async (_name, mode, permissions) => {
    await inCheckedFolder(async (root) => {
      // Given
      const output = mockAndCaptureOutput()
      output.clear()
      const {cache, binaries} = binariesIn(root, mode)

      // When
      warnAboutTemporaryFolder(binaries, temporaryDirectory, {root})

      // Then
      expect(output.warn()).toContain(`To keep them, run \`chmod ${permissions} ${cache}\` or set XDG_CACHE_HOME`)
    })
  })

  test('leaves the chmod advice out for a sticky folder, such as the system keeps for everyone', async () => {
    await inCheckedFolder(async (root) => {
      // Given
      const output = mockAndCaptureOutput()
      output.clear()
      const {cache, binaries} = binariesIn(root, 0o1777)

      // When
      warnAboutTemporaryFolder(binaries, temporaryDirectory, {root})

      // Then
      expect(output.warn()).toBe(
        `Other users can change ${cache}, so Shopify CLI keeps the binaries it downloads in ${temporaryDirectory}, which the system clears. To keep them, set XDG_CACHE_HOME to a folder that only you can write to.`,
      )
    })
  })

  test('warns again when the folder it named was fixed and another one still lets others change the cache', async () => {
    await inCheckedFolder(async (root) => {
      // Given
      const output = mockAndCaptureOutput()
      output.clear()
      const first = joinPath(root, 'cache')
      const second = joinPath(first, 'shopify-cli-nodejs')
      const binaries = joinPath(second, 'binaries')
      mkdirSync(binaries, {recursive: true})
      chmodSync(first, 0o775)
      chmodSync(second, 0o775)

      // When
      warnAboutTemporaryFolder(binaries, temporaryDirectory, {root})
      const firstWarning = output.warn()
      output.clear()
      warnAboutTemporaryFolder(binaries, temporaryDirectory, {root})
      const repeated = output.warn()
      chmodSync(first, 0o755)
      warnAboutTemporaryFolder(binaries, temporaryDirectory, {root})
      const secondWarning = output.warn()

      // Then
      expect(firstWarning).toContain(`Other users can change ${first},`)
      expect(repeated).toBe('')
      expect(secondWarning).toContain(`Other users can change ${second},`)
    })
  })
})

describe('removeInterruptedDownloads', () => {
  // Older than the day after which a temporary download counts as interrupted.
  const dayAndHourAgo = new Date(Date.now() - 25 * 60 * 60 * 1000)

  test('removes the temporary files and folders of downloads that have not changed for a day', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const file = temporaryDownloadPath(joinPath(tmpDir, 'tool'))
      const folder = temporaryDownloadPath(joinPath(tmpDir, 'cloudflared'))
      writeFileSync(file, 'partial binary')
      mkdirSync(folder)
      writeFileSync(joinPath(folder, 'cloudflared.tgz'), 'partial archive')
      utimesSync(file, dayAndHourAgo, dayAndHourAgo)
      utimesSync(folder, dayAndHourAgo, dayAndHourAgo)

      // When
      await removeInterruptedDownloads(tmpDir)

      // Then
      expect(readdirSync(tmpDir)).toEqual([])
    })
  })

  test('keeps binaries, other files, and temporary downloads that changed within a day', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const old = ['tool', 'tool.download', 'notes.txt']
      for (const name of old) {
        writeFileSync(joinPath(tmpDir, name), '')
        utimesSync(joinPath(tmpDir, name), dayAndHourAgo, dayAndHourAgo)
      }
      const running = temporaryDownloadPath(joinPath(tmpDir, 'tool'))
      writeFileSync(running, 'binary so far')

      // When
      await removeInterruptedDownloads(tmpDir)

      // Then
      expect(readdirSync(tmpDir).sort()).toEqual([...old, basename(running)].sort())
    })
  })

  test.skipIf(process.platform === 'win32')(
    'removes a symbolic link named as a temporary download, not what it leads to',
    async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        // Given
        const binaries = joinPath(tmpDir, 'binaries')
        const target = joinPath(tmpDir, 'target')
        mkdirSync(binaries)
        mkdirSync(target)
        writeFileSync(joinPath(target, 'file'), '')
        const link = temporaryDownloadPath(joinPath(binaries, 'tool'))
        symlinkSync(target, link)
        lutimesSync(link, dayAndHourAgo, dayAndHourAgo)

        // When
        await removeInterruptedDownloads(binaries)

        // Then
        expect(readdirSync(binaries)).toEqual([])
        expect(readdirSync(target)).toEqual(['file'])
      })
    },
  )

  test('does nothing when the folder is missing', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      await expect(removeInterruptedDownloads(joinPath(tmpDir, 'missing'))).resolves.toBeUndefined()
    })
  })
})

describe('isUsableDownloadedBinary', () => {
  const machOProgram = Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 0x0c, 0x00, 0x00, 0x01])
  const universalProgram = Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0x00, 0x00, 0x00, 0x02])
  const elfProgram = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00])
  const windowsProgram = Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'latin1')
  const wasmModule = Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00])
  const script = Buffer.from('#!/usr/bin/env node\nconsole.log("optimized")\n')
  const webPage = Buffer.from('\n  <!DOCTYPE html><html><body>Sign in to continue</body></html>')

  async function usable(
    content: Buffer,
    kind: Parameters<typeof isUsableDownloadedBinary>[1],
    platform: NodeJS.Platform,
    mode = 0o755,
  ) {
    return inTemporaryDirectory(async (tmpDir) => {
      const path = joinPath(tmpDir, 'binary')
      await writeFile(path, content)
      // Whatever the umask. The default mode is the one that downloads give binaries.
      chmodSync(path, mode)
      return isUsableDownloadedBinary(path, kind, platform)
    })
  }

  test('accepts a program for the platform', async () => {
    await expect(usable(machOProgram, 'executable', 'darwin')).resolves.toBe(true)
    await expect(usable(universalProgram, 'executable', 'darwin')).resolves.toBe(true)
    await expect(usable(elfProgram, 'executable', 'linux')).resolves.toBe(true)
    await expect(usable(windowsProgram, 'executable', 'win32')).resolves.toBe(true)
  })

  test('rejects a program for another platform', async () => {
    await expect(usable(elfProgram, 'executable', 'darwin')).resolves.toBe(false)
    await expect(usable(machOProgram, 'executable', 'linux')).resolves.toBe(false)
    await expect(usable(elfProgram, 'executable', 'win32')).resolves.toBe(false)
  })

  test('accepts a WebAssembly module and a script', async () => {
    await expect(usable(wasmModule, 'wasm', 'linux')).resolves.toBe(true)
    await expect(usable(script, 'script', 'linux')).resolves.toBe(true)
  })

  test.skipIf(process.platform === 'win32')("rejects a program for the platform that the user can't run", async () => {
    await expect(usable(machOProgram, 'executable', 'darwin', 0o644)).resolves.toBe(false)
    await expect(usable(elfProgram, 'executable', 'linux', 0o644)).resolves.toBe(false)
  })

  test("accepts a WebAssembly module and a script that the user can't run, as neither runs as a program", async () => {
    await expect(usable(wasmModule, 'wasm', 'linux', 0o644)).resolves.toBe(true)
    await expect(usable(script, 'script', 'linux', 0o644)).resolves.toBe(true)
  })

  test('rejects an empty file and a web page, whatever the binary', async () => {
    const checks = (['executable', 'wasm', 'script'] as const).flatMap((kind) =>
      (['darwin', 'linux', 'win32'] as const).flatMap((platform) => [
        usable(Buffer.alloc(0), kind, platform),
        usable(webPage, kind, platform),
      ]),
    )

    await expect(Promise.all(checks)).resolves.toEqual(checks.map(() => false))
  })

  test('rejects a missing file and a folder', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const folder = joinPath(tmpDir, 'binary')
      await mkdir(folder)

      await expect(isUsableDownloadedBinary(joinPath(tmpDir, 'missing'), 'executable')).resolves.toBe(false)
      await expect(isUsableDownloadedBinary(folder, 'executable')).resolves.toBe(false)
    })
  })

  test.skipIf(process.platform === 'win32').each([
    ['its group', 0o775],
    ['others', 0o757],
  ])('rejects a binary that %s can change', async (_who, mode) => {
    await expect(usable(wasmModule, 'wasm', process.platform, mode)).resolves.toBe(false)
  })

  test.skipIf(process.platform === 'win32')('accepts a binary of the user that only the user can change', async () => {
    await expect(usable(wasmModule, 'wasm', process.platform, 0o755)).resolves.toBe(true)
    await expect(usable(wasmModule, 'wasm', process.platform, 0o700)).resolves.toBe(true)
  })

  test.skipIf(process.platform === 'win32')(
    'rejects a symbolic link, even to a binary that only the user can change',
    async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        const binary = joinPath(tmpDir, 'binary')
        const link = joinPath(tmpDir, 'link')
        await writeFile(binary, wasmModule)
        chmodSync(binary, 0o755)
        symlinkSync(binary, link)

        await expect(isUsableDownloadedBinary(link, 'wasm')).resolves.toBe(false)
      })
    },
  )

  test('accepts a binary for Windows whatever its mode, as Windows files have no such modes', async () => {
    await expect(usable(windowsProgram, 'executable', 'win32', 0o777)).resolves.toBe(true)
    await expect(usable(windowsProgram, 'executable', 'win32', 0o644)).resolves.toBe(true)
  })

  test.skipIf(process.platform !== 'darwin')(
    'rejects a binary when an access control list on macOS lets another account change it, and accepts one whose list only denies rights',
    async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        // Given
        const path = joinPath(tmpDir, 'binary')
        await writeFile(path, machOProgram)
        chmodSync(path, 0o755)

        try {
          // When
          await exec('/bin/chmod', ['+a', 'everyone deny delete', path])

          // Then
          await expect(isUsableDownloadedBinary(path, 'executable')).resolves.toBe(true)

          // When
          await exec('/bin/chmod', ['+a', 'group:everyone allow write', path])

          // Then
          await expect(isUsableDownloadedBinary(path, 'executable')).resolves.toBe(false)
        } finally {
          await exec('/bin/chmod', ['-N', path])
        }
      })
    },
  )
})
