import * as system from './system.js'
import {cwd, joinPath} from './path.js'
import {chmod, inTemporaryDirectory, writeFileSync} from './fs.js'
import {execa} from 'execa'
import open from 'open'
import {describe, expect, test, vi} from 'vitest'
import which from 'which'
import {Readable, Writable} from 'stream'
import {EventEmitter} from 'events'

import * as fs from 'fs'

vi.mock('which')
vi.mock('execa')
vi.mock('open')
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fs>()
  return {
    ...actual,
    fstatSync: vi.fn(),
  }
})

test('terminalSupportsPrompting returns false when input is disabled', () => {
  vi.stubEnv('SHOPIFY_FLAG_NO_INPUT', 'true')

  try {
    expect(system.terminalSupportsPrompting()).toBe(false)
  } finally {
    vi.unstubAllEnvs()
  }
})

test('openURL does not launch a browser when input is disabled', async () => {
  vi.stubEnv('SHOPIFY_FLAG_NO_INPUT', 'true')

  try {
    await expect(system.openURL('https://shopify.dev')).rejects.toThrow(
      'Opening a browser is unavailable when user input is disabled.',
    )
    expect(open).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllEnvs()
  }
})

describe('openURL', () => {
  function fakeChildProcess() {
    return new EventEmitter() as unknown as Awaited<ReturnType<typeof open>>
  }

  test('returns true when the browser launcher starts', async () => {
    // Given
    const subprocess = fakeChildProcess()
    vi.mocked(open).mockImplementation(async () => {
      setImmediate(() => subprocess.emit('spawn'))
      return subprocess
    })

    // When
    const got = await system.openURL('https://shopify.dev')

    // Then
    expect(got).toBe(true)
    expect(open).toHaveBeenCalledWith('https://shopify.dev')
  })

  test('returns false instead of crashing when the browser launcher is missing', async () => {
    // Given
    const subprocess = fakeChildProcess()
    vi.mocked(open).mockImplementation(async () => {
      setImmediate(() => subprocess.emit('error', new Error('spawn xdg-open ENOENT')))
      return subprocess
    })

    // When
    const got = await system.openURL('https://shopify.dev')

    // Then
    expect(got).toBe(false)
    // A later error must not be thrown as an unhandled 'error' event
    expect(() => subprocess.emit('error', new Error('late failure'))).not.toThrow()
  })

  test('returns false when open rejects', async () => {
    // Given
    vi.mocked(open).mockRejectedValue(new Error('unsupported platform'))

    // When
    const got = await system.openURL('https://shopify.dev')

    // Then
    expect(got).toBe(false)
  })
})

describe('captureOutput', () => {
  test('runs the command when it is not found in the current directory', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: undefined} as any)

    // When
    const got = await system.captureOutput('command', [], {cwd: '/currentDirectory'})

    // Then
    expect(got).toEqual(undefined)
  })

  test('raises an error if the command to run is found in the current directory', async () => {
    // Given
    vi.mocked(which.sync).mockReturnValueOnce('/currentDirectory/command')

    // When
    const got = system.captureOutput('command', [], {cwd: '/currentDirectory'})

    // Then
    await expect(got).rejects.toThrowError('Skipped run of unsecure binary command found in the current directory.')
  })

  test('looks for the command as a file in the current directory', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: ''} as any)

    // When
    await system.captureOutput('command', [], {cwd: '/currentDirectory'})

    // Then
    expect(which.sync).toHaveBeenCalledWith('/currentDirectory/command', {nothrow: true})
  })

  test('runs a command from PATH when a relative current directory has no matching executable', async () => {
    await inTemporaryDirectory(async (pathDirectory) => {
      // Given
      const executable = joinPath(pathDirectory, process.platform === 'win32' ? 'path-command.cmd' : 'path-command')
      writeFileSync(executable, '#!/bin/sh\n')
      await chmod(executable, 0o755)
      const actualWhich = (await vi.importActual<{default: typeof which}>('which')).default
      vi.mocked(which.sync).mockImplementation(actualWhich.sync)
      vi.stubEnv('PATH', pathDirectory)
      vi.mocked(execa).mockResolvedValueOnce({stdout: ''} as any)

      try {
        // When
        await system.captureOutput('path-command', [], {cwd: '.'})

        // Then
        expect(execa).toHaveBeenCalledWith('path-command', [], expect.objectContaining({cwd: '.'}))
      } finally {
        vi.unstubAllEnvs()
      }
    })
  })

  test.each(['./build.sh', '.\\build.cmd', '/usr/bin/command'])(
    'runs a command given as a path without checking the current directory: %s',
    async (command) => {
      // Given
      vi.mocked(execa).mockResolvedValueOnce({stdout: ''} as any)

      // When
      await system.captureOutput(command, [], {cwd: '/currentDirectory'})

      // Then
      expect(which.sync).not.toHaveBeenCalled()
      expect(execa).toHaveBeenCalledWith(command, [], expect.objectContaining({cwd: '/currentDirectory'}))
    },
  )
})

