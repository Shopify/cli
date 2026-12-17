import ImportCustomDataDefinitions from './custom-data-definitions.js'
import {importCustomDataDefinitionsJsonOutputSchema} from '../../../services/generate/shop-import/declarative-definitions/types.js'
import {linkedAppContext} from '../../../services/app-context.js'
import {storeContext} from '../../../services/store-context.js'
import {adminAsAppRequestDoc} from '../../../api/admin-as-app.js'
import {MetafieldDefinitions} from '../../../api/graphql/admin/generated/metafield_definitions.js'
import {MetaobjectDefinitions} from '../../../api/graphql/admin/generated/metaobject_definitions.js'
import {testAppLinked, testOrganizationApp, testOrganizationStore} from '../../../models/app/app.test-data.js'
import {Config} from '@oclif/core'
import {afterEach, expect, test, vi} from 'vitest'
import {inTemporaryDirectory, readFile, writeFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {withCapturedStandardStreams} from '@shopify/cli-kit/node/testing/output'
import {runWithCommandEventsForCommand} from '@shopify/cli-kit/node/command-events'
import {ensureAuthenticatedAdminAsApp} from '@shopify/cli-kit/node/session'
import {unstyled} from '@shopify/cli-kit/node/output'
import {AbortError, handler} from '@shopify/cli-kit/node/error'
import {Console} from 'node:console'

vi.mock('../../../services/app-context.js')
vi.mock('../../../services/store-context.js')
vi.mock('../../../api/admin-as-app.js')
vi.mock('@shopify/cli-kit/node/session')

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const toml =
  '# namespace: $app key: color owner_type: PRODUCT\n[product.metafields.app.color]\ntype = "single_line_text_field"\n'

test.each([{metafieldCount: -1}, {storeDomain: 123}, {skippedSections: [{type: 'unknown'}]}])(
  'rejects invalid public fields: %j',
  (fields) => {
    expect(() =>
      importCustomDataDefinitionsJsonOutputSchema.validate({
        status: 'success',
        storeDomain: 'test-shop.myshopify.com',
        metafieldCount: 0,
        metaobjectCount: 0,
        toml: '',
        skippedSections: [],
        ...fields,
      }),
    ).toThrow()
  },
)

async function withApp(run: (directory: string) => Promise<void>) {
  // Ink uses the Console constructor, which Vitest's console replacement does not provide.
  vi.stubGlobal('console', {...globalThis.console, Console})
  await inTemporaryDirectory(async (directory) => {
    const configurationPath = joinPath(directory, 'shopify.app.toml')
    const configuration = 'name = "Test app"\nclient_id = "test-client-id"\n'
    await writeFile(configurationPath, configuration)
    const app = testAppLinked({directory, configPath: configurationPath})
    const remoteApp = testOrganizationApp()
    vi.mocked(linkedAppContext).mockResolvedValue({app, remoteApp} as Awaited<ReturnType<typeof linkedAppContext>>)
    vi.mocked(storeContext).mockResolvedValue(testOrganizationStore({shopDomain: 'test-shop.myshopify.com'}))
    vi.mocked(ensureAuthenticatedAdminAsApp).mockResolvedValue({
      storeFqdn: 'test-shop.myshopify.com',
      token: 'test-token',
    })
    vi.mocked(adminAsAppRequestDoc).mockImplementation(async ({query, variables}) => {
      if (query === MetafieldDefinitions) {
        return {
          metafieldDefinitions: {
            pageInfo: {hasNextPage: false, endCursor: null},
            nodes:
              variables?.ownerType === 'PRODUCT'
                ? [
                    {
                      key: 'color',
                      name: 'color',
                      namespace: 'app--123456',
                      type: {name: 'single_line_text_field'},
                      access: {admin: 'MERCHANT_READ', storefront: 'NONE', customerAccount: 'NONE'},
                      capabilities: {adminFilterable: {enabled: false}},
                      validations: [],
                    },
                  ]
                : [],
          },
        }
      }
      return {metaobjectDefinitions: {pageInfo: {hasNextPage: false, endCursor: null}, nodes: []}}
    })
    await run(directory)
    await expect(readFile(configurationPath)).resolves.toBe(configuration)
  })
}

async function runCommand(directory: string, argv: string[]) {
  const args = ['--path', directory, ...argv]
  const command = new ImportCustomDataDefinitions(args, await Config.load())
  return runWithCommandEventsForCommand(args, () => command.run())
}

test.each([
  {storeFqdn: 'test-shop.myshopify.com', storeDomain: 'test-shop.myshopify.com'},
  {storeFqdn: 'test-shop.myshopify.io', storeDomain: null},
])('writes one JSON document for $storeFqdn without changing the local TOML', async ({storeFqdn, storeDomain}) => {
  await withApp(async (directory) => {
    vi.mocked(ensureAuthenticatedAdminAsApp).mockResolvedValue({storeFqdn, token: 'test-token'})
    await withCapturedStandardStreams(async ({stdout, stderr}) => {
      await runCommand(directory, ['--json', '--store', 'test-shop'])
      expect(JSON.parse(stdout())).toEqual({
        status: 'success',
        storeDomain,
        metafieldCount: 1,
        metaobjectCount: 0,
        toml,
        skippedSections: [],
      })
      const events = stderr()
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
      expect(events).toEqual(expect.arrayContaining([expect.objectContaining({type: 'progress', status: 'completed'})]))
      expect(events.every((event) => event.type === 'progress')).toBe(true)
      expect(stderr()).not.toContain('Conversion to TOML complete')
    })
  })
})

test('writes the display thumbnail of a metaobject definition in the JSON TOML', async () => {
  await withApp(async (directory) => {
    vi.mocked(adminAsAppRequestDoc).mockImplementation(async ({query}) => {
      if (query === MetafieldDefinitions) {
        return {metafieldDefinitions: {pageInfo: {hasNextPage: false, endCursor: null}, nodes: []}}
      }
      if (query === MetaobjectDefinitions) {
        return {
          metaobjectDefinitions: {
            pageInfo: {hasNextPage: false, endCursor: null},
            nodes: [
              {
                type: 'app--123456--book',
                name: 'book',
                access: {admin: 'MERCHANT_READ', storefront: 'NONE'},
                capabilities: {
                  publishable: {enabled: false},
                  translatable: {enabled: false},
                },
                displayNameKey: 'title',
                displayThumbnailKey: 'cover_image',
                fieldDefinitions: [
                  {
                    key: 'title',
                    name: 'title',
                    required: false,
                    type: {category: 'string', name: 'single_line_text_field'},
                    validations: [],
                  },
                  {
                    key: 'cover_image',
                    name: 'cover_image',
                    required: false,
                    type: {category: 'file', name: 'file_reference'},
                    validations: [{name: 'file_type_options', value: '["Image"]'}],
                  },
                ],
              },
            ],
          },
        }
      }
      return {}
    })
    await withCapturedStandardStreams(async ({stdout}) => {
      await runCommand(directory, ['--json', '--include-existing'])
      expect(JSON.parse(stdout())).toMatchObject({
        metafieldCount: 0,
        metaobjectCount: 1,
        toml: [
          '# type: $app:book',
          '[metaobjects.app.book]',
          'display_name_field = "title"',
          'display_thumbnail_field = "cover_image"',
          '',
          '[metaobjects.app.book.fields]',
          'title = "single_line_text_field"',
          '',
          '[metaobjects.app.book.fields.cover_image]',
          'type = "file_reference"',
          '',
          '[metaobjects.app.book.fields.cover_image.validations]',
          'file_type_options = ["Image"]',
          '',
        ].join('\n'),
      })
    })
  })
})

test.each([false, true])('distinguishes an empty conversion from denied scope: %s', async (scopeDenied) => {
  await withApp(async (directory) => {
    vi.mocked(adminAsAppRequestDoc).mockImplementation(async ({query, variables}) => {
      if (scopeDenied && query === MetafieldDefinitions && variables?.ownerType === 'PRODUCT') {
        throw new Error('ACCESS_DENIED: Missing access scope')
      }
      return {
        [query === MetafieldDefinitions ? 'metafieldDefinitions' : 'metaobjectDefinitions']: {
          pageInfo: {hasNextPage: false, endCursor: null},
          nodes: [],
        },
      }
    })
    await withCapturedStandardStreams(async ({stdout}) => {
      await runCommand(directory, ['--json'])
      expect(JSON.parse(stdout())).toMatchObject({
        metafieldCount: 0,
        metaobjectCount: 0,
        toml: '',
        skippedSections: scopeDenied ? [{type: 'metafields', ownerType: 'PRODUCT'}] : [],
      })
    })
  })
})

test('keeps the existing conversion summary and native TOML on stderr in text mode', async () => {
  await withApp(async (directory) => {
    vi.mocked(ensureAuthenticatedAdminAsApp).mockResolvedValue({
      storeFqdn: 'test-shop.myshopify.io',
      token: 'test-token',
    })
    await withCapturedStandardStreams(async ({stdout, stderr}) => {
      await runCommand(directory, [])
      expect(stdout()).toBe('')
      const text = unstyled(stderr())
      expect(text).toContain('Conversion to TOML complete.')
      expect(text).toContain('1 metafields and 0 metaobjects')
      expect(text).toContain('test-shop.myshopify.io')
      expect(text).toContain(toml)
    })
  })
})

test('preserves a transport failure without printing a success result', async () => {
  await withApp(async (directory) => {
    vi.mocked(adminAsAppRequestDoc).mockRejectedValue(new AbortError('Definition request failed'))
    await withCapturedStandardStreams(async ({stdout, stderr}) => {
      const error = await runCommand(directory, ['--json']).catch((failure: AbortError) => failure)
      expect(error).toBeInstanceOf(AbortError)
      expect(stdout()).toBe('')
      vi.stubEnv('SHOPIFY_FLAG_JSON', '1')
      await runWithCommandEventsForCommand(['--json'], () => handler(error as AbortError))
      expect(JSON.parse(stdout())).toMatchObject({error: {type: 'abort', message: 'Definition request failed'}})
      expect(
        stderr()
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line)),
      ).toEqual(expect.arrayContaining([expect.objectContaining({type: 'progress', status: 'failed'})]))
    })
  })
})
