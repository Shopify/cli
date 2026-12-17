import {
  currentProcessIsGlobal,
  inferPackageManagerForGlobalCLI,
  installGlobalCLIPrompt,
  installGlobalShopifyCLI,
  getHomebrewCLIFormula,
} from './is-global.js'
import {findPathUpSync, inTemporaryDirectory, mkdir, writeFile} from './fs.js'
import {cwd, joinPath} from './path.js'
import {exec, terminalSupportsPrompting} from './system.js'
import {renderSelectPrompt} from './ui.js'
import {globalCLIVersion} from './version.js'
import {outputInfo} from './output.js'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import {realpathSync} from 'fs'

vi.mock('./system.js')
vi.mock('./ui.js')
vi.mock('which')
vi.mock('./version.js')
vi.mock('./output.js')

// Mock fs.js to make findPathUpSync controllable for getProjectDir.
// find-up v6 runs returned paths through locatePathSync which checks file existence,
// so we need to mock findPathUpSync directly rather than globSync.
vi.mock('./fs.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./fs.js')>()
  return {
    ...actual,
    findPathUpSync: vi.fn((...args: Parameters<typeof actual.findPathUpSync>) => actual.findPathUpSync(...args)),
  }
})

// Mock fs.realpathSync at the module level
// By default, call through to the real implementation for real paths,
// but return the path as-is for fake test paths that don't exist
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>()
  const realRealpathSync = actual.realpathSync
  const {existsSync} = actual
  return {
    ...actual,
    realpathSync: vi.fn((path, options) => {
      // For real paths, use the actual implementation
      // For fake test paths, just return the path as-is
      if (existsSync(String(path))) {
        return realRealpathSync(path, options)
      }
      return String(path)
    }),
  }
})

const globalNPMPath = '/path/to/global/npm'
const globalYarnPath = '/path/to/global/yarn'
const globalPNPMPath = '/path/to/global/pnpm'
const globalHomebrewIntel = '/usr/local/Cellar/shopify-cli/3.89.0/bin/shopify'
const globalHomebrewAppleSilicon = '/opt/homebrew/Cellar/shopify-cli/3.89.0/bin/shopify'
const globalHomebrewLinux = '/home/linuxbrew/.linuxbrew/Cellar/shopify-cli/3.89.0/bin/shopify'
const unknownGlobalPath = '/path/to/global/unknown'
// Must be within the actual workspace so currentProcessIsGlobal recognizes it as local
const localProjectPath = `${cwd()}/node_modules/.bin/shopify`

beforeEach(() => {
  // Mock findPathUpSync so getProjectDir returns a shopify.app.toml at the cwd.
  // This lets currentProcessIsGlobal compare binary paths against the project root.
  vi.mocked(findPathUpSync).mockReturnValue(`${cwd()}/shopify.app.toml`)
})

afterEach(() => vi.unstubAllEnvs())

describe('getHomebrewCLIFormula', () => {
  test('keeps the versioned formula selected by the wrapper', () => {
    expect(getHomebrewCLIFormula({SHOPIFY_HOMEBREW_FORMULA: 'shopify-cli@4'})).toBe('shopify-cli@4')
  })

  test('defaults older wrappers to the unversioned formula', () => {
    expect(getHomebrewCLIFormula({})).toBe('shopify-cli')
  })
})

