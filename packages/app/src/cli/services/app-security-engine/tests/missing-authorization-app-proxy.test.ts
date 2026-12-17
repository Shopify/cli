import {scanAppDirectory, scanDirectory} from './scan-directory.js'
import {MISSING_AUTHORIZATION_APP_PROXY_APP} from './fixtures/missing-authorization-app-proxy-app.js'
import {loadChecks} from '../checks/index.js'
import {STORE_SETTINGS_MUTATIONS, scanAppProxyStoreSettingsWrites} from '../rules/proxy-rules.js'
import {appSecurityArtifactPaths, writeCheckArtifacts} from '../../app-security-artifacts.js'
import {loadAppSecurityResults} from '../../app-security-results.js'
import {reviewAppSecurityResults, reviewFailed} from '../../security-review.js'
import {inTemporaryDirectory, mkdir, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, extname, joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'
import type {SourceFile} from '../rules/types.js'

// The GraphQL documents of the scanned apps are fixture data, not the CLI's own GraphQL, so they're plain strings,
// which the no-inline-graphql lint rule leaves alone.
const SET_BANNER =
  'mutation SetBanner($metafields: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $metafields) { userErrors { field message } } }'
const SAVE_FAVORITE_COLOR =
  'mutation SaveFavoriteColor($metafields: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $metafields) { userErrors { field message } } }'
const SET_METAFIELDS =
  'mutation Set($metafields: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $metafields) { userErrors { message } } }'
const ADD_SCRIPT =
  'mutation AddScript($input: ScriptTagInput!) { scriptTagCreate(input: $input) { userErrors { field message } } }'
const ADD_LITERAL_SCRIPT =
  'mutation { scriptTagCreate(input: {src: "https://cdn.example.com/a.js"}) { scriptTag { id } } }'
const PUBLISH_THEME = 'mutation Publish($id: ID!) { themePublish(id: $id) { userErrors { message } } }'
const UPSERT_THEME_FILES =
  'mutation Upsert($themeId: ID!, $files: [OnlineStoreThemeFilesUpsertFileInput!]!) { themeFilesUpsert(themeId: $themeId, files: $files) { userErrors { message } } }'
const changeDocument = (mutation: string) =>
  'mutation Change($input: JSON) { MUTATION(input: $input) { userErrors { message } } }'.replace('MUTATION', mutation)

const CHECK_ID = 'MISSING_AUTHORIZATION_CHECK'

const APP_PROXY = `
[app_proxy]
url = "https://app.example.com/proxy"
subpath = "store"
prefix = "apps"
`

function appConfig({appProxy = true}: {appProxy?: boolean} = {}): string {
  return `name = "Store settings fixture"\nclient_id = "fixture-client-id"\n\n[access_scopes]\nscopes = "write_metafields"\n${appProxy ? APP_PROXY : ''}`
}

function reactRouterApp(files: {[path: string]: string}, options?: {appProxy?: boolean}): {[path: string]: string} {
  return {
    'shopify.app.toml': appConfig(options),
    'package.json': JSON.stringify({dependencies: {'@shopify/shopify-app-react-router': '^1.0.0'}}),
    'app/shopify.server.ts': 'export const authenticate = shopify.authenticate\n',
    ...files,
  }
}

/** A route whose action sets a metafield on the shop to a value from the request, after `authentication`. */
function shopMetafieldRoute(authentication: string): string {
  return `import type {ActionFunctionArgs} from 'react-router'

import {authenticate} from '../shopify.server'

export const action = async ({request}: ActionFunctionArgs) => {
  const {admin} = await ${authentication}
  if (!admin) throw new Response('Unauthorized', {status: 401})

  const form = await request.formData()
  const shopResponse = await admin.graphql('#graphql\\n  query ShopId { shop { id } }')
  const {data} = await shopResponse.json()

  await admin.graphql(
    \`#graphql
      ${SET_BANNER}\`,
    {
      variables: {
        metafields: [
          {
            ownerId: data.shop.id,
            namespace: '$app',
            key: 'banner_message',
            type: 'single_line_text_field',
            value: String(form.get('message')),
          },
        ],
      },
    },
  )
  return {saved: true}
}
`
}

const CUSTOMER_METAFIELD_PROXY_ROUTE = `import type {ActionFunctionArgs} from 'react-router'

import {authenticate} from '../shopify.server'

export const action = async ({request}: ActionFunctionArgs) => {
  const {admin} = await authenticate.public.appProxy(request)
  if (!admin) throw new Response('Unauthorized', {status: 401})

  const customerId = new URL(request.url).searchParams.get('logged_in_customer_id')
  if (!customerId) throw new Response('Sign in first', {status: 401})

  const form = await request.formData()
  await admin.graphql(
    \`#graphql
      ${SAVE_FAVORITE_COLOR}\`,
    {
      variables: {
        metafields: [
          {
            ownerId: \`gid://shopify/Customer/\${customerId}\`,
            namespace: '$app',
            key: 'favorite_color',
            type: 'single_line_text_field',
            value: String(form.get('color')),
          },
        ],
      },
    },
  )
  return {saved: true}
}
`

const READ_ONLY_PROXY_ROUTE = `import type {LoaderFunctionArgs} from 'react-router'

import {authenticate} from '../shopify.server'

export const loader = async ({request}: LoaderFunctionArgs) => {
  const {admin} = await authenticate.public.appProxy(request)
  if (!admin) return {message: null}

  const response = await admin.graphql(
    '#graphql\\n  query Banner { shop { metafield(namespace: "$app", key: "banner_message") { value } } }',
  )
  const {data} = await response.json()
  return {message: data.shop.metafield?.value ?? null}
}
`

const SCRIPT_TAG_PROXY_ROUTE = `import type {ActionFunctionArgs} from 'react-router'

import {authenticate} from '../shopify.server'

export const action = async ({request}: ActionFunctionArgs) => {
  const {admin} = await authenticate.public.appProxy(request)
  if (!admin) throw new Response('Unauthorized', {status: 401})

  const form = await request.formData()
  await admin.graphql(
    \`#graphql
      ${ADD_SCRIPT}\`,
    {variables: {input: {src: String(form.get('src')), displayScope: 'ONLINE_STORE'}}},
  )
  return {saved: true}
}
`

async function writeAppFiles(directory: string, files: {[path: string]: string}) {
  await Promise.all(
    Object.entries(files).map(async ([path, content]) => {
      const fullPath = joinPath(directory, path)
      await mkdir(dirname(fullPath))
      await writeFile(fullPath, content)
    }),
  )
}

async function scanApp(files: {[path: string]: string}) {
  return inTemporaryDirectory(async (directory) => {
    await writeAppFiles(directory, files)
    const result = await scanDirectory(directory)
    return {
      findings: result.issues.filter((issue) => issue.id === CHECK_ID),
      execution: result.scan.checks_executed.find((execution) => execution.id === CHECK_ID),
      coverageGaps: result.scan.coverage_gaps,
    }
  })
}

async function scanAndReviewApp(files: {[path: string]: string}) {
  return inTemporaryDirectory(async (directory) => {
    await writeAppFiles(directory, files)
    const appScan = await scanAppDirectory(directory)
    await writeCheckArtifacts(directory, 'shopify.app', appScan)
    const results = await loadAppSecurityResults(
      {
        kind: 'config',
        appDirectory: directory,
        appConfigFilePath: joinPath(directory, 'shopify.app.toml'),
      },
      directory,
    )
    return reviewAppSecurityResults(results, {
      resultsDirectory: appSecurityArtifactPaths(directory, 'shopify.app').resultsDirectory,
      checkIds: [CHECK_ID],
      blocking: 'none',
      failOnUnresolved: true,
    })
  })
}

const source = (content: string, path = 'app/routes/proxy.store.tsx'): SourceFile => ({
  path,
  absolutePath: `/app/${path}`,
  ext: extname(path),
  content,
})

/** An app proxy action that sends `document` through the Admin API. */
function proxyActionSending(document: string, options: {before?: string; variables?: string} = {}): string {
  return `import {authenticate} from '../shopify.server'
${options.before ?? ''}
export async function action({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  await admin.graphql(${document}${options.variables ? `, {variables: ${options.variables}}` : ''})
  return null
}
`
}

function findingLines(files: SourceFile[]) {
  return scanAppProxyStoreSettingsWrites(files).issues.map((issue) => ({
    file: issue.location.file,
    line: issue.location.line,
  }))
}

describe('MISSING_AUTHORIZATION_CHECK app proxy part in a scanned app', () => {
  test('reports an app proxy route that sets a shop metafield to a value from the request', async () => {
    const {findings, execution} = await scanApp(
      reactRouterApp({'app/routes/proxy.banner.tsx': shopMetafieldRoute('authenticate.public.appProxy(request)')}),
    )

    expect(findings).toEqual([
      expect.objectContaining({
        severity: 'high',
        title: 'App proxy route changes store settings',
        location: expect.objectContaining({file: 'app/routes/proxy.banner.tsx', line: 15}),
        message: expect.stringContaining('metafieldsSet on the shop or the app installation'),
        fix: expect.objectContaining({
          guide:
            'https://shopify.dev/docs/apps/build/security/app-server/authenticate-every-request#reject-what-doesnt-verify',
        }),
      }),
    ])
    expect(execution).toMatchObject({status: 'executed', findings: 1})
  })

  test("doesn't report the fixed twin and leaves it unresolved for the agent: a customer metafield in the app proxy route, and the store setting in an admin route", async () => {
    const {findings, execution, coverageGaps} = await scanApp(
      reactRouterApp({
        'app/routes/proxy.banner.tsx': CUSTOMER_METAFIELD_PROXY_ROUTE,
        'app/routes/app.banner.tsx': shopMetafieldRoute('authenticate.admin(request)'),
      }),
    )

    expect(findings).toEqual([])
    expect(execution).toMatchObject({
      status: 'unresolved',
      findings: 0,
      reason: {
        code: 'agent_investigation_required',
        message: expect.stringContaining('no app proxy route sends a listed store settings mutation'),
      },
    })
    expect(coverageGaps).toContainEqual(expect.objectContaining({code: 'unresolved_check', check_id: CHECK_ID}))
  })

  test("doesn't report a read-only app proxy route and leaves the check unresolved for the agent", async () => {
    const {findings, execution, coverageGaps} = await scanApp(
      reactRouterApp({'app/routes/proxy.banner.tsx': READ_ONLY_PROXY_ROUTE}),
    )

    expect(findings).toEqual([])
    expect(execution).toMatchObject({
      status: 'unresolved',
      findings: 0,
      reason: {
        code: 'agent_investigation_required',
        message: expect.stringContaining('no app proxy route sends a listed store settings mutation'),
      },
    })
    expect(coverageGaps).toContainEqual(expect.objectContaining({code: 'unresolved_check', check_id: CHECK_ID}))
  })

  test('reports scriptTagCreate from an app proxy route', async () => {
    const {findings} = await scanApp(reactRouterApp({'app/routes/proxy.script.tsx': SCRIPT_TAG_PROXY_ROUTE}))

    expect(findings).toEqual([
      expect.objectContaining({
        location: expect.objectContaining({file: 'app/routes/proxy.script.tsx', line: 12}),
        message: expect.stringContaining('scriptTagCreate'),
      }),
    ])
  })

  test('leaves the check unresolved for the agent in an app without an app proxy', async () => {
    const {findings, execution, coverageGaps} = await scanApp(
      reactRouterApp(
        {'app/routes/proxy.banner.tsx': shopMetafieldRoute('authenticate.public.appProxy(request)')},
        {appProxy: false},
      ),
    )

    expect(findings).toEqual([])
    expect(execution).toMatchObject({
      status: 'unresolved',
      findings: 0,
      reason: {
        code: 'agent_investigation_required',
        message: expect.stringContaining('app has no app proxy'),
      },
    })
    expect(coverageGaps).toContainEqual(expect.objectContaining({code: 'unresolved_check', check_id: CHECK_ID}))
  })

  test('hands the app proxy routes to the agent review when it recognizes no app proxy handler', async () => {
    const {findings, execution, coverageGaps} = await scanApp(
      reactRouterApp({
        'app/routes/proxy.banner.tsx': `import {verifyProxyRequest} from '../proxy.server'

export const action = async ({request}) => {
  const {admin} = await verifyProxyRequest(request)
  return admin.graphql('${ADD_LITERAL_SCRIPT}')
}
`,
      }),
    )

    expect(findings).toEqual([])
    expect(execution).toMatchObject({
      status: 'unresolved',
      findings: 0,
      reason: {
        code: 'agent_investigation_required',
        message: expect.stringContaining('authenticate.public.appProxy'),
      },
    })
    expect(coverageGaps).toContainEqual(expect.objectContaining({code: 'unresolved_check', check_id: CHECK_ID}))
  })

  test('reports nothing in the agent review fixture app, whose store setting is a database write, and leaves it unresolved for the agent', async () => {
    const {findings, execution, coverageGaps} = await scanApp(MISSING_AUTHORIZATION_APP_PROXY_APP)

    expect(findings).toEqual([])
    expect(execution).toMatchObject({
      status: 'unresolved',
      findings: 0,
      reason: {code: 'agent_investigation_required'},
    })
    expect(coverageGaps).toContainEqual(expect.objectContaining({code: 'unresolved_check', check_id: CHECK_ID}))
  })

  test('fails review --fail-on-unresolved before an agent records a result, with or without an app proxy', async () => {
    const withoutAppProxy = await scanAndReviewApp(
      reactRouterApp(
        {'app/routes/app.banner.tsx': shopMetafieldRoute('authenticate.admin(request)')},
        {appProxy: false},
      ),
    )
    const withReadOnlyAppProxy = await scanAndReviewApp(
      reactRouterApp({'app/routes/proxy.banner.tsx': READ_ONLY_PROXY_ROUTE}),
    )

    for (const reviewed of [withoutAppProxy, withReadOnlyAppProxy]) {
      expect(reviewed.checks).toEqual([expect.objectContaining({id: CHECK_ID, status: 'unresolved'})])
      expect(reviewed.unresolvedChecks).toBe(1)
      expect(reviewFailed(reviewed)).toBe(true)
    }
  })
})

describe('scanAppProxyStoreSettingsWrites', () => {
  test.each(STORE_SETTINGS_MUTATIONS.filter((mutation) => mutation !== 'metafieldsSet'))(
    'reports %s from an app proxy action',
    (mutation) => {
      const {issues} = scanAppProxyStoreSettingsWrites([source(proxyActionSending(`'${changeDocument(mutation)}'`))])

      expect(issues).toEqual([
        expect.objectContaining({
          id: CHECK_ID,
          location: {file: 'app/routes/proxy.store.tsx', line: 5},
          message: expect.stringContaining(`This app proxy action sends ${mutation},`),
        }),
      ])
    },
  )

  test('reports metafieldsSet on the shop, the app installation, or their GIDs', () => {
    const metafieldsSet = `'${SET_METAFIELDS}'`
    const owners = [
      'data.shop.id',
      'data?.shop?.id',
      'json.data.currentAppInstallation.id',
      "'gid://shopify/Shop/1'",
      `\`gid://shopify/AppInstallation/\${installationId}\``,
    ]

    for (const owner of owners) {
      expect(
        findingLines([
          source(
            proxyActionSending(metafieldsSet, {variables: `{metafields: [{ownerId: ${owner}, key: 'k', value: 'v'}]}`}),
          ),
        ]),
        owner,
      ).toEqual([{file: 'app/routes/proxy.store.tsx', line: 5}])
    }
  })

  test('follows an owner through a variable to the shop', () => {
    const files = [
      source(`import {authenticate} from '../shopify.server'

export async function loader({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  const shopResponse = await admin.graphql('{ shop { id } }')
  const shopGid = (await shopResponse.json()).data.shop.id
  await admin.graphql('${SET_METAFIELDS}', {
    variables: {metafields: [{ownerId: shopGid, key: 'k', value: 'v'}]},
  })
}
`),
    ]

    expect(scanAppProxyStoreSettingsWrites(files).issues).toEqual([
      expect.objectContaining({
        location: {file: 'app/routes/proxy.store.tsx', line: 7},
        message: expect.stringContaining(
          'This app proxy loader sends metafieldsSet on the shop or the app installation,',
        ),
      }),
    ])
  })

  test('follows a shorthand owner through a module function to the app installation, and a mutation into a module constant', () => {
    const files = [
      source(`import {authenticate} from '../shopify.server'

const SET_METAFIELDS = \`#graphql
  ${SET_METAFIELDS}\`

async function appInstallationId(admin) {
  const response = await admin.graphql('{ currentAppInstallation { id } }')
  return (await response.json()).data.currentAppInstallation.id
}

export async function action({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  const ownerId = await appInstallationId(admin)
  await admin.graphql(SET_METAFIELDS, {variables: {metafields: [{ownerId, key: 'k', value: 'v'}]}})
}
`),
    ]

    expect(findingLines(files)).toEqual([{file: 'app/routes/proxy.store.tsx', line: 4}])
  })

  test("doesn't report metafieldsSet on a customer or on an owner from the request", () => {
    const metafieldsSet = `'${SET_METAFIELDS}'`
    const owners = [`\`gid://shopify/Customer/\${customerId}\``, "form.get('ownerId')", 'data.customer.id', 'productId']

    for (const owner of owners) {
      expect(
        findingLines([
          source(
            proxyActionSending(metafieldsSet, {variables: `{metafields: [{ownerId: ${owner}, key: 'k', value: 'v'}]}`}),
          ),
        ]),
        owner,
      ).toEqual([])
    }
  })

  test('reports a mutation in a module constant that the app proxy handler uses, at the line of the mutation', () => {
    const before = `
const ADD_SCRIPT = \`#graphql
  ${ADD_SCRIPT}\`
`

    expect(findingLines([source(proxyActionSending('ADD_SCRIPT', {before, variables: '{input: {src}}'}))])).toEqual([
      {file: 'app/routes/proxy.store.tsx', line: 4},
    ])
  })

  test('reports only the writes that an app proxy handler reaches, not those of an admin handler in the same module', () => {
    const files = [
      source(`import {authenticate} from '../shopify.server'

const ADD_SCRIPT = '${ADD_SCRIPT}'

async function addScript(admin, src) {
  await admin.graphql(ADD_SCRIPT, {variables: {input: {src}}})
}

export async function loader({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  const response = await admin.graphql('{ scriptTags(first: 10) { nodes { src } } }')
  return response.json()
}

export async function action({request}) {
  const {admin} = await authenticate.admin(request)
  const form = await request.formData()
  await addScript(admin, String(form.get('src')))
  return null
}
`),
    ]

    expect(scanAppProxyStoreSettingsWrites(files)).toMatchObject({
      issues: [],
      unresolvedReasonCode: 'agent_investigation_required',
      unresolvedReason: expect.stringContaining('no app proxy route sends a listed store settings mutation'),
    })
  })

  test('reads only the members of a module object that a handler uses, unless it uses the whole object', () => {
    const documentsModule = `import {authenticate} from '../shopify.server'

const documents = {
  read: '{ scriptTags(first: 10) { nodes { src } } }',
  write: \`#graphql
    ${ADD_SCRIPT}\`,
}

export async function loader({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  return admin.graphql(documents.read)
}

export async function action({request}) {
  const {admin} = await authenticate.admin(request)
  return admin.graphql(documents.write, {variables: {input: {src: 'https://cdn.example.com/a.js'}}})
}
`
    const proxyWritesToo = documentsModule.replace(
      'authenticate.admin(request)',
      'authenticate.public.appProxy(request)',
    )
    const proxyPassesTheObject = documentsModule.replace('admin.graphql(documents.read)', 'send(admin, documents)')

    expect(scanAppProxyStoreSettingsWrites([source(documentsModule)])).toMatchObject({
      issues: [],
      unresolvedReasonCode: 'agent_investigation_required',
    })
    expect(findingLines([source(proxyWritesToo)])).toEqual([{file: 'app/routes/proxy.store.tsx', line: 6}])
    expect(findingLines([source(proxyPassesTheObject)])).toEqual([{file: 'app/routes/proxy.store.tsx', line: 6}])
  })

  test('reads the whole value of an object member, also when its expression wraps onto the next line', () => {
    const bannerModule = (write: string) => `import {authenticate} from '../shopify.server'

const banner = {
  read: (admin) => admin.graphql('{ shop { id } }'),
  write: ${write},
}

export async function action({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  return banner.write(admin)
}
`
    const singleLine = `(admin) => admin.graphql('${PUBLISH_THEME}', {variables: {id: 'gid://shopify/OnlineStoreTheme/1'}})`
    const wrapped = `(admin) =>\n    admin.graphql('${PUBLISH_THEME}', {variables: {id: 'gid://shopify/OnlineStoreTheme/1'}})`

    expect(findingLines([source(bannerModule(singleLine))])).toEqual([{file: 'app/routes/proxy.store.tsx', line: 5}])
    expect(findingLines([source(bannerModule(wrapped))])).toEqual([{file: 'app/routes/proxy.store.tsx', line: 6}])
  })

  test("doesn't report a shared helper module, which only the agent review follows from the routes that import it", () => {
    const files = [
      source(
        `export async function saveBanner(admin, shopId, message) {
  await admin.graphql('${SET_METAFIELDS}', {
    variables: {metafields: [{ownerId: shopId, key: 'banner', value: message}]},
  })
}

export const loadShop = (admin) => admin.graphql('{ shop { id } }')
`,
        'app/models/banner.server.ts',
      ),
      source(
        `import {authenticate} from '../shopify.server'
import {loadShop, saveBanner} from '../models/banner.server'

export async function action({request}) {
  const {admin} = await authenticate.admin(request)
  const {data} = await (await loadShop(admin)).json()
  await saveBanner(admin, data.shop.id, String((await request.formData()).get('message')))
  return null
}
`,
        'app/routes/app.banner.tsx',
      ),
      source(READ_ONLY_PROXY_ROUTE, 'app/routes/proxy.banner.tsx'),
    ]

    expect(scanAppProxyStoreSettingsWrites(files)).toMatchObject({
      issues: [],
      unresolvedReasonCode: 'agent_investigation_required',
    })
  })

  test('reports an Express route that verifies the app proxy signature by hand', () => {
    const files = [
      source(
        `import crypto from 'node:crypto'
import express from 'express'

export const router = express.Router()

function verifyAppProxy(req, res, next) {
  const {signature, ...params} = req.query
  const message = Object.keys(params)
    .sort()
    .map((key) => \`\${key}=\${params[key]}\`)
    .join('')
  const digest = crypto.createHmac('sha256', process.env.SHOPIFY_API_SECRET).update(message).digest('hex')
  if (digest !== signature) return res.status(401).end()
  return next()
}

router.post('/proxy/theme', verifyAppProxy, async (req, res) => {
  const client = new shopify.clients.Graphql({session: res.locals.session})
  await client.request('${UPSERT_THEME_FILES}', {
    variables: {themeId: req.body.themeId, files: req.body.files},
  })
  res.json({saved: true})
})
`,
        'web/proxy.js',
      ),
    ]

    expect(findingLines(files)).toEqual([{file: 'web/proxy.js', line: 19}])
    expect(scanAppProxyStoreSettingsWrites(files).issues[0]?.message).toContain(
      'This app proxy route sends themeFilesUpsert,',
    )
  })

  test("doesn't treat a webhook's HMAC verification as an app proxy verification", () => {
    const files = [
      source(
        `import crypto from 'node:crypto'
import express from 'express'

export const router = express.Router()

router.post('/webhooks/themes', express.raw({type: 'application/json'}), async (req, res) => {
  const signature = req.get('X-Shopify-Hmac-Sha256')
  const digest = crypto.createHmac('sha256', process.env.SHOPIFY_API_SECRET).update(req.body).digest('base64')
  if (digest !== signature) return res.status(401).end()
  const client = new shopify.clients.Graphql({session: res.locals.session})
  await client.request('${UPSERT_THEME_FILES}')
  return res.status(200).end()
})
`,
        'web/webhooks.js',
      ),
    ]

    expect(scanAppProxyStoreSettingsWrites(files)).toMatchObject({
      issues: [],
      unresolvedReasonCode: 'agent_investigation_required',
    })
  })

  test("doesn't report a route that doesn't verify an app proxy request, or a commented-out mutation", () => {
    const files = [
      source(
        SCRIPT_TAG_PROXY_ROUTE.replace('authenticate.public.appProxy(request)', 'authenticate.admin(request)'),
        'app/routes/app.script.tsx',
      ),
      source(
        `import {authenticate} from '../shopify.server'

export async function action({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  // await admin.graphql('${ADD_LITERAL_SCRIPT}')
  /* themePublish */
  return null
}
`,
        'app/routes/proxy.store.tsx',
      ),
    ]

    expect(scanAppProxyStoreSettingsWrites(files)).toMatchObject({
      issues: [],
      unresolvedReasonCode: 'agent_investigation_required',
    })
  })

  test("doesn't fold app.use or app.listen into an admin Express route before them", () => {
    const files = [
      source(
        `import crypto from 'node:crypto'
import express from 'express'

const app = express()

function verifyAdminSession(req, res, next) {
  return next()
}

function verifyAppProxy(req, res, next) {
  const {signature, ...params} = req.query
  const digest = crypto.createHmac('sha256', process.env.SHOPIFY_API_SECRET).update(String(params.shop)).digest('hex')
  if (digest !== signature) return res.status(401).end()
  return next()
}

app.post('/api/settings', verifyAdminSession, async (req, res) => {
  const client = new shopify.clients.Graphql({session: res.locals.session})
  await client.request('${PUBLISH_THEME}', {variables: {id: req.body.themeId}})
  res.json({saved: true})
})
app.use('/proxy', verifyAppProxy)
app.listen(3000)
`,
        'web/server.js',
      ),
    ]

    expect(scanAppProxyStoreSettingsWrites(files)).toMatchObject({
      issues: [],
      unresolvedReasonCode: 'agent_investigation_required',
      unresolvedReason: expect.stringContaining('no loader, action or Express route verifies an app proxy request'),
    })
  })

  test('reports an Express app.all route that verifies the app proxy signature and sends themeFilesUpsert', () => {
    const files = [
      source(
        `import crypto from 'node:crypto'
import express from 'express'

const app = express()

function verifyAppProxy(req, res, next) {
  const {signature, ...params} = req.query
  const digest = crypto.createHmac('sha256', process.env.SHOPIFY_API_SECRET).update(String(params.shop)).digest('hex')
  if (digest !== signature) return res.status(401).end()
  return next()
}

app.all('/proxy/theme', verifyAppProxy, async (req, res) => {
  const client = new shopify.clients.Graphql({session: res.locals.session})
  await client.request('${UPSERT_THEME_FILES}', {
    variables: {themeId: req.body.themeId, files: req.body.files},
  })
  res.json({saved: true})
})
`,
        'web/proxy.js',
      ),
    ]

    expect(findingLines(files)).toEqual([{file: 'web/proxy.js', line: 15}])
    expect(scanAppProxyStoreSettingsWrites(files).issues[0]?.message).toContain(
      'This app proxy route sends themeFilesUpsert,',
    )
  })

  test("doesn't report mutation names mentioned in plain hint strings without a GraphQL mutation keyword", () => {
    const files = [
      source(`import {authenticate} from '../shopify.server'

export async function loader({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  if (!admin) return Response.json({hint: 'Theme changes run through themePublish in the admin'})
  return Response.json({hint: 'Call themePublish(id) from the admin'})
}
`),
    ]

    expect(scanAppProxyStoreSettingsWrites(files)).toMatchObject({
      issues: [],
      unresolvedReasonCode: 'agent_investigation_required',
      unresolvedReason: expect.stringContaining('no app proxy route sends a listed store settings mutation'),
    })
  })

  test('checks metafieldsSet owners per GraphQL request, not across the whole handler', () => {
    const files = [
      source(`import {authenticate} from '../shopify.server'

export async function action({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  const customerId = new URL(request.url).searchParams.get('logged_in_customer_id')
  const shopResponse = await admin.graphql('{ shop { id } }')
  const {data} = await shopResponse.json()

  await admin.graphql('${SAVE_FAVORITE_COLOR}', {
    variables: {
      metafields: [{ownerId: \`gid://shopify/Customer/\${customerId}\`, key: 'color', value: 'blue'}],
    },
  })

  await admin.graphql('${SET_BANNER}', {
    variables: {
      metafields: [{ownerId: data.shop.id, key: 'banner', value: 'hi'}],
    },
  })
  return null
}
`),
    ]

    expect(findingLines(files)).toEqual([{file: 'app/routes/proxy.store.tsx', line: 15}])
  })

  test('decides a module constant metafieldsSet document from the request calls that send it', () => {
    const mixedCalls = source(`import {authenticate} from '../shopify.server'

const SET_METAFIELDS_DOC = '${SET_METAFIELDS}'

export async function action({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  const customerId = new URL(request.url).searchParams.get('logged_in_customer_id')
  const shopResponse = await admin.graphql('{ shop { id } }')
  const {data} = await shopResponse.json()

  await admin.graphql(SET_METAFIELDS_DOC, {
    variables: {metafields: [{ownerId: \`gid://shopify/Customer/\${customerId}\`, key: 'color', value: 'blue'}]},
  })
  await admin.graphql(SET_METAFIELDS_DOC, {
    variables: {metafields: [{ownerId: data.shop.id, key: 'banner', value: 'hi'}]},
  })
  return null
}
`)

    const customerOnlyCalls = source(`import {authenticate} from '../shopify.server'

const SET_METAFIELDS_DOC = '${SET_METAFIELDS}'

export async function action({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  const customerId = new URL(request.url).searchParams.get('logged_in_customer_id')

  await admin.graphql(SET_METAFIELDS_DOC, {
    variables: {metafields: [{ownerId: \`gid://shopify/Customer/\${customerId}\`, key: 'color', value: 'blue'}]},
  })
  await admin.graphql(SET_METAFIELDS_DOC, {
    variables: {metafields: [{ownerId: \`gid://shopify/Customer/\${customerId}\`, key: 'size', value: 'm'}]},
  })
  return null
}
`)

    const viaBoundVariables = source(`import {authenticate} from '../shopify.server'

const SET_METAFIELDS_DOC = '${SET_METAFIELDS}'

export async function action({request}) {
  const {admin} = await authenticate.public.appProxy(request)
  const shopResponse = await admin.graphql('{ shop { id } }')
  const {data} = await shopResponse.json()
  const metafields = [{ownerId: data.shop.id, key: 'banner', value: 'hi'}]
  const variables = {metafields}

  await admin.graphql(SET_METAFIELDS_DOC, {variables})
  return null
}
`)

    expect(findingLines([mixedCalls])).toEqual([{file: 'app/routes/proxy.store.tsx', line: 3}])
    expect(scanAppProxyStoreSettingsWrites([customerOnlyCalls])).toMatchObject({
      issues: [],
      unresolvedReasonCode: 'agent_investigation_required',
    })
    expect(findingLines([viaBoundVariables])).toEqual([{file: 'app/routes/proxy.store.tsx', line: 3}])
  })

  test("doesn't treat an admin route with createHmac and a {signature, ...} object as an app proxy handler", () => {
    const adminRouteWithHmac = source(
      `import crypto from 'node:crypto'
import {authenticate} from '../shopify.server'

export async function action({request}) {
  const {admin} = await authenticate.admin(request)
  const config = {enabled: true}
  const signature = crypto.createHmac('sha256', process.env.SIGNING_SECRET).update('payload').digest('hex')
  const payload = JSON.stringify({signature, config})
  await admin.graphql('${PUBLISH_THEME}', {variables: {id: 'gid://shopify/OnlineStoreTheme/1', payload}})
  return null
}
`,
      'app/routes/app.settings.tsx',
    )

    const adminRouteWithDestructuring = source(
      `import crypto from 'node:crypto'
import {authenticate} from '../shopify.server'

export async function action({request}) {
  const {admin} = await authenticate.admin(request)
  const {signature, ...rest} = await request.json()
  const digest = crypto.createHmac('sha256', process.env.SIGNING_SECRET).update(JSON.stringify(rest)).digest('hex')
  if (digest !== signature) return new Response('Bad signature', {status: 400})
  await admin.graphql('${PUBLISH_THEME}', {variables: {id: 'gid://shopify/OnlineStoreTheme/1'}})
  return null
}
`,
      'app/routes/app.verify.tsx',
    )

    const nonAdminWithObjectLiteral = source(
      `import crypto from 'node:crypto'
import express from 'express'

export const router = express.Router()

router.post('/api/sign', async (req, res) => {
  const config = {enabled: true}
  const signature = crypto.createHmac('sha256', process.env.SIGNING_SECRET).update('payload').digest('hex')
  const payload = JSON.stringify({signature, config})
  const client = new shopify.clients.Graphql({session: res.locals.session})
  await client.request('${PUBLISH_THEME}', {variables: {id: req.body.themeId, payload}})
  res.json({saved: true})
})
`,
      'web/sign.js',
    )

    for (const file of [adminRouteWithHmac, adminRouteWithDestructuring, nonAdminWithObjectLiteral]) {
      expect(scanAppProxyStoreSettingsWrites([file]), file.path).toMatchObject({
        issues: [],
        unresolvedReasonCode: 'agent_investigation_required',
        unresolvedReason: expect.stringContaining('no loader, action or Express route verifies an app proxy request'),
      })
    }
  })
})

describe('MISSING_AUTHORIZATION_CHECK app proxy part agent check', () => {
  test('lets the agent decide the check result and includes app proxy guidance', () => {
    const check = loadChecks().get(CHECK_ID)!

    expect(check.precedence).toBe('prefer-agent')
    expect(check.version).toBe(4)
    expect(check.prompt).toContain('## App proxy routes')
  })

  test('lists every mutation that the deterministic part reports', () => {
    const prompt = loadChecks().get(CHECK_ID)!.prompt

    for (const mutation of STORE_SETTINGS_MUTATIONS) expect(prompt, mutation).toContain(`\`${mutation}\``)
  })

  test('keeps customer-scoped writes and moderated buyer content out of its findings', () => {
    const prompt = loadChecks().get(CHECK_ID)!.prompt

    expect(prompt).toContain('signed `logged_in_customer_id`')
    expect(prompt).toContain('waits for the merchant to approve it')
    expect(prompt).toContain('rows that only the shop keys')
  })
})
