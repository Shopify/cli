import * as git from './git.js'
import {chmod, fileExistsSync, inTemporaryDirectory, mkdirSync, readdir, readFileSync, writeFileSync} from './fs.js'
import {hasGit, isTerminalInteractive, isUnitTest} from './context/local.js'
import {AbortError} from './error.js'
import {joinPath} from './path.js'
import {mockAndCaptureOutput} from './testing/output.js'
import * as privateSystem from '../../private/node/system.js'
import {runWithCommandEvents} from '../../private/node/command-event-context.js'
import {beforeEach, describe, expect, test, vi} from 'vitest'
import {execa} from 'execa'
import type {CommandEvent} from '../common/command-events.js'

vi.mock('execa')
vi.mock('./context/local.js')
vi.mock('../../private/node/system.js', {spy: true})

const mockedExeca = vi.mocked(execa)
const withCwd = (directory?: string) => expect.objectContaining({cwd: directory})

function mockGitCommand(stdout = '', stderr = '') {
  mockedExeca.mockResolvedValue({stdout, stderr} as any)
}

function mockGitCommandSequence(results: {stdout?: string; error?: Error}[]) {
  const mutableResults = [...results]
  mockedExeca.mockImplementation((() => {
    const result = mutableResults.shift()
    if (result?.error) throw result.error
    return Promise.resolve({stdout: result?.stdout ?? '', stderr: ''})
  }) as any)
}

beforeEach(() => {
  vi.mocked(hasGit).mockResolvedValue(true)
  vi.mocked(isTerminalInteractive).mockReturnValue(true)
  vi.mocked(privateSystem.buildExec).mockClear()
  mockedExeca.mockReset()
  mockGitCommand()
})

describe('downloadRepository()', async () => {
  test('calls git clone without branch', async () => {
    const repoUrl = 'http://repoUrl'
    const destination = 'destination'

    await git.downloadGitRepository({repoUrl, destination})

    expect(mockedExeca).toHaveBeenCalledWith('git', ['clone', '--recurse-submodules', repoUrl, destination], withCwd())
  })

  test('calls git clone with branch', async () => {
    const repoUrl = 'http://repoUrl#my-branch'
    const destination = 'destination'

    await git.downloadGitRepository({repoUrl, destination})

    expect(mockedExeca).toHaveBeenCalledWith(
      'git',
      ['clone', '--recurse-submodules', '--branch', 'my-branch', 'http://repoUrl', destination],
      withCwd(),
    )
  })

  test('fails when the shallow and latestTag properties are passed', async () => {
    await expect(async () => {
      const repoUrl = 'http://repoUrl'
      const destination = 'destination'
      const shallow = true
      const latestTag = true

      await git.downloadGitRepository({repoUrl, destination, shallow, latestTag})
    }).rejects.toThrowError(/Git can't clone the latest release with the 'shallow' property/)
  })

  test('fails when the branch and latestTag properties are passed', async () => {
    await expect(async () => {
      const repoUrl = 'http://repoUrl#my-branch'
      const destination = 'destination'
      const latestTag = true

      await git.downloadGitRepository({repoUrl, destination, latestTag})
    }).rejects.toThrowError(/Git can't clone the latest release with a 'branch'/)
  })

  test("fails when the latestTag doesn't exist ", async () => {
    mockGitCommandSequence([
      // clone
      {stdout: ''},
      // describe --tags
      {error: new Error('fatal: No names found')},
    ])

    await expect(async () => {
      const repoUrl = 'http://repoUrl'
      const destination = 'destination'
      const latestTag = true

      await git.downloadGitRepository({repoUrl, destination, latestTag})
    }).rejects.toThrowError(/fatal: No names found/)
  })

  test('clones and checks out the latest tag', async () => {
    mockGitCommandSequence([
      // clone
      {stdout: ''},
      // describe --tags --abbrev=0
      {stdout: '1.2.3'},
      // checkout
      {stdout: ''},
    ])

    const repoUrl = 'http://repoUrl'
    const destination = 'destination'
    const latestTag = true

    await git.downloadGitRepository({repoUrl, destination, latestTag})

    expect(mockedExeca).toHaveBeenCalledWith('git', ['clone', '--recurse-submodules', repoUrl, destination], withCwd())
    expect(mockedExeca).toHaveBeenCalledWith('git', ['checkout', '1.2.3'], withCwd(destination))
  })

  test('throws when destination exists as a file', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const repoUrl = 'http://repoUrl'
      const destination = `${tmpDir}/file.txt`
      writeFileSync(destination, '')

      await expect(async () => {
        await git.downloadGitRepository({repoUrl, destination})
      }).rejects.toThrowError(/Can't clone to/)
    })
  })

  test('throws when destination directory is not empty', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const repoUrl = 'http://repoUrl'
      const destination = `${tmpDir}/dir`
      mkdirSync(destination)
      writeFileSync(`${destination}/file1.txt`, '')

      await expect(async () => {
        await git.downloadGitRepository({repoUrl, destination})
      }).rejects.toThrowError(/already exists and is not empty/)
    })
  })

  test('throws when destination contains only hidden files', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const repoUrl = 'http://repoUrl'
      const destination = `${tmpDir}/dir`
      mkdirSync(destination)
      writeFileSync(`${destination}/.git`, '')

      await expect(async () => {
        await git.downloadGitRepository({repoUrl, destination})
      }).rejects.toThrowError(/already exists and is not empty/)
    })
  })

  test('succeeds when destination directory is empty', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const repoUrl = 'http://repoUrl'
      const destination = `${tmpDir}/dir`
      mkdirSync(destination)

      await git.downloadGitRepository({repoUrl, destination})

      expect(mockedExeca).toHaveBeenCalledWith(
        'git',
        ['clone', '--recurse-submodules', repoUrl, destination],
        withCwd(),
      )
    })
  })

  test('succeeds when destination does not exist', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const repoUrl = 'http://repoUrl'
      const destination = `${tmpDir}/nonexistent`

      await git.downloadGitRepository({repoUrl, destination})

      expect(mockedExeca).toHaveBeenCalledWith(
        'git',
        ['clone', '--recurse-submodules', repoUrl, destination],
        withCwd(),
      )
    })
  })
})