describe('currentProcessIsGlobal', () => {
  test('returns true if argv point to the global npm path', () => {
    // Given
    const argv = ['node', globalNPMPath, 'shopify']

    // When
    const got = currentProcessIsGlobal(argv)

    // Then
    expect(got).toBeTruthy()
  })

  test('returns false if argv points to a local path', () => {
    // Given
    const argv = ['node', localProjectPath, 'shopify']

    // When
    const got = currentProcessIsGlobal(argv)

    // Then
    expect(got).toBeFalsy()
  })

  test('returns false on Windows when argv uses backslashes and projectDir uses forward slashes', () => {
    // Given - mimic the exact Windows shape:
    //   projectDir comes from pathe -> normalized forward slashes
    //   argv[1] is OS-native -> backslash separated
    const winProjectDir = 'C:/Users/me/project'
    const winArgv1 = 'C:\\Users\\me\\project\\node_modules\\@shopify\\cli\\bin\\run.js'
    vi.mocked(findPathUpSync).mockReturnValue(`${winProjectDir}/shopify.app.toml`)
    const argv = ['node', winArgv1, 'shopify']

    // When
    const got = currentProcessIsGlobal(argv)

    // Then - regression test for the path-separator bug that misclassified
    // Windows local installs as global, triggering an unwanted `npm install -g`.
    expect(got).toBeFalsy()
  })

  describe('in a real project folder', () => {
    beforeEach(() => {
      vi.mocked(findPathUpSync).mockReset()
    })

    test('returns false for a theme project that has the CLI as a dependency', async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        // Given
        const projectDir = joinPath(tmpDir, 'my-theme')
        await mkdir(joinPath(projectDir, 'node_modules', '.bin'))
        await writeFile(joinPath(projectDir, 'package.json'), '{"devDependencies": {"@shopify/cli": "^5.0.0"}}')
        vi.stubEnv('INIT_CWD', projectDir)

        // When
        const got = currentProcessIsGlobal(['node', joinPath(projectDir, 'node_modules', '.bin', 'shopify'), 'theme'])

        // Then
        expect(got).toBe(false)
      })
    })

    test('returns false for an app in a workspace that has the CLI as a dependency of its root', async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        // Given
        const appDir = joinPath(tmpDir, 'apps', 'my-app')
        await mkdir(appDir)
        await writeFile(joinPath(appDir, 'shopify.app.toml'), 'client_id = "1"')
        vi.stubEnv('INIT_CWD', appDir)
        const scriptPath = joinPath(tmpDir, 'node_modules', '.pnpm', 'node_modules', '@shopify', 'cli', 'bin', 'run.js')

        // When
        const got = currentProcessIsGlobal(['node', scriptPath, 'app'])

        // Then
        expect(got).toBe(false)
      })
    })

    test('returns true for a CLI that a package runner installed outside the project', async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        // Given
        const projectDir = joinPath(tmpDir, 'my-theme')
        await mkdir(projectDir)
        vi.stubEnv('INIT_CWD', projectDir)
        const scriptPath = joinPath(tmpDir, 'npm-cache', '_npx', '9dfaefb6dc6ac94c', 'node_modules', '.bin', 'shopify')

        // When
        const got = currentProcessIsGlobal(['node', scriptPath, 'theme'])

        // Then
        expect(got).toBe(true)
      })
    })
  })
})

