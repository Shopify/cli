import {
  currentProcessIsGlobal,
  inferPackageManagerForGlobalCLI,
  installGlobalCLIPrompt,
  installGlobalShopifyCLI,
  getHomebrewCLIFormula,
} from './is-global.js'
import {inTemporaryDirectory, mkdir, symlink, writeFile} from './fs.js'
import {cwd, dirname, joinPath} from './path.js'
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

afterEach(() => vi.unstubAllEnvs())

/**
 * Runs a callback in the folder and with the INIT_CWD that a package manager gives the CLI.
 *
 * @param workingDirectory - The process's folder.
 * @param initialDirectory - The folder that the package manager started from, or undefined when it names none.
 * @param callback - The callback.
 * @returns What the callback returns.
 */
function launchedIn<T>(workingDirectory: string, initialDirectory: string | undefined, callback: () => T): T {
  const processCwd = vi.spyOn(process, 'cwd').mockReturnValue(workingDirectory)
  vi.stubEnv('INIT_CWD', initialDirectory)
  try {
    return callback()
  } finally {
    processCwd.mockRestore()
  }
}

async function writeCLIScript(scriptPath: string) {
  await mkdir(dirname(scriptPath))
  await writeFile(scriptPath, '')
}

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

  test('returns false on Windows when argv uses backslashes and the project folder uses forward slashes', () => {
    // Given - mimic the exact Windows shape:
    //   the project folder comes from pathe -> normalized forward slashes
    //   argv[1] is OS-native -> backslash separated
    const winArgv1 = 'C:\\Users\\me\\project\\node_modules\\@shopify\\cli\\bin\\run.js'
    const argv = ['node', winArgv1, 'shopify']

    // When
    const got = launchedIn('C:/Users/me/project', undefined, () => currentProcessIsGlobal(argv))

    // Then - regression test for the path-separator bug that misclassified
    // Windows local installs as global, triggering an unwanted `npm install -g`.
    expect(got).toBeFalsy()
  })

  describe('in a real project folder', () => {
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

    test("returns false for a workspace member's CLI that pnpm runs from the workspace root with --filter or -C", async () => {
      await inTemporaryDirectory(async (workspace) => {
        // Given: pnpm runs the member's script in the member's folder, from the member's node_modules, and names the
        // workspace root, where it started, in INIT_CWD
        const member = joinPath(workspace, 'packages', 'theme')
        const scriptPath = joinPath(member, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        await writeCLIScript(scriptPath)
        await writeFile(joinPath(workspace, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n')
        await writeFile(joinPath(member, 'package.json'), '{"devDependencies": {"@shopify/cli": "^5.0.0"}}')

        // When
        const got = launchedIn(member, workspace, () => currentProcessIsGlobal(['node', scriptPath, 'theme', 'dev']))

        // Then
        expect(got).toBe(false)
      })
    })

    test("returns false for a project's CLI that npm runs from the folder above with --prefix or -w", async () => {
      await inTemporaryDirectory(async (parent) => {
        // Given: npm runs the project's script in the project's folder, through the link in the project's
        // node_modules/.bin, and names the folder that it started from in INIT_CWD
        const project = joinPath(parent, 'theme')
        const scriptPath = joinPath(project, 'node_modules', '.bin', 'shopify')
        await writeCLIScript(scriptPath)
        await writeFile(joinPath(project, 'package.json'), '{"devDependencies": {"@shopify/cli": "^5.0.0"}}')

        // When
        const got = launchedIn(project, parent, () => currentProcessIsGlobal(['node', scriptPath, 'theme', 'dev']))

        // Then
        expect(got).toBe(false)
      })
    })

    test("returns false for the CLI of a Yarn Plug'n'Play workspace member, which Yarn unplugs into the workspace", async () => {
      await inTemporaryDirectory(async (workspace) => {
        // Given: the CLI's package names the systems that it supports, so Yarn unplugs it into the workspace's .yarn
        // folder, and `yarn workspace theme shopify` runs it in the member's folder and names the root in INIT_CWD
        const member = joinPath(workspace, 'packages', 'theme')
        const unplugged = joinPath(workspace, '.yarn', 'unplugged', '@shopify-cli-npm-5.3.0-4a5b6c7d8e')
        const scriptPath = joinPath(unplugged, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        await writeCLIScript(scriptPath)
        await mkdir(member)
        await writeFile(joinPath(workspace, '.pnp.cjs'), '')
        await writeFile(joinPath(member, 'package.json'), '{"devDependencies": {"@shopify/cli": "^5.0.0"}}')

        // When
        const got = launchedIn(member, workspace, () => currentProcessIsGlobal(['node', scriptPath, 'theme', 'dev']))

        // Then
        expect(got).toBe(false)
      })
    })

    test('returns false for the CLI of the project that SHOPIFY_FLAG_PATH names, used from another folder', async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        // Given: commands read their --path flag from SHOPIFY_FLAG_PATH, which names the theme that has the CLI
        const theme = joinPath(tmpDir, 'my-theme')
        const otherFolder = joinPath(tmpDir, 'notes')
        const scriptPath = joinPath(theme, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        await writeCLIScript(scriptPath)
        await mkdir(otherFolder)
        vi.stubEnv('SHOPIFY_FLAG_PATH', theme)

        // When
        const got = launchedIn(otherFolder, otherFolder, () =>
          currentProcessIsGlobal(['node', scriptPath, 'theme', 'dev']),
        )

        // Then
        expect(got).toBe(false)
      })
    })

    test("returns false for the CLI of a Yarn Plug'n'Play app that unplugs packages into a folder of its own", async () => {
      await inTemporaryDirectory(async (app) => {
        // Given: the app's Yarn configuration unplugs packages into vendor/unplugged, so the CLI's path holds none of
        // the folders of the app's dependencies
        const unplugged = joinPath(app, 'vendor', 'unplugged', '@shopify-cli-npm-5.3.0-4a5b6c7d8e')
        const scriptPath = joinPath(unplugged, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        await writeCLIScript(scriptPath)
        await writeFile(joinPath(app, '.yarnrc.yml'), 'pnpUnpluggedFolder: ./vendor/unplugged\n')
        await writeFile(joinPath(app, '.pnp.cjs'), '')
        await writeFile(joinPath(app, 'shopify.app.toml'), 'client_id = "1"')

        // When
        const got = launchedIn(app, app, () => currentProcessIsGlobal(['node', scriptPath, 'app', 'dev']))

        // Then
        expect(got).toBe(false)
      })
    })

    test("returns false for the CLI of a Yarn Plug'n'Play workspace's app, which Yarn unplugs into a folder that the workspace's configuration names at its root", async () => {
      await inTemporaryDirectory(async (workspace) => {
        // Given: Yarn unplugs the app's CLI into the workspace's vendor/unplugged folder, outside the app's folder, and
        // runs it in the app's folder, which it names in INIT_CWD
        const app = joinPath(workspace, 'apps', 'my-app')
        const unplugged = joinPath(workspace, 'vendor', 'unplugged', '@shopify-cli-npm-5.3.0-4a5b6c7d8e')
        const scriptPath = joinPath(unplugged, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        await writeCLIScript(scriptPath)
        await writeFile(joinPath(workspace, '.yarnrc.yml'), 'pnpUnpluggedFolder: ./vendor/unplugged\n')
        await writeFile(joinPath(workspace, '.pnp.cjs'), '')
        await mkdir(app)
        await writeFile(joinPath(app, 'shopify.app.toml'), 'client_id = "1"')

        // When
        const got = launchedIn(app, app, () => currentProcessIsGlobal(['node', scriptPath, 'app', 'dev']))

        // Then
        expect(got).toBe(false)
      })
    })

    test("returns true for a CLI in the layout of an unplugged folder, outside any Yarn Plug'n'Play project", async () => {
      await inTemporaryDirectory(async (directory) => {
        // Given: the same folders and configuration, without the Plug'n'Play file of a project's root folder
        const app = joinPath(directory, 'apps', 'my-app')
        const unplugged = joinPath(directory, 'vendor', 'unplugged', '@shopify-cli-npm-5.3.0-4a5b6c7d8e')
        const scriptPath = joinPath(unplugged, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        await writeCLIScript(scriptPath)
        await writeFile(joinPath(directory, '.yarnrc.yml'), 'pnpUnpluggedFolder: ./vendor/unplugged\n')
        await mkdir(app)
        await writeFile(joinPath(app, 'shopify.app.toml'), 'client_id = "1"')

        // When
        const got = launchedIn(app, app, () => currentProcessIsGlobal(['node', scriptPath, 'app', 'dev']))

        // Then
        expect(got).toBe(true)
      })
    })

    test('returns true for a global CLI in the home folder when the user works there, though it has a package.json', async () => {
      await inTemporaryDirectory(async (home) => {
        // Given: npm's global prefix is in the home folder
        const scriptPath = joinPath(home, '.npm-global', 'lib', 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        await writeCLIScript(scriptPath)
        await writeFile(joinPath(home, 'package.json'), '{"dependencies": {"prettier": "^3.0.0"}}')

        // When
        const got = launchedIn(home, undefined, () => currentProcessIsGlobal(['node', scriptPath, 'theme', 'dev']))

        // Then
        expect(got).toBe(true)
      })
    })

    test("returns true for Yarn 1's global CLI, whose links are in the home folder, in a project there", async () => {
      await inTemporaryDirectory(async (home) => {
        // Given
        const project = joinPath(home, 'projects', 'my-theme')
        const linkPath = joinPath(home, '.yarn', 'bin', 'shopify')
        await writeCLIScript(linkPath)
        await mkdir(project)

        // When
        const got = launchedIn(project, project, () => currentProcessIsGlobal(['node', linkPath, 'theme', 'dev']))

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

  test('returns npm for a global installation whose path only holds the name of another package manager', async () => {
    // Given: "ubuntu" holds "bun", "yarnold" holds "yarn" and "pnpm-tools" holds "pnpm", but none is a folder of theirs
    const paths = [
      '/home/ubuntu/.nvm/versions/node/v24.5.0/bin/shopify',
      '/home/yarnold/.nvm/versions/node/v24.5.0/bin/shopify',
      '/home/dev/pnpm-tools/bin/shopify',
    ]

    // When
    const got = paths.map((path) => inferPackageManagerForGlobalCLI(['node', path, 'shopify']))

    // Then
    expect(got).toStrictEqual(['npm', 'npm', 'npm'])
  })

  test.each([
    ['pnpm', 'its home folder on Windows', 'C:\\Users\\dev\\AppData\\Local\\pnpm\\shopify'],
    ['yarn', "Yarn 1's links", '/Users/dev/.yarn/bin/shopify'],
    ['bun', "Bun's links", '/Users/dev/.bun/bin/shopify'],
  ])('returns %s for %s', async (packageManager, _, path) => {
    // When
    const got = inferPackageManagerForGlobalCLI(['node', path, 'shopify'])

    // Then
    expect(got).toBe(packageManager)
  })

  test.each([
    [
      'pnpm',
      "the layout of pnpm 11's store",
      ['package-cache', 'v11', 'links', '@shopify', 'cli', '5.3.0', '0a1b2c3d4e5f'],
    ],
    ['bun', "the layout of Bun's global folder", ['runtime-home', 'install', 'global']],
  ])('returns %s for %s, though no folder on the path is named after it', async (packageManager, _, layoutFolders) => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given: a link to the CLI in that layout, and no folder on either path named after a package manager
      const scriptPath = joinPath(tmpDir, ...layoutFolders, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
      const linkPath = joinPath(tmpDir, 'tools', 'bin', 'shopify')
      await mkdir(dirname(scriptPath))
      await writeFile(scriptPath, '')
      await mkdir(dirname(linkPath))
      await symlink(scriptPath, linkPath)

      // When
      const got = inferPackageManagerForGlobalCLI(['node', linkPath, 'shopify'])

      // Then
      expect(got).toBe(packageManager)
    })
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
