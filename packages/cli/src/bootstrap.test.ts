import {describe, expect, test, vi} from 'vitest'
import type {LaunchContext} from './launcher.js'

vi.mock('global-agent')

const context: LaunchContext = {
  schema: 1,
  installed: {version: '5.2.0', directory: '/cli'},
  selected: {version: '5.2.0', directory: '/cli', source: 'installed'},
}

/**
 * Loads a fresh copy of the launcher and the bootstrap with the given modules mocked. When `callback` is done, it
 * removes the mocks and the process listeners that the bootstrap adds, and puts back the globals that prepareCLI sets.
 */
async function withFreshLauncher(
  mocks: {[path: string]: () => object},
  callback: (launcher: typeof import('./launcher.js')) => Promise<void>,
) {
  const processEvents: NodeJS.EventEmitter = process
  const events = ['uncaughtException', 'SIGINT', 'SIGTERM', 'SIGQUIT']
  const listenersBefore = events.map((event) => [event, processEvents.listeners(event)] as const)
  const globalsBefore = ['require', '__filename', '__dirname'].map(
    (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  )
  for (const [path, factory] of Object.entries(mocks)) vi.doMock(path, factory)
  vi.resetModules()
  try {
    await callback(await import('./launcher.js'))
  } finally {
    for (const path of Object.keys(mocks)) vi.doUnmock(path)
    for (const [event, before] of listenersBefore) {
      for (const listener of processEvents.listeners(event)) {
        if (!before.includes(listener)) processEvents.removeListener(event, listener as (...args: unknown[]) => void)
      }
    }
    for (const [name, descriptor] of globalsBefore) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else Reflect.deleteProperty(globalThis, name)
    }
  }
}

describe('prepareCLI', () => {
  test('fails when a module that starts the CLI is missing, before the command runs', async () => {
    const mocks = {
      '@shopify/cli-kit/node/custom-oclif-loader': () => {
        throw new Error('Cannot find module chunk-ABCDEF.js')
      },
    }

    await withFreshLauncher(mocks, async ({prepareCLI}) => {
      // Vitest wraps the error of a mocked module that fails to load.
      await expect(prepareCLI(context)).rejects.toHaveProperty('cause.message', 'Cannot find module chunk-ABCDEF.js')
    })
  })

  test('fails when the command manifest is damaged, before the command runs', async () => {
    const mocks = {
      './command-registry.js': () => ({
        loadCommand: vi.fn(),
        getManifestCommands: () => {
          throw new SyntaxError('Unexpected end of JSON input')
        },
      }),
    }

    await withFreshLauncher(mocks, async ({prepareCLI}) => {
      await expect(prepareCLI(context)).rejects.toThrow('Unexpected end of JSON input')
    })
  })

  test('sets up the environment before it loads the modules that start the CLI', async () => {
    let debugWhenLoaded: string | undefined
    const mocks = {
      '@shopify/cli-kit/node/custom-oclif-loader': () => {
        debugWhenLoaded = process.env.DEBUG
        return {ShopifyConfig: vi.fn()}
      },
    }
    vi.stubEnv('DEBUG', undefined)
    const argv = process.argv
    process.argv = [...argv, '--verbose']

    try {
      await withFreshLauncher(mocks, async ({prepareCLI}) => {
        await prepareCLI(context)
      })
    } finally {
      process.argv = argv
      vi.unstubAllEnvs()
    }

    expect(debugWhenLoaded).toBe('*')
  })
})
