import install, {
  CURRENT_CLOUDFLARE_VERSION,
  cloudflaredBinaryPath,
  versionIsGreaterThan,
} from './install-cloudflared.js'
import * as http from '@shopify/cli-kit/node/http'
import * as system from '@shopify/cli-kit/node/system'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import {inTemporaryDirectory, readFile, readdir, renameFile, writeFile, fileExists} from '@shopify/cli-kit/node/fs'
import {basename, dirname, joinPath} from '@shopify/cli-kit/node/path'
import {afterEach, describe, expect, test, vi} from 'vitest'
import {Response} from 'node-fetch'
import {writeFileSync} from 'fs'
// eslint-disable-next-line no-restricted-imports
import * as childProcess from 'child_process'

vi.mock('@shopify/cli-kit/node/http')

vi.mock('child_process')

vi.mock('@shopify/cli-kit/node/fs', async (importOriginal) => {
  const original = await importOriginal<typeof import('@shopify/cli-kit/node/fs')>()
  return {...original, renameFile: vi.fn(original.renameFile)}
})

vi.mock('@shopify/cli-kit/node/system', async (importOriginal) => {
  const original = await importOriginal<typeof import('@shopify/cli-kit/node/system')>()
  return {...original, exec: vi.fn()}
})

describe('install-cloudflare', () => {
  afterEach(() => vi.unstubAllEnvs())

  const mockFetch = (ok = true) => {
    vi.mocked(http.fetch).mockResolvedValue(
      new Response('cloudflared content', {status: ok ? 200 : 404, statusText: ok ? 'OK' : 'Not Found'}),
    )
  }

  const mockTarExtraction = () => {
    vi.mocked(system.exec).mockImplementation(async (_command, _args, options) => {
      const cwd = options?.cwd as string
      writeFileSync(joinPath(cwd, 'cloudflared'), 'extracted binary')
    })
  }

  test('install is ignored if SHOPIFY_CLI_IGNORE_CLOUDFLARED is present', async () => {
    await inTemporaryDirectory(async (_tmpDir) => {
      // Given
      const env = {SHOPIFY_CLI_IGNORE_CLOUDFLARED: 'true'}
      mockFetch()

      // When
      await install(env)

      // Then
      expect(http.fetch).not.toHaveBeenCalled()
    })
  })

  test('downloads the correct binary for macOS x64', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      mockTarExtraction()

      // When
      await install(env, 'darwin', 'x64')

      // Then
      expect(http.fetch).toHaveBeenCalledWith(
        'https://github.com/cloudflare/cloudflared/releases/download/2026.10.3/cloudflared-darwin-amd64.tgz',
        expect.anything(),
        'slow-request',
      )
      await expect(fileExists(binPath)).resolves.toBe(true)
      await expect(readFile(binPath)).resolves.toBe('extracted binary')
      expect(system.exec).toHaveBeenCalledWith('tar', ['-xzf', 'cloudflared-darwin-amd64.tgz'], {
        cwd: expect.stringContaining(tmpDir),
      })
      expect(childProcess.execSync).not.toHaveBeenCalled()
      await expect(readdir(tmpDir)).resolves.toEqual(['cloudflared'])
    })
  })

  test('installs at a custom macOS install path with a space', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'my cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      mockTarExtraction()

      // When
      await install(env, 'darwin', 'arm64')

      // Then
      expect(system.exec).toHaveBeenCalledWith('tar', ['-xzf', 'cloudflared-darwin-arm64.tgz'], expect.anything())
      expect(childProcess.execSync).not.toHaveBeenCalled()
      await expect(readFile(binPath)).resolves.toBe('extracted binary')
    })
  })

  test('downloads the correct binary for macOS arm64', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      mockTarExtraction()

      // When
      await install(env, 'darwin', 'arm64')

      // Then
      expect(http.fetch).toHaveBeenCalledWith(
        'https://github.com/cloudflare/cloudflared/releases/download/2026.10.3/cloudflared-darwin-arm64.tgz',
        expect.anything(),
        'slow-request',
      )
      await expect(fileExists(binPath)).resolves.toBe(true)
    })
  })

  test('downloads the correct binary for linux', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()

      // When
      await install(env, 'linux', 'x64')

      // Then
      expect(http.fetch).toHaveBeenCalledWith(
        'https://github.com/cloudflare/cloudflared/releases/download/2026.10.3/cloudflared-linux-amd64',
        expect.anything(),
        'slow-request',
      )
      await expect(fileExists(binPath)).resolves.toBe(true)
      await expect(readFile(binPath)).resolves.toBe('cloudflared content')
    })
  })

  test('downloads the correct binary for windows', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared.exe')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()

      // When
      await install(env, 'win32', 'x64')

      // Then
      expect(http.fetch).toHaveBeenCalledWith(
        'https://github.com/cloudflare/cloudflared/releases/download/2026.10.3/cloudflared-windows-amd64.exe',
        expect.anything(),
        'slow-request',
      )
      await expect(fileExists(binPath)).resolves.toBe(true)
    })
  })

  test('installs in the binary cache, under a name with its version and target, so it survives CLI upgrades', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      vi.stubEnv('XDG_CACHE_HOME', tmpDir)
      mockFetch()

      // When
      await install({}, 'linux', 'x64')

      // Then
      const binPath = cloudflaredBinaryPath({}, 'linux', 'x64')
      expect(dirname(binPath)).toBe(cacheVendorBinariesDirectory())
      expect(basename(binPath)).toBe(`cloudflared-${CURRENT_CLOUDFLARE_VERSION}-linux-x64`)
      await expect(readFile(binPath)).resolves.toBe('cloudflared content')
      await expect(readdir(dirname(binPath))).resolves.toEqual([basename(binPath)])
    })
  })

  test('keeps the .exe extension of the binary in the binary cache on Windows', () => {
    expect(basename(cloudflaredBinaryPath({}, 'win32', 'x64'))).toBe(
      `cloudflared-${CURRENT_CLOUDFLARE_VERSION}-win32-x64.exe`,
    )
  })

  test('keeps a separate binary for each architecture that shares the binary cache', () => {
    expect(cloudflaredBinaryPath({}, 'linux', 'x64')).not.toBe(cloudflaredBinaryPath({}, 'linux', 'arm64'))
  })

  test('uses the binary that another process installed when the rename fails', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared.exe')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      vi.mocked(renameFile).mockImplementationOnce(async () => {
        await writeFile(binPath, 'cloudflared from another process')
        throw new Error('EPERM: operation not permitted, rename')
      })
      vi.mocked(childProcess.execFileSync).mockReturnValue(
        `cloudflared version ${CURRENT_CLOUDFLARE_VERSION} (built 2026-10-01-0000 UTC)`,
      )

      // When
      await install(env, 'win32', 'x64')

      // Then
      await expect(readFile(binPath)).resolves.toBe('cloudflared from another process')
      await expect(readdir(tmpDir)).resolves.toEqual(['cloudflared.exe'])
    })
  })

  test('fails when the rename fails and the binary that is still there is older than the one it needs', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared.exe')
      await writeFile(binPath, 'old cloudflared that another process is running')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      vi.mocked(childProcess.execFileSync).mockReturnValue(`cloudflared version 2000.0.0 (built 2023-03-13-1444 UTC)`)
      vi.mocked(renameFile).mockRejectedValueOnce(new Error('EPERM: operation not permitted, rename'))

      // When
      const result = install(env, 'win32', 'x64')

      // Then
      await expect(result).rejects.toThrow('EPERM: operation not permitted, rename')
      await expect(readFile(binPath)).resolves.toBe('old cloudflared that another process is running')
    })
  })

  test('fails when the rename fails and no binary is installed', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      mockFetch()
      vi.mocked(renameFile).mockRejectedValueOnce(new Error('EACCES: permission denied, rename'))

      // When
      const result = install(env, 'linux', 'x64')

      // Then
      await expect(result).rejects.toThrow('EACCES: permission denied, rename')
      await expect(readdir(tmpDir)).resolves.toEqual([])
    })
  })

  test('skips install if bin exists and current version is up to date', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      await writeFile(binPath, 'existing binary')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      vi.mocked(childProcess.execFileSync).mockReturnValue(
        `cloudflared version ${CURRENT_CLOUDFLARE_VERSION} (built 2023-03-13-1444 UTC)`,
      )
      mockFetch()

      // When
      await install(env, 'linux', 'x64')

      // Then
      expect(http.fetch).not.toHaveBeenCalled()
    })
  })

  test('updates install if bin exists but current version is not up to date', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given
      const binPath = joinPath(tmpDir, 'cloudflared')
      await writeFile(binPath, 'old binary')
      const env = {SHOPIFY_CLI_CLOUDFLARED_PATH: binPath}
      vi.mocked(childProcess.execFileSync).mockReturnValue(`cloudflared version 2000.0.0 (built 2023-03-13-1444 UTC)`)
      mockFetch()

      // When
      await install(env, 'linux', 'x64')

      // Then
      expect(http.fetch).toHaveBeenCalled()
      await expect(readFile(binPath)).resolves.toBe('cloudflared content')
    })
  })

  test('installs a version whose quick tunnels support --post-quantum', () => {
    // cloudflared added --post-quantum to quick tunnels in 2022.10.1, and the tunnel passes it by default
    expect(versionIsGreaterThan(CURRENT_CLOUDFLARE_VERSION, '2022.10.0')).toBe(true)
  })

  test('throws an error if the platform is unsupported', async () => {
    await inTemporaryDirectory(async (_tmpDir) => {
      // Given
      const env = {}

      // When
      const res = install(env, 'freebsd', 'x64')

      // Then
      await expect(res).rejects.toThrow('Unsupported system platform: freebsd')
    })
  })

  test('throws an error if the architecture is unsupported', async () => {
    await inTemporaryDirectory(async (_tmpDir) => {
      // Given
      const env = {}

      // When
      const res = install(env, 'darwin', 'mips')

      // Then
      await expect(res).rejects.toThrow('Unsupported system arch: mips')
    })
  })
})

describe('version-compare', () => {
  test('versionIsGreaterThan correctly compares versions', () => {
    expect(versionIsGreaterThan('1.0.0', '0.9.0')).toBe(true)
    expect(versionIsGreaterThan('0.9.0', '1.0.0')).toBe(false)
    expect(versionIsGreaterThan('1.0.0', '1.0.0')).toBe(false)
    expect(versionIsGreaterThan('1.0.0', '1.0.1')).toBe(false)
    expect(versionIsGreaterThan('1.0.1', '1.0.0')).toBe(true)
    expect(versionIsGreaterThan('2', '1.9.9')).toBe(true)
    expect(versionIsGreaterThan('2.9', '1.9.9')).toBe(true)
    expect(versionIsGreaterThan('2.9.9', '1.9.9')).toBe(true)
    expect(versionIsGreaterThan('2.0.0', '3')).toBe(false)
    expect(versionIsGreaterThan('2.0.0', '3.0')).toBe(false)
    expect(versionIsGreaterThan('5', '4')).toBe(true)
    expect(versionIsGreaterThan('4', '5')).toBe(false)
  })
})