describe('captureOutputWithExitCode', () => {
  test.each([0, 1])('preserves final newlines when requested with exit code %s', async (exitCode) => {
    const {execa: actualExeca} = await vi.importActual<typeof import('execa')>('execa')
    vi.mocked(execa).mockImplementationOnce(actualExeca)

    const stdout: Buffer[] = []
    const stderr: Buffer[] = []
    const collect = (chunks: Buffer[]) =>
      new Writable({
        write(chunk: Buffer, _encoding, callback) {
          chunks.push(chunk)
          callback()
        },
      })
    const result = await system.captureOutputWithExitCode(
      process.execPath,
      [
        '-e',
        `process.stdout.write('Output\\n\\n'); process.stderr.write('Diagnostic\\r\\n'); process.exitCode = ${exitCode}`,
      ],
      {stripFinalNewline: false, stdout: collect(stdout), stderr: collect(stderr)},
    )

    expect(result).toEqual({stdout: 'Output\n\n', stderr: 'Diagnostic\r\n', exitCode})
    expect(Buffer.concat(stdout).toString()).toBe('Output\n\n')
    expect(Buffer.concat(stderr).toString()).toBe('Diagnostic\r\n')
  })

  test.each(['captureOutput', 'captureOutputWithExitCode', 'captureCommandWithExitCode'] as const)(
    'strips the final newline by default with %s',
    async (capture) => {
      const {execa: actualExeca} = await vi.importActual<typeof import('execa')>('execa')
      vi.mocked(execa).mockImplementationOnce(actualExeca)
      const script = "process.stdout.write('Output\\n'); process.stderr.write('Diagnostic\\r\\n')"

      if (capture === 'captureOutput') {
        await expect(system.captureOutput(process.execPath, ['-e', script])).resolves.toBe('Output')
      } else {
        const result =
          capture === 'captureCommandWithExitCode'
            ? await system.captureCommandWithExitCode(`"${process.execPath}" -e "${script}"`)
            : await system.captureOutputWithExitCode(process.execPath, ['-e', script])
        expect(result).toEqual({stdout: 'Output', stderr: 'Diagnostic', exitCode: 0})
      }
    },
  )

  test('rejects a missing working directory instead of returning exit code zero', async () => {
    const {execa: actualExeca} = await vi.importActual<typeof import('execa')>('execa')
    vi.mocked(execa).mockImplementationOnce(actualExeca)

    await inTemporaryDirectory(async (directory) => {
      await expect(
        system.captureOutputWithExitCode(process.execPath, [], {cwd: joinPath(directory, 'missing')}),
      ).rejects.toThrow('ENOENT')
    })
  })

  test.runIf(process.platform !== 'win32')(
    'rejects signal termination instead of returning exit code zero',
    async () => {
      const {execa: actualExeca} = await vi.importActual<typeof import('execa')>('execa')
      vi.mocked(execa).mockImplementationOnce(actualExeca)

      await expect(
        system.captureOutputWithExitCode(process.execPath, ['-e', "process.kill(process.pid, 'SIGTERM')"]),
      ).rejects.toThrow('SIGTERM')
    },
  )

  test('returns stdout, stderr, and exitCode on success', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: 'output', stderr: '', exitCode: 0} as any)

    // When
    const got = await system.captureOutputWithExitCode('command', [], {cwd: '/currentDirectory'})

    // Then
    expect(got).toEqual({stdout: 'output', stderr: '', exitCode: 0})
  })

  test('returns non-zero exit code without throwing', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: '', stderr: 'error message', exitCode: 1} as any)

    // When
    const got = await system.captureOutputWithExitCode('command', [], {cwd: '/currentDirectory'})

    // Then
    expect(got).toEqual({stdout: '', stderr: 'error message', exitCode: 1})
  })

  test('raises an error if the command to run is found in the current directory', async () => {
    // Given
    vi.mocked(which.sync).mockReturnValueOnce('/currentDirectory/command')

    // When
    const got = system.captureOutputWithExitCode('command', [], {cwd: '/currentDirectory'})

    // Then
    await expect(got).rejects.toThrowError('Skipped run of unsecure binary command found in the current directory.')
  })
})

