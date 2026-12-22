/* eslint-disable @typescript-eslint/ban-ts-comment */

/* eslint-disable no-restricted-imports */

import {outputDebug} from './output.js'
import {spawn} from 'child_process'
import {win32 as win32Path} from 'node:path'

const DEFAULT_WINDOWS_SYSTEM_ROOT = 'C:\\Windows'
const WINDOWS_DRIVE_ROOT_PATTERN = /^[a-zA-Z]:[\\/]/
const POWERSHELL_SINGLE_QUOTES = /['\u2018\u2019\u201a\u201b]/g
const MAX_WINDOWS_STDERR_LENGTH = 4096

type ProcessTree = Record<string, string[]>

type AfterKillCallback = (error?: Error) => void

function findEnvValue(env: NodeJS.ProcessEnv, lowerKey: string): string | undefined {
  for (const [key, value] of Object.entries(env)) {
    if (key.toLowerCase() === lowerKey && value !== undefined) {
      return value
    }
  }
  return undefined
}

function hasUnsafeRootChar(value: string): boolean {
  return value.includes('\0') || value.includes('\r') || value.includes('\n')
}

function resolveWindowsSystemRoot(env: NodeJS.ProcessEnv = process.env): string {
  const candidates = [findEnvValue(env, 'systemroot'), findEnvValue(env, 'windir')]
  for (const candidate of candidates) {
    if (!candidate) continue
    const trimmed = candidate.trim()
    if (WINDOWS_DRIVE_ROOT_PATTERN.test(trimmed) && !hasUnsafeRootChar(trimmed)) {
      return trimmed
    }
  }
  return DEFAULT_WINDOWS_SYSTEM_ROOT
}

function windowsSystemPaths(env: NodeJS.ProcessEnv = process.env): {
  system32: string
  taskkill: string
  powershell: string
} {
  const system32 = win32Path.join(resolveWindowsSystemRoot(env), 'System32')
  return {
    system32,
    taskkill: win32Path.join(system32, 'taskkill.exe'),
    powershell: win32Path.join(system32, 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
  }
}

function escapePowerShellSingleQuoted(value: string): string {
  return value.replace(POWERSHELL_SINGLE_QUOTES, '$&$&')
}

// The console host (conhost.exe) of a root that owns its console is a child of the root. Ending it breaks
// the console for the root and for every program started in it, including taskkill, so it is left out.
// taskkill exits with 128 when the process already exited, which is not a failure.
function windowsKillChildrenCommand(rootPid: string, taskkill: string): string {
  const escapedTaskkill = escapePowerShellSingleQuoted(taskkill)
  return [
    "$ErrorActionPreference = 'Stop'",
    `$procs = @(Get-CimInstance Win32_Process -Filter "ParentProcessId = ${rootPid} AND ProcessId <> $PID AND Name <> 'conhost.exe'")`,
    "$ErrorActionPreference = 'Continue'",
    '$exitCode = 0',
    `foreach ($p in $procs) { & '${escapedTaskkill}' /pid $p.ProcessId /T /F | Out-Null; if ($exitCode -eq 0 -and $LASTEXITCODE -notin 0, 128) { $exitCode = $LASTEXITCODE } }`,
    'exit $exitCode',
  ].join('; ')
}

/**
 * Kills the process that calls the method and all its children.
 *
 * @param pid - Pid of the process to kill.
 * @param killSignal - Type of kill signal to be used.
 * @param killRoot - Whether to kill the root process.
 * @param callback - Optional callback to run after killing the processes.
 */
export function treeKill(
  pid: number | string = process.pid,
  killSignal = 'SIGTERM',
  killRoot = true,
  callback?: AfterKillCallback,
): void {
  const after =
    callback ??
    ((error?: Error) => {
      if (error) outputDebug(`Failed to kill process ${pid}: ${error}`)
    })
  adaptedTreeKill(pid, killSignal, killRoot, after)
}

/**
 * Adapted from https://github.com/pkrumins/node-tree-kill.
 *
 * Our implementation allows to skip killing the root process. This is useful for example when
 * gracefully exiting the 'dev' process, as the default tree-kill implementation will cause it
 * to exit with a non-zero code. Instead, we want to treat it as a graceful termination.
 * In addition, we also add debug logging for better visibility in what tree-kill is doing.
 *
 * @param pid - Pid of the process to kill.
 * @param killSignal - Type of kill signal to be used.
 * @param killRoot - Whether to kill the root process.
 * @param callback - Optional callback to run after killing the processes.
 */
function adaptedTreeKill(
  pid: number | string,
  killSignal: string,
  killRoot: boolean,
  callback: (error?: Error) => void,
): void {
  const rootPid = typeof pid === 'number' ? pid.toString() : pid

  // Security: Validate that the PID is a number to prevent command injection
  if (!/^\d+$/.test(rootPid)) {
    callback(new Error('pid must be a number'))
    return
  }

  // A map from parent pid to an array of children pids
  const tree: ProcessTree = {}
  tree[rootPid] = []

  // A set of pids to visit. We use it to recursively find all the children pids
  const pidsToProcess = new Set<string>()
  pidsToProcess.add(rootPid)

  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- default handles all Unix-like platforms
  switch (process.platform) {
    case 'win32': {
      // Use absolute System32 paths, and System32 as cwd, to stop processes on Windows.
      // When the root is kept, the PowerShell process that queries the children is left out as well as the root.
      const {system32, taskkill, powershell} = windowsSystemPaths()
      const command = killRoot ? taskkill : powershell
      const args = killRoot
        ? ['/pid', rootPid, '/T', '/F']
        : ['-NoProfile', '-NonInteractive', '-Command', windowsKillChildrenCommand(rootPid, taskkill)]
      const child = spawn(command, args, {cwd: system32})
      let stderr = ''
      child.stdout?.on('data', () => {})
      child.stderr?.on('data', (chunk: Buffer | string) => {
        if (stderr.length >= MAX_WINDOWS_STDERR_LENGTH) return
        const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8')
        stderr += text.slice(0, MAX_WINDOWS_STDERR_LENGTH - stderr.length)
      })
      let settled = false
      const finish = (error?: Error) => {
        if (settled) return
        settled = true
        callback(error)
      }
      child.on('error', (error: Error) => {
        finish(error)
      })
      child.on('close', (code: number | null) => {
        if (code === 0) {
          finish()
        } else {
          const detail = stderr.trim()
          finish(
            new Error(
              detail ? `${command} exited with code ${code}: ${detail}` : `${command} exited with code ${code}`,
            ),
          )
        }
      })
      break
    }
    case 'darwin':
      buildProcessTree(
        rootPid,
        tree,
        pidsToProcess,
        function (parentPid: string) {
          return spawn('pgrep', ['-lfP', parentPid])
        },
        function () {
          killAll(tree, killSignal, rootPid, killRoot, callback)
        },
      )
      break
    default:
      buildProcessTree(
        rootPid,
        tree,
        pidsToProcess,
        function (parentPid: string) {
          return spawn('ps', ['-o', 'pid command', '--no-headers', '--ppid', parentPid])
        },
        function () {
          killAll(tree, killSignal, rootPid, killRoot, callback)
        },
      )
      break
  }
}

/**
 * Kills all processes in the process tree.
 *
 * @param tree - Process tree.
 * @param killSignal - Type of kill signal to be used.
 * @param rootPid - Pid of the root process.
 * @param killRoot - Whether to kill the root process.
 * @param callback - Optional callback to run after killing the processes.
 */
function killAll(
  tree: ProcessTree,
  killSignal: string,
  rootPid: string,
  killRoot: boolean,
  callback: AfterKillCallback,
): void {
  const killed = new Set<string>()
  try {
    Object.keys(tree).forEach(function (pid) {
      tree[pid]!.forEach(function (pidpid) {
        if (!killed.has(pidpid)) {
          killPid(pidpid, killSignal)
          killed.add(pidpid)
        }
      })
      if (pid === rootPid && killRoot && !killed.has(pid)) {
        killPid(pid, killSignal)
        killed.add(pid)
      }
    })
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (err: unknown) {
    // @ts-ignore
    callback(err)
    return
  }
  callback()
}

/**
 * Kills a process.
 *
 * @param pid - Pid of the process to kill.
 * @param killSignal - Type of kill signal to be used.
 */
function killPid(pid: string, killSignal: string) {
  try {
    process.kill(parseInt(pid, 10), killSignal)
  } catch (err) {
    // @ts-ignore
    if (err.code !== 'ESRCH') throw err
  }
}

/**
 * Builds a process tree.
 *
 * @param parentPid - Pid of the parent process.
 * @param tree - Process tree.
 * @param pidsToProcess - Pids to process.
 * @param spawnChildProcessesList - Function to spawn child processes.
 * @param cb - Callback to run after building the process tree.
 */
function buildProcessTree(
  parentPid: string,
  tree: ProcessTree,
  pidsToProcess: Set<string>,
  spawnChildProcessesList: (parentPid: string) => ReturnType<typeof spawn>,
  cb: () => void,
) {
  const ps = spawnChildProcessesList(parentPid)
  let allData = ''
  ps.stdout?.on('data', function (data: Buffer) {
    const dataStr = data.toString('ascii')
    allData += dataStr
  })

  const onClose = (code: number) => {
    pidsToProcess.delete(parentPid)

    if (code !== 0) {
      // no more parent processes
      if (pidsToProcess.size === 0) {
        cb()
        return
      }
      return
    }

    allData
      .trim()
      .split('\n')
      .forEach(function (line) {
        const match = line.match(/^(\d+)\s(.*)$/)
        if (match) {
          const pid = match[1]!
          const cmd = match[2]!
          tree[parentPid]!.push(pid)
          tree[pid] = []
          outputDebug(`Killing process ${pid}: ${cmd}`)
          pidsToProcess.add(pid)
          buildProcessTree(pid, tree, pidsToProcess, spawnChildProcessesList, cb)
        }
      })
  }

  ps.on('close', onClose)
}
