import Command, {type FlagOutput} from './base-command.js'
import {Environments} from './environments.js'
import {encodeToml as encodeTOML} from './toml/codec.js'
import {globalFlags, jsonFlag, requiredIfNonInteractive} from './cli.js'
import {emitCommandEvent, runWithCommandEvents} from './command-events.js'
import {inTemporaryDirectory, mkdir, writeFile} from './fs.js'
import {joinPath, resolvePath, cwd} from './path.js'
import {mockAndCaptureOutput, withCapturedStandardStreams} from './testing/output.js'
import {AbortError} from './error.js'
import {unstyled} from './output.js'
import {defineJsonOutputSchema} from './json-output-schema.js'
import {addSensitiveMetadata, getAllSensitiveMetadata} from './metadata.js'
import {zod} from './schema.js'
import {runAtMinimumInterval} from '../../private/node/conf-store.js'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import {Config, Flags} from '@oclif/core'
import {Ajv} from 'ajv'

vi.mock('../../private/node/conf-store.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../private/node/conf-store.js')>()
  return {
    ...actual,
    runAtMinimumInterval: vi.fn(async (_key: string, _interval: unknown, task: () => Promise<void>) => {
      await task()
      return true
    }),
  }
})

let originalStdinIsTTY: boolean | undefined
let originalStderrIsTTY: boolean | undefined

beforeEach(() => {
  originalStdinIsTTY = process.stdin.isTTY
  originalStderrIsTTY = process.stderr.isTTY
  vi.unstubAllEnvs()
  // Default: simulate interactive TTY environment
  Object.defineProperty(process.stdin, 'isTTY', {value: true, configurable: true, writable: true})
  Object.defineProperty(process.stderr, 'isTTY', {value: true, configurable: true, writable: true})
  vi.stubEnv('CI', '')
})

afterEach(() => {
  Object.defineProperty(process.stdin, 'isTTY', {value: originalStdinIsTTY, configurable: true, writable: true})
  Object.defineProperty(process.stderr, 'isTTY', {value: originalStderrIsTTY, configurable: true, writable: true})
  mockAndCaptureOutput().clear()
})

let testResult: Record<string, unknown> = {}
let testError: Error | undefined

class MockCommand extends Command {
  /* eslint-disable @shopify/cli/command-flags-with-env */
  static flags = {
    ...globalFlags,
    path: Flags.string({
      parse: async (input) => resolvePath(input),
      default: async () => cwd(),
    }),
    someString: Flags.string({}),
    someInteger: Flags.integer({}),
    someBoolean: Flags.boolean({}),
    someExclusiveString: Flags.string({
      exclusive: ['someBoolean'],
    }),
    someMultipleString: Flags.string({multiple: true}),
    someStringWithDefault: Flags.string({
      default: 'default stringy',
    }),
    password: Flags.string({}),
    'store-password': Flags.string({}),
    environment: Flags.string({
      multiple: true,
      default: [],
    }),
    nonTTYRequiredFlag: Flags.string({}),
    noRelease: Flags.boolean({}),
  }
  /* eslint-enable @shopify/cli/command-flags-with-env */

  async run(): Promise<void> {
    const {flags} = await this.parse(MockCommand)
    testResult = flags
  }

  async catch(error: Error): Promise<void> {
    testError = error
  }

  environmentsFilename(): string {
    return 'shopify.environments.toml'
  }
}

class MockCommandWithRequiredFlagInNonTTY extends MockCommand {
  async run(): Promise<void> {
    const {flags} = await this.parse(MockCommandWithRequiredFlagInNonTTY)
    this.failMissingNonTTYFlags(flags, ['nonTTYRequiredFlag'])
  }
}

test.each(['argv', 'default', 'named'].flatMap((source) => [false, true].map((json) => ({source, json}))))(
  'keeps an output path named json separate from JSON mode: $source, json=$json',
  async ({source, json}) => {
    class OutputPathCommand extends Command {
      static flags = {...MockCommand.flags, ...jsonFlag, output: Flags.string({env: 'SHOPIFY_FLAG_OUTPUT'})}

      environmentsFilename() {
        return 'shopify.environments.toml'
      }

      async run() {
        await this.parse(OutputPathCommand)
        throw new AbortError('Unable to fetch document')
      }

      execute() {
        return this._run()
      }
    }

    await inTemporaryDirectory(async (directory) => {
      if (source !== 'argv') {
        await writeFile(
          joinPath(directory, 'shopify.environments.toml'),
          `[environments.${source}]\noutput = "json"\n${json ? 'json = true' : ''}\n`,
        )
      }
      const config = new Config({root: __dirname})
      await config.load()
      vi.spyOn(OutputPathCommand.prototype as unknown as {init(): Promise<unknown>}, 'init').mockResolvedValue(
        undefined,
      )
      vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
      const argv = [
        '--path',
        directory,
        ...(source === 'argv' ? ['--output', 'json', ...(json ? ['--json'] : [])] : []),
        ...(source === 'named' ? ['--environment', 'named'] : []),
      ]
      await withCapturedStandardStreams(async ({stdout, stderr}) => {
        await new OutputPathCommand(argv, config).execute()
        if (json) {
          expect(JSON.parse(stdout())).toEqual({error: expect.objectContaining({message: 'Unable to fetch document'})})
        } else {
          expect(stdout()).toBe('')
          expect(stderr()).toContain('Unable to fetch document')
        }
      })
      expect(process.exit).toHaveBeenCalledWith(1)
    })
  },
)

