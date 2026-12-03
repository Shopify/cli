import {ensureThemeStore} from './theme-store.js'
import {configurationFileName} from '../constants.js'
import {useThemeStoreContext} from '../services/local-storage.js'

import {hashString} from '@shopify/cli-kit/node/crypto'
import {Input} from '@oclif/core/interfaces'
import {authAliasFlag} from '@shopify/cli-kit/node/cli'
import Command, {ArgOutput, FlagOutput, noDefaultsOptions} from '@shopify/cli-kit/node/base-command'
import {AdminSession, ensureAuthenticatedThemes, setLastSeenUserId} from '@shopify/cli-kit/node/session'
import {
  getCurrentStoredStoreAppSession,
  isSessionExpired,
  listCurrentStoredStoreAppSessions,
  storedSessionUserIdKind,
  type StoredStoreAppSession,
} from '@shopify/cli-kit/node/store-auth-session'
import {loadEnvironment} from '@shopify/cli-kit/node/environments'
import {
  renderWarning,
  renderConcurrent,
  renderConfirmationPrompt,
  RenderConfirmationPromptOptions,
  renderError,
} from '@shopify/cli-kit/node/ui'
import {AbortController} from '@shopify/cli-kit/node/abort'
import {AbortError} from '@shopify/cli-kit/node/error'
import {errorToJson} from '@shopify/cli-kit/node/error/serialization'
import {recordEvent, compileData} from '@shopify/cli-kit/node/analytics'
import {addPublicMetadata, addSensitiveMetadata} from '@shopify/cli-kit/node/metadata'
import {
  commandEventOutputMode,
  emitCommandEvent,
  renderCommandEventAsJson,
  runWithCommandEvents,
} from '@shopify/cli-kit/node/command-events'
import {outputDebug, outputResult} from '@shopify/cli-kit/node/output'
import {jsonOutputEnabled} from '@shopify/cli-kit/node/environment'
import {cwd, joinPath, resolvePath} from '@shopify/cli-kit/node/path'
import {fileExistsSync} from '@shopify/cli-kit/node/fs'
import {terminalSupportsPrompting} from '@shopify/cli-kit/node/system'
import {normalizeStoreFqdn} from '@shopify/cli-kit/node/context/fqdn'
import type {ThemeEnvironmentResult} from '../services/json-output/schema.js'

import type {Writable} from 'stream'

type FlagValues = Record<string, boolean | string | string[] | number | undefined>
interface ValidEnvironment {
  environment: EnvironmentName
  flags: FlagValues
  requiresAuth: boolean
  storeAuthSession?: AdminSession
}
type EnvironmentName = string
/**
 * Flags required to run a command in multiple environments
 *
 * If the command does not support multiple environments, set to null
 *
 * Otherwise, each element can be:
 * - string: A required flag
 * - string[]: Multiple flags where at least one is required,
 *             ordered by precedence
 *
 *  @example
 * // store, password, and one of: live, development, or theme
 * ['store', 'password', ['live', 'development', 'theme']]
 */
export type RequiredFlags = (string | string[])[] | null

export default abstract class ThemeCommand extends Command {
  static baseFlags = {...Command.baseFlags, ...authAliasFlag}

  environmentsFilename(): string | undefined {
    // JSON batches load every environment below so loading failures remain batch items.
    return this.hasExplicitEnvironment() &&
      this.collectsEnvironmentResults({json: jsonOutputEnabled(process.env, this.argv)})
      ? undefined
      : configurationFileName
  }

  async command(
    _flags: FlagValues,
    _session?: AdminSession,
    _multiEnvironment = false,
    _args?: ArgOutput,
    _context?: {stdout?: Writable; stderr?: Writable},
  ): Promise<unknown> {
    return undefined
  }

