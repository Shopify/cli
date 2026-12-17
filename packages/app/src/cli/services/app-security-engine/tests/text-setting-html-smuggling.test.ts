import {isolateGitConfig} from './git-test-helpers.js'
import {scanAppDirectory} from './scan-directory.js'
import {loadChecks} from '../checks/index.js'
import {EMBEDDED_CHECK_SOURCES} from '../checks/embedded.js'
import {getRegistry} from '../registry/index.js'
import {CHECK_DOCS_BASE_URL, RULE_CATALOG} from '../rules/catalog.js'
import {copyDirectoryContents, inTemporaryDirectory, readFile} from '@shopify/cli-kit/node/fs'
import {joinPath, moduleDirectory} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'

const checkId = 'TEXT_SETTING_HTML_SMUGGLING'
const testsDirectory = moduleDirectory(import.meta.url)
const fixturesDirectory = joinPath(testsDirectory, 'fixtures', 'text-setting-html-smuggling')

describe('TEXT_SETTING_HTML_SMUGGLING', () => {
  test('is a high-severity agent check that covers custom code settings, with its docs page and best practice', () => {
    expect(RULE_CATALOG.find((entry) => entry.id === checkId)).toMatchObject({
      title: 'Setting may render unsafe HTML or serve user-written code',
      severity: 'high',
      docsUrl: `${CHECK_DOCS_BASE_URL}/text-setting-html-smuggling`,
      guide: 'https://shopify.dev/docs/apps/build/security/storefront/dont-serve-user-written-code',
    })
    expect(getRegistry().filter((entry) => entry.id === checkId)).toEqual([
      expect.objectContaining({kind: 'agent', status: 'active', severity: 'high', version: 4}),
    ])
  })

  test('embeds its instructions from its markdown file', async () => {
    const source = await readFile(joinPath(testsDirectory, '..', 'checks', `${checkId}.md`))

    expect(EMBEDDED_CHECK_SOURCES).toContain(source)
    expect(loadChecks().get(checkId)).toMatchObject({version: 4, severity: 'high', precedence: 'union'})
  })

  test('keeps unsafe rendering, asks for custom code settings with their storefront and write paths, and leaves out the false positives', () => {
    const prompt = loadChecks().get(checkId)!.prompt

    expect(prompt).toContain('render html: shop_setting.header_text')
    expect(prompt).toContain('### Custom code settings')
    expect(prompt).toContain('Do not report these as custom code settings.')
    expect(prompt).toContain('{{ app.metafields.settings.custom_js }}')
    expect(prompt).toContain('an app proxy response')
    expect(prompt).toContain('a script endpoint')
    expect(prompt).toContain('a Storefront API value')
    expect(prompt).toContain('The write runs with only an offline access token.')
    expect(prompt).toContain('No check limits the write to the store owner.')
    expect(prompt).toContain('No audit record of the change.')
    expect(prompt).toContain('A custom CSS setting alone.')
    expect(prompt).toContain('structured configuration')
    expect(prompt).toContain('never reaches a store')
    expect(prompt).toContain('`javascript:` URLs')
    expect(prompt).toContain('Report each custom code setting once.')
    expect(prompt).toContain('A request that `authenticate.admin(request)`')
    expect(prompt).toContain('`useOnlineTokens: true`')
    expect(prompt).toContain('`console.log`')
    expect(prompt).toContain('removes or blocks `</style>` or `<`')
    expect(prompt).toContain('only the theme editor')
    expect(prompt).toContain('Use the call that saves the value on that write path')
  })

  test.each([
    ['flagged-app', ['extensions/storefront-widget/blocks/custom-code.liquid']],
    ['fixed-app', []],
  ])(
    'offers the check to the agent for the %s fixture, which serves a setting on storefronts',
    async (app, rawOutput) => {
      const restoreGitConfig = isolateGitConfig()
      try {
        await inTemporaryDirectory(async (directory) => {
          await copyDirectoryContents(joinPath(fixturesDirectory, app), directory)

          const execution = await scanAppDirectory(directory)

          expect(execution.scan.capabilities.theme_app_extension).toBe(true)
          expect(execution.agentChecks.checks).toContainEqual(
            expect.objectContaining({
              id: checkId,
              severity: 'high',
              docs_url: `${CHECK_DOCS_BASE_URL}/text-setting-html-smuggling`,
            }),
          )
          // Only the flagged app outputs its setting unescaped, so the fixtures differ where the agent should look.
          expect(
            execution.scan.issues
              .filter((issue) => issue.id === 'LIQUID_UNSAFE_RENDER')
              .map((issue) => issue.location.file),
          ).toEqual(rawOutput)
        })
      } finally {
        restoreGitConfig()
      }
    },
  )
})