class MockCommandWithDeclarativeNonTTYRequirements extends MockCommand {
  /* eslint-disable @shopify/cli/command-flags-with-env */
  static flags = {
    ...MockCommand.flags,
    'first-required': requiredIfNonInteractive(
      Flags.string({env: 'SHOPIFY_FLAG_TEST_FIRST_REQUIRED', description: 'The first required flag.'}),
    ),
    'second-required': requiredIfNonInteractive(
      Flags.string({env: 'SHOPIFY_FLAG_TEST_SECOND_REQUIRED', description: 'The second required flag.'}),
    ),
    'alternative-one': Flags.string({}),
    'alternative-two': Flags.string({}),
    conditional: Flags.string({}),
    'require-conditional': Flags.boolean({}),
  }
  /* eslint-enable @shopify/cli/command-flags-with-env */

  static nonTTYFlagRequirements() {
    return [
      {flags: ['alternative-one', 'alternative-two']},
      {flags: ['conditional'], when: (flags: Record<string, unknown>) => Boolean(flags['require-conditional'])},
    ]
  }

  async run(): Promise<void> {
    const {flags} = await this.parse(MockCommandWithDeclarativeNonTTYRequirements)
    testResult = flags
  }
}

class MockCommandWithDefaultFalseNonTTYRequirement extends MockCommand {
  /* eslint-disable @shopify/cli/command-flags-with-env */
  static flags = {
    ...MockCommand.flags,
    force: requiredIfNonInteractive(Flags.boolean({default: false})),
  }
  /* eslint-enable @shopify/cli/command-flags-with-env */

  async run(): Promise<void> {
    const {flags} = await this.parse(MockCommandWithDefaultFalseNonTTYRequirement)
    testResult = flags
  }
}

class MockCommandWithoutEnvironmentFlag extends Command {
  /* eslint-disable @shopify/cli/command-flags-with-env */
  static flags = {
    ...globalFlags,
    path: Flags.string({
      parse: async (input) => resolvePath(input),
      default: async () => cwd(),
    }),
    someString: Flags.string({}),
  }
  /* eslint-enable @shopify/cli/command-flags-with-env */

  async run(): Promise<void> {
    const {flags} = await this.parse(MockCommandWithoutEnvironmentFlag)
    testResult = flags
  }

  async catch(error: Error): Promise<void> {
    testError = error
  }

  environmentsFilename(): string {
    return 'shopify.environments.toml'
  }
}

class MockCommandWithEvents extends Command {
  static enableJsonFlag = true
  static flags = {...jsonFlag}

  async run(): Promise<void> {
    await this.parse(MockCommandWithEvents)
    emitCommandEvent({type: 'progress', operation: 'upload', status: 'updated', message: 'Command event'})
  }
}

class MockCommandWithAlreadyRenderedEvent extends Command {
  static enableJsonFlag = true
  static flags = {...jsonFlag}

  async run(): Promise<void> {
    await this.parse(MockCommandWithAlreadyRenderedEvent)
    emitCommandEvent(
      {type: 'progress', operation: 'upload', status: 'updated', message: 'Displayed by task UI'},
      {alreadyRendered: true},
    )
  }
}

const validEnvironment = {
  someString: 'stringy',
  someBoolean: true,
}

const defaultEnvironment = {
  someString: 'default-string',
}

const validEnvironmentWithIrrelevantFlag = {
  ...validEnvironment,
  irrelevantString: 'stringy',
}

const environmentWithIncorrectType = {
  someInteger: 'stringy',
}

const environmentWithExclusiveArguments = {
  someBoolean: true,
  someExclusiveString: 'exclusive stringy',
}

const environmentWithNegativeBoolean = {
  someBoolean: false,
}

const environmentWithMultiples = {
  someMultipleString: ['multiple', 'stringies'],
}

const environmentMatchingDefault = {
  someStringWithDefault: 'default stringy',
}

const environmentWithDefaultOverride = {
  someStringWithDefault: 'non-default stringy',
}

const environmentWithPassword = {
  password: 'password',
}

const environmentWithCredentials = {
  password: 'admin-password',
  'store-password': 'storefront-secret',
}

const allEnvironments: Environments = {
  environments: {
    validEnvironment,
    default: defaultEnvironment,
    validEnvironmentWithIrrelevantFlag,
    environmentWithIncorrectType,
    environmentWithExclusiveArguments,
    environmentWithNegativeBoolean,
    environmentWithMultiples,
    environmentMatchingDefault,
    environmentWithDefaultOverride,
    environmentWithPassword,
    environmentWithCredentials,
  },
}

describe('command events', () => {
  test('renders events for commands', async () => {
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    await MockCommandWithEvents.run([])

    expect(outputMock.info()).toContain('Command event')
  })

  test('renders events as JSON for JSON commands', async () => {
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    await MockCommandWithEvents.run(['--json'])

    expect(JSON.parse(outputMock.info())).toEqual({
      type: 'progress',
      operation: 'upload',
      status: 'updated',
      timestamp: expect.any(String),
      message: 'Command event',
    })
  })

  test('reports the SHOPIFY_APP_AUTOMATION_TOKEN deprecation as a JSON diagnostic for JSON commands', async () => {
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    vi.stubEnv('SHOPIFY_APP_AUTOMATION_TOKEN', 'app-token')

    await MockCommandWithEvents.run(['--json'])

    const events = outputMock
      .info()
      .split('\n')
      .map((line) => JSON.parse(line))
    expect(events).toContainEqual({
      type: 'diagnostic',
      level: 'warning',
      timestamp: expect.any(String),
      message: expect.stringContaining('SHOPIFY_APP_AUTOMATION_TOKEN is deprecated.'),
    })
  })

  test('does not duplicate events already displayed by the text UI', async () => {
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    await MockCommandWithAlreadyRenderedEvent.run([])

    expect(outputMock.info()).toBe('')
  })

  test('renders UI-managed events as JSON without presentation details', async () => {
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    await MockCommandWithAlreadyRenderedEvent.run(['--json'])

    expect(JSON.parse(outputMock.info())).toEqual({
      type: 'progress',
      operation: 'upload',
      status: 'updated',
      timestamp: expect.any(String),
      message: 'Displayed by task UI',
    })
  })
})

