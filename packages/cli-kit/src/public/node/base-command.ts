import {isDevelopment} from './context/local.js'
import {addPublicMetadata, addSensitiveMetadata} from './metadata.js'
import {AbortError} from './error.js'
import {
  commandEventOutputMode,
  emitCommandEvent,
  renderCommandEventAsJson,
  runWithCommandEvents,
  runWithCommandEventsForCommand,
} from './command-events.js'
import {outputContent, outputDebug, outputResult, outputToken} from './output.js'
import {setCurrentSessionAlias} from './session.js'
import {terminalSupportsPrompting} from './system.js'
import {hashString} from './crypto.js'
import {isTruthy} from './context/utilities.js'
import {setCurrentCommandId} from './global-context.js'
import {type JsonOutputSchema} from './json-output-schema.js'
import {JsonMap} from '../../private/common/json.js'
import {environmentVariables} from '../../private/node/constants.js'
import {deprecatedAutomationTokenVariable} from '../../private/node/session/automation-token.js'
import {runAtMinimumInterval} from '../../private/node/conf-store.js'
import {recordJsonOutputChoice} from '../../private/node/json-output-choice.js'
import {underscore} from '../common/string.js'
import {Command, Config, Errors, Flags} from '@oclif/core'
import {OutputFlags, Input, ParserOutput, FlagInput, OutputArgs} from '@oclif/core/parser'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ArgOutput = OutputArgs<any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FlagOutput = OutputFlags<any>

export interface NonTTYFlagRequirement {
  /** At least one of these flags must be present when the requirement applies. */
  flags: string[]
  /** Determines whether the requirement applies to the parsed flags. */
  when?: (flags: FlagOutput) => boolean
}

interface EnvironmentFlags {
  'auth-alias'?: string
  environment?: string[]
  path?: string
}

abstract class BaseCommand extends Command {
  static baseFlags: FlagInput<{}> = {
    'json-schema': Flags.boolean({
      description: "Print the command's JSON schemas.",
      env: 'SHOPIFY_FLAG_JSON_SCHEMA',
    }),
  }

  static descriptionWithMarkdown?: string

  public static jsonOutputSchema?: JsonOutputSchema

  public static get requiresSyncAnalytics(): boolean {
    return false
  }

  /**
   * Whether the command's error messages are left out of the analytics event sent to the event collector, because they
   * can quote flag values that hold user data. The value is read before the flags are parsed, so it also covers an
   * error raised by flag parsing.
   *
   * @returns `true` to leave the command's error messages out.
   */
  public static get withholdsErrorMessageFromAnalytics(): boolean {
    return false
  }

  public static nonTTYFlagRequirements(_flags: FlagOutput): NonTTYFlagRequirement[] {
    return []
  }

  // Include the JSON result schema and convert Markdown links to plain text for command help.
  public static descriptionForHelp(): string | undefined {
    const description = (this.descriptionWithMarkdown ?? '').replace(/(\[)(.*?)(])(\()(.*?)(\))/gm, '"$2" ($5)')
    return appendJsonOutputSchema(description, this.jsonOutputSchema)
  }

  /** @deprecated Use descriptionForHelp instead. */
  public static descriptionWithoutMarkdown(): string | undefined {
    return this.descriptionForHelp()
  }

  public static analyticsNameOverride(): string | undefined {
    return undefined
  }

  public static analyticsStopCommand(): string | undefined {
    return undefined
  }

  private jsonOutputFromFlags = false

  async catch(error: Error & {skipOclifErrorHandling: boolean}): Promise<void> {
    const handleError = async () => {
      error.skipOclifErrorHandling = true
      const {errorHandler} = await import('./error-handler.js')
      await errorHandler(error, this.config)
      return Errors.handle(error)
    }
    if (this.jsonOutputFromFlags && commandEventOutputMode() !== 'json') {
      return runWithCommandEvents({outputMode: 'json', sink: renderCommandEventAsJson}, handleError)
    }
    return handleError()
  }

  protected async _run<T>(): Promise<T> {
    return runWithCommandEventsForCommand(this.argv, () => super._run<T>())
  }

