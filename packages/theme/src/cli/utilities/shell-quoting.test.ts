import {hasControlCharacters, quoteShellArgument, shellForPlatform, type Shell} from './shell-quoting.js'
import {describe, expect, test} from 'vitest'

describe('shellForPlatform', () => {
  test('selects posix on darwin and linux for empty env and POSIX SHELL paths', () => {
    for (const platform of ['darwin', 'linux'] as const) {
      expect(shellForPlatform(platform, {})).toBe('posix')
      expect(shellForPlatform(platform, {SHELL: '/bin/zsh'})).toBe('posix')
      expect(shellForPlatform(platform, {SHELL: '/bin/bash'})).toBe('posix')
      expect(shellForPlatform(platform, {SHELL: '/bin/sh'})).toBe('posix')
    }
  })

  test('selects powershell on darwin and linux when PowerShell hints are set without a conflicting SHELL', () => {
    for (const platform of ['darwin', 'linux'] as const) {
      expect(shellForPlatform(platform, {POWERSHELL_DISTRIBUTION_CHANNEL: 'MSI'})).toBe('powershell')
      expect(
        shellForPlatform(platform, {
          POWERSHELL_DISTRIBUTION_CHANNEL: 'PSDocker',
          PSExecutionPolicyPreference: 'Bypass',
          PSModulePath: '/usr/local/share/powershell/Modules',
        }),
      ).toBe('powershell')
      expect(
        shellForPlatform(platform, {
          SHELL: '/usr/local/bin/pwsh',
          POWERSHELL_DISTRIBUTION_CHANNEL: 'PSHomebrew',
        }),
      ).toBe('powershell')
      expect(shellForPlatform(platform, {SHELL: '/usr/local/bin/pwsh'})).toBe('powershell')
    }
  })

  test('returns unknown on darwin and linux when PowerShell hints conflict with a POSIX SHELL or SHELL is non-POSIX', () => {
    for (const platform of ['darwin', 'linux'] as const) {
      expect(
        shellForPlatform(platform, {
          SHELL: '/bin/zsh',
          POWERSHELL_DISTRIBUTION_CHANNEL: 'PSHomebrew',
        }),
      ).toBe('unknown')
      expect(
        shellForPlatform(platform, {
          SHELL: '/bin/bash',
          PSModulePath: '/usr/local/share/powershell/Modules',
        }),
      ).toBe('unknown')
      expect(shellForPlatform(platform, {SHELL: '/usr/local/bin/fish'})).toBe('unknown')
    }
  })

  test('selects posix on win32 for standalone MSYSTEM, CYGWIN, and POSIX SHELL hints', () => {
    expect(shellForPlatform('win32', {MSYSTEM: 'MINGW64'})).toBe('posix')
    expect(shellForPlatform('win32', {CYGWIN: 'nodosfilewarning'})).toBe('posix')
    expect(shellForPlatform('win32', {SHELL: 'C:\\Program Files\\Git\\bin\\bash.exe'})).toBe('posix')
    expect(shellForPlatform('win32', {SHELL: '/usr/bin/zsh'})).toBe('posix')
    expect(shellForPlatform('win32', {SHELL: 'sh'})).toBe('posix')
  })

  test('selects cmd on win32 for standalone PROMPT hints', () => {
    expect(shellForPlatform('win32', {PROMPT: '$P$G'})).toBe('cmd')
  })

  test('selects powershell on win32 when PowerShell hints are set without conflicting shell variables', () => {
    expect(shellForPlatform('win32', {POWERSHELL_DISTRIBUTION_CHANNEL: 'MSI'})).toBe('powershell')
    expect(
      shellForPlatform('win32', {
        POWERSHELL_DISTRIBUTION_CHANNEL: 'MSI',
        PSModulePath: 'C:\\Program Files\\PowerShell\\Modules',
      }),
    ).toBe('powershell')
    expect(shellForPlatform('win32', {PSExecutionPolicyPreference: 'RemoteSigned'})).toBe('powershell')
    expect(shellForPlatform('win32', {SHELL: 'pwsh.exe'})).toBe('powershell')
  })

  test('returns unknown on win32 for non-POSIX SHELL paths', () => {
    expect(shellForPlatform('win32', {SHELL: 'fish.exe'})).toBe('unknown')
  })

  test('returns unknown on win32 when no shell hints are present', () => {
    expect(shellForPlatform('win32', {})).toBe('unknown')
  })

  test.each<NodeJS.ProcessEnv>([
    {MSYSTEM: 'MINGW64', PROMPT: '$P$G'},
    {SHELL: 'C:\\Program Files\\Git\\bin\\bash.exe', PROMPT: '$P$G'},
    {CYGWIN: 'nodosfilewarning', PROMPT: '$P$G'},
    {PROMPT: '$P$G', POWERSHELL_DISTRIBUTION_CHANNEL: 'MSI'},
    {PROMPT: '$P$G', PSExecutionPolicyPreference: 'RemoteSigned'},
    {MSYSTEM: 'MINGW64', POWERSHELL_DISTRIBUTION_CHANNEL: 'MSI'},
    {PSModulePath: 'C:\\Program Files\\PowerShell\\Modules'},
    {PROMPT: '$P$G', PSModulePath: 'C:\\Program Files\\PowerShell\\Modules'},
    {MSYSTEM: 'MINGW64', PSModulePath: 'C:\\Program Files\\PowerShell\\Modules'},
    {CYGWIN: 'nodosfilewarning', PSModulePath: 'C:\\Program Files\\PowerShell\\Modules'},
    {SHELL: 'C:\\Program Files\\Git\\bin\\bash.exe', PSModulePath: 'C:\\Program Files\\PowerShell\\Modules'},
  ])('returns unknown on win32 when shell hints conflict or are ambiguous: %j', (env) => {
    expect(shellForPlatform('win32', env)).toBe('unknown')
  })
})