describe('command analytics', () => {
  test('keeps error messages in command analytics unless a command withholds them', () => {
    expect(MockCommand.withholdsErrorMessageFromAnalytics).toBe(false)
  })

  class CommandWithFlagForms extends Command {
    static strict = false

    /* eslint-disable @shopify/cli/command-flags-with-env */
    static flags = {
      ...globalFlags,
      path: Flags.string({char: 'p'}),
      message: Flags.string({char: 'm', aliases: ['msg']}),
      force: Flags.boolean({char: 'f', allowNo: true}),
      ignore: Flags.string({multiple: true}),
      unused: Flags.string({default: 'sample-default'}),
    }
    /* eslint-enable @shopify/cli/command-flags-with-env */

    async run(): Promise<void> {
      await this.parse(CommandWithFlagForms)
    }

    async catch(error: Error): Promise<void> {
      testError = error
    }
  }

  test('records the declared name of each flag that oclif parsed from the command line, once', async () => {
    // Given
    testError = undefined
    vi.stubEnv('SHOPIFY_FLAG_VERBOSE', '1')

    // When
    await CommandWithFlagForms.run([
      '-p',
      'sample-app',
      '--msg',
      '--sample-value',
      '--no-force',
      '--ignore',
      'sample-a',
      '--ignore=sample-b',
      'sample-argument',
      '--',
      '--sample-after',
      '-x',
    ])

    // Then
    expect(testError).toBeUndefined()
    expect(getAllSensitiveMetadata().commandLineFlagNames).toEqual(['path', 'message', 'force', 'ignore'])
  })

  test('records no flag name when oclif refuses an argument that matches no declared flag', async () => {
    // Given
    await addSensitiveMetadata(() => ({commandLineFlagNames: undefined}))

    // When
    await CommandWithFlagForms.run(['--mesage', '--sample-value', '--force'])

    // Then
    expect(testError?.message).toMatch(/Nonexistent flags: --mesage, --sample-value/)
    expect(getAllSensitiveMetadata().commandLineFlagNames).toBeUndefined()
  })
})

describe('command descriptions', () => {
  test('preserves schema patterns that resemble Markdown links', () => {
    class CommandWithPattern extends Command {
      static jsonOutputSchema = defineJsonOutputSchema({name: 'Result', schema: zod.string().regex(/[a-z](value)/)})

      public async run(): Promise<void> {}
    }

    const description = CommandWithPattern.descriptionForHelp()!
    const schema = JSON.parse(description.match(/```json\n([\s\S]+)\n```/)![1]!)
    expect(schema.pattern).toBe('[a-z](value)')
  })

  test('includes a JSON output schema without mutating the Markdown description', () => {
    class CommandWithJsonOutput extends Command {
      static jsonOutputSchema = defineJsonOutputSchema({
        name: 'CommandResult',
        schema: zod.object({value: zod.string()}),
      })

      static descriptionWithMarkdown = 'Returns a value. [Learn more](https://shopify.dev).'

      static description = this.descriptionForHelp()

      public async run(): Promise<void> {}
    }

    expect(CommandWithJsonOutput.description).toContain('Returns a value. "Learn more" (https://shopify.dev).')
    expect(CommandWithJsonOutput.description).toContain(
      'Use `--json-schema` to print the result, error, and event schemas.\n\n' +
        'Output from `--json` conforms to the `CommandResult` schema.',
    )
    const helpSchema = JSON.parse(CommandWithJsonOutput.description!.match(/```json\n([\s\S]+)\n```/)![1]!)
    expect(helpSchema).toEqual({
      $schema: 'http://json-schema.org/draft-07/schema#',
      title: 'CommandResult',
      type: 'object',
      properties: {value: {type: 'string'}},
      required: ['value'],
      additionalProperties: false,
    })
    const validate = new Ajv().compile(helpSchema)
    expect(validate({value: 'ready'})).toBe(true)
    expect(validate({value: 1})).toBe(false)
    expect(CommandWithJsonOutput.descriptionWithMarkdown).toBe('Returns a value. [Learn more](https://shopify.dev).')

    CommandWithJsonOutput.descriptionForHelp()
    expect(CommandWithJsonOutput.descriptionWithMarkdown).toBe('Returns a value. [Learn more](https://shopify.dev).')
    expect(CommandWithJsonOutput.descriptionWithoutMarkdown()).toBe(CommandWithJsonOutput.descriptionForHelp())
  })
})

