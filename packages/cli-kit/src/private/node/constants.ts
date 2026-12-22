import {basename, joinPath} from '../../public/node/path.js'
import envPaths from 'env-paths'
import {homedir} from 'os'
// eslint-disable-next-line no-restricted-imports -- Whether a path is absolute follows the system's own rules, under which `C:\cache` is relative on POSIX.
import {posix, win32} from 'node:path'

const identifier = 'shopify-cli'

/**
 * The CLI's cache folder. XDG base directories must be absolute, and the CLI ignores a relative one: it would point
 * into the folder that the CLI runs in, where a checkout could supply the binaries that the CLI caches and runs. Other
 * programs keep their caches in XDG_CACHE_HOME too, so the CLI's cache is the folder that env-paths names for it there,
 * as on Linux.
 *
 * @param platform - The operating system, whose rules decide whether a path is absolute.
 * @returns The folder.
 */
export const cacheFolder = (platform: NodeJS.Platform = process.platform): string => {
  const {isAbsolute} = platform === 'win32' ? win32 : posix
  const xdgCacheHome = process.env.XDG_CACHE_HOME
  if (xdgCacheHome && isAbsolute(xdgCacheHome)) return joinPath(xdgCacheHome, `${identifier}-nodejs`)
  const cache = envPaths(identifier).cache
  // On Linux, env-paths builds the folder from XDG_CACHE_HOME too, so it's relative when that is.
  return isAbsolute(cache) ? cache : joinPath(homedir(), '.cache', basename(cache))
}

export const logsFolder = () => {
  return envPaths(identifier).log
}

export const environmentVariables = {
  alwaysLogAnalytics: 'SHOPIFY_CLI_ALWAYS_LOG_ANALYTICS',
  alwaysLogMetrics: 'SHOPIFY_CLI_ALWAYS_LOG_METRICS',
  eventCollectorAnalytics: 'SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS',
  deviceAuth: 'SHOPIFY_CLI_DEVICE_AUTH',
  doctor: 'SHOPIFY_CLI_DOCTOR',
  enableCliRedirect: 'SHOPIFY_CLI_ENABLE_CLI_REDIRECT',
  env: 'SHOPIFY_CLI_ENV',
  noAnalytics: 'SHOPIFY_CLI_NO_ANALYTICS',
  optOutInstrumentation: 'OPT_OUT_INSTRUMENTATION',
  doNotTrack: 'DO_NOT_TRACK',
  serviceAccountToken: 'SHOPIFY_SERVICE_ACCOUNT_TOKEN',
  appAutomationToken: 'SHOPIFY_APP_AUTOMATION_TOKEN',
  partnersToken: 'SHOPIFY_CLI_PARTNERS_TOKEN',
  runAsUser: 'SHOPIFY_RUN_AS_USER',
  serviceEnv: 'SHOPIFY_SERVICE_ENV',
  skipCliRedirect: 'SHOPIFY_CLI_SKIP_CLI_REDIRECT',
  spinInstance: 'SPIN_INSTANCE',
  themeToken: 'SHOPIFY_CLI_THEME_TOKEN',
  unitTest: 'SHOPIFY_UNIT_TEST',
  verbose: 'SHOPIFY_FLAG_VERBOSE',
  // Variables to detect if the CLI is running in a cloud environment
  codespaces: 'CODESPACES',
  codespaceName: 'CODESPACE_NAME',
  codespacePortForwardingDomain: 'GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN',
  gitpod: 'GITPOD_WORKSPACE_URL',
  cloudShell: 'CLOUD_SHELL',
  spinAppPort: 'SERVER_PORT',
  spinAppHost: 'SPIN_APP_HOST',
  organization: 'SHOPIFY_CLI_ORGANIZATION',
  identityToken: 'SHOPIFY_CLI_IDENTITY_TOKEN',
  refreshToken: 'SHOPIFY_CLI_REFRESH_TOKEN',
  otelURL: 'SHOPIFY_CLI_OTEL_EXPORTER_OTLP_ENDPOINT',
  themeKitAccessDomain: 'SHOPIFY_CLI_THEME_KIT_ACCESS_DOMAIN',
  json: 'SHOPIFY_FLAG_JSON',
  skipNetworkLevelRetry: 'SHOPIFY_CLI_SKIP_NETWORK_LEVEL_RETRY',
  maxRequestTimeForNetworkCalls: 'SHOPIFY_CLI_MAX_REQUEST_TIME_FOR_NETWORK_CALLS',
  disableImportScanning: 'SHOPIFY_CLI_DISABLE_IMPORT_SCANNING',
}

export const defaultThemeKitAccessDomain = 'theme-kit-access.shopifyapps.com'

export const systemEnvironmentVariables = {
  backendPort: 'BACKEND_PORT',
}

export const pathConstants = {
  executables: {
    dev: '/opt/dev/bin/dev',
  },
  directories: {
    cache: {
      path: () => {
        return cacheFolder()
      },
      vendor: {
        path: () => {
          return joinPath(cacheFolder(), 'vendor')
        },
        binaries: () => {
          return joinPath(cacheFolder(), 'vendor', 'binaries')
        },
      },
    },
  },
}

export const sessionConstants = {
  expirationTimeMarginInMinutes: 4,
}

export const bugsnagApiKey = '9e1e6889176fd0c795d5c659225e0fae'

export const reportingRateLimit = {limit: 300, timeout: {days: 1}}

/**
 * The slot that upgrade notices and reminders share, so a user sees at most one of them per `upgradeNoticeInterval`.
 * Earlier releases used this key for their notices too, so a notice that one of them showed still counts after an
 * upgrade.
 */
export const upgradeNoticeKey = 'warn-on-available-upgrade'

/**
 * The notices that the automatic upgrade shows when it skips a new major, such as how to keep the current major with
 * Homebrew, have a slot of their own, so the reminders shown before the attempt don't hide them.
 */
export const autoUpgradeNoticeKey = 'auto-upgrade-notice'

/** The minimum time between two notices in the same slot. */
export const upgradeNoticeInterval = {days: 1}

export const themeKitAccessDomain =
  process.env[environmentVariables.themeKitAccessDomain] ?? defaultThemeKitAccessDomain