describe('captureCommandWithExitCode', () => {
  test('returns stdout, stderr, and exitCode on success', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: 'hello', stderr: '', exitCode: 0} as any)

    // When
    const got = await system.captureCommandWithExitCode('echo hello')

    // Then
    expect(got).toEqual({stdout: 'hello', stderr: '', exitCode: 0})
    expect(execa).toHaveBeenCalledWith('echo', ['hello'], expect.objectContaining({reject: false}))
  })

  test('returns non-zero exit code without throwing', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: '', stderr: 'command failed', exitCode: 1} as any)

    // When
    const got = await system.captureCommandWithExitCode('exit 1')

    // Then
    expect(got).toEqual({stdout: '', stderr: 'command failed', exitCode: 1})
  })

  test('handles command with spaces in arguments (quoted strings)', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: 'found', stderr: '', exitCode: 0} as any)

    // When
    const got = await system.captureCommandWithExitCode('ls "my folder"')

    // Then
    expect(got).toEqual({stdout: 'found', stderr: '', exitCode: 0})
    // The quoted argument should be parsed into a single argument without quotes
    expect(execa).toHaveBeenCalledWith('ls', ['my folder'], expect.objectContaining({reject: false}))
  })

  test('handles shopify theme push with quoted theme name', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: 'success', stderr: '', exitCode: 0} as any)

    // When
    const got = await system.captureCommandWithExitCode('shopify theme push --theme "My Theme Name"')

    // Then
    expect(got).toEqual({stdout: 'success', stderr: '', exitCode: 0})
    // The quoted theme name should be parsed as a single argument
    expect(execa).toHaveBeenCalledWith(
      'shopify',
      ['theme', 'push', '--theme', 'My Theme Name'],
      expect.objectContaining({reject: false}),
    )
  })

  test('handles single-quoted strings', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: 'hello world', stderr: '', exitCode: 0} as any)

    // When
    const got = await system.captureCommandWithExitCode("echo 'hello world'")

    // Then
    expect(got).toEqual({stdout: 'hello world', stderr: '', exitCode: 0})
    expect(execa).toHaveBeenCalledWith('echo', ['hello world'], expect.objectContaining({reject: false}))
  })

  test('uses provided cwd option', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: '', stderr: '', exitCode: 0} as any)

    // When
    await system.captureCommandWithExitCode('ls', {cwd: '/custom/path'})

    // Then
    expect(execa).toHaveBeenCalledWith('ls', [], expect.objectContaining({cwd: '/custom/path'}))
  })

  test('merges custom env with process.env', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({stdout: '', stderr: '', exitCode: 0} as any)

    // When
    await system.captureCommandWithExitCode('env', {env: {MY_VAR: 'value'}})

    // Then
    expect(execa).toHaveBeenCalledWith(
      'env',
      [],
      expect.objectContaining({
        env: expect.objectContaining({MY_VAR: 'value'}),
      }),
    )
  })

  test('rejects when the command terminates without an exit code', async () => {
    vi.mocked(execa).mockResolvedValueOnce({stdout: 'out', stderr: '', exitCode: undefined} as any)

    await expect(system.captureCommandWithExitCode('cmd')).rejects.toThrow('Command terminated without an exit code.')
  })

  test('raises an error if the command to run is found in the current directory', async () => {
    // Given
    vi.mocked(which.sync).mockReturnValueOnce('/currentDirectory/command')

    // When
    const got = system.captureCommandWithExitCode('command', {cwd: '/currentDirectory'})

    // Then
    await expect(got).rejects.toThrowError('Skipped run of unsecure binary command found in the current directory.')
  })
})