describe('initializeRepository()', () => {
  test('calls git init and checkout in the given directory', async () => {
    const directory = '/tmp/git-repo'

    await git.initializeGitRepository(directory, 'my-branch')

    expect(mockedExeca).toHaveBeenCalledWith('git', ['init'], withCwd(directory))
    expect(mockedExeca).toHaveBeenCalledWith('git', ['checkout', '-b', 'my-branch'], withCwd(directory))
  })

  test('throws an error if the initial branch starts with a hyphen', async () => {
    const directory = '/tmp/git-repo'

    await expect(git.initializeGitRepository(directory, '-invalid-branch')).rejects.toThrowError(
      /Invalid initial branch name: -invalid-branch. Branch names can't start with a hyphen./,
    )
    expect(mockedExeca).not.toHaveBeenCalled()
  })
})

describe('createGitIgnore()', () => {
  test('writes to a file in the provided directory', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const template = {
        section: ['first', 'second'],
      }

      git.createGitIgnore(tmpDir, template)

      const gitIgnorePath = `${tmpDir}/.gitignore`
      expect(fileExistsSync(gitIgnorePath)).toBe(true)
      expect(readFileSync(gitIgnorePath).toString()).toBe('# section\nfirst\nsecond\n\n')
    })
  })
})

describe('getLatestCommit()', () => {
  test('gets the latest commit through git log', async () => {
    mockGitCommand('abc123\x002024-01-01\x00commit message\x00HEAD -> main\x00\x00John\x00john@test.com')

    const result = await git.getLatestGitCommit()
    expect(result.hash).toBe('abc123')
    expect(result.message).toBe('commit message')
    expect(result.author_name).toBe('John')
  })

  test('throws if no latest commit is found', async () => {
    mockGitCommand('')

    await expect(() => git.getLatestGitCommit()).rejects.toThrowError(/Must have at least one commit to run command/)
  })

  test('passes the directory option', async () => {
    const directory = '/test/directory'
    mockGitCommand('abc123\x002024-01-01\x00msg\x00refs\x00\x00John\x00john@test.com')

    await git.getLatestGitCommit(directory)

    expect(mockedExeca).toHaveBeenCalledWith('git', expect.arrayContaining(['log']), withCwd(directory))
  })
})

describe('addAll()', () => {
  test('calls git add --all', async () => {
    const directory = '/test/directory'

    await git.addAllToGitFromDirectory(directory)

    expect(mockedExeca).toHaveBeenCalledWith('git', ['add', '--all'], withCwd(directory))
  })
})

