import {
  ciEnvironmentVariables,
  installedCopies,
  installedOnlyReason,
  notCIValues,
  packageRunnerPattern,
  pnpmStorePattern,
} from './select.js'
import {aclAccounts, bunPathPattern, isBunPath, isPnpmPath, pnpmPathPattern, quarantine} from './installs.js'
import {
  homeFolderIsOpen,
  inOpenTemporaryDirectory,
  inPrivateTemporaryDirectory,
  privateTemporaryDirectoriesAvailable,
  writeInstalledCopy,
  writePointer,
} from './testing/installed-copies.js'
import {
  bunPaths,
  ciEnvironments,
  globalLookalikePaths,
  otherPaths,
  packageRunnerPaths,
  pnpmPaths,
  pnpmStoreScripts,
} from './testing/package-manager-paths.js'
import {inTemporaryDirectory, mkdir, removeFile, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'
import {chmodSync, symlinkSync} from 'node:fs'

const globalLauncher = '/Users/dev/.nvm/versions/node/v24.5.0/lib/node_modules/@shopify/cli/bin/run.js'

// The launcher in a Yarn Plug'n'Play project whose `.yarnrc.yml` sets `pnpUnpluggedFolder: ./vendor/unplugged`.
const customUnpluggedLauncher = [
  'vendor',
  'unplugged',
  '@shopify-cli-npm-5.2.0-1a2b3c4d5e',
  'node_modules',
  '@shopify',
  'cli',
  'bin',
  'run.js',
]

/**
 * Creates a Yarn Plug'n'Play project that unplugs the CLI into a folder that the project configures.
 *
 * @param project - The project's folder.
 * @param projectFile - A file in the project's folder, such as `shopify.app.toml`.
 * @returns The path of the CLI's launcher.
 */
async function writeProjectWithCustomUnpluggedFolder(project: string, projectFile: string): Promise<string> {
  const launcherPath = joinPath(project, ...customUnpluggedLauncher)
  await mkdir(dirname(launcherPath))
  await writeFile(launcherPath, '')
  await writeFile(joinPath(project, '.yarnrc.yml'), 'pnpUnpluggedFolder: ./vendor/unplugged\n')
  await writeFile(joinPath(project, projectFile), '')
  return launcherPath
}

/**
 * Creates a Yarn Plug'n'Play workspace whose `.yarnrc.yml` sets `pnpUnpluggedFolder: ./vendor/unplugged`, with an app
 * member that runs the CLI from that folder at the workspace's root.
 *
 * @param workspace - The workspace's root folder.
 * @returns The path of the CLI's launcher, and the member's folder.
 */
async function writeWorkspaceWithCustomUnpluggedFolder(
  workspace: string,
): Promise<{launcherPath: string; member: string}> {
  const launcherPath = joinPath(workspace, ...customUnpluggedLauncher)
  const member = joinPath(workspace, 'apps', 'my-app')
  await mkdir(dirname(launcherPath))
  await writeFile(launcherPath, '')
  await writeFile(joinPath(workspace, '.pnp.cjs'), '')
  await writeFile(joinPath(workspace, '.yarnrc.yml'), 'pnpUnpluggedFolder: ./vendor/unplugged\n')
  await mkdir(member)
  await writeFile(joinPath(member, 'shopify.app.toml'), '')
  return {launcherPath, member}
}

// For a CLI in a project's `vendor/unplugged` folder: what the project's `.yarnrc.yml` holds, the Plug'n'Play file in
// the project's root folder, if any, and whether the CLI is then the project's dependency.
const unpluggedFolderConfigurations: [string, string, string | undefined, boolean][] = [
  ['names the folder', 'pnpUnpluggedFolder: ./vendor/unplugged\n', '.pnp.cjs', true],
  [
    'names the folder in quotes, with Windows line endings',
    'nodeLinker: pnp\r\npnpUnpluggedFolder: "./vendor/unplugged"\r\n',
    '.pnp.cjs',
    true,
  ],
  [
    'names the folder without ./, before a comment',
    "pnpUnpluggedFolder: 'vendor/unplugged' # big packages\n",
    '.pnp.cjs',
    true,
  ],
  ["names the folder, with Yarn 2's Plug'n'Play file", 'pnpUnpluggedFolder: ./vendor/unplugged\n', '.pnp.js', true],
  ['names another folder', 'pnpUnpluggedFolder: ./vendor/other\n', '.pnp.cjs', false],
  ['names no folder', 'nodeLinker: pnp\n', '.pnp.cjs', false],
  [
    'names the folder in a nested key',
    'packageExtensions:\n  pnpUnpluggedFolder: ./vendor/unplugged\n',
    '.pnp.cjs',
    false,
  ],
  ["names the folder, without a Plug'n'Play file", 'pnpUnpluggedFolder: ./vendor/unplugged\n', undefined, false],
]

/**
 * Creates the CLI's launcher in a project's `vendor/unplugged` folder, the project's `.yarnrc.yml`, and its Plug'n'Play
 * file.
 *
 * @param project - The project's root folder.
 * @param configuration - The content of the `.yarnrc.yml` file.
 * @param plugNPlayFile - The name of the Plug'n'Play file, or undefined for none.
 * @returns The path of the CLI's launcher.
 */
async function writeProjectWithYarnConfiguration(
  project: string,
  configuration: string,
  plugNPlayFile: string | undefined,
): Promise<string> {
  const launcherPath = joinPath(project, ...customUnpluggedLauncher)
  await mkdir(dirname(launcherPath))
  await writeFile(launcherPath, '')
  await writeFile(joinPath(project, '.yarnrc.yml'), configuration)
  if (plugNPlayFile) await writeFile(joinPath(project, plugNPlayFile), '')
  return launcherPath
}

/** cli-kit's rule for a CLI that runs as a project's dependency. */
type RunsAsProjectDependency = (launch: {
  scriptPaths: string[]
  argv: string[]
  env: NodeJS.ProcessEnv
  workingDirectory: string
}) => boolean

/**
 * Loads a module of cli-kit's source, including its private modules, which the launcher keeps its own copies of.
 *
 * @param path - The module's path in cli-kit's `src` folder.
 * @returns The module.
 */
async function cliKitModule<T>(path: string): Promise<T> {
  return (await import(new URL(`../../../cli-kit/src/${path}`, import.meta.url).href)) as T
}

function situation(overrides: Partial<Parameters<typeof installedOnlyReason>[0]> = {}) {
  return {
    installedVersion: '5.2.0',
    launcherPath: globalLauncher,
    argv: ['/usr/local/bin/node', '/Users/dev/.nvm/versions/node/v24.5.0/bin/shopify', 'app', 'dev'],
    env: {},
    workingDirectory: '/Users/dev/projects/my-app',
    ...overrides,
  }
}

describe('installedOnlyReason', () => {
  test('lets copies run for a global installation', () => {
    expect(installedOnlyReason(situation())).toBeUndefined()
  })

  test("doesn't take a Homebrew or pnpm global installation for a project's dependency", () => {
    expect(
      installedOnlyReason(
        situation({
          launcherPath: '/opt/homebrew/Cellar/shopify-cli/5.2.0/libexec/lib/node_modules/@shopify/cli/bin/run.js',
          argv: ['node', '/opt/homebrew/bin/shopify', 'version'],
        }),
      ),
    ).toBeUndefined()
    expect(
      installedOnlyReason(
        situation({
          launcherPath:
            '/Users/dev/Library/pnpm/global/5/.pnpm/@shopify+cli@5.2.0/node_modules/@shopify/cli/bin/run.js',
          argv: [
            'node',
            '/Users/dev/Library/pnpm/global/5/.pnpm/@shopify+cli@5.2.0/node_modules/@shopify/cli/bin/run.js',
          ],
        }),
      ),
    ).toBeUndefined()
  })

  test('runs the installed version when the user opts out', () => {
    expect(installedOnlyReason(situation({env: {SHOPIFY_CLI_NO_AUTO_UPGRADE: '1'}}))).toBe('opted-out')
  })

  test('runs the installed version while auto-upgrade is turned off', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      await writeFile(joinPath(installsRoot, 'auto-upgrade-off'), '')

      expect(installedOnlyReason(situation({env: {SHOPIFY_CLI_INSTALLS_DIRECTORY: installsRoot}}))).toBe('turned-off')
    })
  })

  test('says the user opted out when the variable is set, whether or not auto-upgrade is turned off', async () => {
    await inTemporaryDirectory(async (installsRoot) => {
      await writeFile(joinPath(installsRoot, 'auto-upgrade-off'), '')

      expect(
        installedOnlyReason(
          situation({env: {SHOPIFY_CLI_INSTALLS_DIRECTORY: installsRoot, SHOPIFY_CLI_NO_AUTO_UPGRADE: '1'}}),
        ),
      ).toBe('opted-out')
    })
  })

  test.each([{CI: 'true'}, {CI: '1'}, {TF_BUILD: 'True'}, {JENKINS_URL: 'https://ci.example.com'}])(
    'runs the installed version in CI: %o',
    (env) => {
      expect(installedOnlyReason(situation({env}))).toBe('ci')
    },
  )

  test('ignores CI variables that are false or empty', () => {
    expect(installedOnlyReason(situation({env: {CI: 'false', JENKINS_URL: ' '}}))).toBeUndefined()
  })

  test.each(ciEnvironments)('runs the installed version only in CI: %s', (_case, env, ci) => {
    expect(installedOnlyReason(situation({env}))).toBe(ci ? 'ci' : undefined)
  })

  test('runs an installed pre-release, such as a nightly', () => {
    expect(installedOnlyReason(situation({installedVersion: '0.0.0-nightly-20261215'}))).toBe('pre-release')
  })

  test.each([
    '/Users/dev/.npm/_npx/1a2b3c/node_modules/@shopify/cli/bin/run.js',
    '/Users/dev/Library/Caches/pnpm/dlx/abc/123/node_modules/@shopify/cli/bin/run.js',
    '/tmp/bunx-501-@shopify/cli@latest/node_modules/@shopify/cli/bin/run.js',
  ])('runs the version a package runner installed: %s', (launcherPath) => {
    expect(installedOnlyReason(situation({launcherPath, argv: ['node', launcherPath]}))).toBe('package-runner')
  })

  test.each(pnpmStoreScripts)(
    "runs the version that pnpm's dlx runs from its store, telling it by the script as it was run: %s",
    (_case, {scriptPath, realPath}, runner) => {
      expect(installedOnlyReason(situation({launcherPath: realPath, argv: ['node', scriptPath]}))).toBe(
        runner ? 'package-runner' : undefined,
      )
    },
  )

  test.each(packageRunnerPaths)('runs the version that %s installed', (_runner, launcherPath) => {
    expect(installedOnlyReason(situation({launcherPath, argv: ['node', launcherPath]}))).toBe('package-runner')
  })

  test.each(globalLookalikePaths)(
    "lets copies run for a global installation in %s, which isn't a package runner's",
    (_case, launcherPath) => {
      expect(installedOnlyReason(situation({launcherPath, argv: ['node', launcherPath]}))).toBeUndefined()
    },
  )

  test("runs a project's dependency in the project and its subfolders", () => {
    const projectLauncher = '/Users/dev/projects/my-theme/node_modules/@shopify/cli/bin/run.js'
    const argv = ['node', '/Users/dev/projects/my-theme/node_modules/.bin/shopify', 'theme', 'dev']

    expect(
      installedOnlyReason(
        situation({launcherPath: projectLauncher, argv, workingDirectory: '/Users/dev/projects/my-theme'}),
      ),
    ).toBe('project-dependency')
    expect(
      installedOnlyReason(
        situation({launcherPath: projectLauncher, argv, workingDirectory: '/Users/dev/projects/my-theme/sections'}),
      ),
    ).toBe('project-dependency')
  })

  test("runs a workspace's hoisted dependency in a workspace member", () => {
    expect(
      installedOnlyReason(
        situation({
          launcherPath: '/Users/dev/monorepo/node_modules/@shopify/cli/bin/run.js',
          argv: ['node', '/Users/dev/monorepo/node_modules/.bin/shopify'],
          workingDirectory: '/Users/dev/monorepo/apps/storefront',
        }),
      ),
    ).toBe('project-dependency')
  })

  test("runs a project's dependency for the project in --path", () => {
    const projectLauncher = '/Users/dev/projects/my-app/node_modules/@shopify/cli/bin/run.js'

    expect(
      installedOnlyReason(
        situation({
          launcherPath: projectLauncher,
          argv: ['node', projectLauncher, 'app', 'dev', '--path', '../projects/my-app'],
          workingDirectory: '/Users/dev/elsewhere',
        }),
      ),
    ).toBe('project-dependency')
    expect(
      installedOnlyReason(
        situation({
          launcherPath: projectLauncher,
          argv: ['node', projectLauncher, 'app', 'dev', '--path=/Users/dev/projects/my-app'],
          workingDirectory: '/Users/dev/elsewhere',
        }),
      ),
    ).toBe('project-dependency')
  })

  test("runs a project's dependency for the project in SHOPIFY_FLAG_PATH", () => {
    const projectLauncher = '/Users/dev/projects/my-theme/node_modules/@shopify/cli/bin/run.js'

    expect(
      installedOnlyReason(
        situation({
          launcherPath: projectLauncher,
          argv: ['node', projectLauncher, 'theme', 'dev'],
          env: {SHOPIFY_FLAG_PATH: '/Users/dev/projects/my-theme'},
          workingDirectory: '/Users/dev/elsewhere',
        }),
      ),
    ).toBe('project-dependency')
  })

  test("runs a project's dependency that an npm script started from outside the project", () => {
    const projectLauncher = '/Users/dev/projects/my-app/node_modules/@shopify/cli/bin/run.js'
    const argv = ['node', projectLauncher, 'app', 'dev', '--path', '.']

    // npm --prefix /Users/dev/projects/my-app run dev -- --path . runs the script in the project, and names the
    // folder it started from in INIT_CWD.
    expect(
      installedOnlyReason(
        situation({
          launcherPath: projectLauncher,
          argv,
          env: {INIT_CWD: '/Users/dev/elsewhere'},
          workingDirectory: '/Users/dev/projects/my-app',
        }),
      ),
    ).toBe('project-dependency')
    expect(
      installedOnlyReason(
        situation({
          launcherPath: projectLauncher,
          argv: ['node', projectLauncher, 'app', 'dev'],
          env: {INIT_CWD: '/Users/dev/projects/my-app/web'},
          workingDirectory: '/Users/dev/elsewhere',
        }),
      ),
    ).toBe('project-dependency')
  })

  test("runs a Yarn Plug'n'Play project's dependency", () => {
    const launcherPath =
      '/Users/dev/pnp-app/.yarn/unplugged/@shopify-cli-npm-5.2.0/node_modules/@shopify/cli/bin/run.js'

    expect(
      installedOnlyReason(
        situation({launcherPath, argv: ['node', launcherPath], workingDirectory: '/Users/dev/pnp-app'}),
      ),
    ).toBe('project-dependency')
  })

  test("runs a Yarn Plug'n'Play project's dependency from Yarn's shared cache", () => {
    const launcherPath =
      '/Users/dev/.yarn/berry/cache/@shopify-cli-npm-5.2.0-1a2b3c-10c0.zip/node_modules/@shopify/cli/bin/run.js'

    expect(
      installedOnlyReason(
        situation({launcherPath, argv: ['node', launcherPath], workingDirectory: '/Users/dev/pnp-app'}),
      ),
    ).toBe('project-dependency')
  })

  test.each(['shopify.app.toml', 'shopify.app.staging.toml', 'hydrogen.config.js', 'hydrogen.config.ts'])(
    "runs a Yarn Plug'n'Play project's dependency from an unplugged folder that the project configures: %s",
    async (projectFile) => {
      await inTemporaryDirectory(async (directory) => {
        const project = joinPath(directory, 'my-project')
        const projectSubfolder = joinPath(project, 'web')
        const elsewhere = joinPath(directory, 'elsewhere')
        const launcherPath = await writeProjectWithCustomUnpluggedFolder(project, projectFile)
        await mkdir(projectSubfolder)
        await mkdir(elsewhere)
        const argv = ['node', launcherPath, 'app', 'dev']

        expect(installedOnlyReason(situation({launcherPath, argv, workingDirectory: projectSubfolder}))).toBe(
          'project-dependency',
        )
        expect(
          installedOnlyReason(
            situation({launcherPath, argv, env: {INIT_CWD: projectSubfolder}, workingDirectory: elsewhere}),
          ),
        ).toBe('project-dependency')
        expect(
          installedOnlyReason(
            situation({launcherPath, argv: [...argv, '--path', '../my-project'], workingDirectory: elsewhere}),
          ),
        ).toBe('project-dependency')
        expect(installedOnlyReason(situation({launcherPath, argv, workingDirectory: elsewhere}))).toBeUndefined()
      })
    },
  )

  test("runs the dependency of a Yarn Plug'n'Play workspace that unplugs it into a folder at its root, for a member that the launch names", async () => {
    await inTemporaryDirectory(async (directory) => {
      // Yarn runs the member's CLI from the workspace's unplugged folder, outside the member's folder.
      const {launcherPath, member} = await writeWorkspaceWithCustomUnpluggedFolder(joinPath(directory, 'shop'))
      const elsewhere = joinPath(directory, 'notes')
      await mkdir(elsewhere)
      const argv = ['node', launcherPath, 'app', 'dev']

      expect(installedOnlyReason(situation({launcherPath, argv, workingDirectory: member}))).toBe('project-dependency')
      expect(
        installedOnlyReason(situation({launcherPath, argv, env: {INIT_CWD: member}, workingDirectory: elsewhere})),
      ).toBe('project-dependency')
      expect(
        installedOnlyReason(situation({launcherPath, argv: [...argv, '--path', member], workingDirectory: elsewhere})),
      ).toBe('project-dependency')
      expect(installedOnlyReason(situation({launcherPath, argv, workingDirectory: elsewhere}))).toBeUndefined()
    })
  })

  test.each(unpluggedFolderConfigurations)(
    "for a launcher in vendor/unplugged, when the project's .yarnrc.yml %s, runs the installed version only for the project's",
    async (_case, configuration, plugNPlayFile, isProjectDependency) => {
      await inTemporaryDirectory(async (project) => {
        const launcherPath = await writeProjectWithYarnConfiguration(project, configuration, plugNPlayFile)

        expect(
          installedOnlyReason(situation({launcherPath, argv: ['node', launcherPath], workingDirectory: project})),
        ).toBe(isProjectDependency ? 'project-dependency' : undefined)
      })
    },
  )

  test("runs the dependency of a Yarn Plug'n'Play project that names the folder it unplugs packages into by an absolute path", async () => {
    await inTemporaryDirectory(async (project) => {
      const configuration = `pnpUnpluggedFolder: ${joinPath(project, 'vendor', 'unplugged')}\n`
      const launcherPath = await writeProjectWithYarnConfiguration(project, configuration, '.pnp.cjs')

      expect(
        installedOnlyReason(situation({launcherPath, argv: ['node', launcherPath], workingDirectory: project})),
      ).toBe('project-dependency')
    })
  })

  test("lets copies run for Yarn 1's global installation, whose links are in the home folder's .yarn folder", () => {
    expect(
      installedOnlyReason(
        situation({
          launcherPath: '/Users/dev/.config/yarn/global/node_modules/@shopify/cli/bin/run.js',
          argv: ['node', '/Users/dev/.yarn/bin/shopify', 'app', 'dev'],
          workingDirectory: '/Users/dev/projects/my-app',
        }),
      ),
    ).toBeUndefined()
  })

  test('runs a project dependency on Windows', () => {
    const launcherPath = 'C:\\Users\\dev\\my-app\\node_modules\\@shopify\\cli\\bin\\run.js'

    expect(
      installedOnlyReason(
        situation({launcherPath, argv: ['node', launcherPath], workingDirectory: 'C:\\Users\\dev\\my-app'}),
      ),
    ).toBe('project-dependency')
  })

  test('lets copies run for a global installation used from a project folder', () => {
    expect(installedOnlyReason(situation({workingDirectory: '/Users/dev/projects/my-app/node_modules/foo'}))).toBe(
      undefined,
    )
  })

  test('lets copies run for a global installation in the home folder, used from the home folder, an app or a theme', async () => {
    await inTemporaryDirectory(async (home) => {
      const launcherPath = joinPath(home, '.npm-global', 'lib', 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
      const app = joinPath(home, 'projects', 'my-app')
      const theme = joinPath(home, 'projects', 'my-theme')
      await mkdir(dirname(launcherPath))
      await writeFile(launcherPath, '')
      await writeFile(joinPath(home, 'package.json'), '{}')
      await mkdir(app)
      await writeFile(joinPath(app, 'shopify.app.toml'), '')
      await mkdir(theme)
      await writeFile(joinPath(theme, 'package.json'), '{}')
      const argv = ['node', joinPath(home, '.npm-global', 'bin', 'shopify'), 'app', 'dev']

      expect(installedOnlyReason(situation({launcherPath, argv, workingDirectory: home}))).toBeUndefined()
      expect(installedOnlyReason(situation({launcherPath, argv, workingDirectory: app}))).toBeUndefined()
      expect(installedOnlyReason(situation({launcherPath, argv, workingDirectory: theme}))).toBeUndefined()
    })
  })

  test.skipIf(process.platform === 'win32')(
    "runs a project's dependency when a symbolic link leads to the project",
    async () => {
      await inTemporaryDirectory(async (directory) => {
        const project = joinPath(directory, 'work', 'app')
        const launcherPath = joinPath(project, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        const link = joinPath(directory, 'current-app')
        const elsewhere = joinPath(directory, 'elsewhere')
        await mkdir(dirname(launcherPath))
        await writeFile(launcherPath, '')
        symlinkSync(project, link)
        const fromElsewhere = {launcherPath, argv: ['node', launcherPath, 'app', 'dev'], workingDirectory: elsewhere}

        expect(installedOnlyReason(situation({...fromElsewhere, argv: [...fromElsewhere.argv, '--path', link]}))).toBe(
          'project-dependency',
        )
        expect(installedOnlyReason(situation({...fromElsewhere, env: {SHOPIFY_FLAG_PATH: link}}))).toBe(
          'project-dependency',
        )
        const linkedLauncher = joinPath(link, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        expect(
          installedOnlyReason(
            situation({launcherPath: linkedLauncher, argv: ['node', linkedLauncher], workingDirectory: project}),
          ),
        ).toBe('project-dependency')
        expect(installedOnlyReason(situation(fromElsewhere))).toBeUndefined()
      })
    },
  )

  test.skipIf(process.platform === 'win32')(
    "runs a Yarn Plug'n'Play project's dependency from an unplugged folder that the project configures, when a symbolic link leads to the project",
    async () => {
      await inTemporaryDirectory(async (directory) => {
        const project = joinPath(directory, 'work', 'my-app')
        const link = joinPath(directory, 'current-app')
        const elsewhere = joinPath(directory, 'elsewhere')
        const launcherPath = await writeProjectWithCustomUnpluggedFolder(project, 'shopify.app.toml')
        await mkdir(elsewhere)
        symlinkSync(project, link)
        const fromElsewhere = {launcherPath, argv: ['node', launcherPath, 'app', 'dev'], workingDirectory: elsewhere}

        expect(installedOnlyReason(situation({...fromElsewhere, argv: [...fromElsewhere.argv, '--path', link]}))).toBe(
          'project-dependency',
        )
        const linkedLauncher = joinPath(link, ...customUnpluggedLauncher)
        expect(
          installedOnlyReason(
            situation({launcherPath: linkedLauncher, argv: ['node', linkedLauncher], workingDirectory: project}),
          ),
        ).toBe('project-dependency')
        expect(installedOnlyReason(situation(fromElsewhere))).toBeUndefined()
      })
    },
  )
})

describe.skipIf(!privateTemporaryDirectoriesAvailable)('installedCopies', () => {
  const nodeVersion = '24.5.0'

  test('returns the current copy and then the previous one, when both are newer than the installed version', async () => {
    await inPrivateTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writeInstalledCopy(platformDirectory, '5.4.0')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})

      const copies = installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})

      expect(copies.map((copy) => copy.version)).toStrictEqual(['5.4.1', '5.4.0'])
      expect(copies[0]).toStrictEqual({
        version: '5.4.1',
        directory: joinPath(platformDirectory, 'versions', '5.4.1'),
        cliDirectory: joinPath(platformDirectory, 'versions', '5.4.1', 'node_modules', '@shopify', 'cli'),
      })
    })
  })

  test('returns nothing when the package manager installed a newer or the same version', async () => {
    await inPrivateTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      expect(installedCopies({platformDirectory, installedVersion: '5.5.0', nodeVersion})).toStrictEqual([])
      expect(installedCopies({platformDirectory, installedVersion: '5.4.1', nodeVersion})).toStrictEqual([])
    })
  })

  test("reads the installed version's major only", async () => {
    await inPrivateTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})
      await writePointer(platformDirectory, 4, {schema: 1, version: '5.4.1'})

      expect(installedCopies({platformDirectory, installedVersion: '4.9.6', nodeVersion})).toStrictEqual([])
    })
  })

  test('returns nothing without a pointer', async () => {
    await inPrivateTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1')

      expect(installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})).toStrictEqual([])
    })
  })

  test('skips a copy whose Node range excludes the running Node', async () => {
    await inPrivateTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1', {
        record: {schema: 1, version: '5.4.1', node: [[['>=', '24.5.0']]]},
      })
      await writeInstalledCopy(platformDirectory, '5.4.0', {
        record: {schema: 1, version: '5.4.0', node: [[['>=', '22.12.0']]]},
      })
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})

      const copies = installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion: '22.20.0'})

      expect(copies.map((copy) => copy.version)).toStrictEqual(['5.4.0'])
    })
  })

  test.skipIf(process.platform === 'win32' || !homeFolderIsOpen)(
    'ignores copies that other users could change',
    async () => {
      await inOpenTemporaryDirectory(async (directory) => {
        const platformDirectory = joinPath(directory, 'installs', 'linux-x64')
        await writeInstalledCopy(platformDirectory, '5.4.1')
        await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})
        const copies = () => installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})
        chmodSync(directory, 0o755)
        chmodSync(joinPath(directory, 'installs'), 0o755)

        chmodSync(platformDirectory, 0o755)
        expect(copies()).toStrictEqual([])
        chmodSync(directory, 0o775)
        chmodSync(platformDirectory, 0o700)
        expect(copies()).toStrictEqual([])
        chmodSync(directory, 0o755)
        expect(copies()).toHaveLength(1)
      })
    },
  )

  test.skipIf(process.platform === 'win32')('returns copies in the real path of a linked folder', async () => {
    await inPrivateTemporaryDirectory(async (directory) => {
      const platformDirectory = joinPath(directory, 'installs', 'linux-x64')
      const link = joinPath(directory, 'installs-link')
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})
      symlinkSync(platformDirectory, link)

      const copies = installedCopies({platformDirectory: link, installedVersion: '5.2.0', nodeVersion})

      expect(copies.map((copy) => copy.directory)).toStrictEqual([joinPath(platformDirectory, 'versions', '5.4.1')])
    })
  })

  test('skips a quarantined copy', async () => {
    await inPrivateTemporaryDirectory(async (platformDirectory) => {
      const quarantined = await writeInstalledCopy(platformDirectory, '5.4.1')
      await writeInstalledCopy(platformDirectory, '5.4.0')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})
      quarantine(quarantined, new Error('boom'))

      const copies = installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})

      expect(copies.map((copy) => copy.version)).toStrictEqual(['5.4.0'])
    })
  })

  test('skips an incomplete copy', async () => {
    await inPrivateTemporaryDirectory(async (platformDirectory) => {
      const withoutRecord = await writeInstalledCopy(platformDirectory, '5.4.1')
      await removeFile(joinPath(withoutRecord, 'install.json'))
      await writeInstalledCopy(platformDirectory, '5.4.0', {launcherSource: null})
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})

      expect(installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})).toStrictEqual([])
    })
  })

  test('skips a copy whose record names another version', async () => {
    await inPrivateTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1', {record: {schema: 1, version: '5.4.0'}})
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      expect(installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})).toStrictEqual([])
    })
  })

  test('returns a version that the pointer names twice once', async () => {
    await inPrivateTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.1'})

      expect(
        installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion}).map((copy) => copy.version),
      ).toStrictEqual(['5.4.1'])
    })
  })
})