describe('applying environments', async () => {
  const runTestInTmpDir = (testName: string, testFunc: (tmpDir: string) => Promise<void>) => {
    test(testName, async () => {
      testResult = {}
      testError = undefined
      await inTemporaryDirectory(async (tmpDir) => {
        await writeFile(joinPath(tmpDir, 'shopify.environments.toml'), encodeTOML(allEnvironments as any))
        await testFunc(tmpDir)
      })
    })
  }

  function expectFlags(path: string, environment: keyof typeof allEnvironments) {
    const envFlags = allEnvironments.environments && (allEnvironments.environments[environment] as Environments)
    expect(testResult).toEqual({
      path: resolvePath(path),
      someStringWithDefault: 'default stringy',
      environment: [environment],
      ...envFlags,
    })
  }

  async function waitForInfoOutput(outputMock: ReturnType<typeof mockAndCaptureOutput>) {
    await vi.waitFor(() => {
      expect(outputMock.info()).toEqual(expect.anything())
      expect(outputMock.info()).not.toEqual('')
    })
  }

  runTestInTmpDir(
    'does not apply a environment when none is specified and there is no default',
    async (tmpDir: string) => {
      // Given
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()
      await deleteDefaultEnvironment(tmpDir)

      // When
      await MockCommand.run(['--path', tmpDir])

      // Then
      expect(testResult).toMatchObject({
        path: resolvePath(tmpDir),
        someStringWithDefault: 'default stringy',
        environment: [],
      })
      expect(outputMock.info()).toEqual('')
    },
  )

  runTestInTmpDir('does not apply flags when multiple environments are specified', async (tmpDir: string) => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'validEnvironment', '--environment', 'validEnvironment'])

    // Then
    expect(testResult).toEqual({
      path: resolvePath(tmpDir),
      environment: ['validEnvironment', 'validEnvironment'],
      someStringWithDefault: 'default stringy',
    })
    expect(outputMock.info()).toEqual('')
  })

  runTestInTmpDir('applies a environment when one is specified', async (tmpDir: string) => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'validEnvironment'])

    // Then
    expectFlags(tmpDir, 'validEnvironment')
    await waitForInfoOutput(outputMock)
    expect(outputMock.info()).toMatchInlineSnapshot(`
      "╭─ info ───────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  Using applicable flags from validEnvironment environment:                   │
      │                                                                              │
      │    • someString: stringy                                                     │
      │    • someBoolean: true                                                       │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  runTestInTmpDir('applies default environment when no environment is specified', async (tmpDir: string) => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await MockCommand.run(['--path', tmpDir])

    // Then
    expectFlags(tmpDir, 'default')
    await waitForInfoOutput(outputMock)
    expect(outputMock.info()).toMatchInlineSnapshot(`
      "╭─ info ───────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  Using applicable flags from default environment:                            │
      │                                                                              │
      │    • someString: default-string                                              │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  describe('when the command does not support the environment flag', () => {
    runTestInTmpDir('does not apply default environment', async (tmpDir: string) => {
      // Given
      const outputMock = mockAndCaptureOutput()
      outputMock.clear()

      // When
      await MockCommandWithoutEnvironmentFlag.run(['--path', tmpDir])

      // Then
      expect(testResult).toMatchObject({
        path: resolvePath(tmpDir),
      })
      expect(testResult.environment).toBeUndefined()
    })
  })

  runTestInTmpDir(
    'base Command does not apply environment specified via environment variable',
    async (tmpDir: string) => {
      // Given
      const environmentName = 'validEnvironmentWithPassword'
      const flagName = 'SHOPIFY_FLAG_ENVIRONMENT'
      vi.stubEnv(flagName, environmentName)
      await deleteDefaultEnvironment(tmpDir)

      const outputMock = mockAndCaptureOutput()
      outputMock.clear()

      // When
      await MockCommand.run(['--path', tmpDir])

      // Then
      expect(testResult.environment).toEqual([])
      expect(testResult.password).toBeUndefined()
      expect(testResult.someString).toBeUndefined()
      expect(testResult.path).toEqual(resolvePath(tmpDir))
      expect(testResult.someStringWithDefault).toEqual('default stringy')
      expect(outputMock.info()).toEqual('')
    },
  )

  runTestInTmpDir('searches up recursively from path by default', async (tmpDir: string) => {
    // Given
    const subdir = joinPath(tmpDir, 'somedir', '--environment', 'validEnvironment')
    await mkdir(subdir)

    // When
    await MockCommand.run(['--path', subdir, '--environment', 'validEnvironment'])

    // Then
    expectFlags(subdir, 'validEnvironment')
  })

  runTestInTmpDir('prefers command line arguments to environment settings', async (tmpDir: string) => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'validEnvironment', '--someString', 'cheesy'])

    // Then
    expect(testResult.someString).toEqual('cheesy')
    await waitForInfoOutput(outputMock)
    expect(outputMock.info()).toMatchInlineSnapshot(`
      "╭─ info ───────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  Using applicable flags from validEnvironment environment:                   │
      │                                                                              │
      │    • someBoolean: true                                                       │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  runTestInTmpDir('ignores the specified environment when it does not exist', async (tmpDir: string) => {
    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'nonexistentEnvironment'])

    // Then
    expect(testResult).toEqual({
      path: resolvePath(tmpDir),
      environment: ['nonexistentEnvironment'],
      someStringWithDefault: 'default stringy',
    })
  })

  runTestInTmpDir('does not apply flags irrelevant to the current command', async (tmpDir: string) => {
    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'validEnvironmentWithIrrelevantFlag'])

    // Then
    expect(testResult).toEqual({
      path: resolvePath(tmpDir),
      environment: ['validEnvironmentWithIrrelevantFlag'],
      ...validEnvironment,
      someStringWithDefault: 'default stringy',
    })
  })

  test.each(
    [
      {supportsOutput: false, jsonSetting: '', json: false},
      {supportsOutput: false, jsonSetting: 'json = true', json: true},
      {supportsOutput: true, jsonSetting: '', json: true},
      {supportsOutput: true, jsonSetting: 'json = true', json: true},
      {supportsOutput: true, jsonSetting: 'json = false', error: 'to false'},
      {supportsOutput: true, jsonSetting: 'json = "nope"', error: 'must be a boolean'},
    ].flatMap((options) => ['default', 'dev'].map((environment) => ({...options, environment}))),
  )(
    'validates environment output=json with supportsOutput=$supportsOutput, $jsonSetting, $environment',
    async ({supportsOutput, jsonSetting, json, error, environment}) => {
      class JsonEnvironmentCommand extends MockCommand {
        static flags = {
          ...MockCommand.flags,
          ...jsonFlag,
          ...(supportsOutput ? {output: Flags.string({env: 'SHOPIFY_FLAG_OUTPUT', options: ['text', 'json']})} : {}),
        }

        async parsedFlags() {
          return (await this.parse(JsonEnvironmentCommand)).flags
        }
      }

      await inTemporaryDirectory(async (directory) => {
        await writeFile(
          joinPath(directory, 'shopify.environments.toml'),
          `[environments.${environment}]\noutput = "json"\n${jsonSetting}\n`,
        )
        const config = new Config({root: __dirname})
        await config.load()
        const command = new JsonEnvironmentCommand(
          ['--path', directory, ...(environment === 'default' ? [] : ['--environment', environment])],
          config,
        )

        if (error) {
          await expect(command.parsedFlags()).rejects.toThrow(error)
        } else {
          const flags = await command.parsedFlags()
          expect(flags.json).toBe(json)
          expect(flags.output).toBe(supportsOutput ? 'json' : undefined)
        }
      })
    },
  )

  runTestInTmpDir('throws when an argument of the incorrect type is provided', async (tmpDir: string) => {
    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'environmentWithIncorrectType'])

    // Then
    expect(testError?.message).toMatch('Expected an integer but received: stringy')
  })

  runTestInTmpDir('throws when exclusive arguments are provided', async (tmpDir: string) => {
    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'environmentWithExclusiveArguments'])

    // Then
    expect(testError?.message).toMatch('--someBoolean=true cannot also be provided when using --someExclusiveString')
  })

  runTestInTmpDir('throws on negated booleans', async (tmpDir: string) => {
    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'environmentWithNegativeBoolean'])

    // Then
    expect(testError?.message).toMatch(
      /Environments can only specify true for boolean flags\. Attempted to set .+someBoolean.+ to false\./,
    )
  })

  runTestInTmpDir('handles multiples correctly', async (tmpDir: string) => {
    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'environmentWithMultiples'])

    // Then
    expectFlags(tmpDir, 'environmentWithMultiples')
  })

  runTestInTmpDir(
    'throws when exclusive arguments are provided when combining command line + environment',
    async (tmpDir: string) => {
      // When
      await MockCommand.run(['--path', tmpDir, '--environment', 'validEnvironment', '--someExclusiveString', 'stringy'])

      // Then
      expect(testError?.message).toMatch('--someBoolean=true cannot also be provided when using --someExclusiveString')
    },
  )

  runTestInTmpDir('provides --no-input to commands through the global flags', async (tmpDir: string) => {
    // When
    await MockCommand.run(['--path', tmpDir, '--no-input'])

    // Then
    expect(testError).toBeUndefined()
    expect(testResult['no-input']).toBe(true)
  })

  runTestInTmpDir('treats disabled input as non-interactive in a TTY', async (tmpDir: string) => {
    // When
    vi.stubEnv('SHOPIFY_FLAG_NO_INPUT', 'true')
    await MockCommandWithRequiredFlagInNonTTY.run(['--path', tmpDir, '--no-input'])

    // Then
    expect(unstyled(testError!.message)).toMatch('Flag not specified:\n\n--nonTTYRequiredFlag')
  })

  runTestInTmpDir('supports disabling input through the environment', async (tmpDir: string) => {
    vi.stubEnv('SHOPIFY_FLAG_NO_INPUT', 'true')

    await MockCommandWithRequiredFlagInNonTTY.run(['--path', tmpDir])

    expect(unstyled(testError!.message)).toMatch('Flag not specified:\n\n--nonTTYRequiredFlag')
  })

  runTestInTmpDir('does not throw in TTY mode when a non-TTY required argument is missing', async (tmpDir: string) => {
    // Given — simulate interactive terminal
    Object.defineProperty(process.stdin, 'isTTY', {value: true, configurable: true, writable: true})
    Object.defineProperty(process.stderr, 'isTTY', {value: true, configurable: true, writable: true})
    vi.stubEnv('CI', '')

    // When
    await MockCommandWithRequiredFlagInNonTTY.run(['--path', tmpDir])

    // Then
    expect(testError).toBeUndefined()
  })

  runTestInTmpDir('throws in non-TTY mode when a non-TTY required argument is missing', async (tmpDir: string) => {
    // Given — simulate non-interactive (CI) environment
    vi.stubEnv('CI', 'true')

    // When
    await MockCommandWithRequiredFlagInNonTTY.run(['--path', tmpDir])

    // Then
    expect(unstyled(testError!.message)).toMatch('Flag not specified:\n\n--nonTTYRequiredFlag')
  })

  runTestInTmpDir('treats piped stdin as non-interactive', async (tmpDir: string) => {
    Object.defineProperty(process.stdin, 'isTTY', {value: false, configurable: true, writable: true})

    await MockCommandWithRequiredFlagInNonTTY.run(['--path', tmpDir])

    expect(unstyled(testError!.message)).toMatch('Flag not specified:\n\n--nonTTYRequiredFlag')
  })

  runTestInTmpDir('reports all missing declarative non-TTY requirements', async (tmpDir: string) => {
    // Given
    vi.stubEnv('CI', 'true')

    // When
    await MockCommandWithDeclarativeNonTTYRequirements.run(['--path', tmpDir])

    // Then
    expect(unstyled(testError!.message)).toContain(`Flags not specified:

--first-required
--second-required
--alternative-one or --alternative-two`)
  })

  runTestInTmpDir('accepts annotated flags supplied through environment variables', async (tmpDir: string) => {
    // Given
    vi.stubEnv('CI', 'true')
    vi.stubEnv('SHOPIFY_FLAG_TEST_FIRST_REQUIRED', 'first')
    vi.stubEnv('SHOPIFY_FLAG_TEST_SECOND_REQUIRED', 'second')

    // When
    await MockCommandWithDeclarativeNonTTYRequirements.run(['--path', tmpDir, '--alternative-two', 'alternative'])

    // Then
    expect(testError).toBeUndefined()
    expect(testResult).toMatchObject({
      'first-required': 'first',
      'second-required': 'second',
      'alternative-two': 'alternative',
    })
  })

  runTestInTmpDir('does not treat a false boolean default as a supplied flag', async (tmpDir: string) => {
    // Given
    vi.stubEnv('CI', 'true')

    // When
    await MockCommandWithDefaultFalseNonTTYRequirement.run(['--path', tmpDir])

    // Then
    expect(unstyled(testError!.message)).toContain('--force')

    // When
    testError = undefined
    await MockCommandWithDefaultFalseNonTTYRequirement.run(['--path', tmpDir, '--force'])

    // Then
    expect(testError).toBeUndefined()
  })

  runTestInTmpDir(
    'applies conditional non-TTY requirements only when their condition matches',
    async (tmpDir: string) => {
      // Given
      vi.stubEnv('CI', 'true')
      const requiredFlags = [
        '--path',
        tmpDir,
        '--first-required',
        'first',
        '--second-required',
        'second',
        '--alternative-one',
        'alternative',
      ]

      // When
      await MockCommandWithDeclarativeNonTTYRequirements.run(requiredFlags)

      // Then
      expect(testError).toBeUndefined()

      // When
      await MockCommandWithDeclarativeNonTTYRequirements.run([...requiredFlags, '--require-conditional'])

      // Then
      expect(unstyled(testError!.message)).toContain('--conditional')
    },
  )

  runTestInTmpDir('reports environment settings that do not match defaults', async (tmpDir: string) => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'environmentWithDefaultOverride'])

    // Then
    expectFlags(tmpDir, 'environmentWithDefaultOverride')
    await waitForInfoOutput(outputMock)
    expect(outputMock.info()).toMatchInlineSnapshot(`
      "╭─ info ───────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  Using applicable flags from environmentWithDefaultOverride environment:     │
      │                                                                              │
      │    • someStringWithDefault: non-default stringy                              │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  runTestInTmpDir('reports environment settings that match defaults', async (tmpDir: string) => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'environmentMatchingDefault'])

    // Then
    expectFlags(tmpDir, 'environmentMatchingDefault')
    await waitForInfoOutput(outputMock)
    expect(outputMock.info()).toMatchInlineSnapshot(`
      "╭─ info ───────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  Using applicable flags from environmentMatchingDefault environment:         │
      │                                                                              │
      │    • someStringWithDefault: default stringy                                  │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  runTestInTmpDir('reports environment settings as JSON diagnostics with masked passwords', async (tmpDir) => {
    const sink = vi.fn()
    const output = mockAndCaptureOutput()
    output.clear()
    await runWithCommandEvents({outputMode: 'json', sink}, async () => {
      const config = new Config({root: __dirname})
      await config.load()
      const command = new MockCommand(['--path', tmpDir, '--environment', 'environmentWithCredentials'], config)
      await command.run()
    })

    expect(sink).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'diagnostic',
        level: 'info',
        message:
          'Using applicable flags from environmentWithCredentials environment:\npassword: ********word\nstore-password: ********cret',
      }),
    )
    for (const credential of Object.values(environmentWithCredentials)) {
      expect(JSON.stringify(sink.mock.calls)).not.toContain(credential)
    }
    expect(output.info()).toBe('')
  })

  runTestInTmpDir('reports environment settings with masked passwords', async (tmpDir: string) => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()

    // When
    await MockCommand.run(['--path', tmpDir, '--environment', 'environmentWithPassword'])

    // Then
    expectFlags(tmpDir, 'environmentWithPassword')
    await waitForInfoOutput(outputMock)
    expect(outputMock.info()).toMatchInlineSnapshot(`
      "╭─ info ───────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  Using applicable flags from environmentWithPassword environment:            │
      │                                                                              │
      │    • password: ********word                                                  │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  runTestInTmpDir(
    'records the names of the declared flags that the environment applied and the command line did not set',
    async (tmpDir: string) => {
      // When
      await MockCommand.run([
        '--path',
        tmpDir,
        '--environment',
        'validEnvironmentWithIrrelevantFlag',
        '--someString',
        'cheesy',
      ])

      // Then
      expect(getAllSensitiveMetadata().commandLineFlagNames).toEqual(['path', 'environment', 'someString'])
      expect(getAllSensitiveMetadata().environmentFileFlagNames).toEqual(['someBoolean'])
    },
  )

  runTestInTmpDir(
    'records no name for a flag that the command filters out of the environment',
    async (tmpDir: string) => {
      // Given
      class MockCommandWithFilteredEnvironment extends MockCommand {
        async run(): Promise<void> {
          await this.parse(MockCommandWithFilteredEnvironment)
        }

        protected filterEnvironmentFlags(environment: FlagOutput): FlagOutput {
          return Object.fromEntries(Object.entries(environment).filter(([name]) => name !== 'someBoolean'))
        }
      }

      // When
      await MockCommandWithFilteredEnvironment.run(['--path', tmpDir, '--environment', 'validEnvironment'])

      // Then
      expect(getAllSensitiveMetadata().environmentFileFlagNames).toEqual(['someString'])
    },
  )

  test('shows a warning about NPM separator when using a flag that matches a NPM config env variable', async () => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    vi.stubEnv('npm_config_some_string', '')

    // When
    await MockCommand.run()

    // Then
    expect(testResult).toMatchObject({
      environment: [],
      someStringWithDefault: 'default stringy',
    })
    expect(outputMock.warn()).toMatchInlineSnapshot(`
      "╭─ warning ────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  NPM scripts require an extra \`--\` separator to pass the flags. Example:     │
      │  \`npm run dev -- --reset\`                                                    │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  test('shows a warning about NPM separator when using a negated flag that matches a NPM config env variable', async () => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    vi.stubEnv('npm_config_release', 'true')

    // When
    await MockCommand.run()

    // Then
    expect(outputMock.warn()).toMatchInlineSnapshot(`
      "╭─ warning ────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  NPM scripts require an extra \`--\` separator to pass the flags. Example:     │
      │  \`npm run dev -- --reset\`                                                    │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  test('shows a deprecation warning when SHOPIFY_APP_AUTOMATION_TOKEN is set', async () => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    vi.stubEnv('SHOPIFY_APP_AUTOMATION_TOKEN', 'app-token')

    // When
    await MockCommand.run()

    // Then
    expect(outputMock.warn()).toMatchInlineSnapshot(`
      "╭─ warning ────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  SHOPIFY_APP_AUTOMATION_TOKEN is deprecated.                                 │
      │                                                                              │
      │  Move the token to SHOPIFY_SERVICE_ACCOUNT_TOKEN.                            │
      │  SHOPIFY_APP_AUTOMATION_TOKEN still works for now, but a future release      │
      │  will stop reading it.                                                       │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  test('shows a deprecation warning when SHOPIFY_CLI_PARTNERS_TOKEN is set', async () => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    vi.stubEnv('SHOPIFY_CLI_PARTNERS_TOKEN', 'partners-token')

    // When
    await MockCommand.run()

    // Then
    expect(outputMock.warn()).toMatchInlineSnapshot(`
      "╭─ warning ────────────────────────────────────────────────────────────────────╮
      │                                                                              │
      │  SHOPIFY_CLI_PARTNERS_TOKEN is deprecated.                                   │
      │                                                                              │
      │  Move the token to SHOPIFY_SERVICE_ACCOUNT_TOKEN.                            │
      │  SHOPIFY_CLI_PARTNERS_TOKEN still works for now, but a future release will   │
      │  stop reading it.                                                            │
      │                                                                              │
      ╰──────────────────────────────────────────────────────────────────────────────╯
      "
    `)
  })

  test('shows the deprecation warning at most once a day', async () => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    vi.stubEnv('SHOPIFY_APP_AUTOMATION_TOKEN', 'app-token')
    vi.mocked(runAtMinimumInterval).mockResolvedValueOnce(false)

    // When
    await MockCommand.run()

    // Then
    expect(runAtMinimumInterval).toHaveBeenCalledWith(
      'warn-on-deprecated-automation-token-variable',
      {days: 1},
      expect.any(Function),
    )
    expect(outputMock.warn()).toMatchInlineSnapshot('""')
  })

  test('does not show the deprecation warning when SHOPIFY_SERVICE_ACCOUNT_TOKEN is set', async () => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    vi.stubEnv('SHOPIFY_SERVICE_ACCOUNT_TOKEN', 'service-account-token')

    // When
    await MockCommand.run()

    // Then
    expect(outputMock.warn()).toMatchInlineSnapshot('""')
  })

  test('does not show a warning about NPM separator when no flag matches a NPM config env variable', async () => {
    // Given
    const outputMock = mockAndCaptureOutput()
    outputMock.clear()
    vi.stubEnv('npm_config_other', 'x')

    // When
    await MockCommand.run()

    // Then
    expect(outputMock.warn()).toMatchInlineSnapshot('""')
  })
})