  protected async init(): Promise<unknown> {
    this.exitWithTimestampWhenEnvVariablePresent()
    setCurrentCommandId(this.id ?? '')
    if (!isDevelopment()) {
      // This function runs just prior to `run`
      const {registerCleanBugsnagErrorsFromWithinPlugins} = await import('./error-handler.js')
      await registerCleanBugsnagErrorsFromWithinPlugins(this.config)
    }
    await removeDuplicatedPlugins(this.config)
    this.showNpmFlagWarning()
    await this.showDeprecatedAutomationTokenVariableWarning()
    const {showNotificationsIfNeeded} = await import('./notifications-system.js')
    await showNotificationsIfNeeded()
    return super.init()
  }

  // NPM creates an environment variable for every flag passed to a script.
  // This function checks for the presence of any of the available CLI flags
  // and warns the user to use the `--` separator.
  protected showNpmFlagWarning(): void {
    const commandVariables = this.constructor as unknown as {flags: JsonMap}
    const commandFlags = Object.keys(commandVariables.flags || {})
    const possibleNpmEnvVars = commandFlags.map((key) => `npm_config_${underscore(key).replace(/^no_/, '')}`)

    if (possibleNpmEnvVars.some((flag) => process.env[flag] !== undefined)) {
      // eslint-disable-next-line no-void
      void import('./ui.js').then(({renderWarning}) => {
        renderWarning({
          body: [
            'NPM scripts require an extra',
            {command: '--'},
            'separator to pass the flags. Example:',
            {command: 'npm run dev -- --reset'},
          ],
        })
      })
    }
  }

  // SHOPIFY_APP_AUTOMATION_TOKEN and SHOPIFY_CLI_PARTNERS_TOKEN keep working, but SHOPIFY_SERVICE_ACCOUNT_TOKEN replaces
  // them and takes the same tokens. This warning is how people still using an old name find out about the new one.
  protected async showDeprecatedAutomationTokenVariableWarning(): Promise<void> {
    const variable = deprecatedAutomationTokenVariable()
    if (!variable) return

    // Show the warning only once per day
    await runAtMinimumInterval('warn-on-deprecated-automation-token-variable', {days: 1}, async () => {
      const {renderWarning} = await import('./ui.js')
      renderWarning({
        headline: `${variable} is deprecated.`,
        body: `Move the token to ${environmentVariables.serviceAccountToken}. ${variable} still works for now, but a future release will stop reading it.`,
      })
    })
  }

  protected exitWithTimestampWhenEnvVariablePresent(): void {
    if (isTruthy(process.env.SHOPIFY_CLI_ENV_STARTUP_PERFORMANCE_RUN)) {
      outputResult(`
      SHOPIFY_CLI_TIMESTAMP_START
      { "timestamp": ${Date.now()} }
      SHOPIFY_CLI_TIMESTAMP_END
      `)
      process.exit(0)
    }
  }

  protected async parse<
    TFlags extends FlagOutput & {path?: string; verbose?: boolean; 'auth-alias'?: string},
    TGlobalFlags extends FlagOutput,
    TArgs extends ArgOutput,
  >(
    options?: Input<TFlags, TGlobalFlags, TArgs>,
    argv?: string[],
  ): Promise<ParserOutput<TFlags, TGlobalFlags, TArgs> & {argv: string[]}> {
    const parsed = await super.parse<TFlags, TGlobalFlags, TArgs>(options, argv)
    await addFlagNamesToAnalytics({commandLineFlagNames: commandLineFlagNames(parsed.raw)})
    const result = await this.resultWithEnvironment<TFlags, TGlobalFlags, TArgs>(parsed, options, argv)
    return this.runWithParsedOutput(result.flags, async () => {
      await setCurrentSessionAlias(result.flags['auth-alias'])
      await addFromParsedFlags(result.flags)
      this.validateNonTTYFlags(result.flags)
      return {...result, ...{argv: result.argv as string[]}}
    })
  }

