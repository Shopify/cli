import {AbortSignal} from './abort.js'
import {AbortError, ExternalError} from './error.js'
import {cwd, resolvePath} from './path.js'
import {treeKill} from './tree-kill.js'
import {isTruthy} from './context/utilities.js'
import {renderWarning} from './ui.js'
import {platformAndArch} from './os.js'
import {shouldDisplayColors, outputDebug} from './output.js'
import {isCloudEnvironment} from './context/local.js'
import {isInputDisabled} from './no-input.js'
import {execa, ExecaChildProcess} from 'execa'
import supportsHyperlinks from 'supports-hyperlinks'
import which from 'which'

import {fstatSync, existsSync, readFileSync} from 'fs'
import {release} from 'os'
import {setTimeout} from 'timers/promises'
import type {Writable, Readable} from 'stream'

/**
 * The maximum size of data that can be read from stdin in bytes.
 * This is to prevent memory exhaustion when reading from stdin.
 * 10MB.
 */
const MAX_STDIN_SIZE = 10 * 1024 * 1024

export interface ExecOptions {
  cwd?: string
  env?: Record<string, string | undefined>
  stdin?: Readable | 'inherit'
  stdout?: Writable | 'inherit'
  stderr?: Writable | 'inherit'
  stdio?: 'inherit'
  input?: string
  /** Whether to remove the final newline from captured stdout/stderr (default: true). */
  stripFinalNewline?: boolean
  signal?: AbortSignal
  // Custom handler if process exits with a non-zero code
  externalErrorHandler?: (error: unknown) => Promise<void>
  // Ignored on Windows
  background?: boolean
}

/**
 * Options passed directly to execa.
 */
interface BuildExecOptions {
  /** Whether to throw on non-zero exit codes (default: true). */
  reject?: boolean
  /** Whether to buffer stdout/stderr in memory (default: true). */
  buffer?: boolean
}

/**
 * Opens a URL in the user's default browser.
 *
 * @param url - URL to open.
 * @returns A promise that resolves true if the URL was opened successfully, false otherwise.
 */
export async function openURL(url: string): Promise<boolean> {
  if (isInputDisabled()) {
    throw new AbortError(
      'Opening a browser is unavailable when user input is disabled.',
      'Remove `--no-input` and run the command in an interactive terminal.',
    )
  }
  if (isCloudEnvironment()) return false

  const externalOpen = await import('open')
  try {
    const subprocess = await externalOpen.default(url)
    return await browserLaunchSucceeded(subprocess)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    return false
  }
}

/**
 * Waits for the process spawned to open a browser to either start or fail.
 *
 * `open` resolves as soon as it has called `spawn`, before the OS reports whether the
 * launcher exists. A missing launcher (e.g. `xdg-open` in a headless container) is
 * reported later as an `error` event on the child process. Without a listener that
 * event is thrown as an uncaught exception and terminates the CLI, which kills flows
 * such as device-code login that could otherwise carry on with the printed link.
 *
 * @param subprocess - The child process returned by `open`.
 * @returns A promise that resolves true if the process started, false if it failed to start.
 */
async function browserLaunchSucceeded(subprocess: NodeJS.EventEmitter | undefined): Promise<boolean> {
  if (!subprocess || typeof subprocess.once !== 'function') return true
  return new Promise<boolean>((resolve) => {
    // Keep a permanent listener so a late error can never become an uncaught exception.
    subprocess.on('error', (error: Error) => {
      outputDebug(`Failed to open the browser: ${error.message}`)
      resolve(false)
    })
    subprocess.once('spawn', () => resolve(true))
  })
}

/**
 * Runs a command asynchronously, aggregates the stdout data, and returns it.
 *
 * @param command - Command to be executed.
 * @param args - Arguments to pass to the command.
 * @param options - Optional settings for how to run the command.
 * @returns A promise that resolves with the aggregatted stdout of the command.
 */
export async function captureOutput(command: string, args: string[], options?: ExecOptions): Promise<string> {
  const result = await buildExec(command, args, options)
  return result.stdout
}

/**
 * Result from running a command with captureOutputWithExitCode.
 */
export interface CaptureOutputResult {
  /** Standard output. */
  stdout: string
  /** Standard error. */
  stderr: string
  /** Exit code (0 = success). */
  exitCode: number
}