describe('hasControlCharacters', () => {
  test.each([
    ['NUL', 'a\u0000b'],
    ['tab', 'a\tb'],
    ['LF', 'a\nb'],
    ['CR', 'a\rb'],
    ['ESC', 'a\u001bb'],
    ['DEL', 'a\u007fb'],
    ['C1 NEL (U+0085)', 'a\u0085b'],
    ['C1 CSI (U+009B)', 'a\u009bb'],
    ['Unicode line separator (U+2028)', 'a\u2028b'],
    ['Unicode paragraph separator (U+2029)', 'a\u2029b'],
  ])('returns true for %s', (_label, value) => {
    expect(hasControlCharacters(value)).toBe(true)
  })

  test.each([
    '/pages/new',
    '/products/classic-leather-jacket?page=2&sort=asc',
    '/collections/café-naïve',
    "/pages/summer's-sale?sort=price&page=2",
    'plain text with spaces and "quotes"',
    '',
  ])('returns false for printable string %j', (value) => {
    expect(hasControlCharacters(value)).toBe(false)
  })
})

describe('quoteShellArgument', () => {
  test.each<{
    value: string
    posix: string
    powershell: string
    cmd: string | undefined
    unknown: string | undefined
  }>([
    {
      value: '/pages/new',
      posix: "'/pages/new'",
      powershell: "'/pages/new'",
      cmd: '"/pages/new"',
      unknown: '"/pages/new"',
    },
    {
      value: "/pages/summer's-sale?sort=price&page=2",
      posix: "'/pages/summer'\\''s-sale?sort=price&page=2'",
      powershell: "'/pages/summer''s-sale?sort=price&page=2'",
      cmd: '"/pages/summer\'s-sale?sort=price&page=2"',
      unknown: '"/pages/summer\'s-sale?sort=price&page=2"',
    },
    {
      value: 'price/$100',
      posix: "'price/$100'",
      powershell: "'price/$100'",
      cmd: undefined,
      unknown: undefined,
    },
    {
      value: 'a$(b)',
      posix: "'a$(b)'",
      powershell: "'a$(b)'",
      cmd: undefined,
      unknown: undefined,
    },
    {
      value: 'a`b',
      posix: "'a`b'",
      powershell: "'a`b'",
      cmd: undefined,
      unknown: undefined,
    },
    {
      value: 'a!b;c|d&e',
      posix: "'a!b;c|d&e'",
      powershell: "'a!b;c|d&e'",
      cmd: '"a!b;c|d&e"',
      unknown: undefined,
    },
    {
      value: "it's",
      posix: "'it'\\''s'",
      powershell: "'it''s'",
      cmd: '"it\'s"',
      unknown: '"it\'s"',
    },
    {
      value: 'it\u2018s\u2019here',
      posix: "'it\u2018s\u2019here'",
      powershell: "'it\u2018\u2018s\u2019\u2019here'",
      cmd: '"it\u2018s\u2019here"',
      unknown: undefined,
    },
    {
      value: 'a"b',
      posix: "'a\"b'",
      powershell: "'a\"b'",
      cmd: '"a""b"',
      unknown: undefined,
    },
    {
      value: '50%off',
      posix: "'50%off'",
      powershell: "'50%off'",
      cmd: '"50"^%"off"',
      unknown: undefined,
    },
    {
      value: 'a%b%c',
      posix: "'a%b%c'",
      powershell: "'a%b%c'",
      cmd: '"a"^%"b"^%"c"',
      unknown: undefined,
    },
    {
      value: 'a%%b',
      posix: "'a%%b'",
      powershell: "'a%%b'",
      cmd: '"a"^%""^%"b"',
      unknown: undefined,
    },
    {
      value: 'trailing\\',
      posix: "'trailing\\'",
      powershell: "'trailing\\'",
      cmd: '"trailing\\\\"',
      unknown: undefined,
    },
    {
      value: 'trailing\\\\',
      posix: "'trailing\\\\'",
      powershell: "'trailing\\\\'",
      cmd: '"trailing\\\\\\\\"',
      unknown: undefined,
    },
    {
      value: 'trailing\\50%',
      posix: "'trailing\\50%'",
      powershell: "'trailing\\50%'",
      cmd: '"trailing\\50"^%""',
      unknown: undefined,
    },
    {
      value: 'trailing\\%50',
      posix: "'trailing\\%50'",
      powershell: "'trailing\\%50'",
      cmd: '"trailing\\\\"^%"50"',
      unknown: undefined,
    },
  ])('quotes $value for posix, powershell, cmd, and unknown', ({value, posix, powershell, cmd, unknown}) => {
    expect(quoteShellArgument(value, 'posix')).toBe(posix)
    expect(quoteShellArgument(value, 'powershell')).toBe(powershell)
    expect(quoteShellArgument(value, 'cmd')).toBe(cmd)
    expect(quoteShellArgument(value, 'unknown')).toBe(unknown)
  })

  test.each([
    ['/pages/new', '"/pages/new"'],
    ["/pages/summer's-sale?sort=price&page=2", '"/pages/summer\'s-sale?sort=price&page=2"'],
    ['/pages/summer sale?a=1&b=2', '"/pages/summer sale?a=1&b=2"'],
  ])('double-quotes safe printable ASCII %j for unknown shells', (value, expected) => {
    expect(quoteShellArgument(value, 'unknown')).toBe(expected)
  })

  test.each([
    ['dollar variable', '/pages/price/$100'],
    ['subexpression', '/a$(b)'],
    ['backtick', '/a`b'],
    ['backtick before quote', 'a`"b'],
    ['left smart double quote', 'a\u201cb'],
    ['right smart double quote', 'a\u201db'],
    ['low smart double quote', 'a\u201eb'],
  ])('returns undefined for %s when quoting for cmd', (_label, value) => {
    expect(quoteShellArgument(value, 'cmd')).toBeUndefined()
  })

  test.each([
    ['percent', '/pages/summer%20sale'],
    ['dollar', 'price/$100'],
    ['backtick', 'a`b'],
    ['double quote', 'a"b'],
    ['backslash', 'a\\b'],
    ['exclamation mark', 'a!b'],
    ['non-ASCII', '/collections/café'],
    ['control character', 'a\nb'],
  ])('returns undefined for %s when quoting for an unknown shell', (_label, value) => {
    expect(quoteShellArgument(value, 'unknown')).toBeUndefined()
  })

  test.each<Shell>(['posix', 'powershell', 'cmd', 'unknown'])(
    'returns undefined for control characters when quoting for %s',
    (shell) => {
      for (const value of [
        'a\u0000b',
        'a\tb',
        'a\nb',
        'a\rb',
        'a\u001bb',
        'a\u007fb',
        'a\u0085b',
        'a\u009bb',
        'a\u2028b',
        'a\u2029b',
      ]) {
        expect(quoteShellArgument(value, shell)).toBeUndefined()
      }
    },
  )
})