describe('execCommand', () => {
  test('runs command successfully without throwing', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({} as any)

    // When/Then
    await expect(system.execCommand('echo hello')).resolves.toBeUndefined()
    expect(execa).toHaveBeenCalledWith('echo', ['hello'], expect.anything())
  })

  test('throws ExternalError on command failure', async () => {
    // Given
    const error = new Error('command not found')
    vi.mocked(execa).mockRejectedValueOnce(error)

    // When/Then
    await expect(system.execCommand('nonexistent')).rejects.toThrow('command not found')
  })

  test('calls custom error handler when provided', async () => {
    // Given
    const error = new Error('custom error')
    vi.mocked(execa).mockRejectedValueOnce(error)
    const customHandler = vi.fn()

    // When
    await system.execCommand('failing', {externalErrorHandler: customHandler})

    // Then
    expect(customHandler).toHaveBeenCalledWith(error)
  })

  test('handles command with spaces in arguments (quoted strings)', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({} as any)

    // When
    await system.execCommand('touch "my file.txt"')

    // Then
    // The quoted argument is parsed into a single argument without quotes,
    // and the executable launched matches the executable that was safety-checked.
    expect(execa).toHaveBeenCalledWith('touch', ['my file.txt'], expect.anything())
  })

  test('uses provided cwd option', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({} as any)

    // When
    await system.execCommand('pwd', {cwd: '/some/dir'})

    // Then
    expect(execa).toHaveBeenCalledWith('pwd', [], expect.objectContaining({cwd: '/some/dir'}))
  })

  test('passes stdin option to execa', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({} as any)

    // When
    await system.execCommand('cat', {stdin: 'inherit'})

    // Then
    expect(execa).toHaveBeenCalledWith('cat', [], expect.objectContaining({stdin: 'inherit'}))
  })

  test.skipIf(process.platform === 'win32')(
    'pipes input to a background process while ignoring its output',
    async () => {
      // Given
      const unref = vi.fn()
      const childProcess = Object.assign(Promise.resolve({}), {unref})
      vi.mocked(execa).mockReturnValueOnce(childProcess as any)

      // When
      await system.exec('cat', [], {background: true, input: 'payload'})

      // Then
      expect(execa).toHaveBeenCalledWith(
        'cat',
        [],
        expect.objectContaining({input: 'payload', stdio: ['pipe', 'ignore', 'ignore']}),
      )
      expect(unref).toHaveBeenCalledOnce()
    },
  )

  test('raises an error if the command to run is found in the current directory', async () => {
    // Given
    vi.mocked(which.sync).mockReturnValueOnce('/currentDirectory/command')

    // When
    const got = system.execCommand('command', {cwd: '/currentDirectory'})

    // Then
    await expect(got).rejects.toThrowError('Skipped run of unsecure binary command found in the current directory.')
  })

  test('disables execa buffering when both stdout and stderr are Writable streams', async () => {
    // Given
    const stream = new Writable({
      write(_chunk, _encoding, callback) {
        callback()
      },
    })
    const pipe = vi.fn()
    const childProcess = Object.assign(Promise.resolve({}), {stdout: {pipe}, stderr: {pipe}})
    vi.mocked(execa).mockReturnValueOnce(childProcess as any)

    // When
    await system.exec('cloudflared', ['tunnel'], {stdout: stream, stderr: stream})

    // Then
    expect(execa).toHaveBeenCalledWith('cloudflared', ['tunnel'], expect.objectContaining({buffer: false}))
  })

  test('keeps execa buffering enabled when stderr is inherit', async () => {
    // Given
    const stream = new Writable({
      write(_chunk, _encoding, callback) {
        callback()
      },
    })
    const pipe = vi.fn()
    const childProcess = Object.assign(Promise.resolve({}), {stdout: {pipe}})
    vi.mocked(execa).mockReturnValueOnce(childProcess as any)

    // When
    await system.exec('function-runner', [], {stdout: stream, stderr: 'inherit'})

    // Then
    expect(execa).toHaveBeenCalledWith('function-runner', [], expect.not.objectContaining({buffer: false}))
  })

  test.each([0, 1])(
    'waits for streamed output to finish draining before settling when unbuffered (exit code %s)',
    async (exitCode) => {
      // Given
      const {execa: actualExeca} = await vi.importActual<typeof import('execa')>('execa')
      vi.mocked(execa).mockImplementationOnce(actualExeca)
      const chunks: Buffer[] = []
      const slowSink = () =>
        new Writable({
          write(chunk: Buffer, _encoding, callback) {
            chunks.push(chunk)
            setImmediate(callback)
          },
        })
      const expected = JSON.stringify({ok: exitCode === 0, padding: 'x'.repeat(150 * 1024)})
      const targetStream = exitCode === 0 ? 'stdout' : 'stderr'
      const script = `process.${targetStream}.write(JSON.stringify({ok: ${exitCode === 0}, padding: 'x'.repeat(150 * 1024)})); process.exitCode = ${exitCode}`

      // When
      const run = system.exec(process.execPath, ['-e', script], {
        stdout:
          exitCode === 0
            ? slowSink()
            : new Writable({
                write(_c, _e, cb) {
                  cb()
                },
              }),
        stderr:
          exitCode === 1
            ? slowSink()
            : new Writable({
                write(_c, _e, cb) {
                  cb()
                },
              }),
      })

      if (exitCode === 0) {
        await run
      } else {
        await expect(run).rejects.toThrow()
      }

      // Then
      expect(Buffer.concat(chunks).toString()).toBe(expected)
    },
  )

  test.each(['end', 'destroy'] as const)(
    'keeps draining child output and settles when a caller stdout stream calls %s early',
    async (closeMethod) => {
      // Given
      const {execa: actualExeca} = await vi.importActual<typeof import('execa')>('execa')
      vi.mocked(execa).mockImplementationOnce(actualExeca)
      let chunksReceived = 0
      const earlyClosingStdout = new Writable({
        write(_chunk, _encoding, callback) {
          chunksReceived += 1
          callback()
          if (chunksReceived === 1) {
            if (closeMethod === 'end') {
              this.end()
            } else {
              this.destroy()
            }
          }
        },
      })
      const sinkStderr = new Writable({
        write(_chunk, _encoding, callback) {
          callback()
        },
      })
      const script = `process.stdout.write('x'.repeat(1024 * 1024))`

      // When / Then
      await expect(
        system.exec(process.execPath, ['-e', script], {
          stdout: earlyClosingStdout,
          stderr: sinkStderr,
        }),
      ).resolves.toBeUndefined()
      expect(chunksReceived).toBeGreaterThanOrEqual(1)
    },
  )

  test('keeps execa buffering enabled when output streams are not provided', async () => {
    // Given
    vi.mocked(execa).mockResolvedValueOnce({} as any)

    // When
    await system.exec('echo', ['hello'])

    // Then
    expect(execa).toHaveBeenCalledWith('echo', ['hello'], expect.not.objectContaining({buffer: false}))
  })

  test('safety check and execution agree on the binary (no parser mismatch bypass)', async () => {
    // Given
    // Whatever token the safety check approves must be exactly what execa launches.
    // Previously, parseCommand() could approve one token while execaCommand() launched
    // a different one (e.g. via backslash-escaped spaces), bypassing checkCommandSafety.
    vi.mocked(execa).mockResolvedValueOnce({} as any)

    // When
    await system.execCommand('some-binary arg1 arg2')

    // Then
    const checkedCommand = vi.mocked(which.sync).mock.calls[0]?.[0]
    const launchedCommand = vi.mocked(execa).mock.calls[0]?.[0]
    expect(checkedCommand).toBe(joinPath(cwd(), launchedCommand ?? ''))
  })
})

