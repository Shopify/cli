import {logTypesHelp} from '../../services/historical-logs/catalog.js'
import {historicalLogFlags} from '../../services/historical-logs/flags.js'
import {retrieveLogs} from '../../services/historical-logs/service.js'
import {renderHistoricalLogs} from '../../services/historical-logs/presenter.js'
import {logsOutput} from '../../services/historical-logs/types.js'
import BaseCommand from '@shopify/cli-kit/node/base-command'
import {authAliasFlag, globalFlags, jsonFlag} from '@shopify/cli-kit/node/cli'

export default class Logs extends BaseCommand {
  static baseFlags = {...BaseCommand.baseFlags, ...authAliasFlag}
  static summary = 'Lists historical app logs.'
  static descriptionWithMarkdown = `Returns a list of historical app logs and exits. Defaults to all supported log types. Use --type to select a type; repeat it to select multiple.

Fast retrieval is the default: leave out --sort. The CLI orders the returned records oldest first, but when the limit is reached they aren't necessarily the oldest or newest matches.

Use server-side sorting only when selecting the oldest or newest matching records matters: --sort timestamp selects oldest first; add --order desc for newest first. This sorts before the result limit and is subject to API query limits.

Each search spends credits from your throttle budget for the organization, which all your apps and CLI sessions there share. A search without --sort costs 1 credit; a search with --sort costs 2. The time window and --limit don't change the cost, and a throttled search costs nothing. With --json, a throttled search fails with the error code rate-limited, and error.details.retryAfterSeconds gives the seconds to wait when the API returns it.

When fewer than --limit records are returned, all matching records available at query time were returned. Sorting isn't needed to establish completeness.

Different filters combine with AND; each accepts one exact value. Type-specific filters, such as --topic, need a --type they apply to and exclude records without that field; combining --topic and --operation-name returns no records. --store, --status, --request-id and --status-code work without --type.

${logTypesHelp()}

Defaults: preceding hour, 20 records. Maximum: 1-day window within the last 7 days, 1000 records. Time inputs accept whole seconds only.

--json preserves native record JSON in logs[], including fractional timestamps, diagnostic fields, bodies, and producer truncation flags.`

  static jsonOutputSchema = logsOutput
  static description = this.descriptionForHelp()
  static flags = {...globalFlags, ...jsonFlag, ...historicalLogFlags}
  static examples = [
    '<%= config.bin %> <%= command.id %> --client-id APP_CLIENT_ID --type webhook --topic orders/create --status failure --since 30m',
    '<%= config.bin %> <%= command.id %> --type graphql --operation-name MyQuery --json --no-input',
    '<%= config.bin %> <%= command.id %> --since 1h --sort timestamp --order desc',
  ]

  async run(): Promise<void> {
    const {flags} = await this.parse(Logs)
    renderHistoricalLogs(await retrieveLogs(flags), flags.json, flags.limit)
  }
}
