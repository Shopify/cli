import {loadPartOfCLI} from './running-copy.js'
import {publishLaunchContext} from './launch-context.js'
import {cliPackageDirectory, isQuarantined, versionDirectory} from './installs.js'
import {writeInstalledCopy} from './testing/installed-copies.js'
import {inTemporaryDirectory} from '@shopify/cli-kit/node/fs'
import {describe, expect, test} from 'vitest'
import type {LaunchContext} from '../launcher.js'

const launchContextKey = Symbol.for('shopify.cli.launch-context')

async function withLaunch(context: LaunchContext | undefined, run: () => Promise<void>) {
  if (context) publishLaunchContext(context)
  try {
    await run()
  } finally {
    delete (globalThis as {[key: symbol]: unknown})[launchContextKey]
  }
}

function launchOf(selected: LaunchContext['selected']): LaunchContext {
  return {schema: 1, installed: {version: '5.2.0', directory: '/global/lib/node_modules/@shopify/cli'}, selected}
}

const loadFailure = () => Promise.reject(Object.assign(new Error('Cannot find module'), {code: 'ERR_MODULE_NOT_FOUND'}))

describe('loadPartOfCLI', () => {
  test('returns what it loads', async () => {
    await expect(loadPartOfCLI(async () => 'command')).resolves.toBe('command')
  })

  test('quarantines a copy that fails to load a part, so that the next launch runs another version', async () => {
    await inTemporaryDirectory(async (platformDirectory) => {
      const versionFolder = await writeInstalledCopy(platformDirectory, '5.4.1')
      await withLaunch(
        launchOf({version: '5.4.1', directory: cliPackageDirectory(versionFolder), source: 'copy'}),
        async () => {
          await expect(loadPartOfCLI(loadFailure)).rejects.toThrow(
            "Shopify CLI 5.4.1 couldn't load this command, because some of its files are missing or damaged.",
          )
          expect(isQuarantined(versionDirectory(platformDirectory, '5.4.1'))).toBe(true)
        },
      )
    })
  })

  test('rethrows the error of the installed version, or without a launcher', async () => {
    await withLaunch(
      launchOf({version: '5.2.0', directory: '/global/lib/node_modules/@shopify/cli', source: 'installed'}),
      async () => {
        await expect(loadPartOfCLI(loadFailure)).rejects.toThrow('Cannot find module')
      },
    )
    await withLaunch(undefined, async () => {
      await expect(loadPartOfCLI(loadFailure)).rejects.toThrow('Cannot find module')
    })
  })
})
