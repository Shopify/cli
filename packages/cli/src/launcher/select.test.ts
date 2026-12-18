import {installedCopies, installedOnlyReason} from './select.js'
import {quarantine} from './installs.js'
import {inSharedTemporaryDirectory, writeInstalledCopy, writePointer} from './testing/installed-copies.js'
import {inTemporaryDirectory, mkdir, removeFile, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'
import {chmodSync, symlinkSync} from 'node:fs'

const globalLauncher = '/Users/dev/.nvm/versions/node/v24.5.0/lib/node_modules/@shopify/cli/bin/run.js'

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
})

describe('installedCopies', () => {
  const nodeVersion = '24.5.0'

  test('returns the current copy and then the previous one, when both are newer than the installed version', async () => {
    await inTemporaryDirectory(async (platformDirectory) => {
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
    await inTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      expect(installedCopies({platformDirectory, installedVersion: '5.5.0', nodeVersion})).toStrictEqual([])
      expect(installedCopies({platformDirectory, installedVersion: '5.4.1', nodeVersion})).toStrictEqual([])
    })
  })

  test("reads the installed version's major only", async () => {
    await inTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})
      await writePointer(platformDirectory, 4, {schema: 1, version: '5.4.1'})

      expect(installedCopies({platformDirectory, installedVersion: '4.9.6', nodeVersion})).toStrictEqual([])
    })
  })

  test('returns nothing without a pointer', async () => {
    await inTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1')

      expect(installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})).toStrictEqual([])
    })
  })

  test('skips a copy whose Node range excludes the running Node', async () => {
    await inTemporaryDirectory(async (platformDirectory) => {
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

  test.skipIf(process.platform === 'win32')('ignores copies that other users could change', async () => {
    await inSharedTemporaryDirectory(async (directory) => {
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
  })

  test.skipIf(process.platform === 'win32')('returns copies in the real path of a linked folder', async () => {
    await inTemporaryDirectory(async (directory) => {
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
    await inTemporaryDirectory(async (platformDirectory) => {
      const quarantined = await writeInstalledCopy(platformDirectory, '5.4.1')
      await writeInstalledCopy(platformDirectory, '5.4.0')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})
      quarantine(quarantined, new Error('boom'))

      const copies = installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})

      expect(copies.map((copy) => copy.version)).toStrictEqual(['5.4.0'])
    })
  })

  test('skips an incomplete copy', async () => {
    await inTemporaryDirectory(async (platformDirectory) => {
      const withoutRecord = await writeInstalledCopy(platformDirectory, '5.4.1')
      await removeFile(joinPath(withoutRecord, 'install.json'))
      await writeInstalledCopy(platformDirectory, '5.4.0', {launcherSource: null})
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.0'})

      expect(installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})).toStrictEqual([])
    })
  })

  test('skips a copy whose record names another version', async () => {
    await inTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1', {record: {schema: 1, version: '5.4.0'}})
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1'})

      expect(installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion})).toStrictEqual([])
    })
  })

  test('returns a version that the pointer names twice once', async () => {
    await inTemporaryDirectory(async (platformDirectory) => {
      await writeInstalledCopy(platformDirectory, '5.4.1')
      await writePointer(platformDirectory, 5, {schema: 1, version: '5.4.1', previous: '5.4.1'})

      expect(
        installedCopies({platformDirectory, installedVersion: '5.2.0', nodeVersion}).map((copy) => copy.version),
      ).toStrictEqual(['5.4.1'])
    })
  })
})