describe('isStdinPiped', () => {
  test('returns true when stdin is a FIFO (pipe)', () => {
    // Given
    vi.mocked(fs.fstatSync).mockReturnValue({
      isFIFO: () => true,
      isFile: () => false,
      isSocket: () => false,
    } as fs.Stats)

    // When
    const got = system.isStdinPiped()

    // Then
    expect(got).toBe(true)
  })

  test('returns true when stdin is a file redirect', () => {
    // Given
    vi.mocked(fs.fstatSync).mockReturnValue({
      isFIFO: () => false,
      isFile: () => true,
      isSocket: () => false,
    } as fs.Stats)

    // When
    const got = system.isStdinPiped()

    // Then
    expect(got).toBe(true)
  })

  test('returns true when stdin is a child-process pipe represented as a socket', () => {
    // Given
    vi.mocked(fs.fstatSync).mockReturnValue({
      isFIFO: () => false,
      isFile: () => false,
      isSocket: () => true,
    } as fs.Stats)

    // When
    const got = system.isStdinPiped()

    // Then
    expect(got).toBe(true)
  })

  test('returns false when stdin is a TTY (interactive)', () => {
    // Given
    vi.mocked(fs.fstatSync).mockReturnValue({
      isFIFO: () => false,
      isFile: () => false,
      isSocket: () => false,
    } as fs.Stats)

    // When
    const got = system.isStdinPiped()

    // Then
    expect(got).toBe(false)
  })

  test('returns false when fstatSync throws (e.g., CI with no stdin)', () => {
    // Given
    vi.mocked(fs.fstatSync).mockImplementation(() => {
      throw new Error('EBADF')
    })

    // When
    const got = system.isStdinPiped()

    // Then
    expect(got).toBe(false)
  })
})

