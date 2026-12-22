import {generateCertificate} from './mkcert.js'
import {generateCertificatePrompt} from '../prompts/dev.js'
import {
  chmod,
  fileExists,
  fileHasExecutablePermissions,
  fileRealPath,
  mkdir,
  readdir,
  readFile,
  renameFile,
  symlink,
  writeFile,
} from '@shopify/cli-kit/node/fs'
import {describe, vi, expect, afterEach} from 'vitest'
import {exec, isWsl} from '@shopify/cli-kit/node/system'
import {dirname, joinPath} from '@shopify/cli-kit/node/path'
import {cacheVendorBinariesDirectory} from '@shopify/cli-kit/node/context/local'
import which from 'which'
import {downloadGitHubRelease} from '@shopify/cli-kit/node/github'
import {testWithTempDir} from '@shopify/cli-kit/node/testing/test-with-temp-dir'
import {AbortError} from '@shopify/cli-kit/node/error'
import {fetch, Response} from '@shopify/cli-kit/node/http'
import {mockAndCaptureOutput} from '@shopify/cli-kit/node/testing/output'
import {keypress, renderWarning} from '@shopify/cli-kit/node/ui'
import * as crypto from 'node:crypto'
import {lstat} from 'node:fs/promises'
// eslint-disable-next-line no-restricted-imports -- POSIX literal backslash tests must bypass pathe separator normalization.
import {join as nativeJoin} from 'node:path'
import {Transform} from 'node:stream'

vi.mock('@shopify/cli-kit/node/context/local', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shopify/cli-kit/node/context/local')>()
  return {
    ...actual,
    cacheVendorBinariesDirectory: vi.fn(actual.cacheVendorBinariesDirectory),
  }
})
vi.mock('@shopify/cli-kit/node/fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shopify/cli-kit/node/fs')>()
  return {
    ...actual,
    renameFile: vi.fn(actual.renameFile),
  }
})
vi.mock('@shopify/cli-kit/node/system')
vi.mock('which')
vi.mock('@shopify/cli-kit/node/github')
vi.mock('../prompts/dev.js')
vi.mock('@shopify/cli-kit/node/http')
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>()
  return {
    ...actual,
    createHash: vi.fn(actual.createHash),
  }
})
vi.mock('@shopify/cli-kit/node/ui', async () => {
  const actual = await vi.importActual('@shopify/cli-kit/node/ui')
  return {
    ...actual,
    renderWarning: vi.fn(),
    keypress: vi.fn(),
  }
})

const LINUX_AMD64_SHA256 = '6d31c65b03972c6dc4a14ab429f2928300518b26503f58723e532d1b0a3bbb52'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function stagingPathPattern(cachedMkcertPath: string): RegExp {
  return new RegExp(`^${escapeRegExp(cachedMkcertPath)}\\.[^/\\\\]+\\.tmp$`)
}

function setupTestDirs(tempDir: string) {
  const appDirectory = joinPath(tempDir, 'app')
  const cacheDirectory = joinPath(tempDir, 'cache')
  vi.mocked(cacheVendorBinariesDirectory).mockReturnValue(cacheDirectory)
  return {appDirectory, cacheDirectory}
}

async function createSystemMkcert(
  tempDir: string,
  directoryName = 'system-bin',
): Promise<{path: string; realPath: string}> {
  const systemBinDirectory = joinPath(tempDir, directoryName)
  await mkdir(systemBinDirectory)
  const mkcertPath = joinPath(systemBinDirectory, 'mkcert')
  await writeFile(mkcertPath, '#!/bin/sh\n')
  if (process.platform !== 'win32') {
    await chmod(mkcertPath, 0o755)
  }
  return {path: mkcertPath, realPath: await fileRealPath(mkcertPath)}
}

function mockDownloadWritesBinary(content = 'downloaded mkcert binary') {
  vi.mocked(downloadGitHubRelease).mockImplementation(async (_repo, _version, _assetName, targetPath) => {
    await mkdir(dirname(targetPath))
    await writeFile(targetPath, content)
    if (process.platform !== 'win32') {
      await chmod(targetPath, 0o755)
    }
  })
}

async function stagingFilesIn(cacheDirectory: string): Promise<string[]> {
  if (!(await fileExists(cacheDirectory))) return []
  const entries = await readdir(cacheDirectory)
  return entries.filter((entry) => entry.endsWith('.tmp'))
}

