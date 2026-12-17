import {generateCertificate} from './mkcert.js'
import {generateCertificatePrompt} from '../prompts/dev.js'
import * as fs from '@shopify/cli-kit/node/fs'
import {fileExists, mkdir, writeFile} from '@shopify/cli-kit/node/fs'
import {describe, vi, expect, beforeEach, afterEach, MockInstance} from 'vitest'
import {exec, isWsl} from '@shopify/cli-kit/node/system'
import {joinPath} from '@shopify/cli-kit/node/path'
import which from 'which'
import {downloadGitHubRelease} from '@shopify/cli-kit/node/github'
import {testWithTempDir} from '@shopify/cli-kit/node/testing/test-with-temp-dir'
import {AbortError} from '@shopify/cli-kit/node/error'
import {fetch, Response} from '@shopify/cli-kit/node/http'
import {mockAndCaptureOutput} from '@shopify/cli-kit/node/testing/output'
import {keypress, renderWarning} from '@shopify/cli-kit/node/ui'

vi.mock('@shopify/cli-kit/node/system')
vi.mock('which')
vi.mock('@shopify/cli-kit/node/github')
vi.mock('../prompts/dev.js')
vi.mock('@shopify/cli-kit/node/http')
vi.mock('@shopify/cli-kit/node/ui', async () => {
  const actual = await vi.importActual('@shopify/cli-kit/node/ui')
  return {
    ...actual,
    renderWarning: vi.fn(),
    keypress: vi.fn(),
  }
})

