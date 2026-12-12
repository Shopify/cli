import {scanDirectory} from './scan-directory.js'
import {scanSessionTokenClaimValidation} from '../rules/session-token-rules.js'
import {inTemporaryDirectory, mkdir, writeFile} from '@shopify/cli-kit/node/fs'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'
import type {SourceFile} from '../rules/types.js'

function source(content: string, path = 'server/session-token.ts'): SourceFile {
  return {path, absolutePath: `/app/${path}`, ext: '.ts', content}
}

describe('SESSION_TOKEN_CLAIM_VALIDATION', () => {
  test('reports jsonwebtoken verification that checks neither the audience nor the shop', () => {
    const issues = scanSessionTokenClaimValidation([
      source(`import jwt from 'jsonwebtoken'

export function shopFromSessionToken(request, shop) {
  const idToken = request.headers.authorization.replace('Bearer ', '')
  jwt.verify(idToken, process.env.SHOPIFY_API_SECRET, {algorithms: ['HS256']})
  return shop
}
`),
    ])

    expect(issues).toEqual([
      expect.objectContaining({
        id: 'SESSION_TOKEN_CLAIM_VALIDATION',
        severity: 'high',
        location: {file: 'server/session-token.ts', line: 5},
        message: expect.stringMatching(/aud is the app's client ID.*dest or iss/),
      }),
    ])
  })

  test('reports verification that turns off the expiry check, even when the other claims are checked', () => {
    const issues = scanSessionTokenClaimValidation([
      source(`const {verify} = require('jsonwebtoken')

const payload = verify(sessionToken, secret, {audience: apiKey, ignoreExpiration: true})
const shop = new URL(payload.dest).hostname
`),
    ])

    expect(issues).toHaveLength(1)
    expect(issues[0]!.message).toContain('disables the exp or nbf check')
    expect(issues[0]!.message).not.toContain('aud is')
  })

  test('passes verification whose options or later comparisons check every claim', () => {
    const issues = scanSessionTokenClaimValidation([
      source(`import * as jose from 'jose'

export async function verifyIdToken(idToken: string) {
  const {payload} = await jose.jwtVerify(idToken, key, {algorithms: ['HS256'], audience: apiKey})
  if (new URL(payload.iss).hostname !== new URL(payload.dest).hostname) throw new Error('Invalid token')
  return payload
}
`),
      source(
        `import {jwtVerify as verifyJwt} from 'jose'

const {payload} = await verifyJwt(session_token, key, {audience: apiKey, issuer})
`,
        'server/verify.ts',
      ),
    ])

    expect(issues).toEqual([])
  })

  test('ignores options it cannot read, files without session tokens, and unrelated verify functions', () => {
    const issues = scanSessionTokenClaimValidation([
      source(`import jwt from 'jsonwebtoken'

const payload = jwt.verify(idToken, secret, verifyOptions)
`),
      source(
        `import jwt from 'jsonwebtoken'

export const readAppToken = (token) => jwt.verify(token, process.env.APP_JWT_SECRET)
`,
        'server/app-token.ts',
      ),
      source(
        `import {verify} from './signatures'

verify(idToken, secret)
`,
        'server/signatures-use.ts',
      ),
    ])

    expect(issues).toEqual([])
  })

  test('reports decodeSessionToken with its audience check turned off', () => {
    const issues = scanSessionTokenClaimValidation([
      source(`export async function loader({request}) {
  const payload = await shopify.session.decodeSessionToken(token, {checkAudience: false})
  return payload.dest
}
`),
    ])

    expect(issues).toEqual([
      expect.objectContaining({
        id: 'SESSION_TOKEN_CLAIM_VALIDATION',
        location: {file: 'server/session-token.ts', line: 2},
        message: expect.stringContaining('checkAudience: false'),
      }),
    ])
  })

  test('reports jsonwebtoken callback verification when the callback does not check claims', () => {
    const issues = scanSessionTokenClaimValidation([
      source(
        `import jwt from 'jsonwebtoken'

export function verifyArrow(idToken, callback) {
  jwt.verify(idToken, process.env.SHOPIFY_API_SECRET, (error, payload) => {
    callback(error, payload)
  })
}
`,
        'server/verify-arrow.ts',
      ),
      source(
        `import jwt from 'jsonwebtoken'

export function verifyFunction(idToken, callback) {
  jwt.verify(idToken, process.env.SHOPIFY_API_SECRET, function (error, payload) {
    callback(error, payload)
  })
}
`,
        'server/verify-function.ts',
      ),
    ])

    expect(issues).toEqual([
      expect.objectContaining({
        id: 'SESSION_TOKEN_CLAIM_VALIDATION',
        severity: 'high',
        location: {file: 'server/verify-arrow.ts', line: 4},
        message: expect.stringMatching(/aud is the app's client ID.*dest or iss/),
      }),
      expect.objectContaining({
        id: 'SESSION_TOKEN_CLAIM_VALIDATION',
        severity: 'high',
        location: {file: 'server/verify-function.ts', line: 4},
        message: expect.stringMatching(/aud is the app's client ID.*dest or iss/),
      }),
    ])
  })

  test('passes jsonwebtoken callback verification when the callback checks the claims', () => {
    const issues = scanSessionTokenClaimValidation([
      source(
        `import jwt from 'jsonwebtoken'

export function verifyCallback(idToken, apiKey, onVerified) {
  jwt.verify(idToken, process.env.SHOPIFY_API_SECRET, (error, payload) => {
    if (error || payload.aud !== apiKey) return onVerified(error ?? new Error('Invalid audience'))
    onVerified(null, new URL(payload.dest).hostname)
  })
}
`,
        'server/verify-callback.ts',
      ),
    ])

    expect(issues).toEqual([])
  })

  test('does not count claim names that appear only in strings or comments', () => {
    const issues = scanSessionTokenClaimValidation([
      source(
        `import jwt from 'jsonwebtoken'

export function verifySessionToken(idToken, secret) {
  // compare aud with the API key
  console.log('check aud and dest')
  const payload = jwt.verify(idToken, secret)
  if (!payload) throw new Error('invalid iss')
  return payload
}
`,
        'server/strings-and-comments.ts',
      ),
    ])

    expect(issues).toEqual([
      expect.objectContaining({
        id: 'SESSION_TOKEN_CLAIM_VALIDATION',
        severity: 'high',
        location: {file: 'server/strings-and-comments.ts', line: 6},
        message: expect.stringMatching(/aud is the app's client ID.*dest or iss/),
      }),
    ])
  })

  test('counts bracket, optional-chaining, and destructured property reads as claim checks', () => {
    const issues = scanSessionTokenClaimValidation([
      source(
        `import jwt from 'jsonwebtoken'

export function verifyBracketAndOptional(idToken, secret, apiKey) {
  const payload = jwt.verify(idToken, secret)
  if (payload['aud'] !== apiKey) throw new Error('Invalid audience')
  return payload?.dest
}
`,
        'server/bracket-access.ts',
      ),
      source(
        `import jwt from 'jsonwebtoken'

export function verifyDestructured(idToken, secret, apiKey) {
  const payload = jwt.verify(idToken, secret)
  const {aud, iss} = payload
  if (aud !== apiKey) throw new Error('Invalid audience')
  return iss
}
`,
        'server/destructured.ts',
      ),
      source(
        `import {jwtVerify} from 'jose'

export async function verifyNestedDestructured(sessionToken, key, apiKey) {
  const {payload: {aud, dest}} = await jwtVerify(sessionToken, key)
  if (aud !== apiKey) throw new Error('Invalid audience')
  return dest
}
`,
        'server/nested-destructured.ts',
      ),
    ])

    expect(issues).toEqual([])
  })
})

describe('scan', () => {
  test('runs the session token check on an app and reports its finding', async () => {
    await inTemporaryDirectory(async (directory) => {
      const files: Record<string, string> = {
        'shopify.app.toml': 'name = "Example app"\n',
        'package.json': `${JSON.stringify({dependencies: {jsonwebtoken: '^9.0.0'}}, null, 2)}\n`,
        'server/session-token.js': `import jwt from 'jsonwebtoken'

export const verifySessionToken = (idToken) => jwt.verify(idToken, process.env.SHOPIFY_API_SECRET)
`,
      }
      for (const [path, content] of Object.entries(files)) {
        // eslint-disable-next-line no-await-in-loop
        await mkdir(dirname(joinPath(directory, path)))
        // eslint-disable-next-line no-await-in-loop
        await writeFile(joinPath(directory, path), content)
      }

      const result = await scanDirectory(directory)

      const executions = result.scan.checks_executed.filter(
        (execution) => execution.id === 'SESSION_TOKEN_CLAIM_VALIDATION',
      )
      expect(executions).toEqual([
        expect.objectContaining({id: 'SESSION_TOKEN_CLAIM_VALIDATION', status: 'executed', findings: 1}),
      ])
      expect(
        result.issues
          .filter((issue) => executions.some((execution) => execution.id === issue.id))
          .map((issue) => issue.location),
      ).toEqual([{file: 'server/session-token.js', line: 3}])
    })
  })
})
