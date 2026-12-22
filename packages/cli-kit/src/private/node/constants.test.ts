import {cacheFolder} from './constants.js'
import {normalizePath} from '../../public/node/path.js'
import {afterEach, describe, expect, test, vi} from 'vitest'

describe('cacheFolder', () => {
  afterEach(() => vi.unstubAllEnvs())

  test.each([
    ['linux', '/xdg/cache'],
    ['darwin', '/xdg/cache'],
    ['win32', 'C:\\xdg\\cache'],
    ['win32', 'D:/xdg/cache'],
  ] as const)('uses XDG_CACHE_HOME when the rules of %s count %s as absolute', (platform, xdgCacheHome) => {
    // Given
    vi.stubEnv('XDG_CACHE_HOME', xdgCacheHome)

    // When
    const got = normalizePath(cacheFolder(platform))

    // Then
    expect(got.startsWith(`${normalizePath(xdgCacheHome)}/`)).toBe(true)
  })

  test.each([
    ['linux', 'C:\\xdg\\cache'],
    ['darwin', 'C:\\xdg\\cache'],
    ['linux', 'xdg/cache'],
    ['win32', 'xdg\\cache'],
    ['win32', 'C:xdg'],
  ] as const)('ignores XDG_CACHE_HOME when the rules of %s count %s as relative', (platform, xdgCacheHome) => {
    // Given
    vi.stubEnv('XDG_CACHE_HOME', xdgCacheHome)

    // When
    const got = normalizePath(cacheFolder(platform))

    // Then
    expect(got.startsWith(normalizePath(xdgCacheHome))).toBe(false)
  })
})
