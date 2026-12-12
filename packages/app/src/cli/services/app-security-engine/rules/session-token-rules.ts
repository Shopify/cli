import {callContents, maskComments, maskCommentsAndStrings} from './js-rules.js'
import type {Issue} from '../types.js'
import type {SourceFile} from './types.js'

const JAVASCRIPT_EXTENSIONS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts'])
const IDENTIFIER = '[A-Za-z_$][\\w$]*'
const FUNCTION_KEYWORD_EXPRESSION = new RegExp(`^(?:async\\s+)?function(?:\\s+${IDENTIFIER})?\\s*\\(`)
const SINGLE_PARAM_ARROW_EXPRESSION = new RegExp(`^(?:async\\s+)?${IDENTIFIER}\\s*=>`)

/** Names that tie a file to Shopify session tokens, which token exchange calls ID tokens. */
const SESSION_TOKEN_MARKER = /\b(?:id_?token|session_?token|subject_token)\b|token-exchange/i

/** JWT verification functions whose third argument holds the claim options, by module. */
const JWT_VERIFIERS: ReadonlyArray<{module: string; exportName: string}> = [
  {module: 'jsonwebtoken', exportName: 'verify'},
  {module: 'jose', exportName: 'jwtVerify'},
]

type ClaimProblem = 'audience_disabled' | 'expiry_ignored' | 'audience_unchecked' | 'shop_unbound'

const CLAIM_PROBLEM_MESSAGES: Record<ClaimProblem, string> = {
  audience_disabled: "checkAudience: false turns off the check that aud is the app's client ID",
  expiry_ignored: 'it disables the exp or nbf check',
  audience_unchecked: "nothing checks that aud is the app's client ID",
  shop_unbound: 'nothing reads dest or iss, so the shop is not bound to the token',
}

/**
 * Finds Shopify session token verification that checks the signature but leaves a claim unchecked: hand-written
 * `jsonwebtoken` or `jose` verification, and the Shopify API library's `decodeSessionToken` with its audience check
 * turned off. The claims can be checked in other files, which only the agent check follows.
 */