describe("the launcher's copies of cli-kit's rules", () => {
  test('are the same rules', async () => {
    const unattended = await cliKitModule<{ciEnvironmentVariables: string[]; notCIValues: string[]}>(
      'private/node/context/unattended.ts',
    )
    const cliInstall = await cliKitModule<{
      packageRunnerPattern: RegExp
      pnpmStorePattern: RegExp
      packageManagerFolders: {pnpm: RegExp; bun: RegExp}
    }>('private/node/cli-install.ts')
    const rule = (pattern: RegExp) => ({source: pattern.source, flags: pattern.flags})

    expect(ciEnvironmentVariables.length).toBeGreaterThan(0)
    expect(ciEnvironmentVariables).toStrictEqual(unattended.ciEnvironmentVariables)
    expect(notCIValues).toStrictEqual(unattended.notCIValues)
    expect(rule(packageRunnerPattern)).toStrictEqual(rule(cliInstall.packageRunnerPattern))
    expect(rule(pnpmStorePattern)).toStrictEqual(rule(cliInstall.pnpmStorePattern))
    expect(rule(pnpmPathPattern)).toStrictEqual(rule(cliInstall.packageManagerFolders.pnpm))
    expect(rule(bunPathPattern)).toStrictEqual(rule(cliInstall.packageManagerFolders.bun))
  })

  test('read the same accounts from the access control lists of folders', async () => {
    const privateDirectory = await cliKitModule<{aclAccounts: typeof aclAccounts}>('private/node/private-directory.ts')
    const folders = [
      'drwxr-xr-x  20 root  wheel   640 Jan  2 03:04 /',
      'drwxr-x---+ 40 dev   staff  1280 Mar  4 05:06 /Users/dev',
      ' 0: group:everyone deny delete',
      ' 1: 1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D allow search',
      'drwx------+  3 dev  staff    96 Mar  4 05:06 /Users/dev/Library',
      ' 0: user:dev allow add_file,search',
      ' 1: group:staff inherited allow list,add_file,file_inherit',
    ]
    // A readable listing, one with an entry of an unknown kind, and one with an entry before any folder.
    const listings: [string, number][] = [
      [`${folders.join('\n')}\n`, 3],
      [`${folders.slice(0, 2).join('\n')}\n 0: group:staff audit add_file\n`, 2],
      [` 0: group:staff allow add_file\n${folders[0]}\n`, 1],
    ]

    for (const [listing, folderCount] of listings) {
      expect(aclAccounts(listing, folderCount)).toStrictEqual(privateDirectory.aclAccounts(listing, folderCount))
    }
    expect(aclAccounts(listings[0]![0], 3)).toStrictEqual([
      {change: [], search: []},
      {change: [], search: ['1A2B3C4D-5E6F-4A1B-8C2D-3E4F5A6B7C8D']},
      {change: ['user:dev', 'group:staff'], search: ['user:dev']},
    ])
  })

  test.each(pnpmStoreScripts)(
    'agree whether a package runner runs the CLI, by the script as it was run: %s',
    async (_case, {scriptPath, realPath}, runner) => {
      const {runsFromPackageRunner} = await cliKitModule<{runsFromPackageRunner: (path: string) => boolean}>(
        'private/node/cli-install.ts',
      )

      expect(runsFromPackageRunner(scriptPath)).toBe(runner)
      expect(
        installedOnlyReason(situation({launcherPath: realPath, argv: ['node', scriptPath]})) === 'package-runner',
      ).toBe(runner)
    },
  )

  test.each(ciEnvironments)('agree whether CI runs the CLI: %s', async (_case, env, ci) => {
    const {runsInCI} = await cliKitModule<{runsInCI: (env: NodeJS.ProcessEnv) => boolean}>(
      'private/node/context/unattended.ts',
    )

    expect(runsInCI(env)).toBe(ci)
    expect(installedOnlyReason(situation({env})) === 'ci').toBe(ci)
  })

  test.each([
    ...packageRunnerPaths.map(([name, path]): [string, string, boolean] => [name, path, true]),
    ...globalLookalikePaths.map(([name, path]): [string, string, boolean] => [name, path, false]),
  ])('agree whether a package runner installed the CLI: %s', async (_case, path, runner) => {
    const {runsFromPackageRunner} = await cliKitModule<{runsFromPackageRunner: (path: string) => boolean}>(
      'private/node/cli-install.ts',
    )

    expect(runsFromPackageRunner(path)).toBe(runner)
    expect(installedOnlyReason(situation({launcherPath: path, argv: ['node', path]})) === 'package-runner').toBe(runner)
  })

  test.each([
    ...pnpmPaths.map(([name, path]): [string, string, boolean] => [name, path, true]),
    ...otherPaths.map(([name, path]): [string, string, boolean] => [name, path, false]),
  ])('agree whether pnpm installed the CLI: %s', async (_case, path, pnpm) => {
    const {pathNamesPackageManager} = await cliKitModule<{
      pathNamesPackageManager: (path: string, packageManager: string) => boolean
    }>('private/node/cli-install.ts')

    expect(pathNamesPackageManager(path, 'pnpm')).toBe(pnpm)
    expect(isPnpmPath(path)).toBe(pnpm)
  })

  test.each([
    ...bunPaths.map(([name, path]): [string, string, boolean] => [name, path, true]),
    ...[...pnpmPaths, ...otherPaths.filter(([name]) => name !== 'Bun')].map(
      ([name, path]): [string, string, boolean] => [name, path, false],
    ),
  ])('agree whether Bun installed the CLI: %s', async (_case, path, bun) => {
    const {pathNamesPackageManager} = await cliKitModule<{
      pathNamesPackageManager: (path: string, packageManager: string) => boolean
    }>('private/node/cli-install.ts')

    expect(pathNamesPackageManager(path, 'bun')).toBe(bun)
    expect(isBunPath(path)).toBe(bun)
  })

  test.each([
    ['shopify.app.toml', true],
    ['shopify.app.staging.toml', true],
    ['hydrogen.config.js', true],
    ['hydrogen.config.ts', true],
    ['shopify.app.toml.bak', false],
    ['shopify.web.toml', false],
    ['hydrogen.config.mjs', false],
    ['package.json', false],
  ])('agree whether a folder is in an app or a Hydrogen project: %s', async (projectFile, isProject) => {
    const {getProjectDir} = await cliKitModule<{getProjectDir: (directory: string) => string | undefined}>(
      'public/node/is-global.ts',
    )
    await inTemporaryDirectory(async (directory) => {
      const project = joinPath(directory, 'my-project')
      const workingDirectory = joinPath(project, 'web')
      const launcherPath = await writeProjectWithCustomUnpluggedFolder(project, projectFile)
      await mkdir(workingDirectory)

      expect(getProjectDir(workingDirectory)).toBe(isProject ? project : undefined)
      expect(
        installedOnlyReason(situation({launcherPath, argv: ['node', launcherPath], workingDirectory})) ===
          'project-dependency',
      ).toBe(isProject)
    })
  })

  test.each(unpluggedFolderConfigurations)(
    "agree whether a Yarn Plug'n'Play project unplugs the CLI into its vendor/unplugged folder, when its .yarnrc.yml %s",
    async (_case, configuration, plugNPlayFile, isProjectDependency) => {
      const {runsAsProjectDependency} = await cliKitModule<{runsAsProjectDependency: RunsAsProjectDependency}>(
        'private/node/cli-install.ts',
      )
      await inTemporaryDirectory(async (project) => {
        const launcherPath = await writeProjectWithYarnConfiguration(project, configuration, plugNPlayFile)
        const argv = ['node', launcherPath, 'app', 'dev']

        expect(runsAsProjectDependency({scriptPaths: [launcherPath], argv, env: {}, workingDirectory: project})).toBe(
          isProjectDependency,
        )
        expect(
          installedOnlyReason(situation({launcherPath, argv, workingDirectory: project})) === 'project-dependency',
        ).toBe(isProjectDependency)
      })
    },
  )

  test("agree whether the CLI runs for a member of a Yarn Plug'n'Play workspace that unplugs it into a folder at its root", async () => {
    const {runsAsProjectDependency} = await cliKitModule<{runsAsProjectDependency: RunsAsProjectDependency}>(
      'private/node/cli-install.ts',
    )
    await inTemporaryDirectory(async (directory) => {
      const {launcherPath, member} = await writeWorkspaceWithCustomUnpluggedFolder(joinPath(directory, 'shop'))
      const elsewhere = joinPath(directory, 'notes')
      await mkdir(elsewhere)
      const argv = ['node', launcherPath, 'app', 'dev']
      // The process's folder, INIT_CWD or --path names the member, or nothing does.
      const launches = [
        {argv, env: {}, workingDirectory: member},
        {argv, env: {INIT_CWD: member}, workingDirectory: elsewhere},
        {argv: [...argv, '--path', member], env: {}, workingDirectory: elsewhere},
        {argv, env: {}, workingDirectory: elsewhere},
      ]

      expect(launches.map((launch) => runsAsProjectDependency({...launch, scriptPaths: [launcherPath]}))).toStrictEqual(
        [true, true, true, false],
      )
      expect(
        launches.map((launch) => installedOnlyReason(situation({...launch, launcherPath})) === 'project-dependency'),
      ).toStrictEqual([true, true, true, false])
    })
  })
})