/**
 * Runs a command asynchronously and returns stdout, stderr, and exit code.
 * Unlike captureOutput, this function does NOT throw on non-zero exit codes.
 * Startup failures and signal termination still throw an ExternalError.
 *
 * @param command - Command to be executed.
 * @param args - Arguments to pass to the command.
 * @param options - Optional settings for how to run the command.
 * @returns A promise that resolves with stdout, stderr, and exitCode.
 *
 * @example
 * ```typescript
 * const result = await captureOutputWithExitCode('ls', ['-la'])
 * if (result.exitCode !== 0) \{
 *   console.error('Command failed:', result.stderr)
 * \}
 * ```
 */
export async function captureOutputWithExitCode(
  command: string,
  args: string[],
  options?: ExecOptions,
): Promise<CaptureOutputResult> {
  const result = await buildExec(command, args, options, {reject: false})
  if (result.exitCode === undefined) {
    throw new ExternalError(
      result instanceof Error ? result.message : 'Command terminated without an exit code.',
      command,
      args,
    )
  }
  return {
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
  }
}

/**
 * Parse a command string into an array of arguments, respecting quoted strings.
 * Handles both single and double quotes, preserving spaces within quoted sections.
 *
 * @param command - The command string to parse (e.g., 'ls -la "my folder"').
 * @returns An array of command parts with quotes removed.
 *
 * @example
 * parseCommand('shopify theme push --theme "My Theme Name"') // ['shopify', 'theme', 'push', '--theme', 'My Theme Name']
 */
function parseCommand(command: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuote: string | null = null

  for (const char of command) {
    if (inQuote) {
      if (char === inQuote) {
        // End of quoted section
        inQuote = null
      } else {
        current += char
      }
    } else if (char === '"' || char === "'") {
      // Start of quoted section
      inQuote = char
    } else if (char === ' ' || char === '\t') {
      // Whitespace outside quotes - end current token
      if (current) {
        result.push(current)
        current = ''
      }
    } else {
      current += char
    }
  }

  // Don't forget the last token
  if (current) {
    result.push(current)
  }

  return result
}

/**
 * Runs a command string asynchronously and returns stdout, stderr, and exit code.
 * Parses the command string into command and arguments (handles quoted strings).
 * Unlike captureOutput, this function does NOT throw on non-zero exit codes.
 * Startup failures and signal termination still throw an ExternalError.
 *
 * @param command - Full command string to be executed (e.g., 'ls -la "my folder"').
 * @param options - Optional settings for how to run the command.
 * @returns A promise that resolves with stdout, stderr, and exitCode.
 *
 * @example
 * ```typescript
 * const result = await captureCommandWithExitCode('shopify theme push --theme "My Theme"')
 * if (result.exitCode !== 0) {
 *   console.error('Command failed:', result.stderr)
 * }
 * ```
 */
export async function captureCommandWithExitCode(command: string, options?: ExecOptions): Promise<CaptureOutputResult> {
  const [cmd, ...args] = parseCommand(command)
  if (!cmd) {
    return {stdout: '', stderr: 'Empty command', exitCode: 1}
  }
  return captureOutputWithExitCode(cmd, args, options)
}

/**
 * Runs a command string asynchronously (parses command and arguments from the string).
 *
 * @param command - Full command string to be executed (e.g., 'ls -la "my folder"').
 * @param options - Optional settings for how to run the command.
 */
export async function execCommand(command: string, options?: ExecOptions): Promise<void> {
  const [cmd, ...args] = parseCommand(command)
  if (!cmd) {
    throw new AbortError('Empty command')
  }
  await exec(cmd, args, options)
}

/**
 * Runs a command asynchronously.
 *
 * @param command - Command to be executed.
 * @param args - Arguments to pass to the command.
 * @param options - Optional settings for how to run the command.
 */