  async run<
    TFlags extends FlagOutput & {path?: string; verbose?: boolean},
    TGlobalFlags extends FlagOutput,
    TArgs extends ArgOutput,
  >(_opts?: Input<TFlags, TGlobalFlags, TArgs>): Promise<void> {
    // Parse command flags using the current command class definitions
    const klass = this.constructor as unknown as Input<TFlags, TGlobalFlags, TArgs> & {
      multiEnvironmentsFlags: RequiredFlags
      flags: FlagOutput
      args: ArgOutput
    }
    const requiredFlags = klass.multiEnvironmentsFlags
    const hasExplicitEnvironment = this.hasExplicitEnvironment()
    const {args, flags} = await this.parse(klass)
    return this.runWithParsedOutput(flags, async () => {
      const commandRequiresAuth = 'password' in klass.flags

      const environments = (Array.isArray(flags.environment) ? flags.environment : [flags.environment]).filter(Boolean)
      let collectResults = hasExplicitEnvironment && this.collectsEnvironmentResults(flags)

      // Check if store flag is required by the command
      const singleEnvironmentFlags = this.requiredFlagsForSingleEnvironment(requiredFlags ?? [])
      const storeIsRequired = singleEnvironmentFlags.some((flag) =>
        Array.isArray(flag) ? flag.includes('store') : flag === 'store',
      )

      // Single environment or no environment
      if (environments.length <= 1 && !(environments.length > 0 && collectResults)) {
        if (environments[0] && !flags.store && storeIsRequired) {
          throw new AbortError(`Please provide a valid environment.`)
        }

        this.validateCommandFlags(flags)
        const session = commandRequiresAuth ? await this.createSession(flags) : undefined
        const commandName = this.constructor.name.toLowerCase()

        recordEvent(`theme-command:${commandName}:single-env:authenticated`)

        if (flags.path && !fileExistsSync(flags.path)) {
          throw new AbortError(`Path does not exist: ${flags.path}`)
        }

        try {
          await this.command(flags, session, false, args)
        } finally {
          await this.logAnalyticsData(session)
        }
        return
      }

      // Multiple environments
      if (requiredFlags === null && environments.length > 1) {
        if (flags.json) throw new AbortError('This command does not support multiple environments.')
        renderWarning({body: 'This command does not support multiple environments.'})
        return
      }

      const {flags: flagsWithoutDefaults} = await this.parse(noDefaultsOptions(klass), this.argv)
      if (environments.length > 1 && 'path' in flagsWithoutDefaults) {
        this.errorOnGlobalPath(Boolean(flags.json))
        return
      }

      const environmentsMap = await this.loadEnvironments(environments, flags, flagsWithoutDefaults)
      collectResults ||= Array.from(environmentsMap.values()).some(({flags}) => this.collectsEnvironmentResults(flags))
      const runEnvironments = async () => {
        const validationResults = await this.validateEnvironments(
          environmentsMap,
          environments.length === 1 ? singleEnvironmentFlags : (requiredFlags ?? []),
          commandRequiresAuth,
          collectResults,
        )

        const requiresConfirmation = collectResults
          ? validationResults.valid.some(({flags}) => this.requiresEnvironmentConfirmation(flags))
          : this.requiresEnvironmentConfirmation(flags)
        if (requiresConfirmation) {
          const confirmed = await this.showConfirmation(this.constructor.name, requiredFlags ?? [], validationResults)
          if (!confirmed) {
            if (collectResults)
              this.renderEnvironmentResults(
                environments.map((environment) => ({environment, result: {status: 'cancelled'}})),
              )
            return
          }
        }

        const results = await this.runConcurrent(validationResults.valid, collectResults)
        if (collectResults) {
          const entries: ThemeEnvironmentResult[] = environments.map((environment) => {
            const invalid = validationResults.invalid.find((entry) => entry.environment === environment)
            return (
              results.get(environment) ?? {
                environment,
                error: {type: 'abort', message: invalid?.reason ?? 'The environment did not return a result.'},
              }
            )
          })
          this.renderEnvironmentResults(entries)
          if (entries.some((entry) => 'error' in entry)) process.exitCode = 1
        }
      }

      if (collectResults && commandEventOutputMode() !== 'json') {
        return runWithCommandEvents({outputMode: 'json', sink: renderCommandEventAsJson}, runEnvironments)
      }
      return runEnvironments()
    })
  }

