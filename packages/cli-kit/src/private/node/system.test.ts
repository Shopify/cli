import {buildExec} from './system.js'
import {isUnitTest} from '../../public/node/context/local.js'
import {resolvePath} from '../../public/node/path.js'
import {mockAndCaptureOutput} from '../../public/node/testing/output.js'
import {execa} from 'execa'
import which from 'which'
import {describe, expect, test, vi} from 'vitest'

vi.mock('execa')
vi.mock('which')
vi.mock('../../public/node/context/local.js')

describe('buildExec', () => {
  test('uses debugCommand in debug output without forwarding internal runner options to execa', async () => {
    vi.mocked(isUnitTest).mockReturnValue(true)
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    vi.mocked(execa).mockResolvedValueOnce({stdout: ''} as any)

    await buildExec(
      'git',
      ['commit', '-m', 'secret message', '--author', 'Jane Doe <jane@example.com>'],
      {cwd: '/repo'},
      {debugCommand: 'git commit', defaultCwd: 'process'},
    )

    const debugOutput = outputMock.debug()
    expect(debugOutput).toContain('Command: git commit')
    expect(debugOutput).not.toContain('secret message')
    expect(debugOutput).not.toContain('Jane Doe')

    const execaOptions = (vi.mocked(execa).mock.calls[0] as unknown[] | undefined)?.[2]
    expect(execaOptions).toBeDefined()
    expect(execaOptions).not.toHaveProperty('debugCommand')
    expect(execaOptions).not.toHaveProperty('defaultCwd')
  })

  test('checks the process working directory and passes cwd: undefined when defaultCwd is process and INIT_CWD differs', async () => {
    vi.stubEnv('INIT_CWD', '/different/init-cwd')
    vi.mocked(execa).mockResolvedValueOnce({stdout: ''} as any)

    try {
      await buildExec('git', ['status'], {}, {defaultCwd: 'process'})

      expect(which.sync).toHaveBeenCalledWith(resolvePath('.', 'git'), {nothrow: true})
      expect(execa).toHaveBeenCalledWith('git', ['status'], expect.objectContaining({cwd: undefined}))
    } finally {
      vi.unstubAllEnvs()
    }
  })

  test('uses explicit options.cwd when defaultCwd is process', async () => {
    vi.stubEnv('INIT_CWD', '/different/init-cwd')
    vi.mocked(execa).mockResolvedValueOnce({stdout: ''} as any)

    try {
      await buildExec('git', ['status'], {cwd: '/explicit/repo'}, {defaultCwd: 'process'})

      expect(which.sync).toHaveBeenCalledWith(resolvePath('/explicit/repo', 'git'), {nothrow: true})
      expect(execa).toHaveBeenCalledWith('git', ['status'], expect.objectContaining({cwd: '/explicit/repo'}))
    } finally {
      vi.unstubAllEnvs()
    }
  })

  test('defaults to CLI cwd (INIT_CWD) when defaultCwd is omitted', async () => {
    vi.stubEnv('INIT_CWD', '/different/init-cwd')
    vi.mocked(execa).mockResolvedValueOnce({stdout: ''} as any)

    try {
      await buildExec('git', ['status'])

      expect(which.sync).toHaveBeenCalledWith(resolvePath('/different/init-cwd', 'git'), {nothrow: true})
      expect(execa).toHaveBeenCalledWith('git', ['status'], expect.objectContaining({cwd: '/different/init-cwd'}))
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
