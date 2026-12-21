// Sibling copy: packages/app/src/cli/services/app-security-commands.ts. Keep quoting fixes in sync
// until both packages share a helper in @shopify/cli-kit.

export type Shell = 'posix' | 'cmd' | 'powershell' | 'unknown'

const CONTROL_CHARACTERS_REGEX = /[\p{Cc}\u2028\u2029]/u
const PRINTABLE_ASCII_REGEX = /^[\x20-\x7e]*$/
const UNKNOWN_SHELL_UNSAFE_DOUBLE_QUOTE_REGEX = /["$`\\%!]/
const POWERSHELL_UNSAFE_DOUBLE_QUOTE_REGEX = /[$`\u201c-\u201e]/
// fish is intentionally excluded because it treats backslashes as escapes inside single quotes.
const POSIX_SHELL_REGEX = /(?:^|[\\/])(bash|zsh|sh|dash|ksh|ash)(?:\.exe)?$/i
const POWERSHELL_SHELL_REGEX = /(?:^|[\\/])(pwsh|powershell)(?:\.exe)?$/i

/**
 * Returns true if `value` contains ASCII C0 controls, DEL, C1 controls,
 * or Unicode line/paragraph separators.
 */
export function hasControlCharacters(value: string): boolean {
  return CONTROL_CHARACTERS_REGEX.test(value)
}

export function shellForPlatform(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): Shell {
  if (platform === 'win32') return windowsShell(env)
  return unixShell(env)
}

function unixShell(env: NodeJS.ProcessEnv): Shell {
  const shell = env.SHELL ?? ''
  const hasPowerShellEnv =
    Boolean(env.POWERSHELL_DISTRIBUTION_CHANNEL) ||
    Boolean(env.PSExecutionPolicyPreference) ||
    Boolean(env.PSModulePath)
  const isPowerShellPath = POWERSHELL_SHELL_REGEX.test(shell)
  const isPosixShellPath = POSIX_SHELL_REGEX.test(shell)

  if (hasPowerShellEnv) {
    // Nested shells inherit parent variables (for example pwsh started from zsh inherits SHELL,
    // and zsh started from pwsh inherits PowerShell variables). Return 'unknown' on conflict.
    if (!shell || isPowerShellPath) return 'powershell'
    return 'unknown'
  }

  if (shell) {
    if (isPowerShellPath) return 'powershell'
    if (isPosixShellPath) return 'posix'
    return 'unknown'
  }

  return 'posix'
}

function windowsShell(env: NodeJS.ProcessEnv): Shell {
  const shell = env.SHELL ?? ''
  const isPosixShellPath = POSIX_SHELL_REGEX.test(shell)
  const isPowerShellPath = POWERSHELL_SHELL_REGEX.test(shell)

  if (shell && !isPosixShellPath && !isPowerShellPath) return 'unknown'

  const hasPosix = Boolean(env.MSYSTEM) || Boolean(env.CYGWIN) || isPosixShellPath
  const hasCmdPrompt = Boolean(env.PROMPT)
  const hasExplicitPowerShell =
    Boolean(env.POWERSHELL_DISTRIBUTION_CHANNEL) || Boolean(env.PSExecutionPolicyPreference) || isPowerShellPath
  const hasPowerShellModulePath = Boolean(env.PSModulePath)

  // cmd.exe sets PROMPT on start while nested shells inherit parent variables. Windows sets
  // PSModulePath machine-wide and Windows PowerShell 5.1 does not set
  // POWERSHELL_DISTRIBUTION_CHANNEL, so an environment with PSModulePath and no explicit
  // PowerShell marker is ambiguous across cmd.exe, Git Bash, and Windows PowerShell 5.1.
  // Returning 'unknown' avoids PowerShell single quotes in cmd.exe, cmd ^% escaping in
  // PowerShell, and POSIX '\'' escaping in PowerShell. When no shell hints are present on win32,
  // also return 'unknown'.
  const explicitSignalCount = [hasPosix, hasCmdPrompt, hasExplicitPowerShell].filter(Boolean).length
  if (explicitSignalCount > 1) return 'unknown'
  if (hasExplicitPowerShell) return 'powershell'
  if (hasPowerShellModulePath) return 'unknown'
  if (hasPosix) return 'posix'
  if (hasCmdPrompt) return 'cmd'
  return 'unknown'
}

export function quoteShellArgument(value: string, shell: Shell = shellForPlatform()): string | undefined {
  if (hasControlCharacters(value)) return undefined
  if (shell === 'unknown') {
    // Printable ASCII without these characters remains literal inside double quotes across
    // POSIX shells, PowerShell, and cmd.exe.
    if (!PRINTABLE_ASCII_REGEX.test(value) || UNKNOWN_SHELL_UNSAFE_DOUBLE_QUOTE_REGEX.test(value)) {
      return undefined
    }
    return `"${value}"`
  }
  if (shell === 'cmd') {
    // Defense-in-depth in case 'cmd' is passed directly or pasted into PowerShell:
    // $, backtick, and Unicode double quotes (U+201C-U+201E) expand or end double-quoted strings in PowerShell.
    if (POWERSHELL_UNSAFE_DOUBLE_QUOTE_REGEX.test(value)) return undefined
    return quoteCmdArgument(value)
  }
  if (shell === 'powershell') return `'${value.replace(/['\u2018-\u201b]/g, '$&$&')}'`
  return `'${value.replaceAll("'", `'\\''`)}'`
}

function quoteCmdArgument(value: string): string {
  // Interactive cmd.exe expands %VAR% even inside quotes. Quote each segment and join with ^%
  // so percents sit outside quotes. Batch-style %% is not used.
  return value.split('%').map(quoteCmdSegment).join('^%')
}

function quoteCmdSegment(part: string): string {
  const escapedQuotes = part.replace(/"/g, '""')
  // CommandLineToArgvW treats \" as an escaped quote. Double trailing backslashes so they
  // stay path separators instead of escaping this closer.
  const trailingBackslashes = /\\+$/.exec(escapedQuotes)?.[0] ?? ''
  return `"${escapedQuotes}${trailingBackslashes}"`
}