  protected filterEnvironmentFlags(environment: FlagOutput): FlagOutput {
    // Theme configuration cannot control consent to execute custom JavaScript.
    return Object.fromEntries(Object.entries(environment).filter(([name]) => name !== 'allow-custom-checks'))
  }

  protected validateCommandFlags(_flags: FlagValues): void {}

  protected requiredFlagsForSingleEnvironment(
    requiredFlags: Exclude<RequiredFlags, null>,
  ): Exclude<RequiredFlags, null> {
    return requiredFlags.filter((flag) => flag !== 'password')
  }

  protected collectsEnvironmentResults(flags: FlagValues): boolean {
    const command = this.constructor as unknown as {jsonOutputSchema?: unknown}
    return Boolean(flags.json && command.jsonOutputSchema)
  }

  protected requiresEnvironmentConfirmation(flags: FlagValues): boolean {
    const command = this.constructor as typeof ThemeCommand & {flags: FlagOutput}
    return (
      'force' in command.flags &&
      !flags.force &&
      (!this.collectsEnvironmentResults(flags) || terminalSupportsPrompting())
    )
  }

  protected renderEnvironmentResults(environments: ThemeEnvironmentResult[]): void {
    const command = this.constructor as unknown as {jsonOutputSchema: {encode(value: unknown): string}}
    outputResult(command.jsonOutputSchema.encode({environments}))
  }

  protected validateNonTTYFlags(flags: FlagOutput): void {
    // Multiple environments must be validated after their configured flags are loaded.
    const command = this.constructor
    if (
      'multiEnvironmentsFlags' in command &&
      command.multiEnvironmentsFlags !== undefined &&
      Array.isArray(flags.environment) &&
      (flags.environment.length > 1 ||
        (flags.environment.length === 1 && this.hasExplicitEnvironment() && this.collectsEnvironmentResults(flags)))
    ) {
      return
    }
    super.validateNonTTYFlags(flags)
  }

  /**
   * Admin API scopes that a stored `store auth` session must include for this
   * command to reuse it. Commands opt in to reusing store auth sessions by
   * returning the scopes they require; the default opts the command out.
   */
  protected storeAuthScopes(): string[] | undefined {
    return undefined
  }

  private hasExplicitEnvironment(): boolean {
    return (
      this.argv.some((arg) => arg === '--environment' || arg.startsWith('--environment=') || arg.startsWith('-e')) ||
      Boolean(process.env.SHOPIFY_FLAG_ENVIRONMENT)
    )
  }

  /**
   * Create a map of environments from the shopify.theme.toml file
   * @param environments - Names of environments to load
   * @param flags - Flags provided via the CLI or by default
   * @param flagsWithoutDefaults - Flags provided via the CLI
   * @returns The map of environments
   */
  private async loadEnvironments(environments: EnvironmentName[], flags: FlagValues, flagsWithoutDefaults: FlagValues) {
    const environmentMap = new Map<
      EnvironmentName,
      {flags: FlagValues; validationFlags: FlagValues; parserFlags: FlagValues; error?: string}
    >()

    for (const environmentName of environments) {
      let environmentFlags
      try {
        // eslint-disable-next-line no-await-in-loop
        const configuredFlags = await loadEnvironment(environmentName, 'shopify.theme.toml', {
          from: flags.path as string,
          silent: true,
        })
        environmentFlags = configuredFlags && this.filterEnvironmentFlags(configuredFlags)
      } catch (error) {
        if (!this.collectsEnvironmentResults(flags)) throw error
        environmentMap.set(environmentName, {
          flags,
          validationFlags: {},
          parserFlags: {},
          error: error instanceof Error ? error.message : String(error),
        })
        continue
      }

      if (environmentFlags?.store && typeof environmentFlags.store === 'string') {
        environmentFlags.store = normalizeStoreFqdn(environmentFlags.store)
      }

      if (typeof environmentFlags?.theme === 'number') {
        environmentFlags.theme = String(environmentFlags.theme)
      } else if (Array.isArray(environmentFlags?.theme)) {
        environmentFlags.theme = environmentFlags.theme.map(String)
      }

      if (environmentFlags?.path && typeof environmentFlags.path === 'string') {
        environmentFlags.path = resolvePath(environmentFlags.path)
      }

      environmentMap.set(environmentName, {
        parserFlags: {...environmentFlags, ...flagsWithoutDefaults} as FlagValues,
        flags: {
          ...flags,
          ...environmentFlags,
          ...flagsWithoutDefaults,
          environment: [environmentName],
        },
        validationFlags: {
          ...(environments.length === 1 ? flags : {}),
          ...environmentFlags,
          ...flagsWithoutDefaults,
        } as FlagValues,
      })
    }

    const collectResults =
      this.collectsEnvironmentResults(flags) ||
      Array.from(environmentMap.values()).some((environment) => this.collectsEnvironmentResults(environment.flags))
    if (collectResults) {
      for (const [environmentName, environment] of environmentMap) {
        if (environment.error) continue
        environment.flags = {...environment.flags, json: true}
        try {
          // eslint-disable-next-line no-await-in-loop
          const parsedFlags = await this.parseEnvironmentFlags(
            {json: true, ...environment.parserFlags},
            this.constructor as unknown as Input<FlagOutput, FlagOutput, ArgOutput>,
            flagsWithoutDefaults,
          )
          environment.flags = {...environment.flags, ...parsedFlags, environment: [environmentName]}
          // eslint-disable-next-line no-catch-all/no-catch-all
        } catch (error) {
          environment.error = error instanceof Error ? error.message : String(error)
        }
      }
    }

    return environmentMap
  }