export async function exec(command: string, args: string[], options?: ExecOptions): Promise<void> {
  if (options) {
    // Windows opens a new console window when running a command in the background, so we disable it.
    const runningOnWindows = platformAndArch().platform === 'windows'
    options.background = runningOnWindows ? false : options.background
  }

  const streamsBothOutputs = Boolean(
    options?.stdout && options.stdout !== 'inherit' && options?.stderr && options.stderr !== 'inherit',
  )
  const commandProcess = buildExec(command, args, options, streamsBothOutputs ? {buffer: false} : undefined)
  const streamDrain = streamsBothOutputs
    ? Promise.all([
        waitForStreamEnd(commandProcess.stdout, options?.stdout),
        waitForStreamEnd(commandProcess.stderr, options?.stderr),
      ])
    : undefined

  if (options?.background) {
    commandProcess.unref()
  }

  let aborted = false
  options?.signal?.addEventListener('abort', () => {
    const pid = commandProcess.pid
    if (pid) {
      outputDebug(`Killing process ${pid}: ${command} ${args.join(' ')}`)
      aborted = true
      treeKill(pid, 'SIGTERM')
    }
  })
  try {
    await commandProcess
    if (!aborted) await streamDrain
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (processError: any) {
    // Windows will throw an error whenever the process is killed, no matter the reason.
    // The aborted flag tell use that we killed it, so we can ignore the error.
    if (aborted) return
    await streamDrain
    if (options?.externalErrorHandler) {
      await options.externalErrorHandler(processError)
    } else {
      const abortError = new ExternalError(processError.message, command, args)
      abortError.stack = processError.stack
      throw abortError
    }
  }
}

function waitForStreamEnd(stream: Readable | null | undefined, destination?: Writable | 'inherit'): Promise<void> {
  if (!stream || typeof stream.once !== 'function' || stream.readableEnded || stream.destroyed) {
    return Promise.resolve()
  }

  const resumeIfDetached = () => {
    if (typeof stream.resume === 'function' && !stream.readableEnded && !stream.destroyed) {
      stream.resume()
    }
  }

  const writable = destination && destination !== 'inherit' ? destination : undefined
  const onUnpipe = (src: Readable) => {
    if (src === stream) resumeIfDetached()
  }
  const onDestinationClosed = () => {
    if (writable && typeof stream.unpipe === 'function') {
      stream.unpipe(writable)
    }
    resumeIfDetached()
  }

  if (writable && typeof writable.on === 'function') {
    if (writable.destroyed || writable.writableEnded || writable.writableFinished) {
      onDestinationClosed()
    } else {
      writable.on('unpipe', onUnpipe)
      writable.once('close', onDestinationClosed)
      writable.once('finish', onDestinationClosed)
    }
  }

  return new Promise((resolve) => {
    const cleanupAndResolve = () => {
      if (typeof stream.off === 'function') {
        stream.off('end', cleanupAndResolve)
        stream.off('close', cleanupAndResolve)
        stream.off('error', cleanupAndResolve)
      }
      if (writable && typeof writable.off === 'function') {
        writable.off('unpipe', onUnpipe)
        writable.off('close', onDestinationClosed)
        writable.off('finish', onDestinationClosed)
      }
      resolve()
    }
    stream.once('end', cleanupAndResolve)
    stream.once('close', cleanupAndResolve)
    stream.once('error', cleanupAndResolve)
  })
}

/**
 * Runs a command asynchronously.
 *
 * @param command - Command to be executed.
 * @param args - Arguments to pass to the command.
 * @param options - Optional settings for how to run the command.
 * @param execaOptions - Options passed directly to execa.
 * @returns A promise for a result with stdout and stderr properties.
 */
function buildExec(
  command: string,
  args: string[],
  options?: ExecOptions,
  execaOptions?: BuildExecOptions,
): ExecaChildProcess {
  const env = options?.env ?? process.env
  if (shouldDisplayColors()) {
    env.FORCE_COLOR = '1'
  }
  const executionCwd = options?.cwd ?? cwd()
  checkCommandSafety(command, executionCwd)
  const backgroundStdio = options?.input === undefined ? 'ignore' : (['pipe', 'ignore', 'ignore'] as const)
  const commandProcess = execa(command, args, {
    env,
    cwd: executionCwd,
    input: options?.input,
    stripFinalNewline: options?.stripFinalNewline ?? true,
    stdio: options?.background ? backgroundStdio : options?.stdio,
    stdin: options?.stdin,
    stdout: options?.stdout === 'inherit' ? 'inherit' : undefined,
    stderr: options?.stderr === 'inherit' ? 'inherit' : undefined,
    // Setting this to false makes it possible to kill the main process
    // and all its sub-processes with Ctrl+C on Windows
    windowsHide: false,
    detached: options?.background,
    cleanup: !options?.background,
    ...execaOptions,
  })
  if (options?.stderr && options.stderr !== 'inherit') {
    commandProcess.stderr?.pipe(options.stderr, {end: false})
  }
  if (options?.stdout && options.stdout !== 'inherit') {
    commandProcess.stdout?.pipe(options.stdout, {end: false})
  }
  outputDebug(`Running system process${options?.background ? ' in background' : ''}:
  · Command: ${command} ${args.join(' ')}
  · Working directory: ${executionCwd}
`)
  return commandProcess
}

/**
 * Refuses a bare command name that matches an executable in the working directory, because that directory may be
 * untrusted and Windows looks there before PATH. The name is looked up as a file in the working directory, with
 * Windows executable extensions, instead of through a search path, which would split a directory whose name contains
 * the path delimiter. Resolving to an absolute path keeps a relative working directory such as `.` from reducing the
 * file to the bare name, which `which` would search for in PATH. A command given as a path runs the file the caller
 * named, so it isn't checked.
 *
 * @param command - The command to run.
 * @param workingDirectory - The directory the command runs in.
 * @throws AbortError when the command matches an executable in the working directory.
 */
function checkCommandSafety(command: string, workingDirectory: string): void {
  if (/[\\/]/.test(command)) return
  if (which.sync(resolvePath(workingDirectory, command), {nothrow: true})) {
    const headline = ['Skipped run of unsecure binary', {command}, 'found in the current directory.']
    const body = 'Please remove that file or review your current PATH.'
    renderWarning({headline, body})
    throw new AbortError(headline, body)
  }
}

/**
 * Waits for a given number of seconds.
 *
 * @param seconds - Number of seconds to wait.
 * @returns A Promise resolving after the number of seconds.
 */
export async function sleep(seconds: number): Promise<void> {
  await setTimeout(1000 * seconds)
}

/**
 * Check if the terminal supports OSC 8 hyperlinks.
 *
 * @returns True if the terminal supports hyperlinks.
 */
export function terminalSupportsHyperlinks(): boolean {
  return supportsHyperlinks.stdout
}

/**
 * Check if standard input and standard error are terminals that support prompting.
 *
 * @returns True if standard input and standard error support prompting.
 */
export function terminalSupportsPrompting(): boolean {
  if (isInputDisabled() || isTruthy(process.env.CI)) {
    return false
  }
  return Boolean(process.stdin.isTTY && process.stderr.isTTY)
}

/**
 * Check if the current environment is a CI environment.
 *
 * @returns True if the current environment is a CI environment.
 */
export function isCI(): boolean {
  return isTruthy(process.env.CI)
}

interface WslDetectionOverrides {
  platform?: NodeJS.Platform
  kernelRelease?: string
  procVersion?: string
  insideContainer?: boolean
}

/**
 * Check if the current environment is a WSL environment.
 *
 * @param overrides - Detection inputs, read from the system when not provided. Intended for tests.
 * @returns True if the current environment is a WSL environment.
 */
// Mirrors https://github.com/sindresorhus/is-wsl: WSL reports "microsoft" in the kernel
// release, but containers running inside WSL shouldn't count.
export async function isWsl(overrides: WslDetectionOverrides = {}): Promise<boolean> {
  const platform = overrides.platform ?? process.platform
  if (platform !== 'linux') return false
  const insideContainer = () => overrides.insideContainer ?? isInsideContainer()
  if ((overrides.kernelRelease ?? release()).toLowerCase().includes('microsoft')) {
    return !insideContainer()
  }
  try {
    const procVersion = overrides.procVersion ?? readFileSync('/proc/version', 'utf8')
    return procVersion.toLowerCase().includes('microsoft') ? !insideContainer() : false
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

// Mirrors the is-inside-container and is-docker packages: Podman creates /run/.containerenv,
// Docker creates /.dockerenv or mentions "docker" in the process cgroup.
/**
 * Check if the current process is running inside a container.
 *
 * @returns True if the current process is running inside a container.
 */
export function isInsideContainer(): boolean {
  if (existsSync('/run/.containerenv') || existsSync('/.dockerenv')) return true
  try {
    return readFileSync('/proc/self/cgroup', 'utf8').includes('docker')
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

/**
 * Check if stdin has piped data available.
 * This distinguishes between actual piped input (e.g., `echo "query" | cmd`)
 * and non-TTY environments without input (e.g., CI).
 *
 * @returns True if stdin is receiving piped data or file redirect, false otherwise.
 */
export function isStdinPiped(): boolean {
  try {
    const stats = fstatSync(0)
    return stats.isFIFO() || stats.isFile() || stats.isSocket()
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    return false
  }
}

/**
 * Reads all data from stdin and returns it as a string.
 * This is useful for commands that accept input via piping.
 *
 * @example
 * // Usage: echo "your query" | shopify app execute
 * const query = await readStdin()
 *
 * @returns A promise that resolves with the stdin content, or undefined if stdin is a TTY.
 */
export async function readStdinString(): Promise<string | undefined> {
  if (!isStdinPiped()) {
    return undefined
  }

  let data = ''
  let totalSize = 0
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) {
    const chunkString = String(chunk)
    totalSize += Buffer.byteLength(chunkString, 'utf8')
    if (totalSize > MAX_STDIN_SIZE) {
      throw new AbortError('Stdin input exceeded the maximum allowed size.')
    }
    data += chunkString
  }
  return data.trim()
}