describe('mkcert', () => {
  describe('generateCertificate', () => {
    testWithTempDir('generates a certificate using hard-coded mkcert path', async ({tempDir}) => {
      const appDirectory = tempDir

      vi.mocked(exec).mockImplementation(async (command) => {
        expect(command).toBe('/path/to/mkcert')
        await mkdir(joinPath(appDirectory, '.shopify'))
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')
      })

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        env: {
          SHOPIFY_CLI_MKCERT_BINARY: '/path/to/mkcert',
        },
        platform: 'linux',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
    })

    testWithTempDir('generates a certificate using mkcert from default path', async ({tempDir}) => {
      const appDirectory = tempDir

      const mkcertDefaultPath = joinPath(appDirectory, '.shopify', 'mkcert')
      await mkdir(joinPath(appDirectory, '.shopify'))
      // put a fake mkcert binary in the app directory
      await writeFile(mkcertDefaultPath, 'echo "fake mkcert"')

      vi.mocked(exec).mockImplementation(async (command) => {
        expect(command).toBe(mkcertDefaultPath)
        await mkdir(joinPath(appDirectory, '.shopify'))
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')
      })

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'linux',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
    })

    testWithTempDir('generates a certificate using mkcert from system PATH', async ({tempDir}) => {
      const appDirectory = tempDir

      // mock which to return the path to the mkcert binary
      vi.mocked(which).mockImplementation(async () => '/path/in/system/mkcert')

      vi.mocked(exec).mockImplementation(async (command) => {
        expect(command).toBe('/path/in/system/mkcert')
        await mkdir(joinPath(appDirectory, '.shopify'))
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')
      })

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'linux',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
    })

    testWithTempDir('generates a certificate using a downloaded mkcert on linux', async ({tempDir}) => {
      const appDirectory = tempDir

      const mkcertDefaultPath = joinPath(appDirectory, '.shopify', 'mkcert')
      vi.mocked(exec).mockImplementation(async (command) => {
        expect(command).toBe(mkcertDefaultPath)
        await mkdir(joinPath(appDirectory, '.shopify'))
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')
      })

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'linux',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
      expect(generateCertificatePrompt).toHaveBeenCalled()
      expect(downloadGitHubRelease).toHaveBeenCalledWith(
        'FiloSottile/mkcert',
        'v1.4.4',
        expect.any(String),
        mkcertDefaultPath,
        {sha256: expect.any(String)},
      )
    })

    testWithTempDir('generates a certificate using a downloaded mkcert on darwin', async ({tempDir}) => {
      const appDirectory = tempDir

      const mkcertDefaultPath = joinPath(appDirectory, '.shopify', 'mkcert')
      vi.mocked(exec).mockImplementation(async (command) => {
        expect(command).toBe(mkcertDefaultPath)
        await mkdir(joinPath(appDirectory, '.shopify'))
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')
      })

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'darwin',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
      expect(downloadGitHubRelease).toHaveBeenCalledWith(
        'FiloSottile/mkcert',
        'v1.4.4',
        expect.any(String),
        mkcertDefaultPath,
        {sha256: expect.any(String)},
      )
    })

    testWithTempDir('generates a certificate using a downloaded mkcert.exe on windows with WSL', async ({tempDir}) => {
      const appDirectory = tempDir

      const mkcertDefaultPath = joinPath(appDirectory, '.shopify', 'mkcert.exe')
      vi.mocked(isWsl).mockResolvedValue(true)
      vi.mocked(keypress).mockResolvedValue(undefined)
      vi.mocked(exec).mockImplementation(async (command) => {
        expect(command).toBe(mkcertDefaultPath)
        await mkdir(joinPath(appDirectory, '.shopify'))
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')
      })

      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)
      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'win32',
      })

      expect(keyContent).toBe('key')
      expect(certContent).toBe('cert')
      expect(certPath).toBe(joinPath('.shopify', 'localhost.pem'))
      expect(generateCertificatePrompt).toHaveBeenCalled()
      expect(downloadGitHubRelease).toHaveBeenCalledWith(
        'FiloSottile/mkcert',
        'v1.4.4',
        expect.any(String),
        mkcertDefaultPath,
        {sha256: expect.any(String)},
      )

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
        sha256: '6d31c65b03972c6dc4a14ab429f2928300518b26503f58723e532d1b0a3bbb52',
      },
      {
        platform: 'win32',
        arch: 'x64',
        assetName: 'mkcert-v1.4.4-windows-amd64.exe',
        sha256: 'd2660b50a9ed59eada480750561c96abc2ed4c9a38c6a24d93e30e0977631398',
      },
    ] as const)(
      'downloads $assetName with its pinned SHA-256 digest',
      async ({platform, arch, assetName, sha256}, {tempDir}) => {
        // GIVEN
        const appDirectory = tempDir
        vi.mocked(exec).mockImplementation(async () => {
          await mkdir(joinPath(appDirectory, '.shopify'))
          await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
          await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')
        })
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        await generateCertificate({appDirectory, platform, arch})

        // THEN
        expect(downloadGitHubRelease).toHaveBeenCalledWith(
          'FiloSottile/mkcert',
          'v1.4.4',
          assetName,
          expect.any(String),
          {sha256},
        )
      },
    )

    testWithTempDir(
      'does not save or run a downloaded mkcert whose SHA-256 digest does not match',
      async ({tempDir}) => {
        // GIVEN
        const actualGitHub =
          await vi.importActual<typeof import('@shopify/cli-kit/node/github')>('@shopify/cli-kit/node/github')
        vi.mocked(downloadGitHubRelease).mockImplementation(actualGitHub.downloadGitHubRelease)
        vi.mocked(fetch).mockResolvedValue({
          ok: true,
          arrayBuffer: async () => Buffer.from('a binary that is not the mkcert release'),
        } as unknown as Response)
        vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

        // WHEN
        const result = generateCertificate({appDirectory: tempDir, platform: 'linux', arch: 'x64'})

        // THEN
        await expect(result).rejects.toThrow(AbortError)
        expect(exec).not.toHaveBeenCalled()
        await expect(fileExists(joinPath(tempDir, '.shopify', 'mkcert'))).resolves.toBe(false)
      },
    )

    testWithTempDir('skips certificate generation if the user does not confirm', async ({tempDir}) => {
      const appDirectory = tempDir
      vi.mocked(generateCertificatePrompt).mockResolvedValue(false)
      const generatePromise = generateCertificate({
        appDirectory,
        platform: 'linux',
      })

      await expect(generatePromise).rejects.toThrow(AbortError)
      expect(generateCertificatePrompt).toHaveBeenCalled()
      expect(exec).not.toHaveBeenCalled()
      expect(downloadGitHubRelease).not.toHaveBeenCalled()
    })

    testWithTempDir('generates a certificate without prompting when forceInstall is true', async ({tempDir}) => {
      const appDirectory = tempDir
      vi.mocked(generateCertificatePrompt).mockClear()
      vi.mocked(exec).mockClear()

      vi.mocked(exec).mockImplementation(async () => {
        await mkdir(joinPath(appDirectory, '.shopify'))
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
        await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')
      })

      await generateCertificate({
        appDirectory,
        forceInstall: true,
        platform: 'linux',
      })

      expect(generateCertificatePrompt).not.toHaveBeenCalled()
      expect(exec).toHaveBeenCalled()
    })

    testWithTempDir(
      'fails without prompting when forceInstall is false and certificates are missing',
      async ({tempDir}) => {
        vi.mocked(generateCertificatePrompt).mockClear()
        vi.mocked(exec).mockClear()
        const generatePromise = generateCertificate({
          appDirectory: tempDir,
          forceInstall: false,
          platform: 'linux',
        })

        await expect(generatePromise).rejects.toThrow(AbortError)
        expect(generateCertificatePrompt).not.toHaveBeenCalled()
        expect(exec).not.toHaveBeenCalled()
      },
    )

    testWithTempDir('skips certificate generation if the certificate already exists', async ({tempDir}) => {
      const appDirectory = tempDir
      await mkdir(joinPath(appDirectory, '.shopify'))
      await writeFile(joinPath(appDirectory, '.shopify', 'localhost-key.pem'), 'key')
      await writeFile(joinPath(appDirectory, '.shopify', 'localhost.pem'), 'cert')

      const {keyContent, certContent, certPath} = await generateCertificate({
        appDirectory,
        platform: 'linux',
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
    beforeEach(() => {
      vi.spyOn(fs, 'writeFile')
    })

    afterEach(() => {
      const writeFileSpy = fs.writeFile as unknown as MockInstance

      writeFileSpy.mockRestore()
    })

    async function setup(appDirectory: string) {
      const dotShopifyPath = joinPath(appDirectory, '.shopify')

      await mkdir(joinPath(appDirectory, '.shopify'))
      vi.mocked(exec).mockImplementation(async () => {
        await writeFile(joinPath(dotShopifyPath, 'localhost-key.pem'), 'key')
        await writeFile(joinPath(dotShopifyPath, 'localhost.pem'), 'cert')
      })
      vi.mocked(generateCertificatePrompt).mockResolvedValue(true)

      return dotShopifyPath
    }

    testWithTempDir('downloads the mkcert LICENSE when downloading mkcert', async ({tempDir}) => {
      // GIVEN
      const dotShopifyPath = await setup(tempDir)

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        text: async () => 'LICENSE CONTENT',
      } as unknown as Response)

      vi.mocked(fetch).mockImplementation(mockFetch)

      // WHEN
      await generateCertificate({
        appDirectory: tempDir,
        platform: 'linux',
      })

      // THEN
      expect(mockFetch).toHaveBeenCalledWith(
        'https://raw.githubusercontent.com/FiloSottile/mkcert/refs/tags/v1.4.4/LICENSE',
      )

      const licensePath = joinPath(dotShopifyPath, 'mkcert-LICENSE')
      expect(fs.writeFile).toHaveBeenCalledWith(licensePath, 'LICENSE CONTENT')
    })

    testWithTempDir('Renders info if the fetch status for the LICENSE is not ok', async ({tempDir}) => {
      // GIVEN
      await setup(tempDir)

      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        text: async () => 'LICENSE CONTENT',
      } as unknown as Response)
      const mockOutput = mockAndCaptureOutput()

      vi.mocked(fetch).mockImplementation(mockFetch)

      // WHEN
      await generateCertificate({
        appDirectory: tempDir,
        platform: 'linux',
      })

      // THEN
      expect(mockOutput.info()).toMatch('Failed to download mkcert license.')
    })

    testWithTempDir('Renders info if the fetch throws', async ({tempDir}) => {
      // GIVEN
      await setup(tempDir)

      const mockFetch = vi.fn().mockResolvedValue(() => {
        throw new Error('Oops!')
      })
      const mockOutput = mockAndCaptureOutput()

      vi.mocked(fetch).mockImplementation(mockFetch)

      // WHEN
      await generateCertificate({
        appDirectory: tempDir,
        platform: 'linux',
      })

      // THEN
      expect(mockOutput.info()).toMatch('Failed to download mkcert license.')
    })
  })
})