  protected runWithParsedOutput<T>(flags: FlagOutput, execute: () => T): T {
    const command = this.constructor as typeof BaseCommand
    const json =
      commandSupportsFlag(command.flags, 'json') &&
      (flags.json === true || (commandSupportsJsonOutputFormat(command.flags) && flags.output === 'json'))
    this.jsonOutputFromFlags ||= json
    if (json) recordJsonOutputChoice()
    if (json && commandEventOutputMode() !== 'json') {
      return runWithCommandEvents({outputMode: 'json', sink: renderCommandEventAsJson}, execute)
    }
    return execute()
  }

  protected environmentsFilename(): string | undefined {
    // To be re-implemented if needed
    return undefined
  }

  /** Filters configuration flags before they are applied, validated, or reported. */
  protected filterEnvironmentFlags(environment: FlagOutput): FlagOutput {
    return environment
  }

  protected async parseEnvironmentFlags<
    TFlags extends FlagOutput,
    TGlobalFlags extends FlagOutput,
    TArgs extends ArgOutput,
  >(environment: JsonMap, options: Input<TFlags, TGlobalFlags, TArgs>, explicitFlags: FlagOutput): Promise<FlagOutput> {
    const originalArgv = this.argv
    try {
      const result = await super.parse(options, [
        ...originalArgv,
        ...argsFromEnvironment(this.filterEnvironmentFlags(environment), options, explicitFlags),
      ])
      return result.flags
    } finally {
      // Oclif replaces argv when parsing; the next environment needs the original arguments.
      this.argv = originalArgv
    }
  }

  protected validateNonTTYFlags(flags: FlagOutput): void {
    this.failMissingNonTTYFlagRequirements(flags, this.applicableNonTTYFlagRequirements(flags))
  }

  protected failMissingNonTTYFlags(flags: FlagOutput, requiredFlags: string[]): void {
    this.failMissingNonTTYFlagRequirements(
      flags,
      requiredFlags.map((flag) => ({flags: [flag]})),
    )
  }

  private failMissingNonTTYFlagRequirements(flags: FlagOutput, requirements: NonTTYFlagRequirement[]): void {
    if (terminalSupportsPrompting()) return

    const missingRequirements = requirements.filter((requirement) =>
      requirement.flags.every((flag) => flags[flag] === undefined || flags[flag] === false),
    )
    if (missingRequirements.length === 0) return

    const heading = missingRequirements.length === 1 ? 'Flag not specified' : 'Flags not specified'
    const formattedRequirements = missingRequirements
      .map((requirement) => requirement.flags.map((flag) => `--${flag}`).join(' or '))
      .join('\n')
    const explanation = missingRequirements.length === 1 ? 'This flag is required' : 'These flags are required'

    throw new AbortError(
      outputContent`${heading}:

${outputToken.cyan(formattedRequirements)}

${explanation} in non-interactive terminal environments, such as a CI environment, or when piping input from another process.`,
      'To resolve this, specify the options in the command, or run the command in an interactive environment such as your local terminal.',
    )
  }

  private applicableNonTTYFlagRequirements(flags: FlagOutput): NonTTYFlagRequirement[] {
    const command = this.constructor as unknown as {
      flags?: FlagInput
      baseFlags?: FlagInput
      nonTTYFlagRequirements?: (flags: FlagOutput) => NonTTYFlagRequirement[]
    }
    const allFlags = {...command.baseFlags, ...command.flags}
    const requirementsFromFlags = Object.entries(allFlags)
      .filter(([, flag]) => Boolean((flag as {requiredIfNonInteractive?: boolean}).requiredIfNonInteractive))
      .map(([name]) => ({flags: [name]}))
    const commandRequirements = (command.nonTTYFlagRequirements?.(flags) ?? []).filter(
      (requirement) => requirement.when?.(flags) ?? true,
    )

    return [...requirementsFromFlags, ...commandRequirements]
  }

