const {RuleTester} = require('oxlint/plugins-dev')

const rule = require('./command-json-output')

const ruleTester = new RuleTester({
  languageOptions: {
    sourceType: 'module',
  },
})

ruleTester.run('command-json-output', rule, {
  valid: [
    {
      name: 'hidden command without JSON support',
      filename: '/repo/packages/app/src/cli/commands/app/widgets/hidden.ts',
      code: 'export default class Hidden extends Command { static hidden = true }',
    },
    {
      name: 'finite query command',
      filename: '/repo/packages/app/src/cli/commands/app/widgets/list.ts',
      code: `
        export default class WidgetList extends Command {
          static flags = {...jsonFlag}
          static jsonOutputSchema = widgetListJsonOutputSchema
        }
      `,
    },
    {
      name: 'finite operation command',
      filename: '/repo/packages/app/src/cli/commands/app/widgets/delete.ts',
      code: `
        export default class WidgetDelete extends Command {
          static flags = {...globalFlags, ...jsonFlag}
          static jsonOutputSchema = widgetDeleteJsonOutputSchema
        }
      `,
    },
    {
      name: 'removed app logs command is hidden',
      filename: '/repo/packages/app/src/cli/commands/app/logs.ts',
      code: `
        export default class Logs extends Command {
          static hidden = true
          static flags = {...globalFlags, ...jsonFlag}
        }
      `,
    },
    {
      name: 'non-command module',
      filename: '/repo/packages/app/src/cli/services/widgets.ts',
      code: 'export default class WidgetService {}',
    },
  ],
  invalid: [
    {
      name: 'explicitly visible command without JSON support',
      filename: '/repo/packages/app/src/cli/commands/app/widgets/visible.ts',
      code: 'export default class Visible extends Command { static hidden = false }',
      errors: [{messageId: 'missingJsonOutputSchema'}, {messageId: 'missingJsonFlag'}],
    },
    {
      name: 'instance hidden property does not hide a command',
      filename: '/repo/packages/app/src/cli/commands/app/widgets/visible.ts',
      code: 'export default class Visible extends Command { hidden = true }',
      errors: [{messageId: 'missingJsonOutputSchema'}, {messageId: 'missingJsonFlag'}],
    },
    {
      name: 'visible app logs command has no path exemption',
      filename: '/repo/packages/app/src/cli/commands/app/logs.ts',
      code: 'export default class Logs extends Command {}',
      errors: [{messageId: 'missingJsonOutputSchema'}, {messageId: 'missingJsonFlag'}],
    },
    {
      name: 'command in another repository without JSON support',
      filename: '/hydrogen/packages/cli/src/commands/hydrogen/dev.ts',
      code: 'export default class Dev extends Command {}',
      errors: [{messageId: 'missingJsonOutputSchema'}, {messageId: 'missingJsonFlag'}],
    },
    {
      name: 'Windows command without JSON support',
      filename: String.raw`C:\hydrogen\packages\cli\src\commands\hydrogen\dev.ts`,
      code: 'export default class Dev extends Command {}',
      errors: [{messageId: 'missingJsonOutputSchema'}, {messageId: 'missingJsonFlag'}],
    },
    {
      name: 'streaming marker does not exempt a command',
      filename: '/repo/packages/app/src/cli/commands/app/widgets/watch.ts',
      code: `
        export default class WidgetWatch extends Command {
          static jsonOutputSupport = 'streaming' as const
        }
      `,
      errors: [{messageId: 'missingJsonOutputSchema'}, {messageId: 'missingJsonFlag'}],
    },
    {
      name: 'subcommand of a hidden command still requires JSON support',
      filename: '/repo/packages/app/src/cli/commands/app/logs/status.ts',
      code: 'export default class DevStatus extends Command {}',
      errors: [{messageId: 'missingJsonOutputSchema'}, {messageId: 'missingJsonFlag'}],
    },
    {
      name: 'new command without JSON support',
      filename: '/repo/packages/app/src/cli/commands/app/widgets/create.ts',
      code: 'export default class WidgetCreate extends Command {}',
      errors: [
        {
          message: 'Visible commands must declare a static jsonOutputSchema. See docs/cli/json-output.md.',
        },
        {
          message: 'Visible commands must include ...jsonFlag in their static flags. See docs/cli/json-output.md.',
        },
      ],
    },
    {
      name: 'command missing its schema',
      filename: '/repo/packages/app/src/cli/commands/app/widgets/search.ts',
      code: 'export default class WidgetSearch extends Command { static flags = {...jsonFlag} }',
      errors: [
        {
          message: 'Visible commands must declare a static jsonOutputSchema. See docs/cli/json-output.md.',
        },
      ],
    },
    {
      name: 'command missing its JSON flag',
      filename: '/repo/packages/app/src/cli/commands/app/widgets/update.ts',
      code: `
        export default class WidgetUpdate extends Command {
          static jsonOutputSchema = widgetUpdateJsonOutputSchema
        }
      `,
      errors: [
        {
          message: 'Visible commands must include ...jsonFlag in their static flags. See docs/cli/json-output.md.',
        },
      ],
    },
  ],
})

test('rejects path exceptions in the rule configuration', () => {
  const {mkdtempSync, rmSync, writeFileSync} = require('node:fs')
  const {tmpdir} = require('node:os')
  const {dirname, join} = require('node:path')
  const {spawnSync} = require('node:child_process')

  const cwd = mkdtempSync(join(tmpdir(), 'cli-json-rule-'))
  try {
    const ruleName = '@shopify/cli/command-json-output'
    const config = {
      jsPlugins: [{name: '@shopify/cli', specifier: require.resolve('../index.js')}],
      rules: {[ruleName]: ['error', {exceptions: ['logs.ts']}]},
    }
    writeFileSync(join(cwd, 'oxlint.json'), JSON.stringify(config))
    writeFileSync(join(cwd, 'logs.ts'), 'export default class Logs extends Command {}')
    const oxlint = join(dirname(require.resolve('oxlint/package.json')), 'bin/oxlint')
    const result = spawnSync(process.execPath, [oxlint, '--config', 'oxlint.json', 'logs.ts'], {cwd, encoding: 'utf8'})

    expect(result.status).not.toBe(0)
    expect(result.stderr + result.stdout).toContain(`Rule '${ruleName}' does not accept options`)
  } finally {
    rmSync(cwd, {recursive: true, force: true, maxRetries: 2})
  }
})