export function scanSessionTokenClaimValidation(files: SourceFile[]): Issue[] {
  const issues: Issue[] = []
  for (const file of files) {
    if (!file.content || !JAVASCRIPT_EXTENSIONS.has(file.ext)) continue
    const text = maskComments(file.content)
    const code = maskCommentsAndStrings(file.content)
    for (const match of code.matchAll(/\bdecodeSessionToken\s*\(/g)) {
      const callStart = match.index + match[0].length - 1
      const options = callArguments(text, callStart)?.[1]
      if (options && /\bcheckAudience\s*:\s*false\b/.test(options))
        issues.push(claimValidationIssue(file, callStart, ['audience_disabled']))
    }
    if (!SESSION_TOKEN_MARKER.test(text)) continue
    const readsAudience = readsClaim(text, code, ['aud'])
    const readsShopClaim = readsClaim(text, code, ['dest', 'iss'])
    for (const callStart of verifierCallStarts(text, code)) {
      const options = callArguments(text, callStart)?.[2]
      const problems = claimProblems(options, readsAudience, readsShopClaim)
      if (problems.length > 0) issues.push(claimValidationIssue(file, callStart, problems))
    }
  }
  return issues
}

/**
 * The problems a verification call's options leave, or none when the options aren't an object literal that can be
 * read, such as a variable or one that spreads another object. A function expression in the third argument is a
 * callback rather than options, so it is treated the same as no options.
 */
function claimProblems(options: string | undefined, readsAudience: boolean, readsShopClaim: boolean): ClaimProblem[] {
  const optionLiteral = options !== undefined && !isFunctionExpression(options) ? options : undefined
  if (optionLiteral !== undefined && (!/^\{[\s\S]*\}$/.test(optionLiteral) || /\.\.\./.test(optionLiteral))) return []
  const literal = optionLiteral ?? ''
  const problems: ClaimProblem[] = []
  if (/\bignore(?:Expiration|NotBefore)\s*:\s*true\b/.test(literal)) problems.push('expiry_ignored')
  if (!/\baudience\b/.test(literal) && !readsAudience) problems.push('audience_unchecked')
  if (!/\bissuer\b/.test(literal) && !readsShopClaim) problems.push('shop_unbound')
  return problems
}

/** Whether a trimmed argument expression is a `function` expression or an arrow function. */
function isFunctionExpression(expression: string): boolean {
  if (FUNCTION_KEYWORD_EXPRESSION.test(expression) || SINGLE_PARAM_ARROW_EXPRESSION.test(expression)) return true
  const parenthesized = /^(?:async\s*)?\(/.exec(expression)
  if (!parenthesized) return false
  const parameters = callContents(expression, parenthesized[0].length)
  return parameters !== undefined && /^\s*(?::[^=>{]+)?=>/.test(expression.slice(parameters.end))
}

/**
 * Whether the file reads any of `claims` as a property access: dot access (`payload.aud`, `payload?.aud`),
 * string-keyed bracket access (`payload['aud']`), or an object destructuring assignment (`const {aud} = payload`).
 */
function readsClaim(text: string, code: string, claims: ReadonlyArray<string>): boolean {
  const names = claims.map(escapeRegExp).join('|')
  if (new RegExp(`(?<!\\.)\\??\\.\\s*(?:${names})\\b`).test(code)) return true
  const bracketAccess = new RegExp(`\\[\\s*(['"\`])(?:${names})\\1\\s*\\]`, 'g')
  for (const match of text.matchAll(bracketAccess)) {
    // Both strings share offsets, so a `[` still present in `code` is outside any string literal.
    if (code[match.index] === '[') return true
  }
  const claimWord = new RegExp(`\\b(?:${names})\\b`)
  for (const match of code.matchAll(/\{([^{}]*)\}[\s,}]*=(?![=>])/g)) {
    if (claimWord.test(match[1]!)) return true
  }
  return false
}

/** The index of the opening parenthesis of each call to a JWT verification function imported in the file. */
function verifierCallStarts(text: string, code: string): number[] {
  const starts = new Set<number>()
  for (const verifier of JWT_VERIFIERS) {
    const bindings = moduleBindings(text, verifier.module)
    const callees = [
      ...bindings.namespaces.map((name) => `\\b${escapeRegExp(name)}\\s*\\??\\.\\s*${verifier.exportName}`),
      ...bindings.named
        .filter((binding) => binding.imported === verifier.exportName)
        .map((binding) => `(?<![.\\w$])${escapeRegExp(binding.local)}`),
    ]
    for (const callee of callees) {
      const pattern = new RegExp(`${callee}\\s*\\(`, 'g')
      for (const match of code.matchAll(pattern)) starts.add(match.index + match[0].length - 1)
    }
  }
  return [...starts].sort((left, right) => left - right)
}

/** The names a file gives a module's namespace or default export, and its named imports. */
function moduleBindings(
  text: string,
  module: string,
): {namespaces: string[]; named: {imported: string; local: string}[]} {
  const source = `['"]${escapeRegExp(module)}['"]`
  const namespaces = [
    ...text.matchAll(
      new RegExp(`\\bimport\\s+(?:\\*\\s+as\\s+)?(${IDENTIFIER})\\s*(?:,\\s*\\{[^}]*\\}\\s*)?from\\s*${source}`, 'g'),
    ),
    ...text.matchAll(
      new RegExp(`\\b(?:const|let|var)\\s+(${IDENTIFIER})\\s*=\\s*require\\s*\\(\\s*${source}\\s*\\)`, 'g'),
    ),
  ].map((match) => match[1]!)
  const named = [
    ...text.matchAll(new RegExp(`\\bimport\\s+(?:${IDENTIFIER}\\s*,\\s*)?\\{([^}]*)\\}\\s*from\\s*${source}`, 'g')),
    ...text.matchAll(
      new RegExp(`\\b(?:const|let|var)\\s+\\{([^}]*)\\}\\s*=\\s*require\\s*\\(\\s*${source}\\s*\\)`, 'g'),
    ),
  ].flatMap((match) =>
    match[1]!.split(',').flatMap((entry) => {
      const binding = new RegExp(`^\\s*(${IDENTIFIER})\\s*(?:(?:as|:)\\s*(${IDENTIFIER}))?\\s*$`).exec(entry)
      return binding ? [{imported: binding[1]!, local: binding[2] ?? binding[1]!}] : []
    }),
  )
  return {namespaces, named}
}

/** The trimmed top-level arguments of the call whose opening parenthesis is at `openParen`. */
function callArguments(text: string, openParen: number): string[] | undefined {
  const call = callContents(text, openParen + 1)
  if (!call) return undefined
  const args: string[] = []
  let depth = 0
  let quote: string | undefined
  let start = 0
  for (let index = 0; index < call.text.length; index++) {
    const character = call.text[index]!
    if (quote) {
      if (character === '\\') index++
      else if (character === quote) quote = undefined
    } else if (character === '"' || character === "'" || character === '`') {
      quote = character
    } else if ('([{'.includes(character)) {
      depth++
    } else if (')]}'.includes(character)) {
      depth--
    } else if (character === ',' && depth === 0) {
      args.push(call.text.slice(start, index).trim())
      start = index + 1
    }
  }
  const last = call.text.slice(start).trim()
  if (last) args.push(last)
  return args
}

function claimValidationIssue(file: SourceFile, index: number, problems: ClaimProblem[]): Issue {
  return {
    id: 'SESSION_TOKEN_CLAIM_VALIDATION',
    severity: 'high',
    points: -20,
    title: 'Session token claims not fully validated',
    message: `This session token verification checks the signature, but ${problems.map((problem) => CLAIM_PROBLEM_MESSAGES[problem]).join(', and ')}. Any shop that installs the app can get a validly signed token, so every claim must be checked.`,
    location: {file: file.path, line: file.content!.slice(0, index).split('\n').length},
    fix: {
      automated: false,
      description:
        "Use the Shopify app library's session token validation, or check that exp and nbf hold, that aud is the app's client ID, and that iss and dest name the same shop, and take the shop only from dest.",
      guide: 'https://shopify.dev/docs/apps/build/authentication-authorization/session-tokens',
    },
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
