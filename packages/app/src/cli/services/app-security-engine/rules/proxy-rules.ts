import type {RunnerResult} from '../scanners/types.js'
import type {Issue} from '../types.js'
import type {SourceFile} from './types.js'

const JAVASCRIPT_EXTENSIONS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts'])
const HTML_RESPONSE_TYPE = /\btext\/html\b/i
const LIQUID_RESPONSE_TYPE = /\b(?:application\/liquid|text\/liquid|application\/x-liquid)\b/i
const REQUEST_SOURCE =
  /(?:req|request)\.(?:query|params|body)|(?:searchParams|formData)\.get\s*\(|await\s+(?:req|request)\.(?:text|json|formData)\s*\(/
const IDENTIFIER = '[A-Za-z_$][\\w$]*'

const APP_PROXY_AUTHENTICATION = /\bauthenticate\s*\.\s*public\s*\.\s*appProxy\s*\(/
const ADMIN_AUTHENTICATION = /\bauthenticate\s*\.\s*admin\s*\(/
const HMAC_COMPUTATION = /\bcreateHmac\s*\(/
/** Reading or removing the `signature` query parameter, which a hand-written app proxy verification does. */
const PROXY_SIGNATURE_PARAMETER =
  /\.\s*(?:get|delete)\s*\(\s*["']signature["']\s*\)|\bquery\s*\??\.\s*signature\b|\bquery\s*\[\s*["']signature["']\s*\]|\{\s*signature(?:\s*[,:=][^;{}]*)?\s*\}\s*=(?![=>])/

const UNRESOLVED_NO_APP_PROXY_HANDLER_REASON =
  'MISSING_AUTHORIZATION_CHECK needs agent review: no loader, action or Express route verifies an app proxy request in its own module with authenticate.public.appProxy or an HMAC of the signature parameter.'
const UNRESOLVED_NO_APP_PROXY_FINDING_REASON =
  'MISSING_AUTHORIZATION_CHECK needs agent review: no app proxy route sends a listed store settings mutation in its own module, and the deterministic part checks nothing else.'
const UNRESOLVED_WITHOUT_APP_PROXY_REASON =
  'MISSING_AUTHORIZATION_CHECK needs agent review: its deterministic part reads only app proxy routes, and the app has no app proxy.'

/**
 * The Admin API mutations that change the store for every buyer or for the merchant, which the app proxy part of
 * MISSING_AUTHORIZATION_CHECK reports. `metafieldsSet` counts only when its owner is the shop or the app installation.
 * checks/MISSING_AUTHORIZATION_CHECK.md lists the same mutations.
 */
export const STORE_SETTINGS_MUTATIONS = [
  'metafieldsSet',
  'scriptTagCreate',
  'scriptTagUpdate',
  'themeFilesUpsert',
  'themeFilesCopy',
  'themeFilesDelete',
  'themePublish',
  'shopPolicyUpdate',
  'urlRedirectCreate',
  'urlRedirectUpdate',
  'menuUpdate',
  'checkoutBrandingUpsert',
]
const STORE_WIDE_MUTATION = new RegExp(`\\b(${STORE_SETTINGS_MUTATIONS.join('|')})\\s*\\(`, 'g')
const GRAPHQL_MUTATION_KEYWORD = /\bmutation\b/
const GRAPHQL_REQUEST_CALL = /\.\s*(?:graphql|request|query)\s*\(/g
const STORE_METAFIELD_OWNER =
  /\bshop\s*\??\.\s*id\b|\bshop\s*\{\s*id\b|\bcurrentAppInstallation\b|gid:\/\/shopify\/(?:Shop|AppInstallation)\//
/** An `ownerId` property, with its value after a colon or as a shorthand property. */
const METAFIELD_OWNER_PROPERTY = /\bownerId\b(?:\s*:\s*|(?=\s*[,}]))/g
/** An owner value that names another value: an identifier, or a call of one, awaited or not. */
const OWNER_ALIAS = new RegExp(`^(?:await\\s+)?(${IDENTIFIER})\\s*(?:\\([^()]*\\))?$`)
const VALUE_DECLARATION = new RegExp(`\\b(?:const|let|var)\\s+(${IDENTIFIER})\\s*(?::[^=\\n]*)?=(?![=>])\\s*`, 'g')
/**
 * The start of a statement at the top of a module. Formatted code starts each one at the beginning of a line:
 * declarations, imports, exports and `app.`/`router.` calls (of which `get`, `post`, `put`, `patch`, `delete` and
 * `all` register Express route handlers, and the rest are statement boundaries).
 */
const MODULE_STATEMENT = new RegExp(
  [
    '^(?:',
    `(?:app|router)\\s*\\.\\s*(?:(?<route>get|post|put|patch|delete|all)|${IDENTIFIER})\\s*\\(`,
    `|(?<exported>export\\s+(?:default\\s+)?)?(?:(?:async\\s+)?function\\b\\s*\\*?\\s*|class\\s+|(?:const|let|var)\\s+)(?<name>${IDENTIFIER})?`,
    '|(?:import|export)\\b',
    ')',
  ].join(''),
  'gm',
)

/** A statement that declares an object literal, up to its opening brace. */
const OBJECT_LITERAL_DECLARATION = new RegExp(
  `^(?:export\\s+)?(?:const|let|var)\\s+${IDENTIFIER}\\s*(?::[^=\\n]*)?=\\s*\\{`,
)

type AppProxyHandlerKind = 'loader' | 'action' | 'route'

interface ModuleStatement {
  start: number
  /** Where the next statement starts, or the end of the module. */
  end: number
  /** The name that the statement declares. A route registration declares none. */
  name?: string
  /** An exported React Router `loader` or `action`, or an Express route registration. */
  handler?: AppProxyHandlerKind
}

interface StoreWideWrite {
  index: number
  mutation: string
  statement: ModuleStatement
}

interface LiteralRange {
  start: number
  end: number
  hasMutationKeyword: boolean
}

interface GraphqlRequestCall {
  argsStart: number
  argsEnd: number
  argsText: string
  executableArgsText: string
}

type ActiveResponseType = 'html' | 'liquid'

interface ResponseBodyCandidate {
  index: number
  expression: string
  responseType: ActiveResponseType
}

interface CallArguments {
  args: string[]
  end: number
}

interface HtmlContext {
  inTag: boolean
  rawTag?: 'script' | 'style'
  pendingTag?: string
  closingTag: boolean
  quote?: '"' | "'"
}

export function scanAppProxyLiquidInjection(files: SourceFile[]): Issue[] {
  const issues: Issue[] = []
  for (const file of files) {
    if (!file.content || !JAVASCRIPT_EXTENSIONS.has(file.ext)) continue
    const source = maskComments(file.content)
    const requestBindings = collectRequestBindings(source)
    const trustedHtmlEscapers = collectTrustedHtmlEscapers(source)
    const bodyFlow = responseBodyCandidates(source).find((candidate) =>
      hasRequestControlledBodyFlow(candidate, requestBindings, trustedHtmlEscapers),
    )
    if (!bodyFlow) continue
    issues.push({
      id: 'APP_PROXY_LIQUID_INJECTION',
      severity: 'high',
      points: -20,
      title: 'App proxy Liquid injection risk',
      message: 'Request-controlled data flows into an active Liquid or HTML app-proxy response.',
      location: {file: file.path, line: source.slice(0, bodyFlow.index).split('\n').length},
      fix: {
        automated: false,
        description: 'Return inert JSON, or render only trusted templates with context-appropriate escaping.',
        guide: 'https://shopify.dev/docs/apps/online-store/app-proxies',
      },
    })
  }
  return issues
}

/** Result for MISSING_AUTHORIZATION_CHECK when the app has no app proxy, leaving the check unresolved for the agent. */
export function unresolvedWithoutAppProxy(): RunnerResult {
  return {
    issues: [],
    unresolvedReason: UNRESOLVED_WITHOUT_APP_PROXY_REASON,
    unresolvedReasonCode: 'agent_investigation_required',
  }
}

/**
 * Find app proxy handlers that send an Admin API mutation that changes the whole store. A handler is an exported
 * React Router `loader` or `action`, or an Express route registration. It's an app proxy handler when it calls
 * `authenticate.public.appProxy` or computes an HMAC over the `signature` query parameter. The handler reaches the
 * statements of its own module that it names, directly or through each other: other modules need agent review.
 */
export function scanAppProxyStoreSettingsWrites(files: SourceFile[]): RunnerResult {
  const issues = new Map<string, Issue>()
  let recognizedAppProxyHandler = false
  for (const file of files) {
    if (!file.content || !JAVASCRIPT_EXTENSIONS.has(file.ext)) continue
    const source = maskComments(file.content)
    const statements = moduleStatements(source)
    const literals = stringLiteralRanges(source)
    for (const handler of statements) {
      if (!handler.handler) continue
      const reached = reachedStatements(handler, statements, source)
      const reachedSource = reached.map((statement) => statementSource(source, statement)).join('\n')
      if (!verifiesAppProxyRequest(reachedSource)) continue
      recognizedAppProxyHandler = true
      for (const write of storeWideWrites(source, handler, reached, reachedSource, literals)) {
        const line = source.slice(0, write.index).split('\n').length
        const key = `${file.path}:${line}:${write.mutation}`
        if (!issues.has(key)) issues.set(key, appProxyStoreSettingsWriteIssue(file.path, line, write, handler.handler))
      }
    }
  }
  const found = [...issues.values()]
  if (found.length > 0) return {issues: found}
  return {
    issues: [],
    unresolvedReason: recognizedAppProxyHandler
      ? UNRESOLVED_NO_APP_PROXY_FINDING_REASON
      : UNRESOLVED_NO_APP_PROXY_HANDLER_REASON,
    unresolvedReasonCode: 'agent_investigation_required',
  }
}

function moduleStatements(source: string): ModuleStatement[] {
  const starts = [...source.matchAll(MODULE_STATEMENT)]
  return starts.map((start, position) => {
    const {route, exported, name} = start.groups ?? {}
    let handler: AppProxyHandlerKind | undefined
    if (route) handler = 'route'
    else if (exported && (name === 'loader' || name === 'action')) handler = name
    return {
      start: start.index,
      end: starts[position + 1]?.index ?? source.length,
      name: route ? undefined : name,
      handler,
    }
  })
}

/**
 * The handler and the parts of its module's named statements that it uses, directly or through each other. Of a
 * statement that declares an object literal, such as `const documents = {read: '…', write: '…'}`, code that reads only
 * members, such as `documents.read`, uses only those members' values.
 */
function reachedStatements(handler: ModuleStatement, statements: ModuleStatement[], source: string): ModuleStatement[] {
  const helpers = statements.flatMap((statement) =>
    statement.name !== undefined && !statement.handler ? [{statement, name: statement.name}] : [],
  )
  const reached = [handler]
  for (const part of reached) {
    const code = maskLiteralTextPreservingTemplateExpressions(statementSource(source, part))
    for (const helper of helpers) {
      if (!containsStandaloneIdentifier(code, helper.name)) continue
      for (const used of usedParts(source, helper.statement, helper.name, code)) {
        if (!reached.some((other) => other.start <= used.start && used.end <= other.end)) reached.push(used)
      }
    }
  }
  return reached
}

/** The parts of a helper statement that `code` uses: the members that it reads of an object literal, else all of it. */
function usedParts(source: string, helper: ModuleStatement, name: string, code: string): ModuleStatement[] {
  const memberAccess = new RegExp(`(?<![\\w$.])${escapeRegExp(name)}\\s*\\??\\.\\s*(${IDENTIFIER})`, 'g')
  const members = new Set([...code.matchAll(memberAccess)].map((access) => access[1]!))
  const otherUses = code.replace(memberAccess, (access) => ' '.repeat(access.length))
  if (members.size === 0 || containsStandaloneIdentifier(otherUses, name)) return [helper]
  const parts = [...members].flatMap((member) => objectMemberPart(source, helper, member) ?? [])
  return parts.length === members.size ? parts : [helper]
}

/** The value of `member` in a helper statement that declares an object literal, or undefined when it has none. */
function objectMemberPart(source: string, helper: ModuleStatement, member: string): ModuleStatement | undefined {
  const declaration = OBJECT_LITERAL_DECLARATION.exec(statementSource(source, helper))
  if (!declaration) return undefined
  const key = new RegExp(`\\s*(?:(${IDENTIFIER})|"(${IDENTIFIER})"|'(${IDENTIFIER})')\\s*:\\s*`, 'y')
  let depth = 0
  let keyStart = helper.start + declaration[0].length
  for (let index = keyStart; index < helper.end; index++) {
    if (index === keyStart) {
      key.lastIndex = index
      const match = key.exec(source)
      if (match && (match[1] ?? match[2] ?? match[3]) === member) {
        const start = index + match[0].length
        return {start, end: start + propertyValue(source, start, {endsAtLineBreak: false}).length}
      }
    }
    const skipped = skipLexicalToken(source, index)
    if (skipped !== undefined) {
      index = skipped - 1
      continue
    }
    const character = source[index]!
    if (character === '(' || character === '[' || character === '{') depth++
    else if (character === ')' || character === ']' || character === '}') {
      if (depth === 0) return undefined
      depth--
    } else if (character === ',' && depth === 0) keyStart = index + 1
  }
  return undefined
}

function statementSource(source: string, statement: ModuleStatement): string {
  return source.slice(statement.start, statement.end)
}

function verifiesAppProxyRequest(source: string): boolean {
  if (APP_PROXY_AUTHENTICATION.test(source)) return true
  return !ADMIN_AUTHENTICATION.test(source) && HMAC_COMPUTATION.test(source) && PROXY_SIGNATURE_PARAMETER.test(source)
}

function stringLiteralRanges(source: string): LiteralRange[] {
  const ranges: LiteralRange[] = []
  for (let index = 0; index < source.length; index++) {
    const end = skipLexicalToken(source, index)
    if (end === undefined) continue
    const character = source[index]
    if (character === '"' || character === "'" || character === '`') {
      ranges.push({
        start: index,
        end,
        hasMutationKeyword: GRAPHQL_MUTATION_KEYWORD.test(source.slice(index, end)),
      })
    }
    index = end - 1
  }
  return ranges
}

function literalAt(ranges: LiteralRange[], index: number): LiteralRange | undefined {
  let low = 0
  let high = ranges.length - 1
  while (low <= high) {
    const middle = Math.floor((low + high) / 2)
    const range = ranges[middle]!
    if (index < range.start) high = middle - 1
    else if (index >= range.end) low = middle + 1
    else return range
  }
  return undefined
}

function storeWideWrites(
  source: string,
  handler: ModuleStatement,
  reached: ModuleStatement[],
  reachedSource: string,
  literals: LiteralRange[],
): StoreWideWrite[] {
  const writes: StoreWideWrite[] = []
  for (const statement of reached) {
    for (const match of statementSource(source, statement).matchAll(STORE_WIDE_MUTATION)) {
      const index = statement.start + match.index
      const literal = literalAt(literals, index)
      if (literal && !literal.hasMutationKeyword) continue
      writes.push({index, mutation: match[1]!, statement})
    }
  }
  if (!writes.some((write) => write.mutation === 'metafieldsSet')) return writes
  const bindings = metafieldOwnerBindings(reachedSource, reached, source)
  const requestCalls = graphqlRequestCalls(source, reached)
  return writes.filter(
    (write) =>
      write.mutation !== 'metafieldsSet' ||
      metafieldWriteScopes(write, handler, requestCalls, reachedSource).some((scope) =>
        scopeHasStoreMetafieldOwner(scope, bindings),
      ),
  )
}

function graphqlRequestCalls(source: string, reached: ModuleStatement[]): GraphqlRequestCall[] {
  const calls = new Map<number, GraphqlRequestCall>()
  for (const statement of reached) {
    const executable = maskLiteralTextPreservingTemplateExpressions(statementSource(source, statement))
    for (const match of executable.matchAll(GRAPHQL_REQUEST_CALL)) {
      const openParen = statement.start + match.index + match[0].lastIndexOf('(')
      const argsStart = openParen + 1
      if (calls.has(argsStart)) continue
      const call = callArguments(source, argsStart)
      if (!call) continue
      const argsEnd = call.end - 1
      const argsText = source.slice(argsStart, argsEnd)
      calls.set(argsStart, {
        argsStart,
        argsEnd,
        argsText,
        executableArgsText: maskLiteralTextPreservingTemplateExpressions(argsText),
      })
    }
  }
  return [...calls.values()]
}

function metafieldWriteScopes(
  write: StoreWideWrite,
  handler: ModuleStatement,
  requestCalls: GraphqlRequestCall[],
  reachedSource: string,
): string[] {
  let innermost: GraphqlRequestCall | undefined
  for (const call of requestCalls) {
    if (call.argsStart <= write.index && write.index < call.argsEnd) {
      if (!innermost || call.argsEnd - call.argsStart < innermost.argsEnd - innermost.argsStart) innermost = call
    }
  }
  if (innermost) return [innermost.argsText]
  if (write.statement !== handler && write.statement.name !== undefined) {
    const name = write.statement.name
    const callers = requestCalls
      .filter((call) => containsStandaloneIdentifier(call.executableArgsText, name))
      .map((call) => call.argsText)
    if (callers.length > 0) return callers
  }
  return [reachedSource]
}

/** Value bindings and reached helper statements that an `ownerId` or a request scope can reference. */
function metafieldOwnerBindings(
  reachedSource: string,
  reached: ModuleStatement[],
  source: string,
): Map<string, string[]> {
  const bindings = valueBindings(reachedSource)
  for (const statement of reached) {
    if (statement.name && !statement.handler)
      bindings.set(statement.name, [...(bindings.get(statement.name) ?? []), statementSource(source, statement)])
  }
  return bindings
}

/** Whether `scope` or a definition it reaches through `bindings` sets a metafield on the shop or app installation. */
function scopeHasStoreMetafieldOwner(scope: string, bindings: Map<string, string[]>): boolean {
  if (hasDirectStoreMetafieldOwner(scope, bindings)) return true
  const visited = new Set<string>()
  let frontier = [scope]
  for (let step = 0; step < 5 && frontier.length > 0; step++) {
    const next: string[] = []
    for (const text of frontier) {
      const code = maskLiteralTextPreservingTemplateExpressions(text)
      for (const [name, definitions] of bindings) {
        if (visited.has(name) || !containsStandaloneIdentifier(code, name)) continue
        visited.add(name)
        for (const definition of definitions) {
          if (hasDirectStoreMetafieldOwner(definition, bindings)) return true
          next.push(definition)
        }
      }
    }
    frontier = next
  }
  return false
}

function hasDirectStoreMetafieldOwner(text: string, bindings: Map<string, string[]>): boolean {
  return [...text.matchAll(METAFIELD_OWNER_PROPERTY)].some((owner) => {
    const value = owner[0].includes(':') ? propertyValue(text, owner.index + owner[0].length) : 'ownerId'
    return isStoreMetafieldOwner(value, bindings, 0)
  })
}

function isStoreMetafieldOwner(value: string, bindings: Map<string, string[]>, depth: number): boolean {
  if (STORE_METAFIELD_OWNER.test(value)) return true
  const alias = OWNER_ALIAS.exec(value.trim())?.[1]
  if (!alias || depth >= 5) return false
  return (bindings.get(alias) ?? []).some((definition) => isStoreMetafieldOwner(definition, bindings, depth + 1))
}

/** Each `const`, `let` or `var` name with the expressions assigned to it where it's declared. */
function valueBindings(source: string): Map<string, string[]> {
  const bindings = new Map<string, string[]>()
  for (const declaration of source.matchAll(VALUE_DECLARATION)) {
    const name = declaration[1]!
    const expression = statementExpression(source, declaration.index + declaration[0].length)
    if (expression) bindings.set(name, [...(bindings.get(name) ?? []), expression.text])
  }
  return bindings
}

/** An object property's value: up to the next `,` or closing bracket at its own level, or line break when `endsAtLineBreak` is true (the default). */
function propertyValue(source: string, start: number, {endsAtLineBreak} = {endsAtLineBreak: true}): string {
  const stack: string[] = []
  for (let index = start; index < source.length; index++) {
    const skipped = skipLexicalToken(source, index)
    if (skipped !== undefined) {
      index = skipped - 1
      continue
    }
    const character = source[index]!
    if (character === '(' || character === '[' || character === '{') stack.push(character)
    else if (character === ')' || character === ']' || character === '}') {
      if (stack.length === 0) return source.slice(start, index)
      stack.pop()
    } else if (stack.length === 0 && (character === ',' || (endsAtLineBreak && character === '\n')))
      return source.slice(start, index)
  }
  return source.slice(start)
}

function appProxyStoreSettingsWriteIssue(
  file: string,
  line: number,
  write: StoreWideWrite,
  kind: AppProxyHandlerKind,
): Issue {
  const mutation =
    write.mutation === 'metafieldsSet' ? 'metafieldsSet on the shop or the app installation' : write.mutation
  return {
    id: 'MISSING_AUTHORIZATION_CHECK',
    severity: 'high',
    points: -15,
    title: 'App proxy route changes store settings',
    message: `This app proxy ${kind} sends ${mutation}, which changes the store. Shopify signs every app proxy request, but any visitor to the online store can send one.`,
    location: {file, line},
    fix: {
      automated: false,
      description:
        'Change store settings only in admin routes that authenticate.admin(request) protects. In app proxy routes, write only data of the customer that the signed logged_in_customer_id names.',
      guide:
        'https://shopify.dev/docs/apps/build/security/app-server/authenticate-every-request#reject-what-doesnt-verify',
    },
  }
}

function collectRequestBindings(source: string): Set<string> {
  const requestBindings = new Set<string>()
  const assignments = collectRequestAssignments(maskLiteralTextPreservingTemplateExpressions(source))

  for (let pass = 0; pass < 5; pass++) {
    let changed = false
    for (const assignment of assignments) {
      if (requestBindings.has(assignment.name)) continue
      if (
        REQUEST_SOURCE.test(assignment.expression) ||
        [...requestBindings].some((binding) => containsStandaloneIdentifier(assignment.expression, binding))
      ) {
        requestBindings.add(assignment.name)
        changed = true
      }
    }
    if (!changed) break
  }
  return requestBindings
}

function collectRequestAssignments(source: string): {name: string; expression: string}[] {
  const assignments: {name: string; expression: string}[] = []
  const declarationPattern = new RegExp(`\\b(?:const|let|var)\\s+(${IDENTIFIER})\\s*=\\s*`, 'g')
  let declaration = declarationPattern.exec(source)
  while (declaration) {
    const expression = statementExpression(source, declarationPattern.lastIndex)
    if (expression && !/^(?:async\s*)?\([^)]*\)\s*=>/.test(expression.text) && !/^function\b/.test(expression.text))
      assignments.push({name: declaration[1]!, expression: expression.text})
    declaration = declarationPattern.exec(source)
  }

  const assignmentPattern = new RegExp(`(?:^|[;{}\\n])\\s*(${IDENTIFIER})\\s*=\\s*`, 'g')
  let assignment = assignmentPattern.exec(source)
  while (assignment) {
    const expression = statementExpression(source, assignmentPattern.lastIndex)
    if (expression && !/^(?:async\s*)?\([^)]*\)\s*=>/.test(expression.text) && !/^function\b/.test(expression.text))
      assignments.push({name: assignment[1]!, expression: expression.text})
    assignment = assignmentPattern.exec(source)
  }
  return assignments
}

function collectTrustedHtmlEscapers(source: string): Set<string> {
  const escapers = new Set<string>()
  const importPattern = /\bimport\s+([A-Za-z_$][\w$]*)\s+from\s+["']escape-html["']/g
  let imported = importPattern.exec(source)
  while (imported) {
    const name = imported[1]!
    if (!hasShadowingBinding(source, name)) escapers.add(name)
    imported = importPattern.exec(source)
  }
  return escapers
}

function hasShadowingBinding(source: string, name: string): boolean {
  if (new RegExp(`\\b(?:function|const|let|var|class)\\s+${escapeRegExp(name)}\\b`).test(source)) return true
  const parameterPatterns = [
    /\bfunction(?:\s+[A-Za-z_$][\w$]*)?\s*\(([^)]*)\)/g,
    /\(([^)]*)\)\s*(?::[^=]+)?=>/g,
    /(?:^|[,{;]\s*)(?:async\s+)?(?:get\s+|set\s+)?[A-Za-z_$][\w$]*\s*\(([^)]*)\)\s*(?::[^={]+)?\s*\{/gm,
    /\bcatch\s*\(([^)]*)\)/g,
  ]
  const bindingPattern = new RegExp(`(?:^|[,\\s{])${escapeRegExp(name)}(?=\\s*(?:[,}:=]|$))`)
  for (const pattern of parameterPatterns) {
    let parameters = pattern.exec(source)
    while (parameters) {
      if (bindingPattern.test(parameters[1] ?? '')) return true
      parameters = pattern.exec(source)
    }
  }
  return new RegExp(`\\b${escapeRegExp(name)}\\s*(?::[^=,)]*)?\\s*=>`).test(source)
}

function responseBodyCandidates(source: string): ResponseBodyCandidate[] {
  const candidates: ResponseBodyCandidate[] = []
  const executableSource = maskLiteralTextPreservingTemplateExpressions(source)
  const responsePattern = /\bnew\s+Response\s*\(/g
  let response = responsePattern.exec(executableSource)
  while (response) {
    const openParen = response.index + response[0].lastIndexOf('(')
    const call = callArguments(source, openParen + 1)
    const responseType = responseTypeFor(call?.args[1])
    if (call && responseType && call.args[0] !== undefined)
      candidates.push({index: response.index, expression: call.args[0], responseType})
    responsePattern.lastIndex = call?.end ?? responsePattern.lastIndex
    response = responsePattern.exec(executableSource)
  }

  const responseMethodPattern = new RegExp(`\\b(${IDENTIFIER})\\.(?:send|end|write)\\s*\\(`, 'g')
  let responseMethod = responseMethodPattern.exec(executableSource)
  while (responseMethod) {
    const openParen = responseMethod.index + responseMethod[0].lastIndexOf('(')
    const call = callArguments(source, openParen + 1)
    const responseType = activeResponseTypeForReceiver(
      source,
      executableSource,
      responseMethod[1]!,
      responseMethod.index,
    )
    if (call && responseType && call.args[0] !== undefined)
      candidates.push({index: responseMethod.index, expression: call.args[0], responseType})
    responseMethodPattern.lastIndex = call?.end ?? responseMethodPattern.lastIndex
    responseMethod = responseMethodPattern.exec(executableSource)
  }
  return candidates
}

function activeResponseTypeForReceiver(
  source: string,
  executableSource: string,
  receiver: string,
  sinkIndex: number,
): ActiveResponseType | undefined {
  const sinkPath = enclosingBlockPath(executableSource, sinkIndex)
  const setterPattern = new RegExp(`\\b${escapeRegExp(receiver)}\\.(setHeader|set|header|type|contentType)\\s*\\(`, 'g')
  let activeType: ActiveResponseType | undefined
  let setter = setterPattern.exec(executableSource)
  while (setter && setter.index < sinkIndex) {
    const openParen = setter.index + setter[0].lastIndexOf('(')
    const call = callArguments(source, openParen + 1)
    if (call && isBlockPathPrefix(enclosingBlockPath(executableSource, setter.index), sinkPath)) {
      const type = responseTypeForSetter(setter[1]!, call.args)
      if (type) activeType = type
    }
    setterPattern.lastIndex = call?.end ?? setterPattern.lastIndex
    setter = setterPattern.exec(executableSource)
  }
  return activeType
}

function responseTypeForSetter(method: string, args: string[]): ActiveResponseType | undefined {
  const firstExpression = args[0]?.trim() ?? ''
  if ((method === 'set' || method === 'header') && args.length === 1) {
    const objectType = responseTypeFor(firstExpression)
    if (objectType) return objectType
  }
  const firstArg = /^["']([^"']+)["']$/.exec(firstExpression)?.[1]
  if (!firstArg) return undefined
  if (method === 'type' || method === 'contentType') {
    if (/^html$/i.test(firstArg)) return 'html'
    return activeResponseTypeForContentType(firstArg)
  }
  if (!/^content-type$/i.test(firstArg)) return undefined
  const secondArg = /^["']([^"']+)["']$/.exec(args[1]?.trim() ?? '')?.[1]
  return secondArg ? activeResponseTypeForContentType(secondArg) : undefined
}

function enclosingBlockPath(source: string, end: number): number[] {
  const path: number[] = []
  for (let index = 0; index < end; index++) {
    const skipped = skipLexicalToken(source, index)
    if (skipped !== undefined) {
      index = skipped - 1
      continue
    }
    if (source[index] === '{') path.push(index)
    else if (source[index] === '}') path.pop()
  }
  return path
}

function isBlockPathPrefix(prefix: number[], path: number[]): boolean {
  return prefix.length <= path.length && prefix.every((value, index) => value === path[index])
}

function responseTypeFor(initExpression: string | undefined): ActiveResponseType | undefined {
  if (!initExpression) return undefined
  const contentType =
    /(?:^|[,{]\s*)["']?Content-Type["']?\s*:\s*["']([^"']+)["']/i.exec(initExpression)?.[1] ??
    /\[\s*["']Content-Type["']\s*,\s*["']([^"']+)["']\s*\]/i.exec(initExpression)?.[1]
  return contentType ? activeResponseTypeForContentType(contentType) : undefined
}

function activeResponseTypeForContentType(contentType: string): ActiveResponseType | undefined {
  if (LIQUID_RESPONSE_TYPE.test(contentType)) return 'liquid'
  if (HTML_RESPONSE_TYPE.test(contentType)) return 'html'
  return undefined
}

function hasRequestControlledBodyFlow(
  candidate: ResponseBodyCandidate,
  requestBindings: Set<string>,
  trustedHtmlEscapers: Set<string>,
): boolean {
  const body =
    candidate.responseType === 'html'
      ? maskTrustedHtmlTextEscapes(candidate.expression, trustedHtmlEscapers)
      : candidate.expression
  const executable = maskLiteralTextPreservingTemplateExpressions(body)
  if (REQUEST_SOURCE.test(executable)) return true
  return [...requestBindings].some((binding) => containsStandaloneIdentifier(executable, binding))
}

function maskTrustedHtmlTextEscapes(source: string, trustedHtmlEscapers: Set<string>): string {
  if (!source.startsWith('`') || skipTemplateLiteral(source, 0) !== source.length) return source
  const characters = [...source]
  const context: HtmlContext = {inTag: false, closingTag: false}
  let literalStart = 1
  let canTrustContext = true
  for (let index = 1; index < source.length - 1; index++) {
    if (source[index] === '\\') {
      index++
      continue
    }
    if (source[index] !== '$' || source[index + 1] !== '{') continue
    updateHtmlContext(context, source.slice(literalStart, index))
    const end = skipTemplateExpression(source, index + 2)
    if (end === undefined) return source
    const expressionStart = index + 2
    const expressionEnd = end - 1
    const expression = source.slice(expressionStart, expressionEnd)
    const canMaskExpression =
      canTrustContext && isSafeHtmlTextContext(context) && isExactTrustedEscaperCall(expression, trustedHtmlEscapers)
    if (canMaskExpression) maskRange(characters, expressionStart, expressionEnd)
    else canTrustContext = false
    index = expressionEnd
    literalStart = end
  }
  return characters.join('')
}

function isExactTrustedEscaperCall(expression: string, trustedHtmlEscapers: Set<string>): boolean {
  const value = stripOuterParens(expression.trim())
  for (const escaper of trustedHtmlEscapers) {
    const match = new RegExp(`^${escapeRegExp(escaper)}\\s*\\(`).exec(value)
    if (!match) continue
    const call = callArguments(value, match[0].lastIndexOf('(') + 1)
    if (call && call.end === value.length) return true
  }
  return false
}

function isSafeHtmlTextContext(context: HtmlContext): boolean {
  return !context.inTag && context.rawTag === undefined
}

function updateHtmlContext(context: HtmlContext, literal: string): void {
  const lower = literal.toLowerCase()
  for (let index = 0; index < lower.length; index++) {
    const character = lower[index]!
    if (context.rawTag) {
      const close = `</${context.rawTag}`
      if (!lower.startsWith(close, index)) continue
      context.inTag = true
      context.closingTag = true
      context.pendingTag = context.rawTag
      context.rawTag = undefined
      index += close.length - 1
      continue
    }
    if (!context.inTag) {
      if (character !== '<') continue
      const match = /^<\s*(\/)?\s*([a-z][\w:-]*)/.exec(lower.slice(index))
      if (!match) continue
      context.inTag = true
      context.closingTag = Boolean(match[1])
      context.pendingTag = match[2]
      index += match[0].length - 1
      continue
    }
    if (context.quote) {
      if (character === context.quote) context.quote = undefined
      continue
    }
    if (character === '"' || character === "'") {
      context.quote = character
      continue
    }
    if (character !== '>') continue
    if (!context.closingTag && (context.pendingTag === 'script' || context.pendingTag === 'style'))
      context.rawTag = context.pendingTag
    context.inTag = false
    context.closingTag = false
    context.pendingTag = undefined
    context.quote = undefined
  }
}

function stripOuterParens(value: string): string {
  let current = value
  while (current.startsWith('(')) {
    const end = matchingDelimiter(current, 0, '(', ')')
    if (end !== current.length - 1) break
    current = current.slice(1, -1).trim()
  }
  return current
}

function callArguments(source: string, start: number): CallArguments | undefined {
  const args: string[] = []
  let argumentStart = start
  const stack: string[] = []
  for (let index = start; index < source.length; index++) {
    const skipped = skipLexicalToken(source, index)
    if (skipped !== undefined) {
      index = skipped - 1
      continue
    }
    const character = source[index]!
    if (character === '(' || character === '[' || character === '{') {
      stack.push(character)
      continue
    }
    if (character === ')' || character === ']' || character === '}') {
      if (character === ')' && stack.length === 0) {
        args.push(source.slice(argumentStart, index).trim())
        return {args, end: index + 1}
      }
      stack.pop()
      continue
    }
    if (character === ',' && stack.length === 0) {
      args.push(source.slice(argumentStart, index).trim())
      argumentStart = index + 1
    }
  }
  return undefined
}

function statementExpression(source: string, start: number): {text: string; end: number} | undefined {
  const stack: string[] = []
  for (let index = start; index < source.length; index++) {
    const skipped = skipLexicalToken(source, index)
    if (skipped !== undefined) {
      index = skipped - 1
      continue
    }
    const character = source[index]!
    if (character === '(' || character === '[' || character === '{') {
      stack.push(character)
      continue
    }
    if (character === ')' || character === ']' || character === '}') {
      stack.pop()
      continue
    }
    if (stack.length === 0 && character === ';') return {text: source.slice(start, index).trim(), end: index + 1}
    if (stack.length === 0 && character === '\n' && !continuesAcrossNewline(source, start, index))
      return {text: source.slice(start, index).trim(), end: index + 1}
  }
  const text = source.slice(start).trim()
  return text ? {text, end: source.length} : undefined
}

function continuesAcrossNewline(source: string, start: number, newlineIndex: number): boolean {
  const previous = source.slice(start, newlineIndex).trimEnd().at(-1)
  const next = source
    .slice(newlineIndex + 1)
    .trimStart()
    .at(0)
  return Boolean(previous && '+-*/%&|?:.,'.includes(previous)) || Boolean(next && '+-*/%&|?:.,'.includes(next))
}

function matchingDelimiter(source: string, start: number, open: string, close: string): number | undefined {
  const stack: string[] = []
  for (let index = start; index < source.length; index++) {
    const skipped = skipLexicalToken(source, index)
    if (skipped !== undefined) {
      index = skipped - 1
      continue
    }
    if (source[index] === open) stack.push(open)
    else if (source[index] === close) {
      stack.pop()
      if (stack.length === 0) return index
    }
  }
  return undefined
}

function skipLexicalToken(source: string, index: number): number | undefined {
  const character = source[index]
  if (character === '"' || character === "'") return skipQuotedLiteral(source, index, character)
  if (character === '`') return skipTemplateLiteral(source, index)
  if (character === '/' && isRegexLiteralStart(source, index)) return skipRegexLiteral(source, index)
  return undefined
}

function skipQuotedLiteral(source: string, start: number, quote: string): number | undefined {
  for (let index = start + 1; index < source.length; index++) {
    if (source[index] === '\\') {
      index++
      continue
    }
    if (source[index] === quote) return index + 1
  }
  return undefined
}

function skipTemplateLiteral(source: string, start: number): number | undefined {
  for (let index = start + 1; index < source.length; index++) {
    if (source[index] === '\\') {
      index++
      continue
    }
    if (source[index] === '`') return index + 1
    if (source[index] !== '$' || source[index + 1] !== '{') continue
    const end = skipTemplateExpression(source, index + 2)
    if (end === undefined) return undefined
    index = end - 1
  }
  return undefined
}

function skipTemplateExpression(source: string, start: number): number | undefined {
  let depth = 1
  for (let index = start; index < source.length; index++) {
    const skipped = skipLexicalToken(source, index)
    if (skipped !== undefined) {
      index = skipped - 1
      continue
    }
    if (source[index] === '{') depth++
    else if (source[index] === '}') {
      depth--
      if (depth === 0) return index + 1
    }
  }
  return undefined
}

function isRegexLiteralStart(source: string, index: number): boolean {
  const previous = previousSignificantCharacter(source, index)
  if (previous === undefined) return true
  if ('([{:;,=!?&|+-*%^~<>'.includes(previous)) return true
  const prefix = source.slice(0, index).trimEnd()
  return /\b(?:return|throw|case|delete|void|typeof|instanceof|in|of|yield|await)$/.test(prefix)
}

function skipRegexLiteral(source: string, start: number): number | undefined {
  let inClass = false
  for (let index = start + 1; index < source.length; index++) {
    if (source[index] === '\\') {
      index++
      continue
    }
    if (source[index] === '[') {
      inClass = true
      continue
    }
    if (source[index] === ']' && inClass) {
      inClass = false
      continue
    }
    if (source[index] !== '/' || inClass) continue
    index++
    while (/[a-z]/i.test(source[index] ?? '')) index++
    return index
  }
  return undefined
}

function previousSignificantCharacter(source: string, index: number): string | undefined {
  for (let cursor = index - 1; cursor >= 0; cursor--) if (!/\s/.test(source[cursor]!)) return source[cursor]
  return undefined
}

function containsStandaloneIdentifier(expression: string, identifier: string): boolean {
  const pattern = new RegExp(`\\b${escapeRegExp(identifier)}\\b`, 'g')
  let match = pattern.exec(expression)
  while (match) {
    const previous = expression[match.index - 1]
    const remainder = expression.slice(match.index + identifier.length)
    if (previous !== '.' && previous !== '"' && previous !== "'" && previous !== '`' && !/^\s*:/.test(remainder))
      return true
    match = pattern.exec(expression)
  }
  return false
}

function maskLiteralTextPreservingTemplateExpressions(source: string): string {
  const characters = [...source]
  maskCodeLiterals(characters, source, 0, source.length)
  return characters.join('')
}

function maskCodeLiterals(characters: string[], source: string, start: number, end: number): void {
  for (let index = start; index < end; index++) {
    const character = source[index]
    if (character === '"' || character === "'") {
      const next = skipQuotedLiteral(source, index, character)
      if (next === undefined) return
      maskRange(characters, index, next)
      index = next - 1
      continue
    }
    if (character === '`') {
      const next = maskTemplateLiteral(characters, source, index)
      if (next === undefined) return
      index = next - 1
      continue
    }
    if (character === '/' && isRegexLiteralStart(source, index)) {
      const next = skipRegexLiteral(source, index)
      if (next === undefined) return
      maskRange(characters, index, next)
      index = next - 1
    }
  }
}

function maskTemplateLiteral(characters: string[], source: string, start: number): number | undefined {
  characters[start] = ' '
  for (let index = start + 1; index < source.length; index++) {
    if (source[index] === '\\') {
      maskRange(characters, index, Math.min(index + 2, source.length))
      index++
      continue
    }
    if (source[index] === '`') {
      characters[index] = ' '
      return index + 1
    }
    if (source[index] === '$' && source[index + 1] === '{') {
      characters[index] = ' '
      characters[index + 1] = ' '
      const end = maskTemplateExpression(characters, source, index + 2)
      if (end === undefined) return undefined
      index = end - 1
      continue
    }
    if (source[index] !== '\n') characters[index] = ' '
  }
  return undefined
}

function maskTemplateExpression(characters: string[], source: string, start: number): number | undefined {
  let depth = 1
  for (let index = start; index < source.length; index++) {
    const character = source[index]
    if (character === '"' || character === "'") {
      const next = skipQuotedLiteral(source, index, character)
      if (next === undefined) return undefined
      maskRange(characters, index, next)
      index = next - 1
      continue
    }
    if (character === '`') {
      const next = maskTemplateLiteral(characters, source, index)
      if (next === undefined) return undefined
      index = next - 1
      continue
    }
    if (character === '/' && isRegexLiteralStart(source, index)) {
      const next = skipRegexLiteral(source, index)
      if (next === undefined) return undefined
      maskRange(characters, index, next)
      index = next - 1
      continue
    }
    if (character === '{') depth++
    else if (character === '}') {
      depth--
      if (depth === 0) {
        characters[index] = ' '
        return index + 1
      }
    }
  }
  return undefined
}

function maskRange(characters: string[], start: number, end: number): void {
  for (let index = start; index < end; index++) if (characters[index] !== '\n') characters[index] = ' '
}

/** Preserve offsets and string contents while blanking comments. */
function maskComments(source: string): string {
  const characters = [...source]
  let quote: string | undefined
  for (let index = 0; index < characters.length; index++) {
    const character = characters[index]!
    if (quote) {
      if (character === '\\') index++
      else if (character === quote) quote = undefined
      continue
    }
    if (character === '"' || character === "'" || character === '`') {
      quote = character
      continue
    }
    if (character === '/' && characters[index + 1] === '/') {
      while (index < characters.length && characters[index] !== '\n') {
        characters[index] = ' '
        index++
      }
    } else if (character === '/' && characters[index + 1] === '*') {
      characters[index] = ' '
      characters[index + 1] = ' '
      index += 2
      while (index < characters.length && !(characters[index] === '*' && characters[index + 1] === '/')) {
        if (characters[index] !== '\n') characters[index] = ' '
        index++
      }
      if (index < characters.length) {
        characters[index] = ' '
        characters[index + 1] = ' '
        index++
      }
    }
  }
  return characters.join('')
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