describe('readStdinString', () => {
  test('returns undefined when stdin is not piped', async () => {
    // Given
    vi.mocked(fs.fstatSync).mockReturnValue({isFIFO: () => false, isFile: () => false} as fs.Stats)

    // When
    const got = await system.readStdinString()

    // Then
    expect(got).toBeUndefined()
  })

  test('reads piped content when interactive input is disabled', async () => {
    // Given
    vi.mocked(fs.fstatSync).mockReturnValue({isFIFO: () => true, isFile: () => false} as fs.Stats)
    const mockStdin = Readable.from(['  hello world  '])
    vi.spyOn(process, 'stdin', 'get').mockReturnValue(mockStdin as unknown as typeof process.stdin)
    vi.stubEnv('SHOPIFY_FLAG_NO_INPUT', 'true')

    try {
      // When
      const got = await system.readStdinString()

      // Then
      expect(got).toBe('hello world')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  test('throws AbortError when stdin content exceeds the limit', async () => {
    // Given
    vi.mocked(fs.fstatSync).mockReturnValue({isFIFO: () => true, isFile: () => false} as fs.Stats)
    // Create a chunk that is larger than 10MB
    const largeChunk = 'a'.repeat(10 * 1024 * 1024 + 1)
    const mockStdin = Readable.from([largeChunk])
    vi.spyOn(process, 'stdin', 'get').mockReturnValue(mockStdin as unknown as typeof process.stdin)

    // When
    const got = system.readStdinString()

    // Then
    await expect(got).rejects.toThrow('Stdin input exceeded the maximum allowed size.')
  })
})

describe('sleep', () => {
  test('waits for the specified number of seconds', async () => {
    vi.useFakeTimers()
    const sleepPromise = system.sleep(1)
    await vi.advanceTimersByTimeAsync(1000)
    await expect(sleepPromise).resolves.toBeUndefined()
    vi.useRealTimers()
  })
})

describe('isWsl', () => {
  test('returns false when the platform is not linux', async () => {
    await expect(system.isWsl({platform: 'darwin'})).resolves.toBe(false)
    await expect(system.isWsl({platform: 'win32'})).resolves.toBe(false)
  })

  test('returns true for a microsoft kernel release outside a container', async () => {
    const got = system.isWsl({
      platform: 'linux',
      kernelRelease: '5.15.90.1-microsoft-standard-WSL2',
      insideContainer: false,
    })

    await expect(got).resolves.toBe(true)
  })

  test('returns false for a microsoft kernel release inside a container', async () => {
    const got = system.isWsl({
      platform: 'linux',
      kernelRelease: '5.15.90.1-microsoft-standard-WSL2',
      insideContainer: true,
    })

    await expect(got).resolves.toBe(false)
  })

  test('detects WSL1 through /proc/version when the kernel release does not mention microsoft', async () => {
    const got = system.isWsl({
      platform: 'linux',
      kernelRelease: '4.4.0-19041-generic',
      procVersion: 'Linux version 4.4.0-19041-Microsoft (Microsoft@Microsoft.com)',
      insideContainer: false,
    })

    await expect(got).resolves.toBe(true)
  })

  test('returns false for a regular linux kernel', async () => {
    const got = system.isWsl({
      platform: 'linux',
      kernelRelease: '6.5.0-generic',
      procVersion: 'Linux version 6.5.0-generic (buildd@lcy02)',
      insideContainer: false,
    })

    await expect(got).resolves.toBe(false)
  })
})
