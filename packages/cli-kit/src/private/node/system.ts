import {AbortError} from '../../public/node/error.js'
import {cwd, resolvePath} from '../../public/node/path.js'
import {renderWarning} from '../../public/node/ui.js'
import {shouldDisplayColors, outputDebug} from '../../public/node/output.js'
import {execa, type ExecaChildProcess} from 'execa'
import which from 'which'
import type {ExecOptions} from '../../public/node/system.js'

/**
 * Internal options controlling how `buildExec` launches and logs a command.
 */
interface BuildExecOptions {
  /** Whether to throw on non-zero exit codes (default: true). */
  reject?: boolean
  /** Whether to buffer stdout/stderr in memory (default: true). */
  buffer?: boolean
  /** Redacted command description to emit in debug logs instead of the full command and arguments. */
  debugCommand?: string
  /**
   * Default working directory when `options.cwd` is omitted:
   * - `'cli'` (default): resolve through `cwd()`, which prefers `INIT_CWD`.
   * - `'process'`: inherit the process working directory (`'.'` for the safety check and `cwd: undefined` for `execa`).
   */
  defaultCwd?: 'cli' | 'process'
}

/**
 * Runs a command asynchronously after checking working-directory command safety.
 *
 * @param command - Command to be executed.
 * @param args - Arguments to pass to the command.
 * @param options - Optional settings for how to run the command.
 * @param runnerOptions - Internal execution and logging overrides.
 * @returns A promise for a result with stdout and stderr properties.
 */
export function buildExec(
  command: string,
  args: string[],
  options?: ExecOptions,
  runnerOptions?: BuildExecOptions,
): ExecaChildProcess {
  const {debugCommand, defaultCwd = 'cli', ...execaOptions} = runnerOptions ?? {}
  const env = options?.env ?? process.env
  if (shouldDisplayColors()) {
    env.FORCE_COLOR = '1'
  }
  const executionCwd = options?.cwd ?? (defaultCwd === 'process' ? undefined : cwd())
  const safetyDirectory = executionCwd ?? '.'
  checkCommandSafety(command, safetyDirectory)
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
  const loggedCommand = debugCommand ?? `${command} ${args.join(' ')}`
  outputDebug(`Running system process${options?.background ? ' in background' : ''}:
  · Command: ${loggedCommand}
  · Working directory: ${safetyDirectory}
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