  private async resultWithEnvironment<
    TFlags extends FlagOutput & {path?: string; verbose?: boolean},
    TGlobalFlags extends FlagOutput,
    TArgs extends ArgOutput,
  >(
    originalResult: ParserOutput<TFlags, TGlobalFlags, TArgs>,
    options?: Input<TFlags, TGlobalFlags, TArgs>,
    argv?: string[],
  ): Promise<ParserOutput<TFlags, TGlobalFlags, TArgs>> {
    const flags = originalResult.flags as EnvironmentFlags
    const environmentsFileName = this.environmentsFilename()

    if (!environmentsFileName) return originalResult

    const {environmentFilePath} = await import('./environments.js')
    const environmentFileExists = await environmentFilePath(environmentsFileName, {from: flags.path})

    // Handle both string and array cases for environment flag
    let environments: string[] = []
    if (flags.environment) {
      environments = Array.isArray(flags.environment) ? flags.environment : [flags.environment]
    }

    const environmentSpecified = environments.length > 0

    // Noop if no environment file exists and none was specified
    if (!environmentFileExists && !environmentSpecified) return originalResult

    // Noop if multiple environments were specified (let commands handle this)
    if (environmentSpecified && environments.length > 1) return originalResult

    const {environment, isDefaultEnvironment} = await this.loadEnvironmentForCommand(
      flags.path,
      environmentsFileName,
      environments[0],
    )

    if (!environment) return originalResult
    if (isDefaultEnvironment && !commandSupportsFlag(options?.flags, 'environment')) return originalResult

    // Parse using noDefaultsOptions to derive a list of flags specified as
    // command-line arguments.
    const noDefaultsResult = await super.parse<TFlags, TGlobalFlags, TArgs>(noDefaultsOptions(options), argv)

    // Remember the requested format before environment flag validation can fail.
    const effectiveFlags = {...environment, ...noDefaultsResult.flags}
    this.jsonOutputFromFlags =
      (commandSupportsFlag(options?.flags, 'json') && effectiveFlags.json === true) ||
      (commandSupportsJsonOutputFormat(options?.flags) && effectiveFlags.output === 'json')
    if (this.jsonOutputFromFlags) recordJsonOutputChoice()
    const normalizedEnvironment =
      commandSupportsFlag(options?.flags, 'json') &&
      commandSupportsJsonOutputFormat(options?.flags) &&
      effectiveFlags.output === 'json'
        ? {json: true, ...environment}
        : environment

    // Add the environment's settings to argv and pass them to `super.parse`. This
    // invokes oclif's validation system without breaking the oclif black box.
    // Replace the original result with this one.
    const result = await super.parse<TFlags, TGlobalFlags, TArgs>(options, [
      // Need to specify argv default because we're merging with argsFromEnvironment.
      ...(argv ?? this.argv),
      ...argsFromEnvironment<TFlags, TGlobalFlags, TArgs>(normalizedEnvironment, options, noDefaultsResult.flags),
      ...(isDefaultEnvironment ? ['--environment', 'default'] : []),
    ])
    await addFlagNamesToAnalytics({
      environmentFileFlagNames: environmentFlagsApplied(noDefaultsResult.flags, result.flags, environment),
    })

    // Report successful application of the environment.
    const report = () =>
      reportEnvironmentApplication<TFlags, TGlobalFlags, TArgs>(
        noDefaultsResult.flags,
        result.flags,
        isDefaultEnvironment ? 'default' : (environments[0] as string),
        environment,
      )
    this.runWithParsedOutput(result.flags, report)

    return result
  }

  /**
   * Tries to load an environment to forward to the command. If no environment
   * is specified it will try to load a default environment.
   */
  private async loadEnvironmentForCommand(
    path: string | undefined,
    environmentsFileName: string,
    specifiedEnvironment: string | undefined,
  ): Promise<{environment: JsonMap | undefined; isDefaultEnvironment: boolean}> {
    const {loadEnvironment} = await import('./environments.js')
    if (specifiedEnvironment) {
      const environment = await loadEnvironment(specifiedEnvironment, environmentsFileName, {from: path})
      return {environment: environment && this.filterEnvironmentFlags(environment), isDefaultEnvironment: false}
    }

    const environment = await loadEnvironment('default', environmentsFileName, {from: path, silent: true})
    return {environment: environment && this.filterEnvironmentFlags(environment), isDefaultEnvironment: true}
  }
}

export async function addFromParsedFlags(flags: {path?: string; verbose?: boolean}): Promise<void> {
  await addPublicMetadata(() => ({
    cmd_all_verbose: flags.verbose,
    cmd_all_path_override: flags.path !== undefined,
    cmd_all_path_override_hash: flags.path === undefined ? undefined : hashString(flags.path),
  }))
}