const deleteDefaultEnvironment = async (tmpDir: string): Promise<void> => {
  const clone = {...allEnvironments}
  clone.environments = {...allEnvironments.environments}
  delete clone.environments.default
  await writeFile(joinPath(tmpDir, 'shopify.environments.toml'), encodeTOML({environments: clone} as any))
}

describe('removeDuplicatedPlugins', () => {
  let capturedPlugins: Map<string, any> | undefined
  let outputMock: ReturnType<typeof mockAndCaptureOutput>

  class PluginTestCommand extends MockCommand {
    async init() {
      // Set up test plugins before calling super.init()
      const initialPlugins = capturedPlugins
      if (initialPlugins) {
        this.config.plugins = new Map(initialPlugins)
      }

      const result = await super.init()

      // Capture the plugins after init (which calls removeDuplicatedPlugins)

      capturedPlugins = new Map(this.config.plugins)

      return result
    }
  }

  beforeEach(() => {
    capturedPlugins = undefined
    outputMock = mockAndCaptureOutput()
    outputMock.clear()
  })

  test('removes @shopify/app plugin when present', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given - set up plugins to be injected
      const mockPlugin1 = {name: '@shopify/app', version: '1.0.0'} as any
      const mockPlugin2 = {name: '@shopify/plugin-ngrok', version: '1.0.0'} as any
      const mockPlugin3 = {name: '@shopify/plugin-did-you-mean', version: '1.0.0'} as any

      capturedPlugins = new Map([
        ['@shopify/app', mockPlugin1],
        ['@shopify/plugin-ngrok', mockPlugin2],
        ['@shopify/plugin-did-you-mean', mockPlugin3],
      ])

      // When
      await PluginTestCommand.run(['--path', tmpDir])

      // Then - verify @shopify/app was removed but others remain
      expect(capturedPlugins.has('@shopify/app')).toBe(false)
      expect(capturedPlugins.has('@shopify/plugin-ngrok')).toBe(true)
      expect(capturedPlugins.has('@shopify/plugin-did-you-mean')).toBe(true)
      expect(capturedPlugins.size).toBe(2)

      // Verify warning was shown
      expect(outputMock.output()).toMatch(/Unsupported plugins detected.*@shopify\/app/s)
      expect(outputMock.output()).toMatch(/shopify plugins remove @shopify\/app/)
      expect(outputMock.output()).not.toMatch(/shopify plugins remove @shopify\/plugin-cloudflare/)
    })
  })

  test('removes @shopify/plugin-cloudflare plugin when present', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given - set up plugins to be injected
      const mockPlugin1 = {name: '@shopify/plugin-cloudflare', version: '1.0.0'} as any
      const mockPlugin2 = {name: '@shopify/plugin-ngrok', version: '1.0.0'} as any
      const mockPlugin3 = {name: '@shopify/plugin-did-you-mean', version: '1.0.0'} as any

      capturedPlugins = new Map([
        ['@shopify/plugin-cloudflare', mockPlugin1],
        ['@shopify/plugin-ngrok', mockPlugin2],
        ['@shopify/plugin-did-you-mean', mockPlugin3],
      ])

      // When
      await PluginTestCommand.run(['--path', tmpDir])

      // Then - verify @shopify/plugin-cloudflare was removed but others remain
      expect(capturedPlugins.has('@shopify/plugin-cloudflare')).toBe(false)
      expect(capturedPlugins.has('@shopify/plugin-ngrok')).toBe(true)
      expect(capturedPlugins.has('@shopify/plugin-did-you-mean')).toBe(true)
      expect(capturedPlugins.size).toBe(2)

      // Verify warning was shown
      expect(outputMock.output()).toMatch(/Unsupported plugins detected.*@shopify\/plugin-cloudflare/s)
      expect(outputMock.output()).toMatch(/shopify plugins remove @shopify\/plugin-cloudflare/)
      expect(outputMock.output()).not.toMatch(/shopify plugins remove @shopify\/app/)
    })
  })

  test('removes both @shopify/app and @shopify/plugin-cloudflare plugins when present', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given - set up plugins to be injected
      const mockPlugin1 = {name: '@shopify/app', version: '1.0.0'} as any
      const mockPlugin2 = {name: '@shopify/plugin-cloudflare', version: '1.0.0'} as any
      const mockPlugin3 = {name: '@shopify/plugin-ngrok', version: '1.0.0'} as any
      const mockPlugin4 = {name: '@shopify/plugin-did-you-mean', version: '1.0.0'} as any

      capturedPlugins = new Map([
        ['@shopify/app', mockPlugin1],
        ['@shopify/plugin-cloudflare', mockPlugin2],
        ['@shopify/plugin-ngrok', mockPlugin3],
        ['@shopify/plugin-did-you-mean', mockPlugin4],
      ])

      // When
      await PluginTestCommand.run(['--path', tmpDir])

      // Then - verify both bundled plugins were removed but others remain
      expect(capturedPlugins.has('@shopify/app')).toBe(false)
      expect(capturedPlugins.has('@shopify/plugin-cloudflare')).toBe(false)
      expect(capturedPlugins.has('@shopify/plugin-ngrok')).toBe(true)
      expect(capturedPlugins.has('@shopify/plugin-did-you-mean')).toBe(true)
      expect(capturedPlugins.size).toBe(2)

      // Verify warning was shown with both plugins
      expect(outputMock.output()).toMatch(/Unsupported plugins detected.*@shopify\/app.*@shopify\/plugin-cloudflare/s)
      expect(outputMock.output()).toMatch(/shopify plugins remove @shopify\/app/)
      expect(outputMock.output()).toMatch(/shopify plugins remove @shopify\/plugin-cloudflare/)
    })
  })

  test('does not remove any plugins when bundled plugins are not present', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given - set up plugins (none are bundled plugins)
      const mockPlugin1 = {name: '@shopify/plugin-ngrok', version: '1.0.0'} as any
      const mockPlugin2 = {name: '@shopify/plugin-did-you-mean', version: '1.0.0'} as any
      const mockPlugin3 = {name: 'some-other-plugin', version: '1.0.0'} as any

      capturedPlugins = new Map([
        ['@shopify/plugin-ngrok', mockPlugin1],
        ['@shopify/plugin-did-you-mean', mockPlugin2],
        ['some-other-plugin', mockPlugin3],
      ])

      // When
      await PluginTestCommand.run(['--path', tmpDir])

      // Then - verify no plugins were removed
      expect(capturedPlugins.size).toBe(3)
      expect(capturedPlugins.has('@shopify/plugin-ngrok')).toBe(true)
      expect(capturedPlugins.has('@shopify/plugin-did-you-mean')).toBe(true)
      expect(capturedPlugins.has('some-other-plugin')).toBe(true)

      // Verify no warning was shown
      expect(outputMock.output()).toBe('')
    })
  })

  test('handles empty plugin map', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given - empty plugins map
      capturedPlugins = new Map()

      // When
      await PluginTestCommand.run(['--path', tmpDir])

      // Then - verify map is still empty
      expect(capturedPlugins.size).toBe(0)

      // Verify no warning was shown
      expect(outputMock.output()).toBe('')
    })
  })

  test('preserves plugin metadata when removing bundled plugins', async () => {
    await inTemporaryDirectory(async (tmpDir) => {
      // Given - set up plugins with more complete metadata
      const mockPluginApp = {
        name: '@shopify/app',
        version: '1.0.0',
        type: 'core',
        root: '/path/to/app',
      } as any
      const mockPluginTheme = {
        name: '@shopify/plugin-ngrok',
        version: '2.0.0',
        type: 'user',
        root: '/path/to/theme',
      } as any

      capturedPlugins = new Map([
        ['@shopify/app', mockPluginApp],
        ['@shopify/plugin-ngrok', mockPluginTheme],
      ])

      // When
      await PluginTestCommand.run(['--path', tmpDir])

      // Then - verify @shopify/app was removed but theme plugin remains with all its metadata
      expect(capturedPlugins.has('@shopify/app')).toBe(false)
      expect(capturedPlugins.has('@shopify/plugin-ngrok')).toBe(true)
      const remainingPlugin = capturedPlugins.get('@shopify/plugin-ngrok')
      expect(remainingPlugin).toEqual(mockPluginTheme)
      expect(remainingPlugin.version).toBe('2.0.0')
      expect(remainingPlugin.type).toBe('user')
      expect(remainingPlugin.root).toBe('/path/to/theme')

      // Verify warning was shown
      expect(outputMock.output()).toMatch(/Unsupported plugins detected.*@shopify\/app/s)
      expect(outputMock.output()).toMatch(/shopify plugins remove @shopify\/app/)
    })
  })
})