  /**
   * Split environments into valid and invalid based on flags
   * @param environmentMap - The map of environments to validate
   * @param requiredFlags - The required flags to check for
   * @param requiresAuth - Whether the command requires authentication
   * @returns An object containing valid and invalid environment arrays
   */
  private async validateEnvironments(
    environmentMap: Map<EnvironmentName, {flags: FlagValues; validationFlags: FlagValues; error?: string}>,
    requiredFlags: Exclude<RequiredFlags, null>,
    requiresAuth: boolean,
    collectResults = false,
  ) {
    const valid: ValidEnvironment[] = []
    const invalid: {environment: EnvironmentName; reason: string}[] = []

    const storeAuthSessionsByStore = requiresAuth
      ? this.storeAuthSessionsForTheme(Array.from(environmentMap.values()).map(({validationFlags}) => validationFlags))
      : new Map<string, AdminSession>()

    const entriesWithStoreAuthSessions = Array.from(environmentMap.entries()).map(
      ([environmentName, {flags, validationFlags, error}]) => ({
        environmentName,
        error,
        flags,
        validationFlags,
        storeAuthSession: this.storeAuthSessionFromCache(validationFlags, storeAuthSessionsByStore),
      }),
    )

    for (const {environmentName, flags, validationFlags, storeAuthSession, error} of entriesWithStoreAuthSessions) {
      if (error) {
        invalid.push({environment: environmentName, reason: error})
        continue
      }
      const validationResult = this.validConfig(
        validationFlags,
        requiredFlags,
        environmentName,
        storeAuthSession,
        collectResults,
      )
      if (validationResult !== true) {
        const missingFlagsText = validationResult.join(', ')
        invalid.push({environment: environmentName, reason: `Missing flags: ${missingFlagsText}`})
        continue
      }
      try {
        this.validateCommandFlags(flags)
        super.validateNonTTYFlags(flags)
      } catch (error) {
        if (!collectResults) throw error
        invalid.push({environment: environmentName, reason: error instanceof Error ? error.message : String(error)})
        continue
      }
      valid.push({environment: environmentName, flags, requiresAuth, storeAuthSession})
    }

    return {valid, invalid}
  }