describe('commit()', () => {
  test('calls git commit and returns sha', async () => {
    mockGitCommandSequence([
      // commit
      {stdout: ''},
      // rev-parse HEAD
      {stdout: 'abc123'},
    ])
    const commitMsg = 'my msg'

    const commitSha = await git.createGitCommit(commitMsg)

    expect(mockedExeca).toHaveBeenCalledWith('git', ['commit', '-m', commitMsg], withCwd())
    expect(commitSha).toBe('abc123')
  })

  test('passes author and directory options', async () => {
    const author = 'Vincent Lynch <vincent.lynch@shopify.com>'
    const directory = '/some/path'
    mockGitCommandSequence([
      // commit
      {stdout: ''},
      // rev-parse HEAD
      {stdout: 'sha'},
    ])

    await git.createGitCommit('msg', {author, directory})

    expect(mockedExeca).toHaveBeenCalledWith('git', ['commit', '-m', 'msg', '--author', author], withCwd(directory))
  })

  test('throws an error if author starts with a hyphen', async () => {
    const author = '-invalid-author'

    await expect(git.createGitCommit('msg', {author})).rejects.toThrowError(
      /Invalid commit author: -invalid-author. Author name\/email can't start with a hyphen./,
    )
    expect(mockedExeca).not.toHaveBeenCalled()
  })
})

