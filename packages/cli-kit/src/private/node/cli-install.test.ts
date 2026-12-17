import {dependencyProjectDirectory, nearestDirectoryDeclaring, runsFromPackageRunner} from './cli-install.js'
import {inTemporaryDirectory, mkdir, writeFile} from '../../public/node/fs.js'
import {joinPath} from '../../public/node/path.js'
import {describe, expect, test} from 'vitest'

describe('dependencyProjectDirectory', () => {
  test('returns the project of a CLI that npm installed as a dependency', () => {
    expect(dependencyProjectDirectory('/Users/me/my-theme/node_modules/.bin/shopify')).toBe('/Users/me/my-theme')
  })

  test('returns the project of a CLI that pnpm installed as a dependency', () => {
    const scriptPath = '/Users/me/my-theme/node_modules/.pnpm/@shopify+cli@5.2.0/node_modules/@shopify/cli/bin/run.js'

    expect(dependencyProjectDirectory(scriptPath)).toBe('/Users/me/my-theme')
  })

  test('returns the project of a CLI that runs from a Windows path', () => {
    const scriptPath = 'C:\\Users\\me\\my-theme\\node_modules\\@shopify\\cli\\bin\\run.js'

    expect(dependencyProjectDirectory(scriptPath)).toBe('C:/Users/me/my-theme')
  })

  test('returns the installation folder of a global CLI that runs from its own node_modules', () => {
    expect(dependencyProjectDirectory('/usr/local/lib/node_modules/@shopify/cli/bin/run.js')).toBe('/usr/local/lib')
  })

  test('returns undefined for a CLI that runs from outside a node_modules folder', () => {
    expect(dependencyProjectDirectory('/usr/local/bin/shopify')).toBeUndefined()
  })
})

describe('runsFromPackageRunner', () => {
  test.each([
    ['npx', '/Users/me/.npm/_npx/9dfaefb6dc6ac94c/node_modules/.bin/shopify'],
    [
      'pnpm dlx',
      '/Users/me/Library/Caches/pnpm/dlx/837bafc490a4e33b/1a27acc9c22-d03/node_modules/@shopify/cli/bin/run.js',
    ],
    ['an older pnpm dlx', '/tmp/dlx-4242/node_modules/.bin/shopify'],
    ['yarn dlx', '/tmp/xfs-1a2b3c4d/dlx-4242/node_modules/@shopify/cli/bin/run.js'],
    ['bunx', '/tmp/bunx-501-@shopify/cli@latest/node_modules/@shopify/cli/bin/run.js'],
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
  ])('returns false for %s', (_installation, scriptPath) => {
    expect(runsFromPackageRunner(scriptPath)).toBe(false)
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