function mockExecWritesCert(appDirectory: string, expectedCommand?: string) {
  vi.mocked(exec).mockImplementation(async (command) => {
    if (expectedCommand !== undefined) {
      expect(command).toBe(expectedCommand)
    }
    await mkdir(joinPath(appDirectory, '.shopify'))
    await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
    await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')
  })
}

function mockHashToReturnDigest(digest: string, expectedBytes: string) {
  let received = ''
  vi.mocked(crypto.createHash).mockImplementationOnce(() => {
    const stream = new Transform({
      transform(chunk, _encoding, callback) {
        received += chunk.toString('utf8')
        callback()
      },
    }) as unknown as crypto.Hash
    stream.digest = (() => {
      expect(received).toBe(expectedBytes)
      return digest
    }) as unknown as crypto.Hash['digest']
    return stream
  })
}

describe('mkcert', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  describe('generateCertificate', () => {
    testWithTempDir('generates a certificate using hard-coded mkcert path', async ({tempDir}) => {
      const {appDirectory} = setupTestDirs(tempDir)
      mockExecWritesCert(appDirectory, '/path/to/mkcert')

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        env: {
          SHOPIFY_CLI_MKCERT_BINARY: '/path/to/mkcert',
        },
        platform: 'linux',
        arch: 'x64',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
      expect(downloadGitHubRelease).not.toHaveBeenCalled()
      expect(fetch).not.toHaveBeenCalled()
    })

    testWithTempDir('generates a certificate using mkcert from system PATH', async ({tempDir}) => {
      const {appDirectory} = setupTestDirs(tempDir)
      const systemMkcert = await createSystemMkcert(tempDir)

      vi.mocked(which).mockResolvedValue([systemMkcert.path] as never)
      mockExecWritesCert(appDirectory, systemMkcert.realPath)

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
      expect(downloadGitHubRelease).not.toHaveBeenCalled()
      expect(fetch).not.toHaveBeenCalled()
    })

    testWithTempDir('generates a certificate using a downloaded mkcert on linux', async ({tempDir}) => {
      const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)

      const cachedMkcertPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')
      mockDownloadWritesBinary()
      mockExecWritesCert(appDirectory, cachedMkcertPath)

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
      expect(generateCertificatePrompt).toHaveBeenCalled()
      expect(downloadGitHubRelease).toHaveBeenCalledWith(
        'FiloSottile/mkcert',
        'v1.4.4',
        'mkcert-v1.4.4-linux-amd64',
        expect.stringMatching(stagingPathPattern(cachedMkcertPath)),
        {sha256: LINUX_AMD64_SHA256},
      )
      await expect(readFile(cachedMkcertPath)).resolves.toBe('downloaded mkcert binary')
      await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])
    })

    testWithTempDir('generates a certificate using a downloaded mkcert on darwin', async ({tempDir}) => {
      const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)

      const cachedMkcertPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-darwin-arm64')
      mockDownloadWritesBinary()
      mockExecWritesCert(appDirectory, cachedMkcertPath)

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'darwin',
        arch: 'arm64',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
      expect(downloadGitHubRelease).toHaveBeenCalledWith(
        'FiloSottile/mkcert',
        'v1.4.4',
        'mkcert-v1.4.4-darwin-arm64',
        expect.stringMatching(stagingPathPattern(cachedMkcertPath)),
        {sha256: 'c8af0df44bce04359794dad8ea28d750437411d632748049d08644ffb66a60c6'},
      )
      await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])
    })

    testWithTempDir('generates a certificate using a downloaded mkcert.exe on windows with WSL', async ({tempDir}) => {
      const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)

      const cachedMkcertPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-windows-amd64.exe')
      vi.mocked(isWsl).mockResolvedValue(true)
      vi.mocked(keypress).mockResolvedValue(undefined)
      mockDownloadWritesBinary()
      mockExecWritesCert(appDirectory, cachedMkcertPath)

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'win32',
        arch: 'x64',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
      expect(generateCertificatePrompt).toHaveBeenCalled()
      expect(downloadGitHubRelease).toHaveBeenCalledWith(
        'FiloSottile/mkcert',
        'v1.4.4',
        'mkcert-v1.4.4-windows-amd64.exe',
        expect.stringMatching(stagingPathPattern(cachedMkcertPath)),
        {sha256: 'd2660b50a9ed59eada480750561c96abc2ed4c9a38c6a24d93e30e0977631398'},
      )
      await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])

      // Verify WSL warning was shown and keypress was called
      expect(renderWarning).toHaveBeenCalledWith({
        headline: "It looks like you're using WSL.",
        body: ['Additional steps are required to configure certificate trust in Windows.'],
        link: {
          label: 'See Shopify CLI documentation',
          url: 'https://shopify.dev/docs/apps/build/cli-for-apps/networking-options#localhost-based-development-with-windows-subsystem-for-linux-wsl',
        },
      })
      expect(keypress).toHaveBeenCalled()
    })

    testWithTempDir.for([
      {
        platform: 'darwin',
        arch: 'arm64',
        assetName: 'mkcert-v1.4.4-darwin-arm64',
        sha256: 'c8af0df44bce04359794dad8ea28d750437411d632748049d08644ffb66a60c6',
      },
      {
        platform: 'darwin',
        arch: 'x64',
        assetName: 'mkcert-v1.4.4-darwin-amd64',
        sha256: 'a32dfab51f1845d51e810db8e47dcf0e6b51ae3422426514bf5a2b8302e97d4e',
      },
      {
        platform: 'linux',
        arch: 'arm64',
        assetName: 'mkcert-v1.4.4-linux-arm64',
        sha256: 'b98f2cc69fd9147fe4d405d859c57504571adec0d3611c3eefd04107c7ac00d0',
      },
      {
        platform: 'linux',
        arch: 'x64',
        assetName: 'mkcert-v1.4.4-linux-amd64',
        sha256: LINUX_AMD64_SHA256,
      },
      {
        platform: 'win32',
        arch: 'x64',
        assetName: 'mkcert-v1.4.4-windows-amd64.exe',
        sha256: 'd2660b50a9ed59eada480750561c96abc2ed4c9a38c6a24d93e30e0977631398',
      },
    ] as const)(
      'downloads $assetName into the user binary cache with its pinned SHA-256 digest',
      async ({platform, arch, assetName, sha256}, {tempDir}) => {
        // GIVEN
        const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
        const expectedPath = joinPath(cacheDirectory, assetName)
        mockDownloadWritesBinary()
        mockExecWritesCert(appDirectory, expectedPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({appDirectory, platform, arch})

        // THEN
        expect(downloadGitHubRelease).toHaveBeenCalledWith(
          'FiloSottile/mkcert',
          'v1.4.4',
          assetName,
          expect.stringMatching(stagingPathPattern(expectedPath)),
          {sha256},
        )
        await expect(fileExists(expectedPath)).resolves.toBe(true)
        await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])
      },
    )

    testWithTempDir(
      'does not save or run a downloaded mkcert whose SHA-256 digest does not match',
      async ({tempDir}) => {
        // GIVEN
        const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
        const actualGitHub =
          await vi.importActual<typeof import('@shopify/cli-kit/node/github')>('@shopify/cli-kit/node/github')
        vi.mocked(downloadGitHubRelease).mockImplementationOnce(actualGitHub.downloadGitHubRelease)
        vi.mocked(fetch).mockResolvedValue({
          ok: true,
          arrayBuffer: async () => Buffer.from('a binary that is not the mkcert release'),
        } as unknown as Response)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        const result = generateCertificate({appDirectory, platform: 'linux', arch: 'x64'})

        // THEN
        await expect(result).rejects.toThrow(AbortError)
        expect(exec).not.toHaveBeenCalled()
        await expect(fileExists(joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64'))).resolves.toBe(false)
        await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])
      },
    )

    testWithTempDir(
      'ignores a .shopify/mkcert file in the app directory and uses the cached binary',
      async ({tempDir}) => {
        // GIVEN
        const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
        const localMkcert = joinPath(appDirectory, '.shopify', 'mkcert')
        await mkdir(joinPath(appDirectory, '.shopify'))
        await writeFile(localMkcert, 'local mkcert file')

        const expectedCachedPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')
        vi.mocked(which).mockResolvedValue(null as never)
        mockDownloadWritesBinary()
        mockExecWritesCert(appDirectory, expectedCachedPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(exec).not.toHaveBeenCalledWith(localMkcert, expect.anything())
        expect(downloadGitHubRelease).toHaveBeenCalledWith(
          'FiloSottile/mkcert',
          'v1.4.4',
          'mkcert-v1.4.4-linux-amd64',
          expect.stringMatching(stagingPathPattern(expectedCachedPath)),
          {sha256: LINUX_AMD64_SHA256},
        )
      },
    )

    testWithTempDir(
      'ignores a .shopify/mkcert.exe file in the app directory on Windows when system mkcert exists',
      async ({tempDir}) => {
        // GIVEN
        const {appDirectory} = setupTestDirs(tempDir)
        const localMkcert = joinPath(appDirectory, '.shopify', 'mkcert.exe')
        await mkdir(joinPath(appDirectory, '.shopify'))
        await writeFile(localMkcert, 'local mkcert file')

        const systemMkcert = await createSystemMkcert(tempDir)
        vi.mocked(which).mockResolvedValue([systemMkcert.path] as never)
        mockExecWritesCert(appDirectory, systemMkcert.realPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          platform: 'win32',
          arch: 'x64',
        })

        // THEN
        expect(exec).toHaveBeenCalledWith(systemMkcert.realPath, expect.any(Array))
        expect(exec).not.toHaveBeenCalledWith(localMkcert, expect.anything())
      },
    )

    testWithTempDir(
      'ignores a PATH candidate inside the app directory and uses a system mkcert instead',
      async ({tempDir}) => {
        // GIVEN
        const {appDirectory} = setupTestDirs(tempDir)
        await mkdir(appDirectory)
        const appDirMkcert = joinPath(appDirectory, 'mkcert')
        await writeFile(appDirMkcert, 'app dir mkcert')

        const systemMkcert = await createSystemMkcert(tempDir)
        vi.mocked(which).mockResolvedValue([appDirMkcert, systemMkcert.path] as never)
        mockExecWritesCert(appDirectory, systemMkcert.realPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(exec).toHaveBeenCalledWith(systemMkcert.realPath, expect.any(Array))
        expect(exec).not.toHaveBeenCalledWith(appDirMkcert, expect.anything())
      },
    )

    testWithTempDir('ignores relative PATH candidates and falls back to the cached binary', async ({tempDir}) => {
      // GIVEN
      const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
      const expectedCachedPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')
      vi.mocked(which).mockResolvedValue(['./mkcert', 'mkcert'] as never)
      mockDownloadWritesBinary()
      mockExecWritesCert(appDirectory, expectedCachedPath)
      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

      // WHEN
      await generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      // THEN
      expect(downloadGitHubRelease).toHaveBeenCalledWith(
        'FiloSottile/mkcert',
        'v1.4.4',
        'mkcert-v1.4.4-linux-amd64',
        expect.stringMatching(stagingPathPattern(expectedCachedPath)),
        {sha256: LINUX_AMD64_SHA256},
      )
      expect(exec).toHaveBeenCalledWith(expectedCachedPath, expect.any(Array))
    })

    testWithTempDir(
      'ignores a relative POSIX PATH candidate starting with a backslash and falls back to the cached binary',
      async ({tempDir}) => {
        if (process.platform === 'win32') return

        // GIVEN
        const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
        const expectedCachedPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')
        vi.mocked(which).mockResolvedValue(['\\foo\\mkcert'] as never)
        mockDownloadWritesBinary()
        mockExecWritesCert(appDirectory, expectedCachedPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(exec).toHaveBeenCalledWith(expectedCachedPath, expect.any(Array))
      },
    )

    testWithTempDir(
      'ignores a PATH candidate in the current working directory and uses a system mkcert instead',
      async ({tempDir}) => {
        // GIVEN
        const {appDirectory} = setupTestDirs(tempDir)
        const workingDirectory = joinPath(tempDir, 'workspace')
        await mkdir(workingDirectory)
        vi.stubEnv('INIT_CWD', workingDirectory)

        const cwdMkcert = joinPath(workingDirectory, 'mkcert')
        await writeFile(cwdMkcert, 'cwd mkcert')

        const systemMkcert = await createSystemMkcert(tempDir)
        vi.mocked(which).mockResolvedValue([cwdMkcert, systemMkcert.path] as never)
        mockExecWritesCert(appDirectory, systemMkcert.realPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(exec).toHaveBeenCalledWith(systemMkcert.realPath, expect.any(Array))
        expect(exec).not.toHaveBeenCalledWith(cwdMkcert, expect.anything())
      },
    )

    testWithTempDir(
      'allows a system mkcert in a sibling subdirectory when the working directory is a parent directory',
      async ({tempDir}) => {
        // GIVEN
        const appDirectory = joinPath(tempDir, 'projects', 'my-app')
        const cacheDirectory = joinPath(tempDir, 'cache')
        vi.mocked(cacheVendorBinariesDirectory).mockReturnValue(cacheDirectory)
        vi.stubEnv('INIT_CWD', tempDir)
        await mkdir(appDirectory)

        const systemMkcert = await createSystemMkcert(tempDir, 'bin')
        vi.mocked(which).mockResolvedValue([systemMkcert.path] as never)
        mockExecWritesCert(appDirectory, systemMkcert.realPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(exec).toHaveBeenCalledWith(systemMkcert.realPath, expect.any(Array))
        expect(downloadGitHubRelease).not.toHaveBeenCalled()
      },
    )

    testWithTempDir('ignores a PATH symlink targeting a file inside the app directory', async ({tempDir}) => {
      if (process.platform === 'win32') return

      // GIVEN
      const {appDirectory} = setupTestDirs(tempDir)
      const externalBinDir = joinPath(tempDir, 'external-bin')
      await mkdir(appDirectory)
      await mkdir(externalBinDir)

      const targetInApp = joinPath(appDirectory, 'local-mkcert')
      await writeFile(targetInApp, '#!/bin/sh\n')
      await chmod(targetInApp, 0o755)
      await symlink(targetInApp, joinPath(externalBinDir, 'mkcert'))

      const systemMkcert = await createSystemMkcert(tempDir)
      const actualWhich = (await vi.importActual<{default: typeof which}>('which')).default
      vi.mocked(which).mockImplementationOnce(actualWhich)
      mockExecWritesCert(appDirectory, systemMkcert.realPath)
      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

      // WHEN
      await generateCertificate({
        appDirectory,
        env: {PATH: `${externalBinDir}:${dirname(systemMkcert.path)}`},
        platform: 'linux',
        arch: 'x64',
      })

      // THEN
      expect(exec).toHaveBeenCalledWith(systemMkcert.realPath, expect.any(Array))
      expect(downloadGitHubRelease).not.toHaveBeenCalled()
    })

    testWithTempDir(
      'ignores a POSIX PATH candidate inside the app directory when its directory name contains backslashes',
      async ({tempDir}) => {
        if (process.platform === 'win32') return

        // GIVEN
        const {appDirectory} = setupTestDirs(tempDir)
        const backslashSubdir = nativeJoin(appDirectory, 'a\\..\\..\\outside')
        await mkdir(backslashSubdir)
        const appSubdirMkcert = nativeJoin(backslashSubdir, 'mkcert')
        await writeFile(appSubdirMkcert, '#!/bin/sh\n')
        await chmod(appSubdirMkcert, 0o755)

        const systemMkcert = await createSystemMkcert(tempDir)
        const actualWhich = (await vi.importActual<{default: typeof which}>('which')).default
        vi.mocked(which).mockImplementationOnce(actualWhich)
        mockExecWritesCert(appDirectory, systemMkcert.realPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          env: {PATH: `${backslashSubdir}:${dirname(systemMkcert.path)}`},
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(exec).toHaveBeenCalledWith(systemMkcert.realPath, expect.any(Array))
        expect(exec).not.toHaveBeenCalledWith(appSubdirMkcert, expect.anything())
      },
    )

    testWithTempDir(
      'ignores a POSIX PATH candidate in the working directory when its directory name contains backslashes',
      async ({tempDir}) => {
        if (process.platform === 'win32') return

        // GIVEN
        const {appDirectory} = setupTestDirs(tempDir)
        const workingDirectory = nativeJoin(tempDir, 'work\\dir')
        await mkdir(workingDirectory)
        vi.stubEnv('INIT_CWD', workingDirectory)

        const cwdMkcert = nativeJoin(workingDirectory, 'mkcert')
        await writeFile(cwdMkcert, '#!/bin/sh\n')
        await chmod(cwdMkcert, 0o755)

        const systemMkcert = await createSystemMkcert(tempDir)
        const actualWhich = (await vi.importActual<{default: typeof which}>('which')).default
        vi.mocked(which).mockImplementationOnce(actualWhich)
        mockExecWritesCert(appDirectory, systemMkcert.realPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          env: {PATH: `${workingDirectory}:${dirname(systemMkcert.path)}`},
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(exec).toHaveBeenCalledWith(systemMkcert.realPath, expect.any(Array))
        expect(exec).not.toHaveBeenCalledWith(cwdMkcert, expect.anything())
      },
    )

    testWithTempDir('executes the canonical realpath of a system mkcert symlink', async ({tempDir}) => {
      if (process.platform === 'win32') return

      // GIVEN
      const {appDirectory} = setupTestDirs(tempDir)
      const systemMkcert = await createSystemMkcert(tempDir, 'cellar-bin')
      const symlinkBinDir = joinPath(tempDir, 'homebrew-bin')
      await mkdir(symlinkBinDir)
      const symlinkPath = joinPath(symlinkBinDir, 'mkcert')
      await symlink(systemMkcert.path, symlinkPath)

      const actualWhich = (await vi.importActual<{default: typeof which}>('which')).default
      vi.mocked(which).mockImplementationOnce(actualWhich)
      mockExecWritesCert(appDirectory, systemMkcert.realPath)
      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

      // WHEN
      await generateCertificate({
        appDirectory,
        env: {PATH: symlinkBinDir},
        platform: 'linux',
        arch: 'x64',
      })

      // THEN
      expect(exec).toHaveBeenCalledWith(systemMkcert.realPath, expect.any(Array))
      expect(exec).not.toHaveBeenCalledWith(symlinkPath, expect.anything())
      expect(downloadGitHubRelease).not.toHaveBeenCalled()
    })

    testWithTempDir('ignores a PATH candidate whose realpath cannot be resolved', async ({tempDir}) => {
      // GIVEN
      const {appDirectory} = setupTestDirs(tempDir)
      const missingMkcert = joinPath(tempDir, 'missing-bin', 'mkcert')
      const systemMkcert = await createSystemMkcert(tempDir)

      vi.mocked(which).mockResolvedValue([missingMkcert, systemMkcert.path] as never)
      mockExecWritesCert(appDirectory, systemMkcert.realPath)
      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

      // WHEN
      await generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      // THEN
      expect(exec).toHaveBeenCalledWith(systemMkcert.realPath, expect.any(Array))
      expect(exec).not.toHaveBeenCalledWith(missingMkcert, expect.anything())
    })

    testWithTempDir(
      'reuses a cached mkcert binary without re-downloading when its SHA-256 digest matches',
      async ({tempDir}) => {
        // GIVEN
        const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
        await mkdir(cacheDirectory)
        const cachedMkcertPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')
        await writeFile(cachedMkcertPath, 'verified cached mkcert bytes')
        if (process.platform !== 'win32') {
          await chmod(cachedMkcertPath, 0o644)
        }

        mockHashToReturnDigest(LINUX_AMD64_SHA256, 'verified cached mkcert bytes')
        vi.mocked(which).mockResolvedValue(null as never)
        mockExecWritesCert(appDirectory, cachedMkcertPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(downloadGitHubRelease).not.toHaveBeenCalled()
        expect(exec).toHaveBeenCalledWith(cachedMkcertPath, expect.any(Array))
        if (process.platform !== 'win32') {
          await expect(fileHasExecutablePermissions(cachedMkcertPath)).resolves.toBe(true)
        }
      },
    )

    testWithTempDir(
      'atomically replaces a cached mkcert binary whose SHA-256 digest does not match without deleting it first',
      async ({tempDir}) => {
        // GIVEN
        const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
        await mkdir(cacheDirectory)
        const cachedMkcertPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')
        await writeFile(cachedMkcertPath, 'stale cached binary')

        vi.mocked(downloadGitHubRelease).mockImplementationOnce(async (_repo, _version, _assetName, targetPath) => {
          // Verify the existing cache entry was not removed before the replacement finished staging.
          await expect(readFile(cachedMkcertPath)).resolves.toBe('stale cached binary')
          await writeFile(targetPath, 'fresh verified binary')
          if (process.platform !== 'win32') {
            await chmod(targetPath, 0o755)
          }
        })
        vi.mocked(which).mockResolvedValue(null as never)
        mockExecWritesCert(appDirectory, cachedMkcertPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(exec).toHaveBeenCalledWith(cachedMkcertPath, expect.any(Array))
        await expect(readFile(cachedMkcertPath)).resolves.toBe('fresh verified binary')
        await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])
      },
    )

    testWithTempDir(
      'does not run a cached mkcert binary when re-download digest verification fails',
      async ({tempDir}) => {
        // GIVEN
        const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
        await mkdir(cacheDirectory)
        const cachedMkcertPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')
        await writeFile(cachedMkcertPath, 'stale cached binary')

        const actualGitHub =
          await vi.importActual<typeof import('@shopify/cli-kit/node/github')>('@shopify/cli-kit/node/github')
        vi.mocked(downloadGitHubRelease).mockImplementationOnce(actualGitHub.downloadGitHubRelease)
        vi.mocked(fetch).mockResolvedValue({
          ok: true,
          arrayBuffer: async () => Buffer.from('still not the real mkcert binary'),
        } as unknown as Response)
        vi.mocked(which).mockResolvedValue(null as never)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        const result = generateCertificate({
          appDirectory,
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        await expect(result).rejects.toThrow(AbortError)
        expect(exec).not.toHaveBeenCalled()
        await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])
      },
    )

    testWithTempDir(
      'atomically replaces a symlink at the cached mkcert path with a regular file',
      async ({tempDir}) => {
        if (process.platform === 'win32') return

        // GIVEN
        const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
        await mkdir(cacheDirectory)
        const externalTarget = joinPath(tempDir, 'external-file')
        await writeFile(externalTarget, 'external content')
        const cachedMkcertPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')
        await symlink(externalTarget, cachedMkcertPath)

        mockDownloadWritesBinary('verified replacement binary')
        vi.mocked(which).mockResolvedValue(null as never)
        mockExecWritesCert(appDirectory, cachedMkcertPath)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({
          appDirectory,
          platform: 'linux',
          arch: 'x64',
        })

        // THEN
        expect(exec).toHaveBeenCalledWith(cachedMkcertPath, expect.any(Array))
        const stats = await lstat(cachedMkcertPath)
        expect(stats.isFile()).toBe(true)
        await expect(readFile(cachedMkcertPath)).resolves.toBe('verified replacement binary')
        await expect(readFile(externalTarget)).resolves.toBe('external content')
        await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])
      },
    )

    testWithTempDir('reuses a verified binary installed concurrently when atomic rename fails', async ({tempDir}) => {
      // GIVEN
      const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
      await mkdir(cacheDirectory)
      const cachedMkcertPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')
      await writeFile(cachedMkcertPath, 'stale cached binary')

      vi.mocked(downloadGitHubRelease).mockImplementationOnce(async (_repo, _version, _assetName, targetPath) => {
        // Simulate another process publishing a verified replacement while this process downloads.
        await writeFile(cachedMkcertPath, 'concurrently installed mkcert')
        if (process.platform !== 'win32') {
          await chmod(cachedMkcertPath, 0o755)
        }
        await writeFile(targetPath, 'local staged mkcert')
        if (process.platform !== 'win32') {
          await chmod(targetPath, 0o755)
        }
      })
      vi.mocked(renameFile).mockImplementationOnce(async () => {
        mockHashToReturnDigest(LINUX_AMD64_SHA256, 'concurrently installed mkcert')
        throw new Error('EPERM: operation not permitted, rename')
      })
      vi.mocked(which).mockResolvedValue(null as never)
      mockExecWritesCert(appDirectory, cachedMkcertPath)
      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

      // WHEN
      await generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      // THEN
      expect(exec).toHaveBeenCalledWith(cachedMkcertPath, expect.any(Array))
      await expect(readFile(cachedMkcertPath)).resolves.toBe('concurrently installed mkcert')
      await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])
    })

    testWithTempDir('rethrows and does not run an unverified binary when atomic rename fails', async ({tempDir}) => {
      // GIVEN
      const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
      await mkdir(cacheDirectory)
      const cachedMkcertPath = joinPath(cacheDirectory, 'mkcert-v1.4.4-linux-amd64')

      mockDownloadWritesBinary('staged mkcert')
      vi.mocked(renameFile).mockImplementationOnce(async () => {
        await writeFile(cachedMkcertPath, 'unverified concurrent binary')
        throw new Error('EPERM: operation not permitted, rename')
      })
      vi.mocked(which).mockResolvedValue(null as never)
      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

      // WHEN
      const result = generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      // THEN
      await expect(result).rejects.toThrow('EPERM: operation not permitted, rename')
      expect(exec).not.toHaveBeenCalled()
      await expect(stagingFilesIn(cacheDirectory)).resolves.toEqual([])
    })

    testWithTempDir('skips certificate generation if the user does not confirm', async ({tempDir}) => {
      const {appDirectory} = setupTestDirs(tempDir)
      vi.mocked(generateCertificatePrompt).mockResolvedValue(false)
      const generatePromise = generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      await expect(generatePromise).rejects.toThrow(AbortError)
      expect(generateCertificatePrompt).toHaveBeenCalled()
      expect(exec).not.toHaveBeenCalled()
      expect(downloadGitHubRelease).not.toHaveBeenCalled()
    })

    testWithTempDir('generates a certificate without prompting when forceInstall is true', async ({tempDir}) => {
      const {appDirectory} = setupTestDirs(tempDir)
      mockDownloadWritesBinary()
      mockExecWritesCert(appDirectory)

      await generateCertificate({
        appDirectory,
        forceInstall: true,
        platform: 'linux',
        arch: 'x64',
      })

      expect(generateCertificatePrompt).not.toHaveBeenCalled()
      expect(exec).toHaveBeenCalled()
    })

    testWithTempDir(
      'fails without prompting when forceInstall is false and certificates are missing',
      async ({tempDir}) => {
        const {appDirectory} = setupTestDirs(tempDir)
        const generatePromise = generateCertificate({
          appDirectory,
          forceInstall: false,
          platform: 'linux',
          arch: 'x64',
        })

        await expect(generatePromise).rejects.toThrow(AbortError)
        expect(generateCertificatePrompt).not.toHaveBeenCalled()
        expect(exec).not.toHaveBeenCalled()
      },
    )

    testWithTempDir('skips certificate generation if the certificate already exists', async ({tempDir}) => {
      const {appDirectory} = setupTestDirs(tempDir)
      await mkdir(joinPath(appDirectory, '.shopify'))
      await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
      await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')

      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
      expect(generateCertificatePrompt).not.toHaveBeenCalled()
      expect(exec).not.toHaveBeenCalled()
      expect(downloadGitHubRelease).not.toHaveBeenCalled()
    })
  })

  describe('LICENSE download', () => {
    async function setup(tempDir: string) {
      const {appDirectory, cacheDirectory} = setupTestDirs(tempDir)
      await mkdir(joinPath(appDirectory, '.shopify'))
      vi.mocked(which).mockResolvedValue(null as never)
      mockDownloadWritesBinary()
      mockExecWritesCert(appDirectory)
      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

      return {appDirectory, cacheDirectory}
    }

    testWithTempDir('downloads the mkcert LICENSE into the binary cache when downloading mkcert', async ({tempDir}) => {
      // GIVEN
      const {appDirectory, cacheDirectory} = await setup(tempDir)

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        text: async () => 'LICENSE CONTENT',
      } as unknown as Response)

      vi.mocked(fetch).mockImplementation(mockFetch)

      // WHEN
      await generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      // THEN
      expect(mockFetch).toHaveBeenCalledWith(
        'https://raw.githubusercontent.com/FiloSottile/mkcert/refs/tags/v1.4.4/LICENSE',
      )

      const licensePath = joinPath(cacheDirectory, 'mkcert-v1.4.4-LICENSE')
      await expect(readFile(licensePath)).resolves.toBe('LICENSE CONTENT')
    })

    testWithTempDir('Renders info if the fetch status for the LICENSE is not ok', async ({tempDir}) => {
      // GIVEN
      const {appDirectory} = await setup(tempDir)

      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        text: async () => 'LICENSE CONTENT',
      } as unknown as Response)
      const mockOutput = mockAndCaptureOutput()

      vi.mocked(fetch).mockImplementation(mockFetch)

      // WHEN
      await generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      // THEN
      expect(mockOutput.info()).toMatch('Failed to download mkcert license.')
    })

    testWithTempDir('Renders info if the fetch throws', async ({tempDir}) => {
      // GIVEN
      const {appDirectory} = await setup(tempDir)

      const mockFetch = vi.fn().mockRejectedValue(new Error('Oops!'))
      const mockOutput = mockAndCaptureOutput()

      vi.mocked(fetch).mockImplementation(mockFetch)

      // WHEN
      await generateCertificate({
        appDirectory,
        platform: 'linux',
        arch: 'x64',
      })

      // THEN
      expect(mockOutput.info()).toMatch('Failed to download mkcert license.')
    })
  })
})