describe('inferPackageManagerForGlobalCLI', () => {
  beforeEach(() => {
    // Reset mock to default behavior (calls through to real implementation)
    vi.mocked(realpathSync).mockClear()
  })

  test('returns yarn if yarn is in path', async () => {
    // Given
    const argv = ['node', globalYarnPath, 'shopify']

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then
    expect(got).toBe('yarn')
  })

  test('returns pnpm is pnpm is in path', async () => {
    // Given
    const argv = ['node', globalPNPMPath, 'shopify']

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then
    expect(got).toBe('pnpm')
  })

  test('returns npm if nothing else is in path', async () => {
    // Given
    const argv = ['node', unknownGlobalPath, 'shopify']

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then
    expect(got).toBe('npm')
  })

  test('returns unknown if current process is not global', async () => {
    // Given
    const argv = ['node', localProjectPath, 'shopify']

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then
    expect(got).toBe('unknown')
  })

  test('returns homebrew if SHOPIFY_HOMEBREW_FORMULA is set', async () => {
    // Given
    const argv = ['node', globalHomebrewAppleSilicon, 'shopify']
    const env = {SHOPIFY_HOMEBREW_FORMULA: 'shopify-cli'}

    // When
    const got = inferPackageManagerForGlobalCLI(argv, env)

    // Then
    expect(got).toBe('homebrew')
  })

  test('returns homebrew for Intel Mac Cellar path', async () => {
    // Given
    const argv = ['node', globalHomebrewIntel, 'shopify']

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then
    expect(got).toBe('homebrew')
  })

  test('returns homebrew for Apple Silicon Cellar path', async () => {
    // Given
    const argv = ['node', globalHomebrewAppleSilicon, 'shopify']

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then
    expect(got).toBe('homebrew')
  })

  test('returns homebrew for Linux Homebrew path', async () => {
    // Given
    const argv = ['node', globalHomebrewLinux, 'shopify']

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then
    expect(got).toBe('homebrew')
  })

  test('returns npm for npm global install with Homebrew node (binary in HOMEBREW_PREFIX)', async () => {
    // Given: npm install -g with Homebrew node puts the symlink in /opt/homebrew/bin,
    // but the real path resolves to node_modules — not the Cellar
    const symlinkPath = '/opt/homebrew/bin/shopify'
    const realNpmPath = '/opt/homebrew/lib/node_modules/@shopify/cli/bin/run.js'
    const argv = ['node', symlinkPath, 'shopify']
    const env = {HOMEBREW_PREFIX: '/opt/homebrew'}

    vi.mocked(realpathSync).mockImplementationOnce(() => realNpmPath)

    // When
    const got = inferPackageManagerForGlobalCLI(argv, env)

    // Then: should detect npm, not homebrew — real path is node_modules, not Cellar
    expect(got).toBe('npm')
  })

  test('resolves symlinks to detect actual package manager (yarn)', async () => {
    // Given: A symlink in /opt/homebrew/bin pointing to yarn global
    const symlinkPath = '/opt/homebrew/bin/shopify'
    const realYarnPath = '/Users/user/.config/yarn/global/node_modules/.bin/shopify'
    const argv = ['node', symlinkPath, 'shopify']
    const env = {HOMEBREW_PREFIX: '/opt/homebrew'}

    // Mock realpathSync for this specific test to resolve the symlink
    vi.mocked(realpathSync).mockImplementationOnce(() => realYarnPath)

    // When
    const got = inferPackageManagerForGlobalCLI(argv, env)

    // Then: Should detect yarn (from real path), not homebrew (from symlink)
    expect(got).toBe('yarn')
    expect(vi.mocked(realpathSync)).toHaveBeenCalledWith(symlinkPath)
  })

  test('resolves symlinks to detect real homebrew installation', async () => {
    // Given: A symlink in /opt/homebrew/bin pointing to a Cellar path (real Homebrew)
    const symlinkPath = '/opt/homebrew/bin/shopify'
    const realHomebrewPath = '/opt/homebrew/Cellar/shopify-cli/3.89.0/bin/shopify'
    const argv = ['node', symlinkPath, 'shopify']

    // Mock realpathSync for this specific test to resolve the symlink
    vi.mocked(realpathSync).mockImplementationOnce(() => realHomebrewPath)

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then: Should still detect homebrew from the real Cellar path
    expect(got).toBe('homebrew')
  })

  test('returns bun when symlink under ~/.bun/bin resolves out of the bun install dir', async () => {
    // Given: `bun add -g @shopify/cli` creates ~/.bun/bin/shopify as a symlink to
    // ../../node_modules/@shopify/cli/bin/run.js, which on most setups resolves to
    // <home>/node_modules/@shopify/cli/bin/run.js — a path that does NOT contain "bun".
    // Without inspecting the original symlink path we'd fall through to npm and the
    // autoupgrade flow would shell out to `npm install -g` instead of `bun add -g`.
    const symlinkPath = '/users/fonso/.bun/bin/shopify'
    const realBunPath = '/users/fonso/node_modules/@shopify/cli/bin/run.js'
    const argv = ['node', symlinkPath, 'shopify']

    vi.mocked(realpathSync).mockImplementationOnce(() => realBunPath)

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then
    expect(got).toBe('bun')
  })

  test('defaults to npm if realpath fails and no other indicator is present', async () => {
    // Given: A path that realpathSync cannot resolve
    const nonExistentPath = '/opt/homebrew/bin/shopify'
    const argv = ['node', nonExistentPath, 'shopify']

    // Mock realpathSync for this specific test to throw an error
    vi.mocked(realpathSync).mockImplementationOnce(() => {
      throw new Error('ENOENT: no such file or directory')
    })

    // When
    const got = inferPackageManagerForGlobalCLI(argv)

    // Then: no /cellar/ in path, no SHOPIFY_HOMEBREW_FORMULA — defaults to npm
    expect(got).toBe('npm')
  })
})

