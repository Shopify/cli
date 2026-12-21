import {DevServerRenderContext} from './types.js'
import {CLI_KIT_VERSION} from '@shopify/cli-kit/common/version'

/**
 * Regular expression source for the optional locale or market subfolder that
 * storefront paths can start with, such as `/fr`, `/en-us`, or `/zh-hans-cn`.
 * It follows the storefront's own subfolder format, which accepts the Chinese
 * script locales in addition to two- and three-letter language codes.
 */
export const LOCALE_PREFIX_PATTERN = String.raw`(?:/(?:zh-hans|zh-hant|[a-z]{2,3})(?:-[a-zA-Z0-9]{2,})?)?`

export function storefrontReplaceTemplatesParams(context: DevServerRenderContext): URLSearchParams {
  /**
   * Theme access proxy doesn't support FormData encoding.
   */
  const params = new URLSearchParams()

  for (const [path, content] of Object.entries(context.replaceTemplates ?? [])) {
    params.append(`replace_templates[${path}]`, content)
  }

  for (const [path, content] of Object.entries(context.replaceExtensionTemplates ?? [])) {
    const bucket = path.split('/')[0]
    params.append(`replace_extension_templates[${bucket}][${path}]`, content)
  }

  params.append('_method', context.method)

  return params
}

export function defaultHeaders() {
  return {
    'User-Agent': `Shopify CLI; v=${CLI_KIT_VERSION}`,
  }
}

export function cleanHeader(headers: Record<string, string>): Record<string, string> {
  // Force the use of the 'Cookie' key if consumers also provide the 'cookie' key
  delete headers.cookie
  delete headers.authorization
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === 'x-http-method-override') {
      delete headers[key]
    }
  }
  return headers
}

const utf8Decoder = new TextDecoder('utf-8', {fatal: false})

interface OverrideParamOptions {
  allowedMethods?: ReadonlySet<string>
}

function normalizeOverrideParamRootKey(key: string): string {
  const stripped = key.trimStart().replace(/^[[\]]+/, '')
  const bracketIndex = stripped.search(/[[\]]/)
  const rootKey = bracketIndex === -1 ? stripped : stripped.slice(0, bracketIndex)
  return rootKey.toLowerCase()
}

function isReservedOverrideParam(key: string, value?: string, options?: OverrideParamOptions): boolean {
  const rootKey = normalizeOverrideParamRootKey(key)

  if (rootKey === 'replace_templates' || rootKey === 'replace_extension_templates') {
    return true
  }

  if (rootKey === '_method') {
    if (options?.allowedMethods && value !== undefined) {
      return !options.allowedMethods.has(value.trim().toLowerCase())
    }
    return true
  }

  return false
}

function safePercentDecode(value: string): string {
  return value.replace(/(?:%[0-9a-fA-F]{2})+/g, (encodedRun) => {
    const byteLength = encodedRun.length / 3
    const bytes = new Uint8Array(byteLength)
    for (let index = 0; index < byteLength; index++) {
      bytes[index] = parseInt(encodedRun.slice(index * 3 + 1, index * 3 + 3), 16)
    }
    return utf8Decoder.decode(bytes)
  })
}

function decodeFormComponent(value: string): string {
  return safePercentDecode(value.replace(/\+/g, ' '))
}

export function stripReservedQueryParams(query: [string, string][]): [string, string][] {
  return query.filter(([key]) => !isReservedOverrideParam(key))
}

export function stripReservedSearchParams(params: URLSearchParams): void {
  for (const key of [...new Set(params.keys())]) {
    if (isReservedOverrideParam(key)) {
      params.delete(key)
    }
  }
}

function isReservedFormSegment(segment: string, options?: OverrideParamOptions): boolean {
  const eqIndex = segment.indexOf('=')
  const rawKey = eqIndex === -1 ? segment : segment.slice(0, eqIndex)
  const rawValue = eqIndex === -1 ? '' : segment.slice(eqIndex + 1)
  return isReservedOverrideParam(decodeFormComponent(rawKey), decodeFormComponent(rawValue), options)
}