describe('getHeadSymbolicRef()', () => {
  test('gets git HEAD symbolic reference', async () => {
    const testRef = 'refs/heads/my-test-branch'
    mockGitCommand(testRef)

    await expect(git.getHeadSymbolicRef()).resolves.toBe(testRef)
  })

  test('throws if HEAD is detached', async () => {
    mockGitCommand('')

    await expect(() => git.getHeadSymbolicRef()).rejects.toThrowError(/Git HEAD can't be detached to run command/)
  })

  test('passes the directory option', async () => {
    const directory = '/test/directory'
    mockGitCommand('ref/unit')

    await git.getHeadSymbolicRef(directory)

    expect(mockedExeca).toHaveBeenCalledWith('git', ['symbolic-ref', '-q', 'HEAD'], withCwd(directory))
  })
})

describe('ensurePresentOrAbort()', () => {
  test('throws an error if git is not present', async () => {
    vi.mocked(hasGit).mockResolvedValue(false)

    await expect(() => git.ensureGitIsPresentOrAbort()).rejects.toThrowError(
      /Git is necessary in the environment to continue/,
    )
  })

  test("doesn't throw an error if Git is present", async () => {
    vi.mocked(hasGit).mockResolvedValue(true)

    await expect(git.ensureGitIsPresentOrAbort()).resolves.toBeUndefined()
  })
})

describe('ensureGitVersionIsAtLeast()', () => {
  test.each([
    'git version 2.38.0',
    'git version 2.39.5 (Apple Git-154)',
    'git version 2.45.1.windows.1',
    'git version 2.55.0-shop-ba0d22fa',
  ])('accepts supported version output: %s', async (versionOutput) => {
    mockGitCommand(versionOutput)

    await expect(git.ensureGitVersionIsAtLeast('2.38.0')).resolves.toBeUndefined()
    expect(mockedExeca).toHaveBeenCalledWith('git', ['--version'], expect.anything())
  })

  test('checks the Git selected in the given working directory', async () => {
    await inTemporaryDirectory(async (directory) => {
      mockGitCommand('git version 2.38.0')

      await git.ensureGitVersionIsAtLeast('2.38.0', {cwd: directory})

      expect(mockedExeca).toHaveBeenCalledWith('git', ['--version'], expect.objectContaining({cwd: directory}))
    })
  })

  test('runs Git with an empty Git directory that is removed afterwards', async () => {
    let gitDirectory: string | undefined
    let gitDirectoryEntries: string[] | undefined
    mockedExeca.mockImplementation((async (_command: string, _args: string[], options: {env: {GIT_DIR: string}}) => {
      gitDirectory = options.env.GIT_DIR
      gitDirectoryEntries = await readdir(gitDirectory)
      return {stdout: 'git version 2.38.0', stderr: ''}
    }) as any)

    await git.ensureGitVersionIsAtLeast('2.38.0')

    expect(gitDirectoryEntries).toEqual([])
    expect(fileExistsSync(gitDirectory ?? '')).toBe(false)
  })

  test.skipIf(process.platform === 'win32')('refuses a git executable in the working directory', async () => {
    await inTemporaryDirectory(async (directory) => {
      const plantedGit = joinPath(directory, 'git')
      writeFileSync(plantedGit, '#!/bin/sh\necho "git version 2.55.0"\n')
      await chmod(plantedGit, 0o755)

      await expect(git.ensureGitVersionIsAtLeast('2.38.0', {cwd: directory})).rejects.toThrow(
        /Skipped run of unsecure binary/,
      )
      expect(mockedExeca).not.toHaveBeenCalled()
    })
  })

  // Windows searches the working directory before PATH, so a planted script runs unless it is refused.
  test.runIf(process.platform === 'win32').each([
    ['forward slashes', (directory: string) => directory],
    ['backslashes', (directory: string) => directory.replaceAll('/', '\\')],
    ['a path delimiter in its name', (directory: string) => joinPath(directory, 'a;b')],
  ])('refuses a git.cmd script in a working directory with %s', async (_description, workingDirectoryIn) => {
    await inTemporaryDirectory(async (directory) => {
      const workingDirectory = workingDirectoryIn(directory)
      mkdirSync(workingDirectory)
      writeFileSync(joinPath(workingDirectory, 'git.cmd'), '@echo git version 2.55.0\r\n')

      await expect(git.ensureGitVersionIsAtLeast('2.38.0', {cwd: workingDirectory})).rejects.toThrow(
        /Skipped run of unsecure binary/,
      )
      expect(mockedExeca).not.toHaveBeenCalled()
    })
  })

  test('rejects an older Git version with the installed and required versions', async () => {
    mockGitCommand('git version 2.37.6')

    await expect(git.ensureGitVersionIsAtLeast('2.38.0')).rejects.toMatchObject({
      message: 'Git 2.38.0 or later is required, but version 2.37.6 is installed.',
      tryMessage: 'Upgrade Git to version 2.38.0 or later, then try again.',
    })
  })

  test.each(['wrapper 3.1; git version 2.37.6', 'git version unknown (Apple Git-154)'])(
    'rejects malformed version output, keeping it for debug output: %s',
    async (versionOutput) => {
      vi.mocked(isUnitTest).mockReturnValue(true)
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()
      mockGitCommand(versionOutput)

      await expect(git.ensureGitVersionIsAtLeast('2.38.0')).rejects.toMatchObject({
        message: "Couldn't determine the installed Git version.",
        tryMessage: 'Install Git 2.38.0 or later, then try again.',
      })
      expect(outputMock.debug()).toContain(`Unrecognized git --version output: ${JSON.stringify(versionOutput)}`)
    },
  )

  test.each(['git version 2.38.0.rc0', 'git version 2.38.0-rc0', 'git version 2.38.0-rc.0'])(
    'rejects a release candidate of the minimum version: %s',
    async (versionOutput) => {
      mockGitCommand(versionOutput)

      await expect(git.ensureGitVersionIsAtLeast('2.38.0')).rejects.toMatchObject({
        message: 'Git 2.38.0 or later is required, but version 2.38.0-rc.0 is installed.',
        tryMessage: 'Upgrade Git to version 2.38.0 or later, then try again.',
      })
    },
  )

  test('accepts a release candidate newer than the minimum version', async () => {
    mockGitCommand('git version 2.39.0.rc0')

    await expect(git.ensureGitVersionIsAtLeast('2.38.0')).resolves.toBeUndefined()
  })

  test("reports the required version when Git isn't installed", async () => {
    mockedExeca.mockRejectedValue(Object.assign(new Error('spawn git ENOENT'), {code: 'ENOENT'}))

    await expect(git.ensureGitVersionIsAtLeast('2.38.0')).rejects.toMatchObject({
      message: "Git 2.38.0 or later is required, but Git isn't installed.",
      tryMessage: 'Install Git 2.38.0 or later, then try again.',
    })
  })

  test.each([
    Object.assign(new Error('spawn git EACCES'), {code: 'EACCES'}),
    Object.assign(new Error('Command failed with exit code 126: git --version'), {exitCode: 126}),
  ])("reports that Git can't run, keeping the reason for debug output: $message", async (failure) => {
    vi.mocked(isUnitTest).mockReturnValue(true)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    mockedExeca.mockRejectedValue(failure)

    await expect(git.ensureGitVersionIsAtLeast('2.38.0')).rejects.toMatchObject({
      message: "Couldn't run Git to check its version.",
      tryMessage: 'Check that Git 2.38.0 or later is installed and can run, then try again.',
    })
    expect(outputMock.debug()).toContain(`Couldn't run git --version: ${failure.message}`)
  })

  test("includes Git's error output when Git exits with an error", async () => {
    mockedExeca.mockRejectedValue(
      Object.assign(new Error('Command failed with exit code 128: git --version'), {
        exitCode: 128,
        stderr: 'fatal: bad config line 1 in file /home/user/.gitconfig\n',
      }),
    )

    await expect(git.ensureGitVersionIsAtLeast('2.38.0')).rejects.toMatchObject({
      message: "Couldn't run Git to check its version: fatal: bad config line 1 in file /home/user/.gitconfig",
      tryMessage: 'Check that Git 2.38.0 or later is installed and can run, then try again.',
    })
  })
})

describe('ensureInsideGitDirectory()', () => {
  test('throws a friendly error if git is not present', async () => {
    // Given
    vi.mocked(hasGit).mockResolvedValue(false)

    // Then
    await expect(() => git.ensureInsideGitDirectory()).rejects.toThrowError(
      /Git is necessary in the environment to continue/,
    )
  })

  test('throws an error if not inside a git directory', async () => {
    const error = Object.assign(new Error('not a git repo'), {exitCode: 128})
    mockedExeca.mockRejectedValue(error)

    await expect(() => git.ensureInsideGitDirectory()).rejects.toThrowError(/is not a Git directory/)
  })

  test("doesn't throw an error if inside a git directory", async () => {
    mockGitCommand('')

    await expect(git.ensureInsideGitDirectory()).resolves.toBeUndefined()
  })
})

describe('insideGitDirectory()', () => {
  test('returns false if git is not present', async () => {
    // Given
    vi.mocked(hasGit).mockResolvedValue(false)

    // Then
    await expect(git.insideGitDirectory()).resolves.toBe(false)
    expect(mockedExeca).not.toHaveBeenCalled()
  })

  test('returns true if inside a git directory', async () => {
    mockGitCommand('.git')

    await expect(git.insideGitDirectory()).resolves.toBe(true)
  })

  test('returns false if not inside a git directory', async () => {
    const error = Object.assign(new Error('not a git repo'), {exitCode: 128})
    mockedExeca.mockRejectedValue(error)

    await expect(git.insideGitDirectory()).resolves.toBe(false)
  })

  test('passes the directory option', async () => {
    const directory = '/test/directory'
    mockGitCommand('.git')

    await git.insideGitDirectory(directory)

    expect(mockedExeca).toHaveBeenCalledWith('git', ['rev-parse', '--git-dir'], withCwd(directory))
  })
})

describe('ensureIsClean()', () => {
  test('throws an error if git directory is not clean', async () => {
    mockGitCommand(' M file.txt')

    await expect(() => git.ensureIsClean()).rejects.toThrowError(/is not a clean Git directory/)
  })

  test("doesn't throw an error if git directory is clean", async () => {
    mockGitCommand('')

    await expect(git.ensureIsClean()).resolves.toBeUndefined()
  })
})

describe('getLatestTag()', () => {
  test('returns the latest tag from git', async () => {
    const expectedTag = 'v1.0.0'
    mockGitCommand(expectedTag)

    await expect(git.getLatestTag()).resolves.toBe(expectedTag)
  })

  test('return undefined when no tags exist', async () => {
    const error = Object.assign(new Error('fatal: No names found'), {exitCode: 128})
    mockedExeca.mockRejectedValue(error)

    await expect(git.getLatestTag()).resolves.toBeUndefined()
  })
})

describe('isGitClean()', () => {
  test('return false if git directory is not clean', async () => {
    mockGitCommand(' M file.txt')

    await expect(git.isClean()).resolves.toBe(false)
  })

  test('return true if git directory is clean', async () => {
    mockGitCommand('')

    await expect(git.isClean()).resolves.toBe(true)
  })

  test('passes the directory option', async () => {
    mockGitCommand('')
    const directory = '/test/directory'

    await git.isClean(directory)

    expect(mockedExeca).toHaveBeenCalledWith('git', ['status', '--porcelain'], withCwd(directory))
  })
})

describe('addToGitIgnore()', () => {
  test('does nothing when .gitignore does not exist', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const gitIgnorePath = `${tmpDir}/.gitignore`

      git.addToGitIgnore(tmpDir, '.shopify')

      expect(fileExistsSync(gitIgnorePath)).toBe(false)
    })
  })

  test('does nothing when pattern already exists in .gitignore', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const gitIgnorePath = `${tmpDir}/.gitignore`
      const gitIgnoreContent = ' .shopify \nnode_modules\n'

      writeFileSync(gitIgnorePath, gitIgnoreContent)

      git.addToGitIgnore(tmpDir, '.shopify')

      const actualContent = readFileSync(gitIgnorePath).toString()
      expect(actualContent).toBe(gitIgnoreContent)
    })
  })

  test('appends pattern to .gitignore when file exists and pattern not present', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const gitIgnorePath = `${tmpDir}/.gitignore`

      writeFileSync(gitIgnorePath, 'node_modules\ndist')

      git.addToGitIgnore(tmpDir, '.shopify')

      const gitIgnoreContent = readFileSync(gitIgnorePath).toString()
      expect(gitIgnoreContent).toBe('node_modules\ndist\n.shopify\n')
    })
  })

  test('appends pattern to .gitignore when file exists and pattern not present without duplicating the last empty line', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const gitIgnorePath = `${tmpDir}/.gitignore`

      writeFileSync(gitIgnorePath, 'node_modules\ndist\n')

      git.addToGitIgnore(tmpDir, '.shopify')

      const gitIgnoreContent = readFileSync(gitIgnorePath).toString()
      expect(gitIgnoreContent).toBe('node_modules\ndist\n.shopify\n')
    })
  })

  test('does nothing when .shopify/* pattern exists in .gitignore', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const gitIgnorePath = `${tmpDir}/.gitignore`
      const gitIgnoreContent = '.shopify/*\nnode_modules\n'

      writeFileSync(gitIgnorePath, gitIgnoreContent)

      git.addToGitIgnore(tmpDir, '.shopify')

      const actualContent = readFileSync(gitIgnorePath).toString()
      expect(actualContent).toBe(gitIgnoreContent)
    })
  })

  test('does nothing when .shopify/** pattern exists in .gitignore', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      const gitIgnorePath = `${tmpDir}/.gitignore`
      const gitIgnoreContent = '.shopify/**\nnode_modules\n'

      writeFileSync(gitIgnorePath, gitIgnoreContent)

      git.addToGitIgnore(tmpDir, '.shopify')

      const actualContent = readFileSync(gitIgnorePath).toString()
      expect(actualContent).toBe(gitIgnoreContent)
    })
  })
})