  /**
   * Show a confirmation prompt
   * @param commandName - The name of the command being run
   * @param requiredFlags - The flags required to run the command
   * @param validationResults -  The environments split into valid and invalid
   * @returns Whether the user confirmed the action
   */
  private async showConfirmation(
    commandName: string,
    requiredFlags: Exclude<RequiredFlags, null>,
    validationResults: {
      valid: ValidEnvironment[]
      invalid: {environment: string; reason: string}[]
    },
  ) {
    const command = commandName.toLowerCase()
    const message = [`Run ${command} in the following environments?`]

    const options: RenderConfirmationPromptOptions = {
      message,
      confirmationMessage: 'Yes, proceed',
      cancellationMessage: 'Cancel',
    }

    const environmentDetails = [
      ...validationResults.valid.map(({environment, flags}) => {
        const flagDetails = requiredFlags
          .map((flag) => {
            const usedFlag = Array.isArray(flag) ? flag.find((flag) => flags[flag]) : flag
            if (usedFlag === 'password') return `password`
            if (usedFlag === 'path' && typeof flags.path === 'string') {
              const splits = flags.path.split(/[/\\]/)
              if (splits.length === 1) return `path: ${flags.path}`
              const first = splits[0] === '' ? `/${splits[1]}` : splits[0]
              const last = splits.at(-1)
              return `path: ${first}/.../${last}`
            }
            return usedFlag && `${usedFlag}: ${flags[usedFlag]}`
          })
          .join(', ')

        return [environment, {subdued: flagDetails || 'No flags required'}]
      }),
      ...validationResults.invalid.map(({environment, reason}) => [environment, {error: `Skipping | ${reason}`}]),
    ]

    options.infoTable = {Environment: environmentDetails}

    if (validationResults.invalid.length > 0) {
      options.confirmationMessage = 'Proceed anyway (will skip invalid environments)'
    }

    return renderConfirmationPrompt(options)
  }

  /**
   * Run the command in each valid environment concurrently
   * @param validEnvironments - The valid environments to run the command in
   */
  private async runConcurrent(validEnvironments: ValidEnvironment[], collectResults = false) {
    const results = new Map<string, ThemeEnvironmentResult>()
    const abortController = new AbortController()

    const stores = validEnvironments.map((env) => env.flags.store as string)
    const uniqueStores = new Set(stores)
    const runGroups =
      stores.length === uniqueStores.size ? [validEnvironments] : this.createSequentialGroups(validEnvironments)

    for (const runGroup of runGroups) {
      const processes = runGroup.map(({environment, flags, requiresAuth, storeAuthSession}) => ({
        prefix: environment,
        action: async (stdout: Writable, stderr: Writable, _signal: AbortSignal) => {
          try {
            const store = flags.store as string
            const result = await useThemeStoreContext(store, async () => {
              const session = requiresAuth ? await this.createSession(flags, storeAuthSession) : undefined

              const commandName = this.constructor.name.toLowerCase()
              recordEvent(`theme-command:${commandName}:multi-env:authenticated`)

              try {
                return await this.command(
                  collectResults ? {...flags, json: true} : flags,
                  session,
                  true,
                  {},
                  {stdout, stderr},
                )
              } finally {
                await this.logAnalyticsData(session)
              }
            })

            results.set(environment, {environment, result: result ?? {status: 'cancelled'}})

            // eslint-disable-next-line no-catch-all/no-catch-all
          } catch (error) {
            process.exitCode = 1
            if (collectResults) {
              results.set(environment, {environment, error: errorToJson(error)})
            }
            if (error instanceof Error) {
              error.message = `Environment ${environment} failed: \n\n${error.message}`
              if (collectResults || commandEventOutputMode() === 'json') {
                emitCommandEvent({
                  type: 'diagnostic',
                  level: 'error',
                  code: 'theme-environment-failed',
                  message: error.message,
                })
              } else {
                renderError({body: [error.message]})
              }
            }
          }
        },
      }))
      if (collectResults) {
        // JSON results and events already have their own writers; Ink would decorate their output.
        // eslint-disable-next-line no-await-in-loop
        await Promise.all(processes.map(({action}) => action(process.stdout, process.stderr, abortController.signal)))
      } else {
        // eslint-disable-next-line no-await-in-loop
        await renderConcurrent({
          processes,
          abortSignal: abortController.signal,
          showTimestamps: true,
          renderOptions: {stdout: process.stderr},
        })
      }
    }
    return results
  }

