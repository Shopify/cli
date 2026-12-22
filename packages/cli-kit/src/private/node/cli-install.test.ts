import {
  dependencyFolderPattern,
  dependencyProjects,
  nearestDirectoryDeclaring,
  packageManagerFolders,
  packageRunnerPattern,
  pathNamesPackageManager,
  plugNPlayArchivePattern,
  pnpmStorePattern,
  runsAsProjectDependency,
  runsFromDirectory,
  runsFromPackageRunner,
  unpluggedFolderSettingPattern,
} from './cli-install.js'
import {inTemporaryDirectory, mkdir, writeFile} from '../../public/node/fs.js'
import {dirname, joinPath} from '../../public/node/path.js'
import {describe, expect, test} from 'vitest'
import {symlinkSync} from 'node:fs'

type PackageManagerName = Parameters<typeof pathNamesPackageManager>[1]

/**
 * Creates the CLI's script where Yarn unplugs it when a project's `.yarnrc.yml` sets
 * `pnpUnpluggedFolder: ./vendor/unplugged`.
 *
 * @param project - The project's root folder.
 * @returns The path of the script.
 */
async function writeCustomUnpluggedScript(project: string): Promise<string> {
  const unplugged = joinPath(project, 'vendor', 'unplugged', '@shopify-cli-npm-5.3.0-4a5b6c7d8e')
  const scriptPath = joinPath(unplugged, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
  await mkdir(dirname(scriptPath))
  await writeFile(scriptPath, '')
  return scriptPath
}

describe('runsAsProjectDependency', () => {
  const globalScript = '/Users/me/.nvm/versions/node/v24.5.0/lib/node_modules/@shopify/cli/bin/run.js'

  test.each([
    ['in the project', '/Users/me/my-theme/node_modules/.bin/shopify', '/Users/me/my-theme', {}],
    [
      'that pnpm runs for a workspace member from the workspace root',
      '/Users/me/shop/packages/theme/node_modules/@shopify/cli/bin/run.js',
      '/Users/me/shop/packages/theme',
      {INIT_CWD: '/Users/me/shop'},
    ],
    [
      "that Yarn unplugs into a Plug'n'Play project",
      '/Users/me/shop/.yarn/unplugged/@shopify-cli-npm-5.3.0-4a5b6c7d8e/node_modules/@shopify/cli/bin/run.js',
      '/Users/me/shop/packages/theme',
      {INIT_CWD: '/Users/me/shop'},
    ],
    [
      "that Yarn runs from a Plug'n'Play archive in its shared cache",
      '/Users/me/.yarn/berry/cache/@shopify-cli-npm-5.3.0-4a5b6c7d8e-10c0.zip/node_modules/@shopify/cli/bin/run.js',
      '/work/my-theme',
      {},
    ],
    ['on Windows', 'C:\\Users\\me\\my-theme\\node_modules\\@shopify\\cli\\bin\\run.js', 'C:\\Users\\me\\my-theme', {}],
  ])("returns true for a project's dependency %s", (_case, scriptPath, workingDirectory, env) => {
    expect(
      runsAsProjectDependency({scriptPaths: [scriptPath], argv: ['node', scriptPath], env, workingDirectory}),
    ).toBe(true)
  })

  test.each([
    ['a global installation', globalScript, '/Users/me/my-theme'],
    [
      "Yarn 1's global installation, whose links are in the home folder",
      '/Users/me/.yarn/bin/shopify',
      '/Users/me/app',
    ],
    ['a global installation used from a node_modules folder', globalScript, '/Users/me/my-theme/node_modules/foo'],
  ])('returns false for %s', (_case, scriptPath, workingDirectory) => {
    expect(
      runsAsProjectDependency({scriptPaths: [scriptPath], argv: ['node', scriptPath], env: {}, workingDirectory}),
    ).toBe(false)
  })

  test.skipIf(process.platform === 'win32')(
    'returns true when a symbolic link leads to the project or to its dependencies',
    async () => {
      await inTemporaryDirectory(async (directory) => {
        const project = joinPath(directory, 'work', 'my-theme')
        const scriptPath = joinPath(project, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        const link = joinPath(directory, 'current-theme')
        await mkdir(dirname(scriptPath))
        await writeFile(scriptPath, '')
        symlinkSync(project, link)
        const launch = {scriptPaths: [scriptPath], argv: ['node', scriptPath], env: {}, workingDirectory: directory}

        expect(runsAsProjectDependency({...launch, argv: [...launch.argv, 'theme', 'dev', '--path', link]})).toBe(true)
        const linkedScript = joinPath(link, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        expect(
          runsAsProjectDependency({
            ...launch,
            scriptPaths: [linkedScript],
            argv: ['node', linkedScript],
            workingDirectory: project,
          }),
        ).toBe(true)
        expect(runsAsProjectDependency(launch)).toBe(false)
      })
    },
  )

  test("returns true for the dependency of a Yarn Plug'n'Play workspace that unplugs it into a folder at its root, for a member that the launch names", async () => {
    await inTemporaryDirectory(async (directory) => {
      // Given: Yarn runs the member's CLI from the workspace's unplugged folder, outside the member's folder
      const workspace = joinPath(directory, 'shop')
      const member = joinPath(workspace, 'apps', 'my-app')
      const elsewhere = joinPath(directory, 'notes')
      const scriptPath = await writeCustomUnpluggedScript(workspace)
      await writeFile(joinPath(workspace, '.pnp.cjs'), '')
      await writeFile(joinPath(workspace, '.yarnrc.yml'), 'pnpUnpluggedFolder: ./vendor/unplugged\n')
      await mkdir(member)
      await mkdir(elsewhere)
      const launch = {scriptPaths: [scriptPath], argv: ['node', scriptPath, 'app', 'dev'], env: {}}

      // When/Then: the process's folder, INIT_CWD or --path is the member
      expect(runsAsProjectDependency({...launch, workingDirectory: member})).toBe(true)
      expect(runsAsProjectDependency({...launch, env: {INIT_CWD: member}, workingDirectory: elsewhere})).toBe(true)
      expect(
        runsAsProjectDependency({...launch, argv: [...launch.argv, '--path', member], workingDirectory: elsewhere}),
      ).toBe(true)
      expect(runsAsProjectDependency({...launch, workingDirectory: elsewhere})).toBe(false)
    })
  })

  test.each([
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
  ])(
    "for a script in vendor/unplugged, when the project's .yarnrc.yml %s, returns whether it's the project's",
    async (_case, configuration, plugNPlayFile, isProjectDependency) => {
      await inTemporaryDirectory(async (project) => {
        // Given
        const scriptPath = await writeCustomUnpluggedScript(project)
        await writeFile(joinPath(project, '.yarnrc.yml'), configuration)
        if (plugNPlayFile) await writeFile(joinPath(project, plugNPlayFile), '')

        // When
        const got = runsAsProjectDependency({
          scriptPaths: [scriptPath],
          argv: ['node', scriptPath, 'app', 'dev'],
          env: {},
          workingDirectory: project,
        })

        // Then
        expect(got).toBe(isProjectDependency)
      })
    },
  )

  test("returns true when a Yarn Plug'n'Play project names the folder it unplugs packages into by an absolute path", async () => {
    await inTemporaryDirectory(async (project) => {
      // Given
      const scriptPath = await writeCustomUnpluggedScript(project)
      await writeFile(joinPath(project, '.pnp.cjs'), '')
      await writeFile(
        joinPath(project, '.yarnrc.yml'),
        `pnpUnpluggedFolder: ${joinPath(project, 'vendor', 'unplugged')}\n`,
      )

      // When
      const got = runsAsProjectDependency({
        scriptPaths: [scriptPath],
        argv: ['node', scriptPath, 'app', 'dev'],
        env: {},
        workingDirectory: project,
      })

      // Then
      expect(got).toBe(true)
    })
  })
})

describe('dependencyProjects', () => {
  test('lists the folder of --path first, then the folder that the package manager runs the CLI in, then INIT_CWD', () => {
    const scriptPath = '/Users/me/shop/node_modules/.bin/shopify'

    const projects = dependencyProjects({
      scriptPaths: [scriptPath],
      argv: ['node', scriptPath, 'app', 'dev', '--path', '../../apps/my-app'],
      env: {INIT_CWD: '/Users/me/shop'},
      workingDirectory: '/Users/me/shop/packages/theme',
    })

    expect(projects).toStrictEqual([
      {projectDirectory: '/Users/me/shop/apps/my-app', dependenciesDirectory: '/Users/me/shop'},
      {projectDirectory: '/Users/me/shop/packages/theme', dependenciesDirectory: '/Users/me/shop'},
      {projectDirectory: '/Users/me/shop', dependenciesDirectory: '/Users/me/shop'},
    ])
  })

  test('reads the folder of --path from SHOPIFY_FLAG_PATH too', () => {
    const scriptPath = '/Users/me/my-app/node_modules/.bin/shopify'

    const projects = dependencyProjects({
      scriptPaths: [scriptPath],
      argv: ['node', scriptPath, 'app', 'dev'],
      env: {SHOPIFY_FLAG_PATH: '/Users/me/my-app'},
      workingDirectory: '/Users/me/elsewhere',
    })

    expect(projects).toStrictEqual([{projectDirectory: '/Users/me/my-app', dependenciesDirectory: '/Users/me/my-app'}])
  })

  test.each([
    ['--path', ['--path', '../theme-b'], {}],
    ['SHOPIFY_FLAG_PATH', [], {SHOPIFY_FLAG_PATH: '/Users/me/shop/packages/theme-b'}],
  ])('leaves out the folder of %s when asked to', (_source, pathArguments, env) => {
    const scriptPath = '/Users/me/shop/node_modules/.bin/shopify'

    const projects = dependencyProjects(
      {
        scriptPaths: [scriptPath],
        argv: ['node', scriptPath, 'theme', 'dev', ...pathArguments],
        env,
        workingDirectory: '/Users/me/shop/packages/theme-a',
      },
      {includePathFlag: false},
    )

    expect(projects).toStrictEqual([
      {projectDirectory: '/Users/me/shop/packages/theme-a', dependenciesDirectory: '/Users/me/shop'},
    ])
  })

  test("pairs a workspace member with the Yarn Plug'n'Play workspace that unplugs the CLI into a folder at its root", async () => {
    await inTemporaryDirectory(async (workspace) => {
      // Given
      const member = joinPath(workspace, 'apps', 'my-app')
      const scriptPath = await writeCustomUnpluggedScript(workspace)
      await writeFile(joinPath(workspace, '.pnp.cjs'), '')
      await writeFile(joinPath(workspace, '.yarnrc.yml'), 'pnpUnpluggedFolder: ./vendor/unplugged\n')
      await mkdir(member)

      // When
      const projects = dependencyProjects({
        scriptPaths: [scriptPath],
        argv: ['node', scriptPath, 'app', 'dev'],
        env: {INIT_CWD: member},
        workingDirectory: member,
      })

      // Then
      expect(projects).toStrictEqual([{projectDirectory: member, dependenciesDirectory: workspace}])
    })
  })
})

describe('runsFromDirectory', () => {
  test.skipIf(process.platform === 'win32')(
    'returns whether the script, as given or by its real path, is inside the folder',
    async () => {
      await inTemporaryDirectory(async (directory) => {
        const app = joinPath(directory, 'my-app')
        const unplugged = joinPath(app, 'vendor', 'unplugged', '@shopify-cli-npm-5.3.0-4a5b6c7d8e')
        const scriptPath = joinPath(unplugged, 'node_modules', '@shopify', 'cli', 'bin', 'run.js')
        const link = joinPath(directory, 'bin', 'shopify')
        await mkdir(dirname(scriptPath))
        await writeFile(scriptPath, '')
        await mkdir(dirname(link))
        symlinkSync(scriptPath, link)
        const launch = (path: string) => ({
          scriptPaths: [path],
          argv: ['node', path],
          env: {},
          workingDirectory: directory,
        })

        expect(runsFromDirectory(launch(scriptPath), app)).toBe(true)
        expect(runsFromDirectory(launch(link), app)).toBe(true)
        expect(runsFromDirectory(launch(link), joinPath(directory, 'my-theme'))).toBe(false)
      })
    },
  )
})

describe('the patterns of project dependencies', () => {
  test('keep no state between the strings that they test', () => {
    const patterns = [dependencyFolderPattern, plugNPlayArchivePattern, unpluggedFolderSettingPattern]

    expect(patterns.filter((pattern) => pattern.global || pattern.sticky)).toStrictEqual([])
  })
})

describe('runsFromPackageRunner', () => {
  test.each([
    ['npx', '/Users/me/.npm/_npx/9dfaefb6dc6ac94c/node_modules/.bin/shopify'],
    [
      'pnpm dlx',
      '/Users/me/Library/Caches/pnpm/dlx/837bafc490a4e33b/1a27acc9c22-d03/node_modules/@shopify/cli/bin/run.js',
    ],
    [
      'pnpm 9 dlx',
      '/Users/me/Library/Caches/pnpm/dlx/meuaskdiim4m3iwmzfwmi5tcpm/1a2909e7a15-152f8/node_modules/.bin/shopify',
    ],
    ['an older pnpm dlx', '/tmp/dlx-4242/node_modules/.bin/shopify'],
    ['yarn dlx', '/tmp/xfs-1a2b3c4d/dlx-4242/node_modules/@shopify/cli/bin/run.js'],
    ['bunx', '/tmp/bunx-501-@shopify/cli@latest/node_modules/@shopify/cli/bin/run.js'],
    [
      'bunx of Bun 1.5',
      '/Users/me/.bun/install/cache/.bunx-501/@shopify/cli@latest/node_modules/@shopify/cli/bin/run.js',
    ],
    [
      'bunx of Bun 1.5 in a custom cache folder',
      '/home/me/caches/js-packages/.bunx-1000/@shopify/cli@latest/node_modules/@shopify/cli/bin/run.js',
    ],
    [
      "pnpm 11 dlx, which runs the package from pnpm's store",
      '/Users/me/Library/pnpm/store/v11/links/@shopify/cli/5.2.0/bebffa8aab1fe246/node_modules/@shopify/cli/bin/run.js',
    ],
    [
      'npx on Windows',
      'C:\\Users\\me\\AppData\\Local\\npm-cache\\_npx\\9dfaefb6\\node_modules\\@shopify\\cli\\bin\\run.js',
    ],
  ])('returns true for a CLI that %s installed', (_runner, scriptPath) => {
    expect(runsFromPackageRunner(scriptPath)).toBe(true)
  })

  test.each([
    ['a global npm installation', '/usr/local/lib/node_modules/@shopify/cli/bin/run.js'],
    ['a global pnpm installation', '/Users/me/Library/pnpm/global/5/node_modules/@shopify/cli/bin/run.js'],
    ['a project dependency', '/Users/me/my-theme/node_modules/.bin/shopify'],
    [
      "a global installation of pnpm 11, whose script runs from a link outside pnpm's store",
      '/Users/me/Library/pnpm/global/v11/62e6c95808c1466d/node_modules/@shopify/cli/bin/run.js',
    ],
    ['a global installation in a folder named dlx', '/Users/me/dlx/lib/node_modules/@shopify/cli/bin/run.js'],
    ['a global installation in a folder named dlx-2024', '/home/me/dlx-2024/lib/node_modules/@shopify/cli/bin/run.js'],
    [
      'a global installation in a folder named bunx-tools',
      '/home/me/bunx-tools/lib/node_modules/@shopify/cli/bin/run.js',
    ],
    [
      'a global installation in a folder named .bunx-tools',
      '/home/me/.bunx-tools/lib/node_modules/@shopify/cli/bin/run.js',
    ],
    ['a global installation in a folder named _npx', '/home/me/_npx/lib/node_modules/@shopify/cli/bin/run.js'],
  ])('returns false for %s', (_installation, scriptPath) => {
    expect(runsFromPackageRunner(scriptPath)).toBe(false)
  })
})

describe('pathNamesPackageManager', () => {
  test.each<[PackageManagerName, string, string]>([
    ['pnpm', "pnpm's home folder", '/Users/me/Library/pnpm/global/5/node_modules/@shopify/cli/bin/run.js'],
    [
      'pnpm',
      'the store of pnpm 10 and earlier',
      '/home/me/tools/global/5/.pnpm/@shopify+cli@5.2.0/node_modules/@shopify/cli',
    ],
    [
      'pnpm',
      'the store of pnpm 11 and later',
      '/home/me/tools/store/v11/links/@shopify/cli/5.2.0/1a2b/node_modules/@shopify/cli',
    ],
    ['pnpm', "pnpm's home folder on Windows", 'C:\\Users\\me\\AppData\\Local\\pnpm\\shopify.cmd'],
    [
      'pnpm',
      "pnpm 11's store in a folder named .pnpm-store",
      '/home/me/.pnpm-store/v11/links/@/shopify-cli-wrapper/1.0.0/bebffa8a/node_modules/shopify-cli-wrapper/bin/run.js',
    ],
    [
      'pnpm',
      "pnpm 11's store in a folder of another name",
      '/srv/caches/packages/v11/links/@shopify/cli/5.2.0/bebffa8a/node_modules/@shopify/cli/bin/run.js',
    ],
    ['yarn', "Yarn's links", '/Users/me/.yarn/bin/shopify'],
    ['yarn', "Yarn's global folder", '/Users/me/.config/yarn/global/node_modules/@shopify/cli/bin/run.js'],
    ['yarn', "Yarn's global folder on Windows", 'C:\\Users\\me\\AppData\\Local\\Yarn\\Data\\global\\node_modules'],
    ['bun', "Bun's links", '/Users/me/.bun/bin/shopify'],
    ['bun', "Bun's global folder in a folder of another name", '/opt/tools/b/install/global/node_modules/@shopify/cli'],
  ])('finds %s in %s', (packageManager, _case, path) => {
    expect(pathNamesPackageManager(path, packageManager)).toBe(true)
  })

  test.each<[PackageManagerName, string, string]>([
    ['bun', 'a home folder named ubuntu', '/home/ubuntu/.nvm/versions/node/v24.5.0/bin/shopify'],
    ['pnpm', 'a folder whose name holds pnpm', '/home/me/pnpm-tools/lib/node_modules/@shopify/cli/bin/run.js'],
    ['yarn', 'a home folder whose name holds yarn', '/home/yarnold/.nvm/versions/node/v24.5.0/bin/shopify'],
    ['pnpm', 'folders named like the ones of a store', '/home/me/v2/links/node_modules/@shopify/cli/bin/run.js'],
  ])("doesn't find %s in %s", (packageManager, _case, path) => {
    expect(pathNamesPackageManager(path, packageManager)).toBe(false)
  })
})

describe('nearestDirectoryDeclaring', () => {
  async function writePackageJson(directory: string, content: object) {
    await mkdir(directory)
    await writeFile(joinPath(directory, 'package.json'), JSON.stringify(content))
  }

  test('returns the workspace member that declares the dependency when the root does not', async () => {
    await inTemporaryDirectory(async (workspace) => {
      const member = joinPath(workspace, 'packages', 'my-theme')
      await writePackageJson(workspace, {workspaces: ['packages/*']})
      await writePackageJson(member, {devDependencies: {'@shopify/cli': '^5.0.0'}})

      await expect(nearestDirectoryDeclaring('@shopify/cli', joinPath(member, 'sections'), workspace)).resolves.toBe(
        member,
      )
    })
  })

  test('returns the workspace root when only the root declares the dependency', async () => {
    await inTemporaryDirectory(async (workspace) => {
      const member = joinPath(workspace, 'packages', 'my-theme')
      await writePackageJson(workspace, {dependencies: {'@shopify/cli': '^5.0.0'}})
      await writePackageJson(member, {devDependencies: {prettier: '^3.0.0'}})

      await expect(nearestDirectoryDeclaring('@shopify/cli', member, workspace)).resolves.toBe(workspace)
    })
  })

  test('looks no higher than the project folder', async () => {
    await inTemporaryDirectory(async (parent) => {
      const project = joinPath(parent, 'my-theme')
      await writePackageJson(parent, {dependencies: {'@shopify/cli': '^5.0.0'}})
      await writePackageJson(project, {})

      await expect(nearestDirectoryDeclaring('@shopify/cli', project, project)).resolves.toBeUndefined()
    })
  })
})

describe('the patterns of package managers and package runners', () => {
  test('keep no state between the paths that they test', () => {
    const patterns = [packageRunnerPattern, pnpmStorePattern, ...Object.values(packageManagerFolders)]

    expect(patterns.filter((pattern) => pattern.global || pattern.sticky)).toStrictEqual([])
  })

  test.each(Object.keys(packageManagerFolders))(
    "don't take a folder whose name only holds %s for one of its folders",
    (name) => {
      const packageManager = name as PackageManagerName

      expect(pathNamesPackageManager(`/home/me/my${name}tools/lib/node_modules/@shopify/cli`, packageManager)).toBe(
        false,
      )
      expect(pathNamesPackageManager(`/home/me/${name}/lib/node_modules/@shopify/cli`, packageManager)).toBe(true)
    },
  )
})