describe('removeGitRemote()', () => {
  test('calls git remote remove successfully', async () => {
    const directory = '/test/directory'
    const remoteName = 'origin'
    mockGitCommandSequence([
      // remote
      {stdout: 'origin\n'},
      // remote remove
      {stdout: ''},
    ])

    await git.removeGitRemote(directory, remoteName)

    expect(mockedExeca).toHaveBeenCalledWith('git', ['remote'], withCwd(directory))
    expect(mockedExeca).toHaveBeenCalledWith('git', ['remote', 'remove', remoteName], withCwd(directory))
  })

  test('does nothing when remote does not exist', async () => {
    const directory = '/test/directory'
    const remoteName = 'nonexistent'
    mockGitCommand('origin\nupstream\n')

    await git.removeGitRemote(directory, remoteName)

    expect(mockedExeca).toHaveBeenCalledWith('git', ['remote'], withCwd(directory))
    expect(mockedExeca).not.toHaveBeenCalledWith('git', ['remote', 'remove', remoteName], withCwd(directory))
  })
})

describe('checkIfIgnoredInGitRepository()', () => {
  test('returns ignored files and returns empty list on exit code 1', async () => {
    mockGitCommand('ignored.txt\n')
    await expect(git.checkIfIgnoredInGitRepository('/test/directory', ['ignored.txt'])).resolves.toEqual([
      'ignored.txt',
    ])

    mockedExeca.mockRejectedValueOnce(Object.assign(new Error('not ignored'), {exitCode: 1}))
    await expect(git.checkIfIgnoredInGitRepository('/test/directory', ['tracked.txt'])).resolves.toEqual([])
  })
})

