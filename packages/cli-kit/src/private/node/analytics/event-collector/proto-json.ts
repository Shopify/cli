import {JsonMap} from '../../../common/json.js'

export function byteLength(value: string): number {
  return Buffer.byteLength(value, 'utf8')
}

// ProtoJSON allows the years 1 to 9999.
export function timestamp(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 253402300799999) return undefined
  return new Date(Math.floor(value)).toISOString()
}

export function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

export function message(fields: JsonMap): JsonMap | undefined {
  return Object.values(fields).some((value) => value !== undefined) ? fields : undefined
}

export function truncate(value: string, maxLength: number): string {
  const characters = [...value]
  return characters.length > maxLength ? characters.slice(0, maxLength).join('') : value
}

export function text(value: string | null | undefined, maxLength: number): string | undefined {
  return value ? truncate(value, maxLength) : undefined
}

export function textList(value: unknown, maxItems: number, maxLength: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const items = value.filter((item): item is string => typeof item === 'string' && item.length > 0)
  return items.length > 0 ? items.slice(0, maxItems).map((item) => truncate(item, maxLength)) : undefined
}

export function bool(value: boolean | null | undefined): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

export function uint32(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(Math.max(Math.floor(value), 0), 0xffffffff)
    : undefined
}

// 64-bit integers are strings in ProtoJSON.
export function uint64(value: number | null | undefined): string | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? String(Math.max(Math.floor(value), 0)) : undefined
}

export function parseJson(value: string | null | undefined): unknown {
  if (!value) return undefined
  try {
    return JSON.parse(value)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return undefined
  }
}

export function isRecord(value: unknown): value is {[key: string]: unknown} {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