/**
 * Adds flag names to the analytics metadata. Analytics must not change the outcome of the command, so a failure only
 * writes a debug message.
 *
 * @param flagNames - The flag names to add.
 */
async function addFlagNamesToAnalytics(flagNames: {
  commandLineFlagNames?: string[]
  environmentFileFlagNames?: string[]
}): Promise<void> {
  try {
    await addSensitiveMetadata(() => flagNames)
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch (error) {
    outputDebug(
      `Unable to record the flag names for analytics: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

/**
 * Returns the names of the flags that oclif matched on the command line, each name once. oclif gives each matched flag
 * its declared name, so a short name, an alias or a `--no-` form gives the name of the flag, and an argument that
 * matches no declared flag gives no name.
 *
 * @param tokens - The tokens that oclif parsed from the command line.
 * @returns The declared flag names, in the order of the command line.
 */
function commandLineFlagNames(tokens: ParserOutput['raw']): string[] {
  const names = tokens.flatMap((token) => (token.type === 'flag' ? [token.flag] : []))
  return Array.from(new Set(names))
}

/**
 * Returns the names of the flags that the environment applied to the command. Any flag which is:
 *
 * 1. Present in the final set of flags
 * 2. Specified in the environment
 * 3. Not specified by the user as a command line argument
 *
 * was applied from the environment.
 *
 * @param noDefaultsFlags - The flags parsed from the command line, without defaults.
 * @param flagsWithEnvironments - The flags parsed from the command line and the environment.
 * @param environment - The environment's settings.
 * @returns The names of the flags that the environment applied.
 */
function environmentFlagsApplied(
  noDefaultsFlags: FlagOutput,
  flagsWithEnvironments: FlagOutput,
  environment: JsonMap,
): string[] {
  return Object.keys(flagsWithEnvironments).filter((name) => {
    const userSpecifiedThisFlag = Object.prototype.hasOwnProperty.call(noDefaultsFlags, name)
    const environmentContainsFlag = Object.prototype.hasOwnProperty.call(environment, name)
    return !userSpecifiedThisFlag && environmentContainsFlag
  })
}

/**
 * Reports the flags that the environment applied (see `environmentFlagsApplied`).
 *
 * It doesn't matter if the environment flag's value was the same as the default; from
 * the user's perspective, they want to know their environment was applied.
 */
function reportEnvironmentApplication<
  TFlags extends FlagOutput,
  TGlobalFlags extends FlagOutput,
  TArgs extends ArgOutput,
>(
  noDefaultsFlags: ParserOutput<TFlags, TGlobalFlags, TArgs>['flags'],
  flagsWithEnvironments: ParserOutput<TFlags, TGlobalFlags, TArgs>['flags'],
  environmentName: string,
  environment: JsonMap,
): void {
  const changes: JsonMap = {}
  for (const name of environmentFlagsApplied(noDefaultsFlags, flagsWithEnvironments, environment)) {
    const value = flagsWithEnvironments[name]
    const valueToReport = name === 'password' || name === 'store-password' ? `********${value.substr(-4)}` : value
    changes[name] = valueToReport
  }
  if (Object.keys(changes).length === 0) return

  const items = Object.entries(changes).map(([name, value]) => `${name}: ${value}`)
  if (commandEventOutputMode() === 'json') {
    emitCommandEvent({
      type: 'diagnostic',
      level: 'info',
      message: `Using applicable flags from ${environmentName} environment:\n${items.join('\n')}`,
    })
    return
  }
  // eslint-disable-next-line no-void
  void import('./ui.js').then(({renderInfo}) => {
    renderInfo({
      headline: ['Using applicable flags from', {userInput: environmentName}, 'environment:'],
      body: [{list: {items}}],
    })
  })
}

/**
 * Strips the defaults from configured flags. For example, if flags contains:
 *
 * ```
 *   someFlag: Flags.boolean({
 *     description: 'some flag',
 *     default: false
 *   })
 * ```
 *
 * it becomes:
 *
 * ```
 *   someFlag: Flags.boolean({
 *     description: 'some flag'
 *   })
 * ```
 *
 * If we parse using this configuration, the only specified flags will be those
 * the user actually passed on the command line.
 */
export function noDefaultsOptions<TFlags extends FlagOutput, TGlobalFlags extends FlagOutput, TArgs extends ArgOutput>(
  options: Input<TFlags, TGlobalFlags, TArgs> | undefined,
): Input<TFlags, TGlobalFlags, TArgs> | undefined {
  if (!options?.flags) return options
  return {
    ...options,
    flags: Object.fromEntries(
      Object.entries(options.flags).map(([label, settings]) => {
        const copiedSettings = {...(settings as {default?: unknown})}
        delete copiedSettings.default
        return [label, copiedSettings]
      }),
    ) as FlagInput<TFlags>,
  }
}

/**
 * Converts the environment's settings to arguments as though passed on the command
 * line, skipping any arguments the user specified on the command line.
 */
function argsFromEnvironment<TFlags extends FlagOutput, TGlobalFlags extends FlagOutput, TArgs extends ArgOutput>(
  environment: JsonMap,
  options: Input<TFlags, TGlobalFlags, TArgs> | undefined,
  explicitFlags: FlagOutput,
): string[] {
  const args: string[] = []
  for (const [label, value] of Object.entries(environment)) {
    const flagIsRelevantToCommand = commandSupportsFlag(options?.flags, label)
    const userSpecifiedThisFlag = Object.prototype.hasOwnProperty.call(explicitFlags, label)
    if (flagIsRelevantToCommand && !userSpecifiedThisFlag) {
      if (options?.flags?.[label]?.type === 'boolean' && typeof value !== 'boolean') {
        throw new AbortError(outputContent`Environment flag ${outputToken.yellow(label)} must be a boolean.`)
      }
      if (typeof value === 'boolean') {
        if (value) {
          args.push(`--${label}`)
        } else {
          throw new AbortError(
            outputContent`Environments can only specify true for boolean flags. Attempted to set ${outputToken.yellow(
              label,
            )} to false.`,
          )
        }
      } else if (Array.isArray(value)) {
        value.forEach((element) => args.push(`--${label}`, `${element}`))
      } else {
        args.push(`--${label}`, `${value}`)
      }
    }
  }
  return args
}

function commandSupportsFlag(flags: FlagInput | undefined, flagName: string): boolean {
  return Boolean(flags) && Object.prototype.hasOwnProperty.call(flags, flagName)
}

function commandSupportsJsonOutputFormat(flags: FlagInput | undefined): boolean {
  const output = flags?.output
  return output?.type === 'option' && output.options?.includes('json') === true
}

function appendJsonOutputSchema(description: string, outputSchema: JsonOutputSchema | undefined): string {
  if (!outputSchema) return description

  const jsonOutputDescription = `Use \`--json-schema\` to print the result, error, and event schemas.

Output from \`--json\` conforms to the \`${outputSchema.name}\` schema.

\`\`\`json
${JSON.stringify(outputSchema.jsonSchema, null, 2)}
\`\`\``

  return [description, jsonOutputDescription].filter(Boolean).join('\n\n')
}

async function removeDuplicatedPlugins(config: Config): Promise<void> {
  const plugins = Array.from(config.plugins.values())
  const bundlePlugins = ['@shopify/app', '@shopify/plugin-cloudflare']
  const pluginsToRemove = plugins.filter((plugin) => bundlePlugins.includes(plugin.name))
  if (pluginsToRemove.length > 0) {
    const commandsToRun = pluginsToRemove.map((plugin) => `  - shopify plugins remove ${plugin.name}`).join('\n')
    const {renderWarning} = await import('./ui.js')
    renderWarning({
      headline: `Unsupported plugins detected: ${pluginsToRemove.map((plugin) => plugin.name).join(', ')}`,
      body: [
        'They are already included in the CLI and installing them as custom plugins can cause conflicts.',
        `You can fix it by running:\n${commandsToRun}`,
      ],
    })
  }
  const filteredPlugins = plugins.filter((plugin) => !bundlePlugins.includes(plugin.name))

  config.plugins = new Map(filteredPlugins.map((plugin) => [plugin.name, plugin]))
}

export default BaseCommand