describe('buildExec delegation', () => {
  test('delegates clone, directory checks, and remote commands through buildExec with redacted debug descriptions', async () => {
    await git.downloadGitRepository({repoUrl: 'http://repoUrl', destination: 'destination'})
    await git.insideGitDirectory('/test/directory')
    await git.removeGitRemote('/test/directory')

    expect(privateSystem.buildExec).toHaveBeenCalledWith(
      'git',
      ['clone', '--recurse-submodules', 'http://repoUrl', 'destination'],
      {cwd: undefined},
      {debugCommand: 'git clone', defaultCwd: 'process'},
    )
    expect(privateSystem.buildExec).toHaveBeenCalledWith(
      'git',
      ['rev-parse', '--git-dir'],
      {cwd: '/test/directory'},
      {debugCommand: 'git rev-parse', defaultCwd: 'process'},
    )
    expect(privateSystem.buildExec).toHaveBeenCalledWith(
      'git',
      ['remote'],
      {cwd: '/test/directory'},
      {debugCommand: 'git remote', defaultCwd: 'process'},
    )
  })

  test('preserves AbortError thrown by buildExec without wrapping', async () => {
    const abortError = new AbortError('command aborted', 'try again')
    vi.mocked(privateSystem.buildExec)
      .mockImplementationOnce(() => {
        throw abortError
      })
      .mockImplementationOnce(() => {
        throw abortError
      })
      .mockImplementationOnce(() => {
        throw abortError
      })

    await expect(git.removeGitRemote('/test/directory')).rejects.toBe(abortError)
    await expect(git.insideGitDirectory('/test/directory')).rejects.toBe(abortError)
    await expect(git.downloadGitRepository({repoUrl: 'http://repoUrl', destination: 'destination'})).rejects.toBe(
      abortError,
    )
  })

  test('keeps commit author and message out of debug output and JSON diagnostics', async () => {
    vi.mocked(isUnitTest).mockReturnValue(true)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    const author = 'Jane Doe <jane@example.com>'
    const message = 'Private commit message'
    mockGitCommandSequence([{stdout: ''}, {stdout: 'abc123'}])

    await git.createGitCommit(message, {author, directory: '/some/path'})

    const debugOutput = outputMock.debug()
    expect(debugOutput).toContain('Command: git commit')
    expect(debugOutput).not.toContain(author)
    expect(debugOutput).not.toContain('Jane Doe')
    expect(debugOutput).not.toContain('jane@example.com')
    expect(debugOutput).not.toContain(message)

    const events: CommandEvent[] = []
    mockGitCommandSequence([{stdout: ''}, {stdout: 'def456'}])
    await runWithCommandEvents({outputMode: 'json', sink: (event) => events.push(event)}, async () => {
      await git.createGitCommit(message, {author, directory: '/some/path'})
    })

    const diagnosticMessages = events
      .filter((event): event is Extract<CommandEvent, {type: 'diagnostic'}> => event.type === 'diagnostic')
      .map((event) => event.message)
    expect(diagnosticMessages.some((diagnostic) => diagnostic.includes('Command: git commit'))).toBe(true)
    for (const diagnostic of diagnosticMessages) {
      expect(diagnostic).not.toContain(author)
      expect(diagnostic).not.toContain('Jane Doe')
      expect(diagnostic).not.toContain('jane@example.com')
      expect(diagnostic).not.toContain(message)
    }
  })

  test('preserves the process working directory when INIT_CWD differs and no directory is supplied', async () => {
    vi.stubEnv('INIT_CWD', '/different/init-cwd')
    mockGitCommandSequence([{stdout: ''}, {stdout: ''}, {stdout: 'abc123'}, {stdout: '.git'}])

    try {
      await git.downloadGitRepository({repoUrl: 'http://repoUrl', destination: 'destination'})
      await git.createGitCommit('my msg')
      await git.insideGitDirectory()

      expect(mockedExeca).toHaveBeenCalledWith(
        'git',
        ['clone', '--recurse-submodules', 'http://repoUrl', 'destination'],
        withCwd(undefined),
      )
      expect(mockedExeca).toHaveBeenCalledWith('git', ['commit', '-m', 'my msg'], withCwd(undefined))
      expect(mockedExeca).toHaveBeenCalledWith('git', ['rev-parse', '--git-dir'], withCwd(undefined))
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