  /**
   * Create groups of environments with unique flags.store values to run sequentially
   * to prevent conflicts between environments acting on the same store
   * @param environments - The environments to group
   * @returns The environment groups
   */
  private createSequentialGroups(environments: ValidEnvironment[]) {
    const groups: ValidEnvironment[][] = []

    environments.forEach((environment) => {
      const groupWithoutStore = groups.find((arr) => !arr.some((env) => env.flags.store === environment.flags.store))
      groupWithoutStore ? groupWithoutStore.push(environment) : groups.push([environment])
    })

    return groups
  }

  /**
   * Create an unauthenticated session object from store and password
   * @param flags - The environment flags containing store and password
   * @returns The unauthenticated session object
   */
  private async createSession(flags: FlagValues, storeAuthSession?: AdminSession) {
    const store = ensureThemeStore({store: flags.store as string | undefined})
    const password = flags.password as string | undefined
    const session = password
      ? await ensureAuthenticatedThemes(store, password)
      : (storeAuthSession ??
        (await this.storeAuthSessionForTheme({store})) ??
        (await ensureAuthenticatedThemes(store, password)))

    return session
  }

  private async storeAuthSessionForTheme(flags: FlagValues): Promise<AdminSession | undefined> {
    const requiredScopes = this.storeAuthScopes()
    if (!requiredScopes) return undefined

    const store = typeof flags.store === 'string' ? flags.store : undefined
    const password = flags.password
    if (!store || password) return undefined

    const storeFqdn = normalizeStoreFqdn(store)
    const storedSession = getCurrentStoredStoreAppSession(storeFqdn)
    if (!storedSession) return undefined

    return this.adminSessionFromStoreAuthSession(storedSession, storeFqdn, requiredScopes)
  }

  private storeAuthSessionsForTheme(flagsList: FlagValues[]): Map<string, AdminSession> {
    const requiredScopes = this.storeAuthScopes()
    if (!requiredScopes) return new Map()

    const stores = new Set(
      flagsList
        .filter(({store, password}) => typeof store === 'string' && !password)
        .map(({store}) => normalizeStoreFqdn(store as string)),
    )
    if (stores.size === 0) return new Map()

    return new Map(
      listCurrentStoredStoreAppSessions()
        .map((storedSession) => {
          const storeFqdn = normalizeStoreFqdn(storedSession.store)
          if (!stores.has(storeFqdn)) return undefined

          const session = this.adminSessionFromStoreAuthSession(storedSession, storeFqdn, requiredScopes)
          return session ? ([storeFqdn, session] as const) : undefined
        })
        .filter((entry): entry is readonly [string, AdminSession] => entry !== undefined),
    )
  }

  private storeAuthSessionFromCache(
    flags: FlagValues,
    storeAuthSessionsByStore: Map<string, AdminSession>,
  ): AdminSession | undefined {
    const store = typeof flags.store === 'string' ? flags.store : undefined
    const password = flags.password
    if (!store || password) return undefined

    return storeAuthSessionsByStore.get(normalizeStoreFqdn(store))
  }

  private adminSessionFromStoreAuthSession(
    storedSession: StoredStoreAppSession,
    storeFqdn: string,
    requiredScopes: string[],
  ): AdminSession | undefined {
    if (isSessionExpired(storedSession)) {
      outputDebug(
        `Ignoring stored store auth session for ${storeFqdn}: it expired at ${storedSession.expiresAt ?? 'unknown'}.`,
      )
      return undefined
    }

    if (!this.hasRequiredStoreAuthScopes(storedSession.scopes, requiredScopes)) {
      outputDebug(
        `Ignoring stored store auth session for ${storeFqdn}: it is missing required scopes (has: ${storedSession.scopes.join(
          ', ',
        )}; needs: ${requiredScopes.join(', ')}).`,
      )
      return undefined
    }

    outputDebug(`Using stored store auth session for ${storeFqdn} (scopes: ${storedSession.scopes.join(', ')}).`)

    setLastSeenUserId(storedSession.userId, storedSessionUserIdKind(storedSession))

    return {
      token: storedSession.accessToken,
      storeFqdn,
    }
  }

