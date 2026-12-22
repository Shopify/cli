import {setupHTTPServer} from './server.js'
import {ExtensionsPayloadStore} from './payload/store.js'
import {testUIExtension} from '../../../models/app/app.test-data.js'
import {ExtensionInstance} from '../../../models/extensions/extension-instance.js'
import {describe, expect, test} from 'vitest'
import {inTemporaryDirectory, mkdir, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {Writable} from 'stream'
import {AddressInfo} from 'net'
import {Server} from 'http'

const SERVER_KEY = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const PAYLOAD = {app: {apiKey: 'test-api-key'}, extensions: []}

// `app dev` builds every extension into this folder of the app directory.
function devBundlePath(appDirectory: string) {
  return joinPath(appDirectory, '.shopify', 'dev-bundle')
}

async function withServer(extension: ExtensionInstance, run: (origin: string) => Promise<void>) {
  const devOptions = {
    port: 0,
    url: 'https://my-tunnel.example.com',
    extensionServerKey: SERVER_KEY,
    appWatcher: {buildOutputPath: devBundlePath(extension.directory)},
    stdout: new Writable({write: (_chunk, _encoding, done) => done()}),
  }
  const payloadStore = {
    getRawPayload: () => PAYLOAD,
    getAssetResolver: () => undefined,
  } as unknown as ExtensionsPayloadStore

  const server: Server = setupHTTPServer({
    devOptions: devOptions as unknown as Parameters<typeof setupHTTPServer>[0]['devOptions'],
    payloadStore,
    getExtensions: () => [extension],
  })
  try {
    if (!server.listening) await new Promise((resolve) => server.once('listening', resolve))
    const {port} = server.address() as AddressInfo
    await run(`http://localhost:${port}`)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

async function withBuiltExtension(run: (extension: ExtensionInstance) => Promise<void>) {
  await inTemporaryDirectory(async (tmpDir) => {
    const extension = await testUIExtension({directory: tmpDir})
    extension.outputPath = extension.getOutputPathForDirectory(devBundlePath(tmpDir))
    const outputDir = dirname(extension.outputPath)
    await mkdir(outputDir)
    await writeFile(joinPath(outputDir, extension.outputFileName), 'compiled bundle content')
    await run(extension)
  })
}

async function fetchStatusAndBody(url: string) {
  const response = await fetch(url, {redirect: 'manual'})
  return {status: response.status, body: await response.text()}
}

describe('setupHTTPServer()', () => {
  test('serves the payload and the assets under the server key', async () => {
    await withBuiltExtension(async (extension) => {
      await withServer(extension, async (origin) => {
        const payloadResponse = await fetch(`${origin}/extensions/${SERVER_KEY}`)
        expect(payloadResponse.status).toBe(200)
        await expect(payloadResponse.json()).resolves.toEqual(PAYLOAD)

        const assetResponse = await fetch(
          `${origin}/extensions/${SERVER_KEY}/${extension.devUUID}/assets/${extension.outputFileName}`,
        )
        expect(assetResponse.status).toBe(200)
        await expect(assetResponse.text()).resolves.toBe('compiled bundle content')
      })
    })
  })

  test('answers 404 to every path without the server key', async () => {
    await withBuiltExtension(async (extension) => {
      await withServer(extension, async (origin) => {
        const paths = [
          '/',
          '/extensions',
          '/extensions/',
          '/extensions/dev-console',
          `/extensions/${extension.devUUID}`,
          `/extensions/${extension.devUUID}/assets/${extension.outputFileName}`,
        ]
        const responses = await Promise.all(paths.map((path) => fetchStatusAndBody(`${origin}${path}`)))

        expect(responses).toEqual(paths.map(() => ({status: 404, body: expect.not.stringContaining('test-api-key')})))
      })
    })
  })

  test('answers 404 to a key that is not the server key', async () => {
    await withBuiltExtension(async (extension) => {
      await withServer(extension, async (origin) => {
        const otherKey = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
        const paths = [
          `/extensions/${otherKey}`,
          `/extensions/${otherKey}/${extension.devUUID}/assets/${extension.outputFileName}`,
          `/extensions/dev-console/${otherKey}`,
        ]
        const responses = await Promise.all(paths.map((path) => fetchStatusAndBody(`${origin}${path}`)))

        expect(responses.map(({status}) => status)).toEqual(paths.map(() => 404))
      })
    })
  })

  test('redirects the dev console URL of the server key to the payload', async () => {
    await withBuiltExtension(async (extension) => {
      await withServer(extension, async (origin) => {
        const response = await fetch(`${origin}/extensions/dev-console/${SERVER_KEY}`, {redirect: 'manual'})
        expect(response.status).toBe(307)
        expect(response.headers.get('location')).toBe(`/extensions/${SERVER_KEY}`)
      })
    })
  })
})
