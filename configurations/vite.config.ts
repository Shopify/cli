import * as path from 'pathe'
import {configDefaults, defineConfig} from 'vitest/config'
import type {AliasOptions} from 'vite'

const TIMEOUTS = {
  normal: 5000,
  windows: 13000,
  macos: 13000,
  // CI machines can run the suite several times slower than a developer machine.
  ci: 20000,
  debug: 180000,
}

interface ConfigOptions {
  poolStrategy: 'threads' | 'forks'
}

export default function config(packagePath: string, {poolStrategy}: ConfigOptions = {poolStrategy: 'threads'}) {
  // always treat environment as one that doesn't support hyperlinks -- otherwise assertions are hard to keep consistent
  process.env.FORCE_HYPERLINK = '0'
  process.env.FORCE_COLOR = '1'

  let testTimeout = TIMEOUTS.normal
  if (process.env.VITEST_SKIP_TIMEOUT === '1') {
    testTimeout = TIMEOUTS.debug
  } else if (process.env.RUNNER_OS === 'Windows') {
    testTimeout = TIMEOUTS.windows
  } else if (process.env.RUNNER_OS === 'macOS') {
    testTimeout = TIMEOUTS.macos
  } else if (process.env.CI) {
    testTimeout = TIMEOUTS.ci
  }

  return defineConfig({
    define: {
      'process.env.SHOPIFY_UNIT_TEST': '"1"',
      'process.env.FORCE_HYPERLINK': '"0"',
      'process.env.FORCE_COLOR': '"1"',
    },
    resolve: {
      alias: aliases(packagePath) as AliasOptions,
    },
    test: {
      testTimeout,
      clearMocks: true,
      mockReset: true, // Note: In Vitest 3.0, mockReset restores the original implementation
      setupFiles: [path.join(__dirname, './vitest/setup.js')],
      exclude: [...configDefaults.exclude, '**/dist/**'],
      reporters: process.env.CI ? ['basic'] : ['verbose', 'hanging-process'],
      pool: poolStrategy,
      coverage: {
        provider: 'istanbul',
        include: ['**/src/**'],
        all: true,
        reporter: ['text', 'json', 'lcov'],
        exclude: ['**/src/**/vendor/**'],
      },
      sequence: {
        hooks: 'list',
      },
      fakeTimers: {
        toFake: [
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
          'Date',
        ],
      },
    },
  })
}

export const aliases = (packagePath: string) => {
  return [
    {
      find: /@shopify\/cli-kit\/(.+)/,
      replacement: (importedModule: string) => {
        return path.join(packagePath, `../cli-kit/src/public/${importedModule.replace('@shopify/cli-kit/', '')}`)
      },
    },
    {find: '@shopify/cli-kit', replacement: path.join(packagePath, '../cli-kit/src/index')},
    {
      find: /@shopify\/theme\/(.+)/,
      replacement: (importedModule: string) => {
        return path.join(packagePath, `../theme/src/${importedModule.replace('@shopify/theme/', '')}`)
      },
    },
    {find: '@shopify/theme', replacement: path.join(packagePath, '../theme/src/index')},
    {find: '@shopify/organizations', replacement: path.join(packagePath, '../organizations/src/index')},
    {find: '@shopify/store', replacement: path.join(packagePath, '../store/src/index')},
    {find: '@shopify/plugin-did-you-mean', replacement: path.join(packagePath, '../plugin-did-you-mean/src/index')},
  ]
}