describe('installGlobalCLIPrompt', () => {
  test('does not prompt if global CLI is already installed', async () => {
    // Given
    vi.mocked(globalCLIVersion).mockImplementationOnce(() => Promise.resolve('3.78.0'))
    vi.mocked(terminalSupportsPrompting).mockReturnValue(true)

    // When
    const got = await installGlobalCLIPrompt()

    // Then
    expect(got).toEqual({install: false, alreadyInstalled: true})
    expect(renderSelectPrompt).not.toHaveBeenCalled()
  })

  test('returns true if the user installs the global CLI', async () => {
    // Given
    vi.mocked(globalCLIVersion).mockImplementationOnce(() => Promise.resolve(undefined))
    vi.mocked(terminalSupportsPrompting).mockReturnValue(true)
    vi.mocked(renderSelectPrompt).mockImplementationOnce(() => Promise.resolve('yes'))

    // When
    const got = await installGlobalCLIPrompt()

    // Then
    expect(got).toEqual({install: true, alreadyInstalled: false})
  })

  test('returns false if the user does not install the global CLI', async () => {
    // Given
    vi.mocked(globalCLIVersion).mockImplementationOnce(() => Promise.resolve(undefined))
    vi.mocked(terminalSupportsPrompting).mockReturnValue(true)
    vi.mocked(renderSelectPrompt).mockImplementationOnce(() => Promise.resolve('no'))

    // When
    const got = await installGlobalCLIPrompt()

    // Then
    expect(got).toEqual({install: false, alreadyInstalled: false})
  })
})

describe('installGlobalShopifyCLI', () => {
  test.each(['flag', 'environment'])('captures child output when JSON is selected by %s', async (selection) => {
    const originalArgv = process.argv
    const restoreArgv = () => {
      process.argv = originalArgv
    }
    if (selection === 'flag') process.argv = ['node', 'shopify', 'app', 'init', '--json']
    else vi.stubEnv('SHOPIFY_FLAG_JSON', '1')
    try {
      await installGlobalShopifyCLI('npm')
      expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', '@shopify/cli@latest'], {})
    } finally {
      restoreArgv()
    }
  })

  test('calls exec with the correct arguments when using yarn', async () => {
    // Given
    vi.mocked(exec).mockResolvedValue(undefined)

    // When
    await installGlobalShopifyCLI('yarn')

    // Then
    expect(outputInfo).toHaveBeenCalledWith('Running yarn global add @shopify/cli@latest...')
    expect(exec).toHaveBeenCalledWith('yarn', ['global', 'add', '@shopify/cli@latest'], {stdio: 'inherit'})
  })

  test('calls exec with the correct arguments when using npm', async () => {
    // Given
    vi.mocked(exec).mockResolvedValue(undefined)

    // When
    await installGlobalShopifyCLI('npm')

    // Then
    expect(outputInfo).toHaveBeenCalledWith('Running npm install -g @shopify/cli@latest...')
    expect(exec).toHaveBeenCalledWith('npm', ['install', '-g', '@shopify/cli@latest'], {stdio: 'inherit'})
  })

  test('calls exec with the correct arguments when using pnpm', async () => {
    // Given
    vi.mocked(exec).mockResolvedValue(undefined)

    // When
    await installGlobalShopifyCLI('pnpm')

    // Then
    expect(outputInfo).toHaveBeenCalledWith('Running pnpm install -g @shopify/cli@latest...')
    expect(exec).toHaveBeenCalledWith('pnpm', ['install', '-g', '@shopify/cli@latest'], {stdio: 'inherit'})
  })
})