export function stripReservedFormBody(body: string, options?: OverrideParamOptions): {body: string; stripped: boolean} {
  if (body === '') {
    return {body: '', stripped: false}
  }

  const keptSegments: string[] = []
  let stripped = false

  for (const segment of body.split('&')) {
    if (segment === '') continue

    if (isReservedFormSegment(segment, options)) {
      stripped = true
      continue
    }

    if (segment.includes(';')) {
      const keptSubSegments: string[] = []
      let subSegmentStripped = false

      for (const subSegment of segment.split(';')) {
        if (subSegment !== '' && isReservedFormSegment(subSegment, options)) {
          subSegmentStripped = true
          continue
        }
        keptSubSegments.push(subSegment)
      }

      if (subSegmentStripped) {
        stripped = true
        if (keptSubSegments.some((part) => part !== '')) {
          keptSegments.push(keptSubSegments.join(';'))
        }
        continue
      }
    }

    keptSegments.push(segment)
  }

  if (!stripped) {
    return {body, stripped: false}
  }

  return {body: keptSegments.join('&'), stripped: true}
}

function extractDispositionNames(headerValue: string): string[] {
  const names: string[] = []

  const quotedPattern = /(?:^|[;\s])name\s*=\s*"((?:\\.|[^"\\])*)"/gi
  for (const match of headerValue.matchAll(quotedPattern)) {
    const raw = match[1]
    if (raw !== undefined) {
      names.push(raw.replace(/\\(.)/g, '$1'))
    }
  }

  const unquotedPattern = /(?:^|[;\s])name\s*=\s*([^;\s"]+)(?=\s*(?:;|$))/gi
  for (const match of headerValue.matchAll(unquotedPattern)) {
    const raw = match[1]
    if (raw !== undefined) {
      names.push(raw)
    }
  }

  const extendedPattern = /(?:^|[;\s])name\*\s*=\s*([^;\s]+)/gi
  for (const match of headerValue.matchAll(extendedPattern)) {
    const raw = match[1]
    if (raw !== undefined) {
      const strippedPrefix = raw.replace(/^[^']*'[^']*'/, '')
      names.push(safePercentDecode(strippedPrefix))
    }
  }

  return names
}

function findHeaderBodySeparator(content: string): {index: number; length: number} | undefined {
  const crlfIndex = content.indexOf('\r\n\r\n')
  const lfIndex = content.indexOf('\n\n')

  if (crlfIndex !== -1 && (lfIndex === -1 || crlfIndex < lfIndex)) {
    return {index: crlfIndex, length: 4}
  }
  if (lfIndex !== -1) {
    return {index: lfIndex, length: 2}
  }
  return undefined
}

export function hasReservedMultipartParam(body: Buffer, contentType: string, options?: OverrideParamOptions): boolean {
  const boundaryParams = contentType.match(/boundary(?:\*\d*\*?)?\s*=/gi)
  if (boundaryParams && boundaryParams.length > 1) {
    return true
  }

  const boundaryMatch = contentType.match(/;\s*boundary\s*=\s*(?:"([^"]+)"|([^\s;]+))/i)
  const boundary = boundaryMatch?.[1] ?? boundaryMatch?.[2]
  if (!boundary || boundary.includes(',')) {
    return true
  }

  if (body.length === 0) {
    return false
  }

  const raw = body.toString('latin1')
  const escapedBoundary = boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const leadingLineWhitespace = `[ \\t\\r\\v\\f${String.fromCharCode(0)}]*`
  const parts = raw.split(new RegExp(`(?:^|\\r?\\n)${leadingLineWhitespace}--${escapedBoundary}`))
  if (parts.length < 2) {
    return true
  }

  const bodyParts = parts.slice(1)
  for (const [index, part] of bodyParts.entries()) {
    if (part.startsWith('--')) {
      if (part.slice(2).trim() !== '' || index < bodyParts.length - 1) {
        return true
      }
      break
    }

    const content = part.replace(/^[ \t]*\r?\n/, '')
    const separator = findHeaderBodySeparator(content)
    if (!separator) {
      return true
    }

    const rawHeaders = content.slice(0, separator.index)
    const partBody = content.slice(separator.index + separator.length).replace(/\r?\n$/, '')
    const unfoldedHeaders = rawHeaders.replace(/\r?\n[ \t]+/g, ' ')

    for (const line of unfoldedHeaders.split(/\r?\n/)) {
      const colonIndex = line.indexOf(':')
      if (colonIndex === -1) continue

      const headerName = line.slice(0, colonIndex).trim().toLowerCase()
      const headerValue = line.slice(colonIndex + 1).trim()

      if (
        headerName === 'content-type' &&
        (/^multipart\//i.test(headerValue) || isReservedOverrideParam(headerValue, partBody, options))
      ) {
        return true
      }

      if (headerName === 'content-id' && isReservedOverrideParam(headerValue, partBody, options)) {
        return true
      }

      if (headerName === 'content-disposition') {
        for (const name of extractDispositionNames(headerValue)) {
          if (isReservedOverrideParam(name, partBody, options)) {
            return true
          }
        }
      }
    }
  }

  return false
}