  private expandImpliedStoreAuthScopes(scopes: string[]): Set<string> {
    const expandedScopes = new Set(scopes)

    for (const scope of scopes) {
      const matches = scope.match(/^(unauthenticated_)?write_(.*)$/)
      if (matches) {
        expandedScopes.add(`${matches[1] ?? ''}read_${matches[2]}`)
      }
    }

    return expandedScopes
  }

  private hasRequiredStoreAuthScopes(sessionScopes: string[], requiredScopes: string[]): boolean {
    const expandedScopes = this.expandImpliedStoreAuthScopes(sessionScopes)
    return requiredScopes.every((scope) => expandedScopes.has(scope))
  }

  /**
   * Ensure that all required flags are present
   * @param environmentFlags - The environment flags
   * @param requiredFlags - The flags required by the command
   * @param environmentName - The name of the environment
   * @returns The missing flags or true if the environment has all required flags
   */
  private validConfig(
    environmentFlags: FlagValues,
    requiredFlags: Exclude<RequiredFlags, null>,
    environmentName: string,
    storeAuthSession?: AdminSession,
    collectResults = false,
  ): string[] | true {
    const missingFlags = requiredFlags
      .filter((flag) =>
        Array.isArray(flag)
          ? !flag.some((flag) => this.hasRequiredFlag(environmentFlags, flag, storeAuthSession))
          : !this.hasRequiredFlag(environmentFlags, flag, storeAuthSession),
      )
      .map((flag) => (Array.isArray(flag) ? flag.join(' or ') : flag))

    if (missingFlags.length > 0) {
      if (collectResults || commandEventOutputMode() === 'json') {
        emitCommandEvent({
          type: 'diagnostic',
          level: 'warning',
          code: 'theme-environment-invalid',
          message: `Missing required flags in environment configuration for ${environmentName}: ${missingFlags.join(', ')}`,
        })
      } else {
        renderWarning({
          body: [
            `Missing required flags in environment configuration${environmentName ? ` for ${environmentName}` : ''}:`,
            {list: {items: missingFlags}},
          ],
        })
      }
      return missingFlags
    }

    return true
  }

  private hasRequiredFlag(environmentFlags: FlagValues, flag: string, storeAuthSession?: AdminSession): boolean {
    if (flag === 'password' && storeAuthSession) return true
    return Boolean(environmentFlags[flag])
  }

  /**
   * Error if the --path flag is provided via CLI when running a multi environment command
   * Commands that act on local files require each environment to specify its own path in the shopify.theme.toml
   */
  private errorOnGlobalPath(json: boolean) {
    const tomlPath = joinPath(cwd(), 'shopify.theme.toml')
    const tomlInCwd = fileExistsSync(tomlPath)

    const message = "Can't use `--path` flag with multiple environments."
    const advice = tomlInCwd
      ? ["Configure each environment's theme path in your shopify.theme.toml file instead."]
      : [
          'Run this command from the directory containing shopify.theme.toml.',
          'No shopify.theme.toml found in current directory.',
        ]
    if (json) throw new AbortError(message, advice.join(' '))
    renderError({body: [message, ...advice]})
  }

  private async logAnalyticsData(session?: AdminSession): Promise<void> {
    if (!session) return

    try {
      const data = compileData()
      await addPublicMetadata(() => ({
        store_fqdn_hash: hashString(session.storeFqdn),
        store_domain: session.storeFqdn,

        cmd_theme_timings: JSON.stringify(data.timings),
        cmd_theme_errors: JSON.stringify(data.errors),
        cmd_theme_retries: JSON.stringify(data.retries),
        cmd_theme_events: JSON.stringify(data.events),
      }))
      await addSensitiveMetadata(() => ({
        store_fqdn: session.storeFqdn,
      }))
      // eslint-disable-next-line no-catch-all/no-catch-all
    } catch (error) {
      // Telemetry must not discard completed work or replace the command's original error.
      outputDebug(`Unable to record theme analytics: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
