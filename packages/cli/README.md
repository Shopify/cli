# Commands
<!-- commands -->
* [`shopify app build`](#shopify-app-build)
* [`shopify app bulk cancel`](#shopify-app-bulk-cancel)
* [`shopify app bulk execute`](#shopify-app-bulk-execute)
* [`shopify app bulk status`](#shopify-app-bulk-status)
* [`shopify app config link`](#shopify-app-config-link)
* [`shopify app config pull`](#shopify-app-config-pull)
* [`shopify app config use [config] [flags]`](#shopify-app-config-use-config-flags)
* [`shopify app config validate`](#shopify-app-config-validate)
* [`shopify app deploy`](#shopify-app-deploy)
* [`shopify app dev`](#shopify-app-dev)
* [`shopify app dev clean`](#shopify-app-dev-clean)
* [`shopify app env pull`](#shopify-app-env-pull)
* [`shopify app env show`](#shopify-app-env-show)
* [`shopify app execute`](#shopify-app-execute)
* [`shopify app function build`](#shopify-app-function-build)
* [`shopify app function info`](#shopify-app-function-info)
* [`shopify app function replay`](#shopify-app-function-replay)
* [`shopify app function run`](#shopify-app-function-run)
* [`shopify app function schema`](#shopify-app-function-schema)
* [`shopify app function typegen`](#shopify-app-function-typegen)
* [`shopify app generate extension`](#shopify-app-generate-extension)
* [`shopify app graphiql`](#shopify-app-graphiql)
* [`shopify app import custom-data-definitions`](#shopify-app-import-custom-data-definitions)
* [`shopify app import dashboard-extensions`](#shopify-app-import-dashboard-extensions)
* [`shopify app info`](#shopify-app-info)
* [`shopify app init`](#shopify-app-init)
* [`shopify app logs`](#shopify-app-logs)
* [`shopify app release --version <version>`](#shopify-app-release---version-version)
* [`shopify app security check`](#shopify-app-security-check)
* [`shopify app security clean`](#shopify-app-security-clean)
* [`shopify app security instructions`](#shopify-app-security-instructions)
* [`shopify app security record`](#shopify-app-security-record)
* [`shopify app security review`](#shopify-app-security-review)
* [`shopify app subscription-migrations cancel`](#shopify-app-subscription-migrations-cancel)
* [`shopify app subscription-migrations list`](#shopify-app-subscription-migrations-list)
* [`shopify app subscription-migrations schedule`](#shopify-app-subscription-migrations-schedule)
* [`shopify app subscription-migrations status`](#shopify-app-subscription-migrations-status)
* [`shopify app subscription-migrations unschedule`](#shopify-app-subscription-migrations-unschedule)
* [`shopify app versions list`](#shopify-app-versions-list)
* [`shopify app webhook trigger`](#shopify-app-webhook-trigger)
* [`shopify auth login`](#shopify-auth-login)
* [`shopify auth logout`](#shopify-auth-logout)
* [`shopify commands`](#shopify-commands)
* [`shopify config autocorrect off`](#shopify-config-autocorrect-off)
* [`shopify config autocorrect on`](#shopify-config-autocorrect-on)
* [`shopify config autocorrect status`](#shopify-config-autocorrect-status)
* [`shopify config autoupgrade off`](#shopify-config-autoupgrade-off)
* [`shopify config autoupgrade on`](#shopify-config-autoupgrade-on)
* [`shopify config autoupgrade status`](#shopify-config-autoupgrade-status)
* [`shopify doc fetch`](#shopify-doc-fetch)
* [`shopify doc search`](#shopify-doc-search)
* [`shopify help [command] [flags]`](#shopify-help-command-flags)
* [`shopify hydrogen build`](#shopify-hydrogen-build)
* [`shopify hydrogen check RESOURCE`](#shopify-hydrogen-check-resource)
* [`shopify hydrogen codegen`](#shopify-hydrogen-codegen)
* [`shopify hydrogen customer-account-push`](#shopify-hydrogen-customer-account-push)
* [`shopify hydrogen debug cpu`](#shopify-hydrogen-debug-cpu)
* [`shopify hydrogen deploy`](#shopify-hydrogen-deploy)
* [`shopify hydrogen dev`](#shopify-hydrogen-dev)
* [`shopify hydrogen env list`](#shopify-hydrogen-env-list)
* [`shopify hydrogen env pull`](#shopify-hydrogen-env-pull)
* [`shopify hydrogen env push`](#shopify-hydrogen-env-push)
* [`shopify hydrogen init`](#shopify-hydrogen-init)
* [`shopify hydrogen link`](#shopify-hydrogen-link)
* [`shopify hydrogen list`](#shopify-hydrogen-list)
* [`shopify hydrogen login`](#shopify-hydrogen-login)
* [`shopify hydrogen logout`](#shopify-hydrogen-logout)
* [`shopify hydrogen preview`](#shopify-hydrogen-preview)
* [`shopify hydrogen setup`](#shopify-hydrogen-setup)
* [`shopify hydrogen setup css [STRATEGY]`](#shopify-hydrogen-setup-css-strategy)
* [`shopify hydrogen setup markets [STRATEGY]`](#shopify-hydrogen-setup-markets-strategy)
* [`shopify hydrogen setup vite`](#shopify-hydrogen-setup-vite)
* [`shopify hydrogen shortcut`](#shopify-hydrogen-shortcut)
* [`shopify hydrogen unlink`](#shopify-hydrogen-unlink)
* [`shopify hydrogen upgrade`](#shopify-hydrogen-upgrade)
* [`shopify organization list`](#shopify-organization-list)
* [`shopify plugins add PLUGIN`](#shopify-plugins-add-plugin)
* [`shopify plugins:inspect PLUGIN...`](#shopify-pluginsinspect-plugin)
* [`shopify plugins install PLUGIN`](#shopify-plugins-install-plugin)
* [`shopify plugins link PATH`](#shopify-plugins-link-path)
* [`shopify plugins remove [PLUGIN]`](#shopify-plugins-remove-plugin)
* [`shopify plugins reset`](#shopify-plugins-reset)
* [`shopify plugins uninstall [PLUGIN]`](#shopify-plugins-uninstall-plugin)
* [`shopify plugins unlink [PLUGIN]`](#shopify-plugins-unlink-plugin)
* [`shopify plugins update`](#shopify-plugins-update)
* [`shopify search [query]`](#shopify-search-query)
* [`shopify store auth`](#shopify-store-auth)
* [`shopify store auth list`](#shopify-store-auth-list)
* [`shopify store bulk cancel`](#shopify-store-bulk-cancel)
* [`shopify store bulk execute`](#shopify-store-bulk-execute)
* [`shopify store bulk status`](#shopify-store-bulk-status)
* [`shopify store create dev`](#shopify-store-create-dev)
* [`shopify store create preview`](#shopify-store-create-preview)
* [`shopify store delete`](#shopify-store-delete)
* [`shopify store execute`](#shopify-store-execute)
* [`shopify store graphiql`](#shopify-store-graphiql)
* [`shopify store info`](#shopify-store-info)
* [`shopify store list`](#shopify-store-list)
* [`shopify store open`](#shopify-store-open)
* [`shopify theme check`](#shopify-theme-check)
* [`shopify theme console`](#shopify-theme-console)
* [`shopify theme delete`](#shopify-theme-delete)
* [`shopify theme dev`](#shopify-theme-dev)
* [`shopify theme duplicate`](#shopify-theme-duplicate)
* [`shopify theme info`](#shopify-theme-info)
* [`shopify theme init [name] [flags]`](#shopify-theme-init-name-flags)
* [`shopify theme language-server`](#shopify-theme-language-server)
* [`shopify theme list`](#shopify-theme-list)
* [`shopify theme metafields pull`](#shopify-theme-metafields-pull)
* [`shopify theme open`](#shopify-theme-open)
* [`shopify theme package`](#shopify-theme-package)
* [`shopify theme preview`](#shopify-theme-preview)
* [`shopify theme profile`](#shopify-theme-profile)
* [`shopify theme publish`](#shopify-theme-publish)
* [`shopify theme pull`](#shopify-theme-pull)
* [`shopify theme push`](#shopify-theme-push)
* [`shopify theme rename`](#shopify-theme-rename)
* [`shopify theme share`](#shopify-theme-share)
* [`shopify upgrade`](#shopify-upgrade)
* [`shopify version`](#shopify-version)

## `shopify app build`

Build the app, including extensions.

```
USAGE
  $ shopify app build [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--skip-dependencies-installation] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --skip-dependencies-installation
      Skips the installation of dependencies. Deprecated, use workspaces instead.
      [env: SHOPIFY_FLAG_SKIP_DEPENDENCIES_INSTALLATION]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Build the app, including extensions.

  This command executes the build script specified in the element's TOML file. You can specify a custom script in the
  file. To learn about configuration files in Shopify apps, refer to "App configuration"
  (https://shopify.dev/docs/apps/tools/cli/configuration).

  If you're building a "theme app extension" (https://shopify.dev/docs/apps/online-store/theme-app-extensions), then
  running the `build` command runs "Theme Check" (https://shopify.dev/docs/themes/tools/theme-check) against your
  extension to ensure that it's valid.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppBuildResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      }
    },
    "required": [
      "status"
    ],
    "additionalProperties": false,
    "title": "AppBuildResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app bulk cancel`

Cancel a bulk operation.

```
USAGE
  $ shopify app bulk cancel --id <value> [--auth-alias <value>] [--client-id <value> | -c <value>] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [-s <value>] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      The store domain. Must be an existing dev store.
      [env: SHOPIFY_FLAG_STORE]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --id=<value>
      (required) The bulk operation ID to cancel (numeric ID or full GID).
      [env: SHOPIFY_FLAG_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Cancel a bulk operation.

  Cancels a running bulk operation by ID.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `CancelBulkOperationResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "storeDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ]
      },
      "apiVersion": {
        "type": [
          "string",
          "null"
        ],
        "description": "The API version selected for the request."
      },
      "status": {
        "type": "string",
        "const": "success"
      },
      "operation": {
        "$ref": "#/definitions/BulkOperation"
      }
    },
    "required": [
      "storeDomain",
      "apiVersion",
      "status",
      "operation"
    ],
    "additionalProperties": false,
    "title": "CancelBulkOperationResult",
    "definitions": {
      "BulkOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/BulkOperation\\/[^/]+$",
            "description": "The Shopify global ID of a bulk operation."
          },
          "type": {
            "type": "string"
          },
          "status": {
            "type": "string"
          },
          "errorCode": {
            "type": [
              "string",
              "null"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "completedAt": {
            "anyOf": [
              {
                "$ref": "#/definitions/BulkOperation/properties/createdAt"
              },
              {
                "type": "null"
              }
            ],
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "objectCount": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "A nonnegative decimal count, without loss of integer precision."
          },
          "url": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "partialDataUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "type",
          "status",
          "errorCode",
          "createdAt",
          "completedAt",
          "objectCount",
          "url",
          "partialDataUrl"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app bulk execute`

Execute bulk operations.

```
USAGE
  $ shopify app bulk execute [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--output-file <value> --watch] [--path <value>] [-q <value>] [--query-file <value>]
    [--reset | ] [-s <value>] [--variable-file <value> | -v <value>...] [--verbose] [--version <value>]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -q, --query=<value>
      The GraphQL query or mutation to run as a bulk operation.
      [env: SHOPIFY_FLAG_QUERY]

  -s, --store=<value>
      The store domain. Must be an existing dev store.
      [env: SHOPIFY_FLAG_STORE]

  -v, --variables=<value>...
      The values for any GraphQL variables in your mutation, in JSON format. Can be specified multiple times.
      [env: SHOPIFY_FLAG_VARIABLES]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --output-file=<value>
      The file path where results should be written if --watch is specified. If not specified, results will be written to
      STDOUT.
      [env: SHOPIFY_FLAG_OUTPUT_FILE]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --query-file=<value>
      Path to a file containing the GraphQL query or mutation. Can't be used with --query.
      [env: SHOPIFY_FLAG_QUERY_FILE]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --variable-file=<value>
      Path to a file containing GraphQL variables in JSONL format (one JSON object per line). Can't be used with
      --variables.
      [env: SHOPIFY_FLAG_VARIABLE_FILE]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --version=<value>
      The API version to use for the bulk operation. If not specified, uses the latest stable version.
      [env: SHOPIFY_FLAG_VERSION]

  --watch
      Wait for bulk operation results before exiting. Defaults to false.
      [env: SHOPIFY_FLAG_WATCH]

DESCRIPTION
  Execute bulk operations.

  Executes an Admin API GraphQL query or mutation on the specified store, as a bulk operation. Mutations are only
  allowed on dev stores.

  Bulk operations allow you to process large amounts of data asynchronously. Learn more about "bulk query operations"
  (https://shopify.dev/docs/api/usage/bulk-operations/queries) and "bulk mutation operations"
  (https://shopify.dev/docs/api/usage/bulk-operations/imports).

  Use "`bulk status`" (https://shopify.dev/docs/api/shopify-cli/app/app-bulk-status) to check the status of your bulk
  operations.

  With `--watch`, completed results are written as JSONL to stdout or `--output-file`. With `--json`, stdout contains
  one result object with operation details and downloaded JSONL in `resultsJsonl`. With `--json --output-file`, stdout
  contains only an absolute file receipt with `path` and `format`.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ExecuteBulkOperationResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ExecuteBulkOperationResult"
      },
      {
        "$ref": "#/definitions/BulkOperationFile"
      }
    ],
    "title": "ExecuteBulkOperationResult",
    "definitions": {
      "BulkOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/BulkOperation\\/[^/]+$",
            "description": "The Shopify global ID of a bulk operation."
          },
          "type": {
            "type": "string"
          },
          "status": {
            "type": "string"
          },
          "errorCode": {
            "type": [
              "string",
              "null"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "completedAt": {
            "anyOf": [
              {
                "$ref": "#/definitions/BulkOperation/properties/createdAt"
              },
              {
                "type": "null"
              }
            ],
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "objectCount": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "A nonnegative decimal count, without loss of integer precision."
          },
          "url": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "partialDataUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "type",
          "status",
          "errorCode",
          "createdAt",
          "completedAt",
          "objectCount",
          "url",
          "partialDataUrl"
        ],
        "additionalProperties": false
      },
      "ExecuteBulkOperationResult": {
        "type": "object",
        "properties": {
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "apiVersion": {
            "type": [
              "string",
              "null"
            ],
            "description": "The API version selected for the request."
          },
          "status": {
            "type": "string",
            "enum": [
              "success",
              "partial",
              "cancelled"
            ]
          },
          "reason": {
            "type": "string",
            "const": "watch-aborted"
          },
          "operation": {
            "$ref": "#/definitions/BulkOperation"
          },
          "resultsJsonl": {
            "type": "string",
            "description": "Downloaded results in their native JSONL format."
          }
        },
        "required": [
          "storeDomain",
          "apiVersion",
          "status",
          "operation"
        ],
        "additionalProperties": false
      },
      "BulkOperationFile": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "The absolute path of the downloaded results file."
          },
          "format": {
            "type": "string",
            "const": "jsonl"
          }
        },
        "required": [
          "path",
          "format"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app bulk status`

Check the status of bulk operations.

```
USAGE
  $ shopify app bulk status [--auth-alias <value>] [--client-id <value> | -c <value>] [--id <value>] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [-s <value>] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      The store domain. Must be an existing dev store.
      [env: SHOPIFY_FLAG_STORE]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --id=<value>
      The bulk operation ID (numeric ID or full GID). If not provided, lists all bulk operations belonging to this app on
      this store in the last 7 days.
      [env: SHOPIFY_FLAG_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Check the status of bulk operations.

  Check the status of a specific bulk operation by ID, or list all bulk operations belonging to this app on this store
  in the last 7 days.

  Bulk operations allow you to process large amounts of data asynchronously. Learn more about "bulk query operations"
  (https://shopify.dev/docs/api/usage/bulk-operations/queries) and "bulk mutation operations"
  (https://shopify.dev/docs/api/usage/bulk-operations/imports).

  Use "`bulk execute`" (https://shopify.dev/docs/api/shopify-cli/app/app-bulk-execute) to start a new bulk operation.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `BulkOperationStatusResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/GetBulkOperationStatusResult"
      },
      {
        "$ref": "#/definitions/ListBulkOperationsResult"
      }
    ],
    "title": "BulkOperationStatusResult",
    "definitions": {
      "GetBulkOperationStatusResult": {
        "type": "object",
        "properties": {
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "apiVersion": {
            "type": [
              "string",
              "null"
            ],
            "description": "The API version selected for the request."
          },
          "operationGid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/BulkOperation\\/[^/]+$",
            "description": "The Shopify global ID of a bulk operation."
          },
          "operation": {
            "anyOf": [
              {
                "$ref": "#/definitions/BulkOperation"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "storeDomain",
          "apiVersion",
          "operationGid",
          "operation"
        ],
        "additionalProperties": false
      },
      "ListBulkOperationsResult": {
        "type": "object",
        "properties": {
          "storeDomain": {
            "$ref": "#/definitions/GetBulkOperationStatusResult/properties/storeDomain"
          },
          "apiVersion": {
            "$ref": "#/definitions/GetBulkOperationStatusResult/properties/apiVersion"
          },
          "operations": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ListedBulkOperation"
            }
          },
          "pageInfo": {
            "type": "object",
            "properties": {
              "hasNextPage": {
                "type": [
                  "boolean",
                  "null"
                ],
                "description": "Unknown when the API result reaches the fetch limit."
              }
            },
            "required": [
              "hasNextPage"
            ],
            "additionalProperties": false
          }
        },
        "required": [
          "storeDomain",
          "apiVersion",
          "operations",
          "pageInfo"
        ],
        "additionalProperties": false
      },
      "BulkOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "$ref": "#/definitions/GetBulkOperationStatusResult/properties/operationGid"
          },
          "type": {
            "type": "string"
          },
          "status": {
            "type": "string"
          },
          "errorCode": {
            "type": [
              "string",
              "null"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "completedAt": {
            "anyOf": [
              {
                "$ref": "#/definitions/BulkOperation/properties/createdAt"
              },
              {
                "type": "null"
              }
            ],
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "objectCount": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "A nonnegative decimal count, without loss of integer precision."
          },
          "url": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "partialDataUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "type",
          "status",
          "errorCode",
          "createdAt",
          "completedAt",
          "objectCount",
          "url",
          "partialDataUrl"
        ],
        "additionalProperties": false
      },
      "ListedBulkOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "$ref": "#/definitions/GetBulkOperationStatusResult/properties/operationGid"
          },
          "status": {
            "$ref": "#/definitions/BulkOperation/properties/status"
          },
          "errorCode": {
            "$ref": "#/definitions/BulkOperation/properties/errorCode"
          },
          "createdAt": {
            "$ref": "#/definitions/BulkOperation/properties/createdAt"
          },
          "completedAt": {
            "$ref": "#/definitions/BulkOperation/properties/completedAt"
          },
          "objectCount": {
            "$ref": "#/definitions/BulkOperation/properties/objectCount"
          },
          "url": {
            "$ref": "#/definitions/BulkOperation/properties/url"
          },
          "partialDataUrl": {
            "$ref": "#/definitions/BulkOperation/properties/partialDataUrl"
          }
        },
        "required": [
          "gid",
          "status",
          "errorCode",
          "createdAt",
          "completedAt",
          "objectCount",
          "url",
          "partialDataUrl"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app config link`

Fetch your app configuration from the Developer Dashboard.

```
USAGE
  $ shopify app config link [--auth-alias <value>] [--client-id <value>] [--force [--file-name <value> | -c <value>]]
    [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the local app configuration to read and overwrite. Use --file-name instead when specifying --client-id.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of the remote app to link. Use --file-name to specify the destination configuration file. Required if
      non interactive.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --file-name=<value>
      The name of the app configuration file to create or overwrite. Requires --force to overwrite an existing file.
      [env: SHOPIFY_FLAG_APP_CONFIG_FILE_NAME]

  --force
      Overwrite an existing configuration file without prompting.
      [env: SHOPIFY_FLAG_FORCE]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Fetch your app configuration from the Developer Dashboard.

  Pulls app configuration from the Developer Dashboard and creates or overwrites a configuration file. You can create a
  new app with this command to start with a default configuration file.

  For more information on the format of the created TOML configuration file, refer to the "App configuration"
  (https://shopify.dev/docs/apps/tools/cli/configuration) page.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppConfigLinkResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "path": {
        "type": "string"
      },
      "app": {
        "$ref": "#/definitions/LinkedApp"
      }
    },
    "required": [
      "path",
      "app"
    ],
    "additionalProperties": false,
    "title": "AppConfigLinkResult",
    "definitions": {
      "LinkedApp": {
        "type": "object",
        "properties": {
          "id": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The upstream non-GID app identifier, or null when the platform supplies a GID."
          },
          "gid": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^gid:\\/\\/shopify\\/App\\/[^\\s/]+$"
              },
              {
                "type": "null"
              }
            ],
            "description": "The Shopify App GID, or null when the platform supplies another identifier."
          },
          "name": {
            "type": "string"
          },
          "clientId": {
            "type": "string",
            "minLength": 1,
            "description": "The public OAuth client identifier."
          },
          "organizationId": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The upstream non-GID organization identifier, or null when unavailable."
          },
          "organizationGid": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^gid:\\/\\/shopify\\/Organization\\/[^\\s/]+$"
              },
              {
                "type": "null"
              }
            ],
            "description": "The Shopify Organization GID, or null when unavailable."
          }
        },
        "required": [
          "id",
          "gid",
          "name",
          "clientId",
          "organizationId",
          "organizationGid"
        ],
        "additionalProperties": false,
        "description": "The linked app identity. Read the file at path for its configuration."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app config pull`

Refresh an already-linked app configuration without prompts.

```
USAGE
  $ shopify app config pull [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Refresh an already-linked app configuration without prompts.

  Pulls the latest configuration from the already-linked Shopify app and updates the selected configuration file.

  This command reuses the existing linked app and organization and skips all interactive prompts. Use `--config` to
  target a specific configuration file, or omit it to use the default one.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppConfigPullResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "path": {
        "type": "string"
      },
      "app": {
        "$ref": "#/definitions/LinkedApp"
      }
    },
    "required": [
      "path",
      "app"
    ],
    "additionalProperties": false,
    "title": "AppConfigPullResult",
    "definitions": {
      "LinkedApp": {
        "type": "object",
        "properties": {
          "id": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The upstream non-GID app identifier, or null when the platform supplies a GID."
          },
          "gid": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^gid:\\/\\/shopify\\/App\\/[^\\s/]+$"
              },
              {
                "type": "null"
              }
            ],
            "description": "The Shopify App GID, or null when the platform supplies another identifier."
          },
          "name": {
            "type": "string"
          },
          "clientId": {
            "type": "string",
            "minLength": 1,
            "description": "The public OAuth client identifier."
          },
          "organizationId": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The upstream non-GID organization identifier, or null when unavailable."
          },
          "organizationGid": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^gid:\\/\\/shopify\\/Organization\\/[^\\s/]+$"
              },
              {
                "type": "null"
              }
            ],
            "description": "The Shopify Organization GID, or null when unavailable."
          }
        },
        "required": [
          "id",
          "gid",
          "name",
          "clientId",
          "organizationId",
          "organizationGid"
        ],
        "additionalProperties": false,
        "description": "The linked app identity. Read the file at path for its configuration."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app config use [config] [flags]`

Activate an app configuration.

```
USAGE
  $ shopify app config use [config] [flags]

ARGUMENTS
  [CONFIG]  The name of the app configuration. Can be 'shopify.app.staging.toml' or simply 'staging'.

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Activate an app configuration.

  Sets default configuration when you run app-related CLI commands. If you omit the `config-name` parameter, then you'll
  be prompted to choose from the configuration files in your project.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppConfigUseResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "changed": {
        "type": "boolean",
        "description": "Whether the preferred configuration changed."
      },
      "path": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ],
        "description": "The preferred configuration file, or null after clearing the preference."
      },
      "clientId": {
        "anyOf": [
          {
            "type": "string",
            "minLength": 1
          },
          {
            "type": "null"
          }
        ],
        "description": "The public OAuth client identifier, or null after clearing the preference."
      }
    },
    "required": [
      "status",
      "changed",
      "path",
      "clientId"
    ],
    "additionalProperties": false,
    "title": "AppConfigUseResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app config validate`

Validate your app configuration and extensions.

```
USAGE
  $ shopify app config validate [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Validate your app configuration and extensions.

  Validates the selected app configuration file and all extension configurations against their schemas and reports any
  errors found.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppConfigValidateResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "path": {
        "type": "string"
      },
      "valid": {
        "type": "boolean"
      },
      "issues": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/ValidationIssue"
        }
      }
    },
    "required": [
      "path",
      "valid",
      "issues"
    ],
    "additionalProperties": false,
    "title": "AppConfigValidateResult",
    "definitions": {
      "ValidationIssue": {
        "type": "object",
        "properties": {
          "filePath": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "null"
              }
            ]
          },
          "message": {
            "type": "string"
          },
          "fieldPath": {
            "anyOf": [
              {
                "type": "array",
                "items": {
                  "anyOf": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "integer",
                      "minimum": 0
                    }
                  ]
                }
              },
              {
                "type": "null"
              }
            ]
          },
          "code": {
            "type": [
              "string",
              "null"
            ],
            "description": "The upstream validation code, or null when unavailable."
          }
        },
        "required": [
          "filePath",
          "message",
          "fieldPath",
          "code"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app deploy`

Deploy your Shopify app.

```
USAGE
  $ shopify app deploy [--auth-alias <value>] [--client-id <value>] [-j] [--json-schema] [--message <value>]
    [--no-build] [--no-color] [--no-input] [--no-release | --allow-updates | --allow-deletes] [--path <value>] [--reset
    | -c <value>] [--source-control-url <value>] [--verbose] [--version <value>]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --allow-deletes
      Allows removing extensions and configuration without requiring user confirmation. For CI/CD environments, the
      recommended flag is --allow-updates. In non-interactive environments, provide this flag, --allow-updates, or
      --no-release.
      [env: SHOPIFY_FLAG_ALLOW_DELETES]

  --allow-updates
      Allows adding and updating extensions and configuration without requiring user confirmation. Recommended option for
      CI/CD environments. In non-interactive environments, provide this flag, --allow-deletes, or --no-release.
      [env: SHOPIFY_FLAG_ALLOW_UPDATES]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app. Use with --config to deploy that configuration to a different app than the one it is
      linked to.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --message=<value>
      Optional message that will be associated with this version. This is for internal use only and won't be available
      externally.
      [env: SHOPIFY_FLAG_MESSAGE]

  --no-build
      Use with caution: Skips building any elements of the app that require building. You should ensure your app has been
      prepared in advance, such as by running `shopify app build` or by caching build artifacts.
      [env: SHOPIFY_FLAG_NO_BUILD]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --no-release
      Creates a version but doesn't release it - it's not made available to merchants. With this flag, a user confirmation
      is not required. In non-interactive environments, provide this flag, --allow-updates, or --allow-deletes.
      [env: SHOPIFY_FLAG_NO_RELEASE]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --source-control-url=<value>
      URL associated with the new app version.
      [env: SHOPIFY_FLAG_SOURCE_CONTROL_URL]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --version=<value>
      Optional version tag that will be associated with this app version. If not provided, an auto-generated identifier
      will be generated for this app version.
      [env: SHOPIFY_FLAG_VERSION]

DESCRIPTION
  Deploy your Shopify app.

  "Builds the app" (https://shopify.dev/docs/api/shopify-cli/app/app-build), then deploys your app configuration and
  extensions.

  This command creates an app version, which is a snapshot of your app configuration and all extensions. This version is
  then released to users.

  This command doesn't deploy your "web app" (https://shopify.dev/docs/apps/tools/cli/structure#web-components). You
  need to "deploy your web app" (https://shopify.dev/docs/apps/deployment/web) to your own hosting solution.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppDeployResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "app": {
            "$ref": "#/definitions/App"
          },
          "deployment": {
            "$ref": "#/definitions/AppDeployment"
          }
        },
        "required": [
          "status",
          "app",
          "deployment"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "partial"
          },
          "app": {
            "$ref": "#/definitions/App"
          },
          "deployment": {
            "type": "object",
            "properties": {
              "released": {
                "type": "boolean",
                "const": false
              },
              "version": {
                "$ref": "#/definitions/AppDeploymentVersion"
              }
            },
            "required": [
              "released",
              "version"
            ],
            "additionalProperties": false
          },
          "errors": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/JsonAbortError"
            },
            "minItems": 1
          }
        },
        "required": [
          "status",
          "app",
          "deployment",
          "errors"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "cancelled"
          }
        },
        "required": [
          "status"
        ],
        "additionalProperties": false
      }
    ],
    "title": "AppDeployResult",
    "definitions": {
      "JsonAbortError": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "abort"
          },
          "message": {
            "type": "string"
          },
          "code": {
            "type": "string",
            "minLength": 1,
            "description": "A stable error code, included only when known."
          },
          "tryMessage": {
            "type": "string"
          },
          "nextSteps": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "customSections": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "title": {
                  "type": "string"
                },
                "body": {
                  "anyOf": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "array",
                      "items": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    }
                  ]
                }
              },
              "required": [
                "body"
              ],
              "additionalProperties": false
            }
          },
          "details": {
            "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
          }
        },
        "required": [
          "type",
          "message"
        ],
        "additionalProperties": false
      },
      "App": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "clientId": {
            "type": "string",
            "minLength": 1,
            "description": "The client ID of the app receiving the deployment."
          }
        },
        "required": [
          "name",
          "clientId"
        ],
        "additionalProperties": false
      },
      "AppDeployment": {
        "type": "object",
        "properties": {
          "released": {
            "type": "boolean",
            "description": "Whether this command released the version to users."
          },
          "version": {
            "$ref": "#/definitions/AppDeploymentVersion"
          }
        },
        "required": [
          "released",
          "version"
        ],
        "additionalProperties": false
      },
      "AppDeploymentVersion": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/Version\\/\\d+$",
            "description": "The Shopify app version GID."
          },
          "name": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The version tag, or null when no tag is available."
          },
          "message": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The version message, or null when no message is available."
          },
          "url": {
            "type": "string",
            "format": "uri",
            "description": "The Developer Dashboard URL for this version."
          }
        },
        "required": [
          "gid",
          "name",
          "message",
          "url"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app dev`

Run the app.

```
USAGE
  $ shopify app dev [--auth-alias <value>] [--checkout-cart-url <value>] [--client-id <value>]
    [--install-mkcert --use-localhost] [-j] [--json-schema] [--localhost-port <value>] [--no-color] [--no-input]
    [--no-update] [--notify <value>] [--path <value>] [--reset | -c <value>] [--skip-dependencies-installation] [-s
    <value>] [--store-password <value>] [--subscription-product-url <value>] [-t <value>] [--theme-app-extension-port
    <value>] [--tunnel-url <value> | ] [--unsafe-validation] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. Must be an existing development or Shopify Plus sandbox store.
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the theme app extension host theme.
      [env: SHOPIFY_FLAG_THEME]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --checkout-cart-url=<value>
      Resource URL for checkout UI extension. Format: "/cart/{productVariantID}:{productQuantity}"
      [env: SHOPIFY_FLAG_CHECKOUT_CART_URL]

  --client-id=<value>
      The Client ID of your app. Use with --config to run dev with that configuration for a different app than the one it
      is linked to.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --install-mkcert
      Install and use mkcert to generate localhost certificates when --use-localhost is enabled without prompting.
      [env: SHOPIFY_FLAG_INSTALL_MKCERT]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --localhost-port=<value>
      Port to use for localhost. Must be between 1 and 65535.
      [env: SHOPIFY_FLAG_LOCALHOST_PORT]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --no-update
      Uses the app URL from the toml file instead an autogenerated URL for dev.
      [env: SHOPIFY_FLAG_NO_UPDATE]

  --notify=<value>
      The file path or URL. The file path is to a file that you want updated on idle. The URL path is where you want a
      webhook posted to report on file changes.
      [env: SHOPIFY_FLAG_NOTIFY]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --skip-dependencies-installation
      Skips the installation of dependencies. Deprecated, use workspaces instead.
      [env: SHOPIFY_FLAG_SKIP_DEPENDENCIES_INSTALLATION]

  --store-password=<value>
      The password for storefronts with password protection.
      [env: SHOPIFY_FLAG_STORE_PASSWORD]

  --subscription-product-url=<value>
      Resource URL for subscription UI extension. Format: "/products/{productId}"
      [env: SHOPIFY_FLAG_SUBSCRIPTION_PRODUCT_URL]

  --theme-app-extension-port=<value>
      Local port of the theme app extension development server. Must be between 1 and 65535.
      [env: SHOPIFY_FLAG_THEME_APP_EXTENSION_PORT]

  --tunnel-url=<value>
      Use a custom tunnel, it must be running before executing dev. Format: "https://my-tunnel-url:port".
      [env: SHOPIFY_FLAG_TUNNEL_URL]

  --unsafe-validation
      Allow app dev to continue with warnings for eligible app version validation failures.
      [env: SHOPIFY_FLAG_UNSAFE_VALIDATION]

  --use-localhost
      Service entry point will listen to localhost. A tunnel won't be used. Will work for testing many app features, but
      not those that directly invoke your app (E.g: Webhooks)
      [env: SHOPIFY_FLAG_USE_LOCALHOST]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Run the app.

  Builds and previews your app on a dev store, and watches for changes. "Read more about testing apps locally"
  (https://shopify.dev/docs/apps/build/cli-for-apps/test-apps-locally).

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `DevInstanceLogEntry` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "timestamp": {
        "$ref": "#/definitions/DevInstance/properties/startedAt"
      },
      "source": {
        "type": "string",
        "description": "What produced the line, for example a process prefix like web or extensions, when needed."
      },
      "level": {
        "type": "string",
        "enum": [
          "debug",
          "info",
          "warning",
          "error"
        ]
      },
      "message": {
        "type": "string"
      }
    },
    "required": [
      "timestamp",
      "message"
    ],
    "additionalProperties": false,
    "title": "DevInstanceLogEntry",
    "definitions": {
      "DevInstance": {
        "type": "object",
        "properties": {
          "schemaVersion": {
            "type": "number",
            "const": 1
          },
          "sessionId": {
            "type": "string"
          },
          "command": {
            "type": "string",
            "const": "app dev"
          },
          "key": {
            "type": "string"
          },
          "pid": {
            "type": "integer",
            "exclusiveMinimum": 0
          },
          "status": {
            "type": "string",
            "enum": [
              "starting",
              "running"
            ]
          },
          "startedAt": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "updatedAt": {
            "$ref": "#/definitions/DevInstance/properties/startedAt"
          },
          "directory": {
            "type": "string"
          },
          "logFile": {
            "type": "string"
          },
          "details": {
            "type": "object",
            "properties": {
              "configPath": {
                "type": "string"
              },
              "appName": {
                "type": "string"
              },
              "clientId": {
                "type": "string"
              },
              "storeFqdn": {
                "type": "string"
              },
              "previewUrl": {
                "type": "string"
              },
              "graphiqlUrl": {
                "type": "string"
              },
              "appUrl": {
                "type": "string"
              },
              "localUrl": {
                "type": "string"
              },
              "preview": {
                "$ref": "#/definitions/DevPreview",
                "description": "The CLI-reported preview state in the instance file; this is not a health check."
              }
            },
            "required": [
              "configPath",
              "appName",
              "clientId"
            ],
            "additionalProperties": false
          }
        },
        "required": [
          "schemaVersion",
          "sessionId",
          "command",
          "pid",
          "status",
          "startedAt",
          "updatedAt",
          "directory",
          "logFile",
          "details"
        ],
        "additionalProperties": false,
        "description": "The instance JSON file under .shopify/dev/. This object is not emitted to stdout."
      },
      "DevPreview": {
        "type": "object",
        "properties": {
          "state": {
            "type": "string",
            "enum": [
              "starting",
              "updating",
              "ready",
              "error"
            ]
          },
          "message": {
            "type": [
              "string",
              "null"
            ]
          },
          "errors": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "state",
          "message",
          "errors"
        ],
        "additionalProperties": false,
        "description": "The CLI-reported preview state in the instance file; this is not a health check."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app dev clean`

Cleans up the dev preview from the selected store.

```
USAGE
  $ shopify app dev clean [--auth-alias <value>] [--client-id <value>] [-j] [--json-schema] [--no-color]
    [--no-input] [--path <value>] [--reset | -c <value>] [-s <value>] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. Must be an existing development store.
      [env: SHOPIFY_FLAG_STORE]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app. Use with --config to clean up the dev preview for a different app than the one it is
      linked to.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Cleans up the dev preview from the selected store.

  Stop the dev preview that was started with `shopify app dev`.

  It restores the app's active version to the selected development store.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppDevCleanResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "app": {
        "$ref": "#/definitions/AppDevCleanApp"
      },
      "storeDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ],
        "description": "The canonical *.myshopify.com hostname, or null when unknown."
      }
    },
    "required": [
      "status",
      "app",
      "storeDomain"
    ],
    "additionalProperties": false,
    "title": "AppDevCleanResult",
    "definitions": {
      "AppDevCleanApp": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "clientId": {
            "type": "string",
            "minLength": 1
          }
        },
        "required": [
          "name",
          "clientId"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app env pull`

Pull app and extensions environment variables.

```
USAGE
  $ shopify app env pull [--auth-alias <value>] [--client-id <value> | -c <value>] [--env-file <value>] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --env-file=<value>
      Specify an environment file to update if the update flag is set
      [env: SHOPIFY_FLAG_ENV_FILE]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Pull app and extensions environment variables.

  Creates or updates an `.env` files that contains app and app extension environment variables.

  When an existing `.env` file is updated, changes to the variables are displayed in the terminal output. Existing
  variables and commented variables are preserved.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppEnvPullResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "path": {
        "type": "string",
        "description": "The absolute native dotenv file path."
      },
      "status": {
        "type": "string",
        "const": "success"
      },
      "changed": {
        "type": "boolean",
        "description": "Whether the dotenv file was created or updated."
      },
      "variables": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/AppEnvironmentVariable"
        },
        "description": "The known app variables, not unrelated local variables."
      },
      "content": {
        "type": "string",
        "description": "The complete native dotenv content, preserving existing variables and comments."
      }
    },
    "required": [
      "path",
      "status",
      "changed",
      "variables",
      "content"
    ],
    "additionalProperties": false,
    "title": "AppEnvPullResult",
    "definitions": {
      "AppEnvironmentVariable": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1,
            "description": "The environment variable name with its original spelling."
          },
          "value": {
            "type": "string",
            "description": "The value, included only when known."
          },
          "isSecret": {
            "type": "boolean",
            "description": "Whether the value is secret, included only when known."
          },
          "id": {
            "type": "string",
            "minLength": 1,
            "description": "The upstream variable identifier, included only when known."
          },
          "readOnly": {
            "type": "boolean",
            "description": "Whether the variable is read-only, included only when known."
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app env show`

Display app and extensions environment variables.

```
USAGE
  $ shopify app env show [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Display app and extensions environment variables.

  Displays environment variables that can be used to deploy apps and app extensions.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppEnvShowResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "variables": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/AppEnvironmentVariable"
        }
      }
    },
    "required": [
      "variables"
    ],
    "additionalProperties": false,
    "title": "AppEnvShowResult",
    "definitions": {
      "AppEnvironmentVariable": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1,
            "description": "The environment variable name with its original spelling."
          },
          "value": {
            "type": "string",
            "description": "The value, included only when known."
          },
          "isSecret": {
            "type": "boolean",
            "description": "Whether the value is secret, included only when known."
          },
          "id": {
            "type": "string",
            "minLength": 1,
            "description": "The upstream variable identifier, included only when known."
          },
          "readOnly": {
            "type": "boolean",
            "description": "Whether the variable is read-only, included only when known."
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app execute`

Execute GraphQL queries and mutations.

```
USAGE
  $ shopify app execute [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--output-file <value>] [--path <value>] [-q <value>] [--query-file <value>] [--reset | ]
    [-s <value>] [--variable-file <value> | -v <value>] [--verbose] [--version <value>]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -q, --query=<value>
      The GraphQL query or mutation, as a string.
      [env: SHOPIFY_FLAG_QUERY]

  -s, --store=<value>
      The myshopify.com domain of the store to execute against. The app must be installed on the store. If not specified,
      you will be prompted to select a store.
      [env: SHOPIFY_FLAG_STORE]

  -v, --variables=<value>
      The values for any GraphQL variables in your query or mutation, in JSON format.
      [env: SHOPIFY_FLAG_VARIABLES]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --output-file=<value>
      The file name where results should be written, instead of STDOUT.
      [env: SHOPIFY_FLAG_OUTPUT_FILE]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --query-file=<value>
      Path to a file containing the GraphQL query or mutation. Can't be used with --query.
      [env: SHOPIFY_FLAG_QUERY_FILE]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --variable-file=<value>
      Path to a file containing GraphQL variables in JSON format. Can't be used with --variables.
      [env: SHOPIFY_FLAG_VARIABLE_FILE]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --version=<value>
      The API version to use for the query or mutation. Defaults to the latest stable version.
      [env: SHOPIFY_FLAG_VERSION]

DESCRIPTION
  Execute GraphQL queries and mutations.

  Executes an Admin API GraphQL query or mutation on the specified store. Mutations are only allowed on dev stores.

  For operations that process large amounts of data, use "`bulk execute`"
  (https://shopify.dev/docs/api/shopify-cli/app/app-bulk-execute) instead.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppExecuteResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/AppExecuteGraphQLResult"
      },
      {
        "$ref": "#/definitions/AppExecuteFileReceipt"
      }
    ],
    "title": "AppExecuteResult",
    "definitions": {
      "AppExecuteGraphQLResult": {
        "type": "object",
        "properties": {
          "data": {
            "anyOf": [
              {
                "allOf": [
                  {},
                  {
                    "type": "object",
                    "additionalProperties": {}
                  }
                ]
              },
              {
                "type": "null"
              }
            ],
            "description": "Native GraphQL query data, preserving fields and aliases."
          },
          "extensions": {
            "$ref": "#/definitions/AppExecuteGraphQLResult/properties/data/anyOf/0",
            "description": "Native GraphQL response extensions, when supplied."
          }
        },
        "required": [
          "data"
        ],
        "additionalProperties": false
      },
      "AppExecuteFileReceipt": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "format": {
            "type": "string",
            "const": "json"
          }
        },
        "required": [
          "path",
          "format"
        ],
        "additionalProperties": false,
        "description": "Receipt for a written JSON file containing the GraphQL result, including data and optional extensions."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app function build`

Compile a function to wasm.

```
USAGE
  $ shopify app function build [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your function directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Compile a function to wasm.

  Compiles the function in your current directory to WebAssembly (Wasm) for testing purposes.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `FunctionBuildResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "function": {
        "$ref": "#/definitions/FunctionBuild"
      }
    },
    "required": [
      "status",
      "function"
    ],
    "additionalProperties": false,
    "title": "FunctionBuildResult",
    "definitions": {
      "FunctionBuild": {
        "type": "object",
        "properties": {
          "handle": {
            "type": [
              "string",
              "null"
            ],
            "description": "Null when the extension does not configure a handle."
          },
          "name": {
            "type": "string"
          },
          "directory": {
            "type": "string",
            "pattern": "^(?:\\/|[a-zA-Z]:[\\\\/]|\\\\\\\\)",
            "description": "An absolute native filesystem path."
          },
          "wasmPath": {
            "anyOf": [
              {
                "$ref": "#/definitions/FunctionBuild/properties/directory"
              },
              {
                "type": "null"
              }
            ],
            "description": "The built Wasm file, or null when the build produced no file."
          }
        },
        "required": [
          "handle",
          "name",
          "directory",
          "wasmPath"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app function info`

Print basic information about your function.

```
USAGE
  $ shopify app function info [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your function directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Print basic information about your function.

  The information returned includes the following:

  - The function handle
  - The function name
  - The function API version
  - The targeting configuration
  - The schema path
  - The WASM path
  - The function runner path

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `FunctionInfoResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "function": {
        "$ref": "#/definitions/FunctionInfo"
      }
    },
    "required": [
      "function"
    ],
    "additionalProperties": false,
    "title": "FunctionInfoResult",
    "definitions": {
      "FunctionInfo": {
        "type": "object",
        "properties": {
          "handle": {
            "type": [
              "string",
              "null"
            ],
            "description": "Null when the extension does not configure a handle."
          },
          "name": {
            "type": "string"
          },
          "apiVersion": {
            "type": [
              "string",
              "null"
            ],
            "description": "The configured API version, or null when unavailable."
          },
          "directory": {
            "type": "string",
            "pattern": "^(?:\\/|[a-zA-Z]:[\\\\/]|\\\\\\\\)",
            "description": "An absolute native filesystem path."
          },
          "targets": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/FunctionTarget"
            },
            "description": "All configured targets; empty when none are configured."
          },
          "schemaPath": {
            "anyOf": [
              {
                "$ref": "#/definitions/FunctionInfo/properties/directory"
              },
              {
                "type": "null"
              }
            ],
            "description": "Null when a GraphQL schema is unavailable."
          },
          "wasmPath": {
            "$ref": "#/definitions/FunctionInfo/properties/directory"
          },
          "functionRunnerPath": {
            "$ref": "#/definitions/FunctionInfo/properties/directory"
          }
        },
        "required": [
          "handle",
          "name",
          "apiVersion",
          "directory",
          "targets",
          "schemaPath",
          "wasmPath",
          "functionRunnerPath"
        ],
        "additionalProperties": false
      },
      "FunctionTarget": {
        "type": "object",
        "properties": {
          "target": {
            "type": "string",
            "minLength": 1
          },
          "inputQueryPath": {
            "anyOf": [
              {
                "$ref": "#/definitions/FunctionInfo/properties/directory"
              },
              {
                "type": "null"
              }
            ],
            "description": "Null when no input query is configured."
          },
          "export": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "Null when no WebAssembly export is configured."
          }
        },
        "required": [
          "target",
          "inputQueryPath",
          "export"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app function replay`

Replays a function run from an app log.

```
USAGE
  $ shopify app function replay [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema] [-l
    <value>] [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose] [-w]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -l, --log=<value>
      Specifies a log identifier to replay instead of selecting from a list. The identifier is provided in the output of
      `shopify app dev` and is the suffix of the log file name. Required if non interactive.
      [env: SHOPIFY_FLAG_LOG]

  -w, --[no-]watch
      Re-run the function when the source code changes.
      [env: SHOPIFY_FLAG_WATCH]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your function directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Replays a function run from an app log.

  Runs the function from your current directory for "testing purposes"
  (https://shopify.dev/docs/apps/functions/testing-and-debugging). To learn how you can monitor and debug functions when
  errors occur, refer to "Shopify Functions error handling" (https://shopify.dev/docs/api/functions/errors).

  Watches for changes by default. Use --no-watch to run once.

  Use --json for JSONL output while watching, or --no-watch --json for a single JSON result.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `FunctionReplayOutput` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/FunctionRunResult"
      },
      {
        "$ref": "#/definitions/FunctionReplayRecord"
      }
    ],
    "title": "FunctionReplayOutput",
    "definitions": {
      "FunctionRunResult": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "size": {
            "type": "integer",
            "minimum": 0,
            "description": "Module size in kilobytes, as reported by Function runner."
          },
          "memory_usage": {
            "type": "integer",
            "minimum": 0,
            "description": "Linear memory usage in kilobytes, as reported by Function runner."
          },
          "instructions": {
            "type": "integer",
            "minimum": 0
          },
          "logs": {
            "type": "string"
          },
          "input": {
            "description": "Native Function input; query keys and values are preserved."
          },
          "output": {
            "description": "Native Function output, including the runner-specific invalid-output representation."
          },
          "success": {
            "type": "boolean",
            "description": "False for a completed Function execution that failed."
          }
        },
        "required": [
          "name",
          "size",
          "memory_usage",
          "instructions",
          "logs",
          "input",
          "output",
          "success"
        ],
        "additionalProperties": true,
        "description": "The native JSON object produced by Function runner 7.x and 9.x. Extra upstream fields are preserved."
      },
      "FunctionReplayRecord": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "status"
              },
              "timestamp": {
                "type": "string",
                "format": "date-time",
                "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
                "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
              },
              "status": {
                "type": "string",
                "enum": [
                  "watching",
                  "cancelled"
                ]
              }
            },
            "required": [
              "type",
              "timestamp",
              "status"
            ],
            "additionalProperties": false
          },
          {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "type": {
                    "type": "string",
                    "const": "build"
                  },
                  "timestamp": {
                    "$ref": "#/definitions/FunctionReplayRecord/anyOf/0/properties/timestamp"
                  },
                  "status": {
                    "type": "string",
                    "const": "success"
                  }
                },
                "required": [
                  "type",
                  "timestamp",
                  "status"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "type": "string",
                    "const": "build"
                  },
                  "timestamp": {
                    "$ref": "#/definitions/FunctionReplayRecord/anyOf/0/properties/timestamp"
                  },
                  "status": {
                    "type": "string",
                    "const": "failed"
                  },
                  "error": {
                    "type": "string",
                    "description": "The rebuild failure message."
                  }
                },
                "required": [
                  "type",
                  "timestamp",
                  "status",
                  "error"
                ],
                "additionalProperties": false
              }
            ]
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "execution"
              },
              "timestamp": {
                "$ref": "#/definitions/FunctionReplayRecord/anyOf/0/properties/timestamp"
              },
              "result": {
                "$ref": "#/definitions/FunctionRunResult"
              },
              "exitCode": {
                "type": "integer",
                "minimum": 0,
                "description": "The exit code of this Function run, not the replay process."
              }
            },
            "required": [
              "type",
              "timestamp",
              "result",
              "exitCode"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app function run`

Run a function locally for testing.

```
USAGE
  $ shopify app function run [--auth-alias <value>] [--client-id <value> | -c <value>] [-e <value>] [-i <value>] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--profile] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -e, --export=<value>
      Name of the WebAssembly export to invoke.
      [env: SHOPIFY_FLAG_EXPORT]

  -i, --input=<value>
      The input JSON to pass to the function. If omitted, standard input is used.
      [env: SHOPIFY_FLAG_INPUT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your function directory.
      [env: SHOPIFY_FLAG_PATH]

  --profile
      Generate a WebAssembly performance profile for the function run. The profile can be viewed in Speedscope.
      [env: SHOPIFY_FLAG_PROFILE]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Run a function locally for testing.

  Runs the function from your current directory for "testing purposes"
  (https://shopify.dev/docs/apps/functions/testing-and-debugging). To learn how you can monitor and debug functions when
  errors occur, refer to "Shopify Functions error handling" (https://shopify.dev/docs/api/functions/errors).

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `FunctionRunResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "name": {
        "type": "string"
      },
      "size": {
        "type": "integer",
        "minimum": 0,
        "description": "Module size in kilobytes, as reported by Function runner."
      },
      "memory_usage": {
        "type": "integer",
        "minimum": 0,
        "description": "Linear memory usage in kilobytes, as reported by Function runner."
      },
      "instructions": {
        "type": "integer",
        "minimum": 0
      },
      "logs": {
        "type": "string"
      },
      "input": {
        "description": "Native Function input; query keys and values are preserved."
      },
      "output": {
        "description": "Native Function output, including the runner-specific invalid-output representation."
      },
      "success": {
        "type": "boolean",
        "description": "False for a completed Function execution that failed."
      }
    },
    "required": [
      "name",
      "size",
      "memory_usage",
      "instructions",
      "logs",
      "input",
      "output",
      "success"
    ],
    "additionalProperties": true,
    "description": "The native JSON object produced by Function runner 7.x and 9.x. Extra upstream fields are preserved.",
    "title": "FunctionRunResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app function schema`

Fetch the latest GraphQL schema for a function.

```
USAGE
  $ shopify app function schema [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--stdout] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your function directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --stdout
      Output the schema to stdout instead of writing to a file.
      [env: SHOPIFY_FLAG_STDOUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Fetch the latest GraphQL schema for a function.

  Generates the latest "GraphQL schema" (https://shopify.dev/docs/apps/functions/input-output#graphql-schema) for a
  function in your app. Run this command from the function directory.

  This command uses the API type and version of your function, as defined in your extension TOML file, to generate the
  latest GraphQL schema. The schema is written to the `schema.graphql` file.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `FunctionSchemaResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/FunctionSchemaFile"
      },
      {
        "$ref": "#/definitions/FunctionSchemaContent"
      }
    ],
    "title": "FunctionSchemaResult",
    "definitions": {
      "FunctionSchemaFile": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "pattern": "^(?:\\/|[a-zA-Z]:[\\\\/]|\\\\\\\\)",
            "description": "An absolute native filesystem path."
          },
          "format": {
            "type": "string",
            "const": "graphql",
            "description": "The file contains native GraphQL SDL with the API-version header."
          }
        },
        "required": [
          "path",
          "format"
        ],
        "additionalProperties": false
      },
      "FunctionSchemaContent": {
        "type": "object",
        "properties": {
          "schema": {
            "type": "string",
            "description": "Native GraphQL SDL with the API-version header, returned with --stdout --json."
          }
        },
        "required": [
          "schema"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app function typegen`

Generate GraphQL types for a function.

```
USAGE
  $ shopify app function typegen [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your function directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Generate GraphQL types for a function.

  Creates GraphQL types based on your "input query" (https://shopify.dev/docs/apps/functions/input-output#input) for a
  function. Supports JavaScript functions out of the box, or any language via the `build.typegen_command` configuration.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `FunctionTypegenResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "function": {
        "$ref": "#/definitions/Function"
      }
    },
    "required": [
      "status",
      "function"
    ],
    "additionalProperties": false,
    "title": "FunctionTypegenResult",
    "definitions": {
      "Function": {
        "type": "object",
        "properties": {
          "handle": {
            "type": [
              "string",
              "null"
            ],
            "description": "Null when the extension does not configure a handle."
          },
          "name": {
            "type": "string"
          },
          "directory": {
            "type": "string",
            "pattern": "^(?:\\/|[a-zA-Z]:[\\\\/]|\\\\\\\\)",
            "description": "An absolute native filesystem path."
          }
        },
        "required": [
          "handle",
          "name",
          "directory"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app generate extension`

Generate a new app Extension.

```
USAGE
  $ shopify app generate extension [--auth-alias <value>] [--client-id <value> | -c <value>] [--flavor
    vanilla-js|preact|react|typescript|typescript-react|rust|wasm|liquid|config-only] [-j] [--json-schema] [-n <value>]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [-t <value>] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -n, --name=<value>
      name of your Extension. Required if non interactive.
      [env: SHOPIFY_FLAG_NAME]

  -t, --template=<value>
      Extension template. Required if non interactive.
      [env: SHOPIFY_FLAG_EXTENSION_TEMPLATE]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --flavor=<option>
      Choose a starting template for your extension, where applicable. Supported flavors depend on the selected extension
      template. Required if non interactive when the selected extension template supports multiple flavors.
      [env: SHOPIFY_FLAG_FLAVOR]
      <options: vanilla-js|preact|react|typescript|typescript-react|rust|wasm|liquid|config-only>

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Generate a new app Extension.

  Generates a new "app extension" (https://shopify.dev/docs/apps/build/app-extensions). For a list of app extensions
  that you can generate using this command, refer to "Supported extensions"
  (https://shopify.dev/docs/apps/build/app-extensions/list-of-app-extensions).

  Each new app extension is created in a folder under `extensions/`. To learn more about the extensions file structure,
  refer to "App structure" (https://shopify.dev/docs/apps/build/cli-for-apps/app-structure) and the documentation for
  your extension.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppGenerateExtensionResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "extension": {
        "$ref": "#/definitions/GeneratedExtension"
      }
    },
    "required": [
      "status",
      "extension"
    ],
    "additionalProperties": false,
    "title": "AppGenerateExtensionResult",
    "definitions": {
      "GeneratedExtension": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1,
            "description": "The name selected for the generated extension."
          },
          "type": {
            "type": "string",
            "minLength": 1,
            "description": "The extension type, such as function, theme, or ui_extension."
          },
          "template": {
            "type": "string",
            "minLength": 1,
            "description": "The identifier of the selected extension template."
          },
          "flavor": {
            "type": [
              "string",
              "null"
            ],
            "description": "The selected template flavor, or null when the template has no flavors."
          },
          "directory": {
            "type": "string",
            "description": "The absolute native filesystem path of the generated extension directory."
          }
        },
        "required": [
          "name",
          "type",
          "template",
          "flavor",
          "directory"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app graphiql`

Open a local GraphiQL UI for your app and store.

```
USAGE
  $ shopify app graphiql [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--port <value>] [--reset | ] [-s <value>] [-v <value>] [--verbose]
    [--version <value>]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      The myshopify.com domain of the store to open GraphiQL against. The app must be installed on the store. If not
      specified, you will be prompted to select a store.
      [env: SHOPIFY_FLAG_STORE]

  -v, --variables=<value>
      The values for any GraphQL variables in your query or mutation, in JSON format.
      [env: SHOPIFY_FLAG_VARIABLES]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --port=<value>
      Local port for the GraphiQL server. Must be between 1 and 65535.
      [env: SHOPIFY_FLAG_PORT]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --version=<value>
      The API version to use in GraphiQL. Defaults to the latest stable version.
      [env: SHOPIFY_FLAG_VERSION]

DESCRIPTION
  Open a local GraphiQL UI for your app and store.

  Opens an authenticated Admin API GraphiQL UI for your app and selected store.

  The app must be installed on the store.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `GraphiQLRecord` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "starting"
          },
          "timestamp": {
            "$ref": "#/definitions/GraphiQLTimestamp"
          },
          "storeDomain": {
            "$ref": "#/definitions/GraphiQLStoreDomain"
          }
        },
        "required": [
          "type",
          "timestamp",
          "storeDomain"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "ready"
          },
          "timestamp": {
            "$ref": "#/definitions/GraphiQLTimestamp"
          },
          "url": {
            "type": "string",
            "format": "uri",
            "description": "Local browser URL, including the session authentication key."
          },
          "storeDomain": {
            "$ref": "#/definitions/GraphiQLStoreDomain"
          },
          "api": {
            "type": "string",
            "const": "admin"
          },
          "apiVersion": {
            "type": [
              "string",
              "null"
            ],
            "description": "Requested API version; null uses the latest stable version."
          },
          "mutationsAllowed": {
            "type": "boolean"
          },
          "app": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "name": {
                    "type": "string"
                  },
                  "url": {
                    "type": "string",
                    "format": "uri"
                  }
                },
                "required": [
                  "name",
                  "url"
                ],
                "additionalProperties": false
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "type",
          "timestamp",
          "url",
          "storeDomain",
          "api",
          "apiVersion",
          "mutationsAllowed",
          "app"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "stopped"
          },
          "timestamp": {
            "$ref": "#/definitions/GraphiQLTimestamp"
          },
          "reason": {
            "type": "string",
            "enum": [
              "cancelled",
              "sigint",
              "sigterm",
              "sigquit"
            ]
          }
        },
        "required": [
          "type",
          "timestamp",
          "reason"
        ],
        "additionalProperties": false
      }
    ],
    "title": "GraphiQLRecord",
    "definitions": {
      "GraphiQLTimestamp": {
        "type": "string",
        "format": "date-time",
        "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
        "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
      },
      "GraphiQLStoreDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ],
        "description": "The canonical *.myshopify.com hostname, or null when unknown."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app graphiql --store shop.myshopify.com

  $ shopify app graphiql --store shop.myshopify.com --port 9123
```

## `shopify app import custom-data-definitions`

Import metafield and metaobject definitions.

```
USAGE
  $ shopify app import custom-data-definitions [--auth-alias <value>] [--client-id <value> | -c <value>] [--include-existing] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [-s <value>] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. Must be an existing development or Shopify Plus sandbox store.
      [env: SHOPIFY_FLAG_STORE]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --include-existing
      Include existing declared definitions in the output.
      [env: SHOPIFY_FLAG_INCLUDE_EXISTING]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Import metafield and metaobject definitions.

  Import metafield and metaobject definitions from your development store. "Read more about declarative custom data
  definitions" (https://shopify.dev/docs/apps/build/custom-data/declarative-custom-data-definitions).

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ImportCustomDataDefinitionsResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "storeDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ],
        "description": "The full myshopify.com domain of the development store, or null when unavailable."
      },
      "metafieldCount": {
        "type": "integer",
        "minimum": 0,
        "description": "The number of available metafields converted to TOML."
      },
      "metaobjectCount": {
        "type": "integer",
        "minimum": 0,
        "description": "The number of available metaobjects converted to TOML."
      },
      "toml": {
        "type": "string",
        "description": "Suggested native TOML for app-reserved definitions. No file is written."
      },
      "skippedSections": {
        "type": "array",
        "items": {
          "anyOf": [
            {
              "$ref": "#/definitions/SkippedMetafields"
            },
            {
              "$ref": "#/definitions/SkippedMetaobjects"
            }
          ]
        },
        "description": "Sections skipped because required access scopes are unavailable. An empty array means all requests were authorized."
      }
    },
    "required": [
      "status",
      "storeDomain",
      "metafieldCount",
      "metaobjectCount",
      "toml",
      "skippedSections"
    ],
    "additionalProperties": false,
    "title": "ImportCustomDataDefinitionsResult",
    "definitions": {
      "SkippedMetafields": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "metafields"
          },
          "ownerType": {
            "type": "string",
            "minLength": 1,
            "description": "The Admin API metafield owner type, such as PRODUCT."
          }
        },
        "required": [
          "type",
          "ownerType"
        ],
        "additionalProperties": false
      },
      "SkippedMetaobjects": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "metaobjects"
          }
        },
        "required": [
          "type"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app import dashboard-extensions`

Import dashboard-managed extensions into your app.

```
USAGE
  $ shopify app import dashboard-extensions [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Import dashboard-managed extensions into your app.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ImportDashboardExtensionsResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "partial",
          "skipped",
          "cancelled"
        ]
      },
      "reason": {
        "anyOf": [
          {
            "type": "string",
            "enum": [
              "no-extensions",
              "directory-selection-cancelled"
            ]
          },
          {
            "type": "null"
          }
        ]
      },
      "extensions": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/ImportedDashboardExtension"
        },
        "description": "Completed extension imports and kept local directories, in selection order."
      },
      "errors": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/ExtensionImportFailure"
        },
        "description": "Failed selected imports or identifier persistence."
      },
      "identifiersUpdated": {
        "type": "boolean",
        "description": "Whether the extension identifier persistence step completed."
      }
    },
    "required": [
      "status",
      "reason",
      "extensions",
      "errors",
      "identifiersUpdated"
    ],
    "additionalProperties": false,
    "title": "ImportDashboardExtensionsResult",
    "definitions": {
      "ImportedDashboardExtension": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid",
            "description": "The dashboard extension registration UUID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "minLength": 1,
            "description": "The upstream dashboard extension type."
          },
          "directory": {
            "type": "string",
            "description": "The absolute local extension directory."
          },
          "configurationPath": {
            "anyOf": [
              {
                "$ref": "#/definitions/ImportedDashboardExtension/properties/directory"
              },
              {
                "type": "null"
              }
            ],
            "description": "The absolute local TOML path, or null when no TOML file exists in a kept directory."
          },
          "changed": {
            "type": "boolean",
            "description": "Whether this import wrote the local extension TOML."
          }
        },
        "required": [
          "id",
          "name",
          "type",
          "directory",
          "configurationPath",
          "changed"
        ],
        "additionalProperties": false
      },
      "ExtensionImportFailure": {
        "type": "object",
        "properties": {
          "extensionId": {
            "anyOf": [
              {
                "type": "string",
                "format": "uuid"
              },
              {
                "type": "null"
              }
            ],
            "description": "The registration UUID, or null for identifier persistence."
          },
          "error": {
            "$ref": "#/definitions/JsonError"
          }
        },
        "required": [
          "extensionId",
          "error"
        ],
        "additionalProperties": false
      },
      "JsonError": {
        "anyOf": [
          {
            "$ref": "#/definitions/JsonAbortError"
          },
          {
            "$ref": "#/definitions/JsonBugError"
          },
          {
            "$ref": "#/definitions/JsonExternalError"
          }
        ]
      },
      "JsonErrorCustomSection": {
        "type": "object",
        "properties": {
          "title": {
            "type": "string"
          },
          "body": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              }
            ]
          }
        },
        "required": [
          "body"
        ],
        "additionalProperties": false
      },
      "JsonAbortError": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "abort"
          },
          "message": {
            "type": "string"
          },
          "code": {
            "type": "string",
            "minLength": 1,
            "description": "A stable error code, included only when known."
          },
          "tryMessage": {
            "type": "string"
          },
          "nextSteps": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "customSections": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/JsonErrorCustomSection"
            }
          },
          "details": {
            "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
          }
        },
        "required": [
          "type",
          "message"
        ],
        "additionalProperties": false
      },
      "JsonBugError": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "bug"
          },
          "message": {
            "$ref": "#/definitions/JsonAbortError/properties/message"
          },
          "code": {
            "$ref": "#/definitions/JsonAbortError/properties/code"
          },
          "tryMessage": {
            "$ref": "#/definitions/JsonAbortError/properties/tryMessage"
          },
          "nextSteps": {
            "$ref": "#/definitions/JsonAbortError/properties/nextSteps"
          },
          "customSections": {
            "$ref": "#/definitions/JsonAbortError/properties/customSections"
          },
          "details": {
            "$ref": "#/definitions/JsonAbortError/properties/details"
          },
          "stack": {
            "type": "string"
          }
        },
        "required": [
          "type",
          "message"
        ],
        "additionalProperties": false
      },
      "JsonExternalError": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "external"
          },
          "message": {
            "$ref": "#/definitions/JsonAbortError/properties/message"
          },
          "code": {
            "$ref": "#/definitions/JsonAbortError/properties/code"
          },
          "tryMessage": {
            "$ref": "#/definitions/JsonAbortError/properties/tryMessage"
          },
          "nextSteps": {
            "$ref": "#/definitions/JsonAbortError/properties/nextSteps"
          },
          "customSections": {
            "$ref": "#/definitions/JsonAbortError/properties/customSections"
          },
          "details": {
            "$ref": "#/definitions/JsonAbortError/properties/details"
          },
          "command": {
            "type": "string"
          },
          "args": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "type",
          "message",
          "command",
          "args"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app info`

Print basic information about your app and extensions.

```
USAGE
  $ shopify app info [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose] [--web-env]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --web-env
      Outputs environment variables necessary for running and deploying web/.
      [env: SHOPIFY_FLAG_OUTPUT_WEB_ENV]

DESCRIPTION
  Print basic information about your app and extensions.

  The information returned includes the following:

  - The app and dev store that's used when you run the "dev" (https://shopify.dev/docs/api/shopify-cli/app/app-dev)
  command. You can reset these configurations using "`dev --reset`"
  (https://shopify.dev/docs/api/shopify-cli/app/app-dev#flags-propertydetail-reset).
  - The "structure" (https://shopify.dev/docs/apps/tools/cli/structure) of your app project.
  - The "access scopes" (https://shopify.dev/docs/api/usage) your app has requested.
  - System information, including the package manager and version of Shopify CLI used in the project.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppInfoResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/AppInfoWebEnvironment"
      },
      {
        "$ref": "#/definitions/AppInfo"
      }
    ],
    "title": "AppInfoResult",
    "definitions": {
      "AppInfo": {
        "type": "object",
        "properties": {
          "remoteApp": {
            "$ref": "#/definitions/AppInfoRemoteApp"
          },
          "account": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "type": {
                    "type": "string",
                    "const": "UserAccount"
                  },
                  "email": {
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "email"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "type": "string",
                    "const": "ServiceAccount"
                  },
                  "orgName": {
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "orgName"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "type": "string",
                    "const": "UnknownAccount"
                  }
                },
                "required": [
                  "type"
                ],
                "additionalProperties": false
              }
            ]
          },
          "project": {
            "$ref": "#/definitions/AppInfoProject"
          },
          "system": {
            "$ref": "#/definitions/AppInfoSystem"
          },
          "devStoreUrl": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "idEnvironmentVariableName": {
            "type": "string",
            "const": "SHOPIFY_API_KEY"
          },
          "directory": {
            "type": "string"
          },
          "configPath": {
            "type": "string"
          },
          "configuration": {
            "type": "object",
            "additionalProperties": {}
          },
          "webs": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppInfoWeb"
            }
          },
          "dotenv": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string"
              },
              "variables": {
                "type": "object",
                "additionalProperties": {
                  "type": "string"
                }
              }
            },
            "required": [
              "path",
              "variables"
            ],
            "additionalProperties": true
          },
          "errors": {
            "type": "object",
            "properties": {
              "errors": {
                "type": "array",
                "items": {
                  "$ref": "#/definitions/AppInfoConfigurationError"
                }
              }
            },
            "required": [
              "errors"
            ],
            "additionalProperties": true
          },
          "specifications": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppInfoSpecification"
            }
          },
          "remoteFlags": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "realExtensions": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppInfoExtension"
            }
          },
          "devApplicationURLs": {
            "$ref": "#/definitions/AppInfo/properties/configuration"
          },
          "_hiddenConfig": {
            "$ref": "#/definitions/AppInfo/properties/configuration"
          },
          "packageManager": {
            "type": "string"
          },
          "nodeDependencies": {
            "type": "object",
            "additionalProperties": {
              "type": "string"
            }
          },
          "usesWorkspaces": {
            "type": "boolean"
          },
          "organization": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              },
              "businessName": {
                "type": "string"
              },
              "source": {
                "type": "string"
              }
            },
            "required": [
              "id",
              "businessName",
              "source"
            ],
            "additionalProperties": false
          },
          "allExtensions": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppInfoExtension"
            }
          }
        },
        "required": [
          "remoteApp",
          "account",
          "project",
          "system",
          "name",
          "idEnvironmentVariableName",
          "directory",
          "configPath",
          "configuration",
          "webs",
          "errors",
          "specifications",
          "remoteFlags",
          "realExtensions",
          "_hiddenConfig",
          "packageManager",
          "nodeDependencies",
          "usesWorkspaces",
          "organization",
          "allExtensions"
        ],
        "additionalProperties": true
      },
      "AppInfoRemoteApp": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "title": {
            "type": "string"
          },
          "apiKey": {
            "type": "string"
          },
          "organizationId": {
            "type": "string"
          },
          "appType": {
            "type": "string"
          },
          "newApp": {
            "type": "boolean"
          },
          "grantedScopes": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "developmentStorePreviewEnabled": {
            "type": "boolean"
          },
          "applicationUrl": {
            "type": "string"
          },
          "redirectUrlWhitelist": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "requestedAccessScopes": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "webhookApiVersion": {
            "type": "string"
          },
          "embedded": {
            "type": "boolean"
          },
          "posEmbedded": {
            "type": "boolean"
          },
          "preferencesUrl": {
            "type": "string"
          },
          "gdprWebhooks": {
            "type": "object",
            "properties": {
              "customerDeletionUrl": {
                "type": "string"
              },
              "customerDataRequestUrl": {
                "type": "string"
              },
              "shopDeletionUrl": {
                "type": "string"
              }
            },
            "additionalProperties": false
          },
          "appProxy": {
            "type": "object",
            "properties": {
              "subPath": {
                "type": "string"
              },
              "subPathPrefix": {
                "type": "string"
              },
              "url": {
                "type": "string"
              }
            },
            "required": [
              "subPath",
              "subPathPrefix",
              "url"
            ],
            "additionalProperties": false
          },
          "configuration": {
            "$ref": "#/definitions/AppInfo/properties/configuration"
          },
          "flags": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "id",
          "title",
          "apiKey",
          "organizationId",
          "grantedScopes",
          "flags"
        ],
        "additionalProperties": false
      },
      "AppInfoProject": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string"
          },
          "appConfigFiles": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string"
                },
                "content": {
                  "$ref": "#/definitions/AppInfo/properties/configuration"
                },
                "errors": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "path": {
                        "type": "string"
                      },
                      "message": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "path",
                      "message"
                    ],
                    "additionalProperties": false
                  }
                }
              },
              "required": [
                "path",
                "content",
                "errors"
              ],
              "additionalProperties": false
            }
          },
          "extensionConfigFiles": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppInfoProject/properties/appConfigFiles/items"
            }
          },
          "webConfigFiles": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppInfoProject/properties/appConfigFiles/items"
            }
          },
          "dotenvFiles": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string"
                }
              },
              "required": [
                "path"
              ],
              "additionalProperties": false
            }
          },
          "errors": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppInfoProject/properties/appConfigFiles/items/properties/errors/items"
            }
          }
        },
        "required": [
          "directory",
          "appConfigFiles",
          "extensionConfigFiles",
          "webConfigFiles",
          "dotenvFiles",
          "errors"
        ],
        "additionalProperties": false
      },
      "AppInfoSystem": {
        "type": "object",
        "properties": {
          "cliVersion": {
            "type": "string"
          },
          "nodeVersion": {
            "type": "string"
          },
          "platform": {
            "type": "string"
          },
          "arch": {
            "type": "string"
          },
          "shell": {
            "type": "string"
          }
        },
        "required": [
          "cliVersion",
          "nodeVersion",
          "platform",
          "arch"
        ],
        "additionalProperties": false
      },
      "AppInfoWebEnvironment": {
        "type": "object",
        "properties": {
          "SHOPIFY_API_KEY": {
            "type": "string"
          },
          "SHOPIFY_API_SECRET": {
            "type": "string"
          },
          "SCOPES": {
            "type": "string"
          }
        },
        "required": [
          "SHOPIFY_API_KEY",
          "SCOPES"
        ],
        "additionalProperties": false
      },
      "AppInfoExtension": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string"
          },
          "externalType": {
            "type": "string"
          },
          "humanName": {
            "type": "string"
          },
          "surface": {
            "type": "string"
          },
          "features": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "dependency": {
            "type": "string"
          },
          "entrySourceFilePath": {
            "type": "string"
          },
          "devUUID": {
            "type": "string"
          },
          "localIdentifier": {
            "type": "string"
          },
          "idEnvironmentVariableName": {
            "type": "string"
          },
          "directory": {
            "type": "string"
          },
          "configuration": {
            "$ref": "#/definitions/AppInfo/properties/configuration"
          },
          "configurationPath": {
            "type": "string"
          },
          "outputPath": {
            "type": "string"
          },
          "handle": {
            "type": "string"
          },
          "specification": {
            "$ref": "#/definitions/AppInfoSpecification"
          },
          "uid": {
            "type": "string"
          }
        },
        "required": [
          "name",
          "type",
          "externalType",
          "humanName",
          "surface",
          "features",
          "entrySourceFilePath",
          "devUUID",
          "localIdentifier",
          "idEnvironmentVariableName",
          "directory",
          "configuration",
          "configurationPath",
          "outputPath",
          "handle",
          "specification",
          "uid"
        ],
        "additionalProperties": true
      },
      "AppInfoSpecification": {
        "type": "object",
        "properties": {
          "identifier": {
            "type": "string"
          },
          "externalIdentifier": {
            "type": "string"
          },
          "externalName": {
            "type": "string"
          },
          "group": {
            "type": "string"
          },
          "additionalIdentifiers": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "partnersWebIdentifier": {
            "type": "string"
          },
          "surface": {
            "type": "string"
          },
          "registrationLimit": {
            "type": "number"
          },
          "experience": {
            "type": "string",
            "enum": [
              "extension",
              "configuration"
            ]
          },
          "uidStrategy": {
            "type": "string",
            "enum": [
              "single",
              "dynamic",
              "uuid"
            ]
          },
          "dependency": {
            "type": "string"
          },
          "graphQLType": {
            "type": "string"
          },
          "clientSteps": {
            "$ref": "#/definitions/AppInfoClientSteps"
          },
          "loadedRemoteSpecs": {
            "type": "boolean"
          }
        },
        "required": [
          "identifier",
          "externalIdentifier",
          "externalName",
          "additionalIdentifiers",
          "partnersWebIdentifier",
          "surface",
          "registrationLimit",
          "experience",
          "uidStrategy"
        ],
        "additionalProperties": false
      },
      "AppInfoClientSteps": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "lifecycle": {
              "type": "string",
              "const": "deploy"
            },
            "steps": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string"
                      },
                      "name": {
                        "type": "string"
                      },
                      "continueOnError": {
                        "type": "boolean"
                      },
                      "type": {
                        "type": "string",
                        "const": "include_assets"
                      },
                      "config": {
                        "type": "object",
                        "properties": {
                          "generatesAssetsManifest": {
                            "type": "boolean"
                          },
                          "inclusions": {
                            "type": "array",
                            "items": {
                              "anyOf": [
                                {
                                  "type": "object",
                                  "properties": {
                                    "type": {
                                      "type": "string",
                                      "const": "pattern"
                                    },
                                    "baseDir": {
                                      "type": "string"
                                    },
                                    "include": {
                                      "type": "array",
                                      "items": {
                                        "type": "string"
                                      }
                                    },
                                    "ignore": {
                                      "type": "array",
                                      "items": {
                                        "type": "string"
                                      }
                                    },
                                    "destination": {
                                      "type": "string"
                                    }
                                  },
                                  "required": [
                                    "type"
                                  ],
                                  "additionalProperties": false
                                },
                                {
                                  "type": "object",
                                  "properties": {
                                    "type": {
                                      "type": "string",
                                      "const": "static"
                                    },
                                    "source": {
                                      "type": "string"
                                    },
                                    "destination": {
                                      "type": "string"
                                    }
                                  },
                                  "required": [
                                    "type",
                                    "source"
                                  ],
                                  "additionalProperties": false
                                },
                                {
                                  "type": "object",
                                  "properties": {
                                    "type": {
                                      "type": "string",
                                      "const": "configKey"
                                    },
                                    "key": {
                                      "type": "string"
                                    },
                                    "destination": {
                                      "type": "string"
                                    },
                                    "anchor": {
                                      "type": "string"
                                    },
                                    "groupBy": {
                                      "type": "string"
                                    },
                                    "preserveFilePaths": {
                                      "type": "boolean"
                                    }
                                  },
                                  "required": [
                                    "type",
                                    "key"
                                  ],
                                  "additionalProperties": false
                                }
                              ]
                            }
                          }
                        },
                        "required": [
                          "inclusions"
                        ],
                        "additionalProperties": false
                      }
                    },
                    "required": [
                      "id",
                      "name",
                      "type",
                      "config"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "id": {
                        "$ref": "#/definitions/AppInfoClientSteps/items/properties/steps/items/anyOf/0/properties/id"
                      },
                      "name": {
                        "$ref": "#/definitions/AppInfoClientSteps/items/properties/steps/items/anyOf/0/properties/name"
                      },
                      "continueOnError": {
                        "$ref": "#/definitions/AppInfoClientSteps/items/properties/steps/items/anyOf/0/properties/continueOnError"
                      },
                      "type": {
                        "type": "string",
                        "const": "bundle_ui"
                      },
                      "config": {
                        "type": "object",
                        "properties": {
                          "generatesAssetsManifest": {
                            "type": "boolean"
                          },
                          "bundleFolder": {
                            "type": "string"
                          }
                        },
                        "additionalProperties": false
                      }
                    },
                    "required": [
                      "id",
                      "name",
                      "type"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "id": {
                        "$ref": "#/definitions/AppInfoClientSteps/items/properties/steps/items/anyOf/0/properties/id"
                      },
                      "name": {
                        "$ref": "#/definitions/AppInfoClientSteps/items/properties/steps/items/anyOf/0/properties/name"
                      },
                      "continueOnError": {
                        "$ref": "#/definitions/AppInfoClientSteps/items/properties/steps/items/anyOf/0/properties/continueOnError"
                      },
                      "type": {
                        "type": "string",
                        "enum": [
                          "build_theme",
                          "bundle_theme",
                          "build_function",
                          "create_tax_stub"
                        ]
                      },
                      "config": {
                        "type": "object",
                        "additionalProperties": {
                          "not": {}
                        }
                      }
                    },
                    "required": [
                      "id",
                      "name",
                      "type"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            }
          },
          "required": [
            "lifecycle",
            "steps"
          ],
          "additionalProperties": false
        }
      },
      "AppInfoWeb": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string"
          },
          "configuration": {
            "$ref": "#/definitions/AppInfo/properties/configuration"
          }
        },
        "required": [
          "directory"
        ],
        "additionalProperties": true
      },
      "AppInfoConfigurationError": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "message": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "message"
        ],
        "additionalProperties": true
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app init`

Create a new app project

```
USAGE
  $ shopify app init [--auth-alias <value>] [--flavor <value>] [-j] [--json-schema] [-n <value>] [--no-color]
    [--no-input] [--organization-id <value> | [--client-id <value> | ]] [-d npm|yarn|pnpm|bun] [-p <value>] [--template
    <value>] [--verbose]

FLAGS
  -d, --package-manager=<option>
      [env: SHOPIFY_FLAG_PACKAGE_MANAGER]
      <options: npm|yarn|pnpm|bun>

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -n, --name=<value>
      The name for the new app. When provided, skips the app selection prompt and creates a new app with this name.
      Required in non-interactive environments unless --client-id is provided.
      [env: SHOPIFY_FLAG_NAME]

  -p, --path=<value>
      [default: .] [env: SHOPIFY_FLAG_PATH]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app. Use this to automatically link your new project to an existing app. In non-interactive
      environments, provide this flag or both --name and --organization-id.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --flavor=<value>
      Which flavor of the given template to use. Required in non-interactive environments when the selected template
      offers multiple flavors.
      [env: SHOPIFY_FLAG_TEMPLATE_FLAVOR]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --organization-id=<value>
      The organization ID. Your organization ID can be found in your Dev Dashboard URL:
      https://dev.shopify.com/dashboard/<organization-id>. Required in non-interactive environments unless --client-id is
      provided.
      [env: SHOPIFY_FLAG_ORGANIZATION_ID]

  --template=<value>
      The app template. Accepts one of the following:
      - <reactRouter|none>
      - Any GitHub repo with optional branch and subpath, e.g.,
      https://github.com/Shopify/<repository>/[subpath]#[branch]. Required if non interactive.
      [env: SHOPIFY_FLAG_TEMPLATE]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Create a new app project

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppInitResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "app": {
        "$ref": "#/definitions/InitializedApp"
      },
      "packageManager": {
        "type": "string",
        "enum": [
          "npm",
          "yarn",
          "pnpm",
          "bun"
        ]
      },
      "template": {
        "type": "string",
        "format": "uri",
        "description": "The selected GitHub template reference, including its branch and subpath."
      }
    },
    "required": [
      "status",
      "app",
      "packageManager",
      "template"
    ],
    "additionalProperties": false,
    "title": "AppInitResult",
    "definitions": {
      "InitializedApp": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal App ID, not a Shopify GID."
          },
          "name": {
            "type": "string",
            "minLength": 1,
            "description": "The name of the linked remote app."
          },
          "clientId": {
            "type": "string",
            "minLength": 1,
            "description": "The client ID of the linked remote app."
          },
          "organizationId": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal organization ID, not a Shopify GID."
          },
          "directory": {
            "type": "string",
            "pattern": "^(?:\\/|[A-Za-z]:[\\\\/]|\\\\\\\\)",
            "description": "The absolute filesystem path of the created app project."
          },
          "configurationPath": {
            "type": "string",
            "pattern": "^(?:\\/|[A-Za-z]:[\\\\/]|\\\\\\\\)",
            "description": "The absolute filesystem path of the linked app configuration."
          }
        },
        "required": [
          "id",
          "name",
          "clientId",
          "organizationId",
          "directory",
          "configurationPath"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app init --name my-app --organization-id 123 --template reactRouter --flavor typescript

  $ shopify app init --client-id 123 --template none
```

## `shopify app logs`

Lists historical app logs.

```
USAGE
  $ shopify app logs [--auth-alias <value>] [--client-id <value> | -c <value>] [--event-handle <value>]
    [--function-handle <value>] [-j] [--json-schema] [--limit <value>] [--method <value>] [--no-color] [--no-input]
    [--operation-name <value>] [--operation-type <value>] [--order asc|desc --sort timestamp] [--path <value>]
    [--request-id <value>] [--request-path <value>] [--since <value>] [--status success|failure] [--status-code <value>]
    [-s <value>] [--target <value>] [--topic <value>] [--type
    webhook|graphql|function|app-event|app-billing-event|rest|sidekick|ui-extension...] [--until <value>] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

FILTER FLAGS
  -s, --store=<value>
      Exact store handle or myshopify.com domain/URL.
      [env: SHOPIFY_FLAG_STORE]

  --event-handle=<value>
      Exact app event or app billing event handle; excludes other record types.
      [env: SHOPIFY_FLAG_EVENT_HANDLE]

  --function-handle=<value>
      Exact Function extension handle; excludes non-Function records.
      [env: SHOPIFY_FLAG_FUNCTION_HANDLE]

  --method=<value>
      Exact REST HTTP method; excludes non-REST records.
      [env: SHOPIFY_FLAG_METHOD]

  --operation-name=<value>
      Exact GraphQL operation name; excludes non-GraphQL records.
      [env: SHOPIFY_FLAG_OPERATION_NAME]

  --operation-type=<value>
      Exact GraphQL operation type; excludes non-GraphQL records.
      [env: SHOPIFY_FLAG_OPERATION_TYPE]

  --request-id=<value>
      Exact GraphQL or REST request ID; excludes other record types.
      [env: SHOPIFY_FLAG_REQUEST_ID]

  --request-path=<value>
      Exact REST request path; excludes non-REST records.
      [env: SHOPIFY_FLAG_REQUEST_PATH]

  --status=<option>
      Recorded result status; not inferred from HTTP codes or response bodies.
      [env: SHOPIFY_FLAG_STATUS]
      <options: success|failure>

  --status-code=<value>
      Exact webhook or REST HTTP status code (100–599); no status classes.
      [env: SHOPIFY_FLAG_STATUS_CODE]

  --target=<value>
      Exact Function execution or UI extension target; excludes other record types.
      [env: SHOPIFY_FLAG_TARGET]

  --topic=<value>
      Exact webhook topic; excludes non-webhook records.
      [env: SHOPIFY_FLAG_TOPIC]

QUERY FLAGS
  --limit=<value>
      [default: 20] Maximum number of records to return, from 1 through 1000.
      [env: SHOPIFY_FLAG_LIMIT]

  --order=<option>
      Sort direction: asc (oldest first, default with --sort) or desc (newest first).
      [env: SHOPIFY_FLAG_ORDER]
      <options: asc|desc>

  --since=<value>
      [default: 1h] Inclusive start: positive duration (s/m/h/d) or whole-second RFC 3339 timestamp.
      [env: SHOPIFY_FLAG_SINCE]

  --sort=<option>
      Select the oldest/newest matches using server-side sorting. Costs 2 credits per search instead of 1.
      [env: SHOPIFY_FLAG_SORT]
      <options: timestamp>

  --type=<option>...
      Log type; repeat to select multiple. Defaults to all supported types.
      [env: SHOPIFY_FLAG_TYPE]
      <options: webhook|graphql|function|app-event|app-billing-event|rest|sidekick|ui-extension>

  --until=<value>
      Exclusive whole-second RFC 3339 end; defaults to the current time.
      [env: SHOPIFY_FLAG_UNTIL]

DESCRIPTION
  Lists historical app logs.

  Returns a list of historical app logs and exits. Defaults to all supported log types. Use --type to select a type;
  repeat it to select multiple.

  Fast retrieval is the default: leave out --sort. The CLI orders the returned records oldest first, but when the limit
  is reached they aren't necessarily the oldest or newest matches.

  Use server-side sorting only when selecting the oldest or newest matching records matters: --sort timestamp selects
  oldest first; add --order desc for newest first. This sorts before the result limit and is subject to API query
  limits.

  Each search spends credits from your throttle budget for the organization, which all your apps and CLI sessions there
  share. A search without --sort costs 1 credit; a search with --sort costs 2. The time window and --limit don't change
  the cost, and a throttled search costs nothing. With --json, a throttled search fails with the error code
  rate-limited, and error.details.retryAfterSeconds gives the seconds to wait when the API returns it.

  When fewer than --limit records are returned, all matching records available at query time were returned. Sorting
  isn't needed to establish completeness.

  Different filters combine with AND; each accepts one exact value. Type-specific filters, such as --topic, need a
  --type they apply to and exclude records without that field; combining --topic and --operation-name returns no
  records. --store, --status, --request-id and --status-code work without --type.

  Log types and the filters that apply to each. Every type also accepts --store. Without --type, only --store, --status,
  --request-id, --status-code apply.

  - webhook: Webhook deliveries. Filters: --status, --topic, --status-code.
  - graphql: GraphQL API requests. Filters: --status, --operation-type, --operation-name, --request-id.
  - function: Shopify Function runs. Filters: --status, --function-handle, --target.
  - app-event: Events the app sent with the App Events API. Filters: --event-handle.
  - app-billing-event: Billing outcomes of app events. Filters: --status, --event-handle.
  - rest: REST API requests. Filters: --status, --status-code, --request-id, --method, --request-path.
  - sidekick: Sidekick events. Filters: --status.
  - ui-extension: UI extension errors. Filters: --status, --target.

  Defaults: preceding hour, 20 records. Maximum: 1-day window within the last 7 days, 1000 records. Time inputs accept
  whole seconds only.

  --json preserves native record JSON in logs[], including fractional timestamps, diagnostic fields, bodies, and
  producer truncation flags.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HistoricalAppLogs` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "logs": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/AppLogRecord"
        }
      },
      "ordering": {
        "type": "string",
        "enum": [
          "subset-timestamp-asc",
          "timestamp-asc",
          "timestamp-desc"
        ],
        "description": "subset-timestamp-asc sorts only the returned subset in the CLI, not necessarily the oldest or newest matches when the limit is reached. timestamp-asc and timestamp-desc request server sorting before the limit."
      },
      "limitations": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Empty when fewer than the requested limit are returned."
      },
      "throttleStatus": {
        "type": "object",
        "properties": {
          "maximumAvailable": {
            "type": "number",
            "description": "Credits in the throttle budget when it is full."
          },
          "currentlyAvailable": {
            "type": "number",
            "description": "Credits available when the API answered."
          },
          "restoreRate": {
            "type": "number",
            "description": "Credits restored per second."
          }
        },
        "required": [
          "maximumAvailable",
          "currentlyAvailable",
          "restoreRate"
        ],
        "additionalProperties": false,
        "description": "The throttle budget that your apps in the organization share. Included when the API returns it, so scripts can pace their searches."
      }
    },
    "required": [
      "logs",
      "ordering",
      "limitations"
    ],
    "additionalProperties": false,
    "title": "HistoricalAppLogs",
    "definitions": {
      "AppLogRecord": {
        "type": "object",
        "properties": {
          "timestamp": {
            "type": "string",
            "format": "date-time",
            "description": "Native API timestamp; fractional seconds are preserved."
          },
          "type": {
            "type": "string",
            "description": "Native API enum, such as WEBHOOK or GRAPHQL_REQUEST."
          },
          "resultStatus": {
            "type": [
              "string",
              "null"
            ]
          },
          "shopMyshopifyDomain": {
            "type": [
              "string",
              "null"
            ]
          }
        },
        "required": [
          "timestamp",
          "type",
          "shopMyshopifyDomain"
        ],
        "additionalProperties": true,
        "description": "Native record JSON. All additional approved API fields are preserved without renaming or truncation."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app logs --client-id APP_CLIENT_ID --type webhook --topic orders/create --status failure --since 30m

  $ shopify app logs --type graphql --operation-name MyQuery --json --no-input

  $ shopify app logs --since 1h --sort timestamp --order desc
```

## `shopify app release --version <version>`

Release an app version.

```
USAGE
  $ shopify app release --version <version>

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --allow-deletes
      Allows removing extensions and configuration without requiring user confirmation. For CI/CD environments, the
      recommended flag is --allow-updates. Required in non-interactive environments unless --allow-updates is provided.
      [env: SHOPIFY_FLAG_ALLOW_DELETES]

  --allow-updates
      Allows adding and updating extensions and configuration without requiring user confirmation. Recommended option for
      CI/CD environments. Required in non-interactive environments unless --allow-deletes is provided.
      [env: SHOPIFY_FLAG_ALLOW_UPDATES]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --version=<value>
      (required) The name of the app version to release.
      [env: SHOPIFY_FLAG_VERSION]

DESCRIPTION
  Release an app version.

  Releases an existing app version. Pass the name of the version that you want to release using the `--version` flag.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppReleaseResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "app": {
            "$ref": "#/definitions/App"
          },
          "release": {
            "$ref": "#/definitions/AppRelease"
          }
        },
        "required": [
          "status",
          "app",
          "release"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "cancelled"
          }
        },
        "required": [
          "status"
        ],
        "additionalProperties": false
      }
    ],
    "title": "AppReleaseResult",
    "definitions": {
      "App": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "clientId": {
            "type": "string",
            "minLength": 1,
            "description": "The client ID of the app receiving the release."
          }
        },
        "required": [
          "name",
          "clientId"
        ],
        "additionalProperties": false
      },
      "AppRelease": {
        "type": "object",
        "properties": {
          "version": {
            "$ref": "#/definitions/AppReleaseVersion"
          }
        },
        "required": [
          "version"
        ],
        "additionalProperties": false
      },
      "AppReleaseVersion": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/Version\\/\\d+$",
            "description": "The Shopify app version GID."
          },
          "name": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The version tag, or null when no tag is available."
          },
          "message": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The version message, or null when no message is available."
          },
          "url": {
            "type": "string",
            "format": "uri",
            "description": "The Developer Dashboard URL for this version."
          }
        },
        "required": [
          "gid",
          "name",
          "message",
          "url"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app security check`

Check an app for Shopify-specific security issues and write deterministic-findings.json and agent-checks.json.

```
USAGE
  $ shopify app security check [--exclude <value>...] [--include-dir <value>...] [-j] [--json-schema] [--list-files |
    --print-instructions | --skip-instructions | --blocking high|medium|low|none] [--no-color] [--no-git-ignore]
    [--no-input] [--path <value>] [--verbose] [--without-app-config [--client-id <value> | -c <value>]]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --blocking=<option>
      [default: none] The minimum check severity that causes a non-zero exit code when the check has active findings:
      high, medium, or low. Suppressed and superseded findings never count. Defaults to none, which never fails on
      findings.
      [env: SHOPIFY_FLAG_APP_SECURITY_BLOCKING]
      <options: high|medium|low|none>

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --exclude=<value>...
      Skip paths that match this glob, relative to the working directory. Repeat the flag to add globs. The selected app
      configuration file can't be excluded.

  --include-dir=<value>...
      Also scan this directory, relative to the working directory. Repeat the flag to add directories. Use it for code
      that lives outside the app directory, such as a backend or a shared library.

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --list-files
      Print the files the check would gather, one path per line, and stop. Nothing is scanned, no results are written, and
      nothing is prompted for. With --json, the result lists them with absolute paths.
      [env: SHOPIFY_FLAG_LIST_FILES]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-git-ignore
      Turn off Git ignore rules for every scanned directory, so files that Git ignores are scanned too. Files that Git
      tracks are always scanned.
      [env: SHOPIFY_FLAG_NO_GIT_IGNORE]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --print-instructions
      Print coding-agent instructions without prompting for how to deliver them. With --json, the instructions are
      included in the result.
      [env: SHOPIFY_FLAG_APP_SECURITY_PRINT_INSTRUCTIONS]

  --skip-instructions
      Don't offer the coding-agent instructions after the scan. Use it when you want only the deterministic scan results.
      [env: SHOPIFY_FLAG_APP_SECURITY_SKIP_INSTRUCTIONS]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --without-app-config
      Scan --path as an app with no app configuration file. Config checks are skipped. Requires --client-id.
      [env: SHOPIFY_FLAG_WITHOUT_APP_CONFIG]

DESCRIPTION
  Check an app for Shopify-specific security issues and write deterministic-findings.json and agent-checks.json.

  Runs an app security check locally and writes `deterministic-findings.json` and `agent-checks.json` to the results
  directory, `.shopify/app-security/<results key>/`. The results key is `--client-id` when you pass it, and otherwise
  the name of the app configuration file without `.toml`; the other `app security` commands take the same selection
  flags and find the same directory. Every run replaces both files, so it's always safe to run the check again.

  `deterministic-findings.json` holds the deterministic scan results. `agent-checks.json` holds the checks for your
  coding agent to investigate; the agent's results are recorded with `shopify app security record`. Use `--config` to
  select a specific app configuration when the project has multiple `shopify.app*.toml` files; the check inspects only
  that configuration. Use `--client-id` to replace the configuration's client ID for this run. `--client-id` is checked
  against your Shopify account before anything is scanned, so it needs you to be logged in. When no app configuration
  exists, use `--without-app-config --client-id <client-id>` to scan `--path` anyway with config checks skipped; in an
  interactive terminal the command offers to do this.

  The check scans the app directory and each `--include-dir`. Git ignore rules apply by default: a file or directory
  that Git ignores is skipped, using the rules of the repository that contains it, while files that Git tracks are
  always scanned. Use `--no-git-ignore` to turn Git ignore rules off for every scanned directory. When the check uses
  Git, it requires Git 2.38.0 or later.

  Use `--exclude` to skip more paths. Each value is a glob that is matched against the path relative to the working
  directory, so a path above it starts with `../`, and a name at any depth needs `**/`, for example `--exclude
  '**/generated'`. Repeat the flag to add globs. An exclusion can't remove the selected app configuration file. Quote
  each value so your shell doesn't expand `*`. The coding-agent instructions this check offers repeat the globs. Other
  `app security` commands don't take `--exclude` or `--no-git-ignore`, so pass the same flags each time you run the
  check.

  Use `--list-files` to check the scope before scanning: it prints the files the check would gather, one path per line
  and relative to the app directory, and then stops. It writes no results and never prompts. `--client-id` is still
  checked, but doesn't change the list. With `--json`, the result lists the files with absolute paths.

  In interactive terminals, the command offers to copy the coding-agent instructions, print them, or choose nothing;
  copying is the default. In CI and other non-interactive environments, instructions aren't offered unless you pass
  `--print-instructions`, which prints them. You can also run `shopify app security instructions` to print, copy, or
  write them later. With `--json`, the command offers to include the instructions in the result, with or without copying
  them, and `--print-instructions` includes them.

  Findings that an entry of `shopify.app-security.json` in the app directory matches are suppressed: they don't count
  for `--blocking`, and the output lists each one with its kind and reason. An entry that matches no finding is stale,
  and an entry whose code matches more than one finding is ambiguous. Neither suppresses anything, and the output lists
  both, so you can remove or update them. When an edit to the flagged code, such as a rename, makes an entry stale, the
  output names the location of its likely finding: run `shopify app security review` to see that finding's number, and
  `shopify app security review --suppress` with it to re-attach the entry. It names none when the entry's code or the
  finding's line holds a redacted secret, because redaction hides the only text that tells two credentials apart, or
  when the entry's code holds a secret that the CLI would redact. Agent entries aren't evaluated, because the check
  reads no agent results. An invalid file makes the check fail with every problem. To add entries, run `shopify app
  security review --interactive` or `shopify app security review --suppress`, or ask your coding agent to run `shopify
  app security review --suppress` for a suppression that you approve, then review and commit the file. `shopify app
  security record` never changes the file: a suppression in the agent findings applies only to them.

  With `--json`, the result describes the scan and the files it wrote, whether `--blocking` passed, and how the entries
  of `shopify.app-security.json` applied, but not the findings: run `shopify app security review --json` for those.

  Findings that an entry of `shopify.app-security.json` in the app directory suppresses don't count for `--blocking`.
  The results files still hold every finding. Suppressions apply to all app configurations and client-ID runs. An
  entry's `code` matches the code excerpt that the results file saves with the finding. A results file that would be
  larger than 5 MB with excerpts is saved without them; then an entry with `code` matches only the finding's message, so
  it can go stale and leave the finding active. The check reads `shopify.app-security.json` before it scans, so an
  invalid file stops the command before any results file is replaced.

  Reports the number of findings to Shopify as usage telemetry, but not finding details. See "usage reporting"
  (https://shopify.dev/docs/api/shopify-cli#usage-reporting) for details.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppSecurityCheckResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "valid": {
            "type": "boolean",
            "description": "Whether --blocking passed: no check of the scan has an active finding and a severity at or above the level. Findings that shopify.app-security.json suppresses don't count. blocking.blockedCheckCount counts the checks that fail, and --blocking none always passes. Run review --json for the findings."
          },
          "app": {
            "$ref": "#/definitions/AppSecurityApp"
          },
          "resultsDirectory": {
            "type": "string",
            "description": "The absolute path of the results directory that holds the files the scan wrote."
          },
          "deterministicFindingsPath": {
            "type": "string",
            "description": "The absolute path of deterministic-findings.json, which the scan replaced."
          },
          "agentChecksPath": {
            "type": "string",
            "description": "The absolute path of agent-checks.json, which the scan replaced."
          },
          "scope": {
            "$ref": "#/definitions/AppSecurityScope"
          },
          "scanDirectories": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppSecurityScanDirectory"
            },
            "description": "The directories that the scan walked."
          },
          "agentCheckCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of checks in agent-checks.json for a coding agent to investigate."
          },
          "blocking": {
            "$ref": "#/definitions/AppSecurityBlocking"
          },
          "suppressions": {
            "$ref": "#/definitions/AppSecuritySuppressions"
          },
          "instructions": {
            "$ref": "#/definitions/AppSecurityInstructions",
            "description": "The coding-agent instructions for this scan, with --print-instructions or when chosen at the prompt. Left out otherwise."
          }
        },
        "required": [
          "status",
          "valid",
          "app",
          "resultsDirectory",
          "deterministicFindingsPath",
          "agentChecksPath",
          "scope",
          "scanDirectories",
          "agentCheckCount",
          "blocking",
          "suppressions"
        ],
        "additionalProperties": false
      },
      {
        "$ref": "#/definitions/AppSecurityCheckFileList"
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "cancelled"
          }
        },
        "required": [
          "status"
        ],
        "additionalProperties": false,
        "description": "Asked whether to scan without app configuration, the user declined. Nothing was scanned or written."
      }
    ],
    "description": "The scan and the files it wrote. With --list-files, the files that a scan would gather.",
    "title": "AppSecurityCheckResult",
    "definitions": {
      "AppSecurityApp": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string",
            "description": "The absolute app directory."
          },
          "configurationPath": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "null"
              }
            ],
            "description": "The absolute path of the selected app configuration file, or null with --without-app-config."
          },
          "clientId": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The --client-id value when passed, otherwise the app configuration's client_id. Null when the app configuration isn't linked."
          }
        },
        "required": [
          "directory",
          "configurationPath",
          "clientId"
        ],
        "additionalProperties": false
      },
      "AppSecurityScope": {
        "type": "object",
        "properties": {
          "includeDirs": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The --include-dir values."
          },
          "excludes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The --exclude globs."
          },
          "noGitIgnore": {
            "type": "boolean",
            "description": "Whether --no-git-ignore was passed."
          }
        },
        "required": [
          "includeDirs",
          "excludes",
          "noGitIgnore"
        ],
        "additionalProperties": false,
        "description": "The check flags that chose which files were gathered, exactly as typed."
      },
      "AppSecurityScanDirectory": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string",
            "description": "The absolute path of the directory."
          },
          "origin": {
            "type": "string",
            "enum": [
              "app-directory",
              "include-dir",
              "app-config-directory"
            ],
            "description": "Why it was scanned: it is the app directory, an --include-dir value, or an extension or web directory of the app configuration."
          }
        },
        "required": [
          "directory",
          "origin"
        ],
        "additionalProperties": false,
        "description": "A directory that check scanned."
      },
      "AppSecurityBlocking": {
        "type": "object",
        "properties": {
          "level": {
            "type": "string",
            "enum": [
              "high",
              "medium",
              "low",
              "none"
            ],
            "description": "The --blocking severity."
          },
          "blockedCheckCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of checks with an active finding and a severity at or above that level. Suppressed and superseded findings don't count. Always 0 for none."
          }
        },
        "required": [
          "level",
          "blockedCheckCount"
        ],
        "additionalProperties": false,
        "description": "The --blocking policy and the checks that fail it."
      },
      "AppSecuritySuppressions": {
        "type": "object",
        "properties": {
          "filePath": {
            "type": "string",
            "description": "The absolute path of shopify.app-security.json in the app directory, whether or not the file exists."
          },
          "entryCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of entries in the file, or 0 when the file does not exist."
          },
          "suppressedFindingCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of findings that entries of the file suppress. Findings that only the agent suppressed are not counted."
          },
          "staleEntryCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of entries with the status stale. They don't change the exit code or --blocking."
          },
          "ambiguousEntryCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of entries with the status ambiguous. They don't change the exit code or --blocking."
          },
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppSecuritySuppressionEntry"
            },
            "description": "One result for each entry, in file order. Empty when the file does not exist."
          }
        },
        "required": [
          "filePath",
          "entryCount",
          "suppressedFindingCount",
          "staleEntryCount",
          "ambiguousEntryCount",
          "entries"
        ],
        "additionalProperties": false,
        "description": "The suppressions file, shopify.app-security.json, and how its entries applied to the results. With review, the entries and the counts cover every check, whatever --check-id selects."
      },
      "AppSecuritySuppressionEntry": {
        "type": "object",
        "properties": {
          "index": {
            "type": "integer",
            "minimum": 0,
            "description": "The entry's index in the file's suppressions array, from 0."
          },
          "source": {
            "type": "string",
            "enum": [
              "deterministic",
              "agent"
            ],
            "description": "The source whose findings the entry suppresses."
          },
          "check": {
            "type": "string",
            "description": "The check ID that the entry names."
          },
          "kind": {
            "type": "string",
            "enum": [
              "false-positive",
              "accepted-risk"
            ],
            "description": "Why the finding is suppressed, as the entry's kind: false-positive, when the finding is a false positive, or accepted-risk, when the team accepts the risk."
          },
          "path": {
            "type": "string",
            "description": "The absolute path of the file that the entry names."
          },
          "status": {
            "type": "string",
            "enum": [
              "matched",
              "stale",
              "ambiguous",
              "not-evaluated"
            ],
            "description": "How the entry applied: matched, when it matched at least one finding; stale, when it matched nothing although its source's executed result for the check could hold the finding; ambiguous, when its code matched more than one finding, so it suppresses none; or not-evaluated, when the results can't hold the finding, because its source has no executed result for the check, or because its source's run didn't scan the entry's file."
          },
          "matchedFindingCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of findings that the entry matched. Each one is suppressed, apart from a deterministic finding that a prefer-agent agent result supersedes."
          },
          "likelyPath": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "null"
              }
            ],
            "description": "For a stale entry with code whose file no longer exists: the absolute path of the one finding of the same source and check, at another path, whose code or message holds the entry's code. The code probably moved there, but the entry still suppresses nothing. Otherwise null."
          },
          "candidateFindingCount": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 0
              },
              {
                "type": "null"
              }
            ],
            "description": "For an ambiguous entry: the number of findings that its code matches and can't choose between. Otherwise null."
          },
          "likelyFinding": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "filePath": {
                    "type": "string",
                    "description": "The absolute path of the finding's file, the entry's file."
                  },
                  "line": {
                    "type": "integer",
                    "exclusiveMinimum": 0,
                    "description": "The finding's one-based line."
                  },
                  "findingNumber": {
                    "anyOf": [
                      {
                        "type": "integer",
                        "exclusiveMinimum": 0
                      },
                      {
                        "type": "null"
                      }
                    ],
                    "description": "With review, the finding's number, which review --suppress takes to re-attach the entry. Null with check, which doesn't number findings."
                  }
                },
                "required": [
                  "filePath",
                  "line",
                  "findingNumber"
                ],
                "additionalProperties": false
              },
              {
                "type": "null"
              }
            ],
            "description": "For a stale entry with code whose file still exists: the one finding of the same source and check in that file that nothing suppresses and whose flagged line holds at least two thirds of the words of the entry's code, when no other stale entry's code is that similar to it, and neither the entry's code nor that line holds a redacted secret such as shpa[REDACTED:38:a5e9444f], whose hidden text is the only text that tells two credentials apart, and the entry's code holds no secret that the CLI would redact. The code was probably edited there, for example by a rename. The entry still suppresses nothing: review --suppress with the finding's number re-attaches it, and keeps its kind and reason. Otherwise null."
          }
        },
        "required": [
          "index",
          "source",
          "check",
          "kind",
          "path",
          "status",
          "matchedFindingCount",
          "likelyPath",
          "candidateFindingCount",
          "likelyFinding"
        ],
        "additionalProperties": false,
        "description": "One entry of shopify.app-security.json, and how it applied to the results."
      },
      "AppSecurityInstructions": {
        "type": "object",
        "properties": {
          "content": {
            "type": "string",
            "minLength": 1,
            "description": "The instructions in Markdown, as printed without --json."
          },
          "copied": {
            "type": "boolean",
            "description": "Whether the instructions were also copied to the clipboard."
          }
        },
        "required": [
          "content",
          "copied"
        ],
        "additionalProperties": false
      },
      "AppSecurityCheckFileList": {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "app": {
            "$ref": "#/definitions/AppSecurityApp"
          },
          "scope": {
            "$ref": "#/definitions/AppSecurityScope"
          },
          "scanDirectories": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppSecurityScanDirectory"
            },
            "description": "The directories that a scan would walk."
          },
          "files": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string",
                  "description": "The absolute path of the file."
                }
              },
              "required": [
                "path"
              ],
              "additionalProperties": false
            },
            "description": "The files that a scan would gather, ordered by their paths relative to the app directory, as listed without --json."
          }
        },
        "required": [
          "status",
          "app",
          "scope",
          "scanDirectories",
          "files"
        ],
        "additionalProperties": false,
        "description": "With --list-files, the files that a scan would gather. Nothing is scanned or written."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app security check

  $ shopify app security check --include-dir ../backend

  $ shopify app security check --path extensions --config production --include-dir .

  $ shopify app security check --without-app-config --client-id <client-id>

  $ shopify app security check --path app --include-dir . --exclude marketing --exclude "**/generated"

  $ shopify app security check --no-git-ignore --exclude local-data

  $ shopify app security check --include-dir ../backend --list-files

  $ shopify app security check --blocking high
```

## `shopify app security clean`

Remove local app security check results.

```
USAGE
  $ shopify app security clean [--all | -c <value> | --client-id <value>] [-j] [--json-schema] [--no-color] [--no-input]
    [--path <value>] [--verbose] [--without-app-config | ]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --all
      Delete every results directory under .shopify/app-security/, not only the selected one.

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --without-app-config
      Scan --path as an app with no app configuration file. Config checks are skipped. Requires --client-id.
      [env: SHOPIFY_FLAG_WITHOUT_APP_CONFIG]

DESCRIPTION
  Remove local app security check results.

  Deletes the results directory, `.shopify/app-security/<results key>/`, without asking. The results key is
  `--client-id` when you pass it, and otherwise the name of the app configuration file without `.toml`. Other results
  directories are left alone. Prints each removed path.

  Use `--all` to delete every results directory under `.shopify/app-security/` instead. `--all` takes neither `--config`
  nor `--client-id`, and with `--without-app-config` it doesn't need `--client-id`.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppSecurityCleanResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "changed": {
        "type": "boolean",
        "description": "Whether any results directory was removed."
      },
      "app": {
        "anyOf": [
          {
            "$ref": "#/definitions/AppSecurityApp"
          },
          {
            "$ref": "#/definitions/AppSecurityCleanAllApp"
          }
        ],
        "description": "The selected app. With --all, only its directory."
      },
      "resultsDirectories": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "The absolute paths of the removed results directories, sorted. Empty when there was nothing to remove."
      }
    },
    "required": [
      "status",
      "changed",
      "app",
      "resultsDirectories"
    ],
    "additionalProperties": false,
    "title": "AppSecurityCleanResult",
    "definitions": {
      "AppSecurityApp": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string",
            "description": "The absolute app directory."
          },
          "configurationPath": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "null"
              }
            ],
            "description": "The absolute path of the selected app configuration file, or null with --without-app-config."
          },
          "clientId": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The --client-id value when passed, otherwise the app configuration's client_id. Null when the app configuration isn't linked."
          }
        },
        "required": [
          "directory",
          "configurationPath",
          "clientId"
        ],
        "additionalProperties": false
      },
      "AppSecurityCleanAllApp": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string",
            "description": "The absolute app directory."
          }
        },
        "required": [
          "directory"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app security instructions`

Provide app security check instructions to a coding agent.

```
USAGE
  $ shopify app security instructions [--copy | --write <value>] [-j] [--json-schema] [--no-color] [--no-input] [--path
    <value>] [--verbose] [--without-app-config [--client-id <value> | -c <value>]]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --copy
      Copy the instructions to the clipboard instead of printing them. With --json, the result still includes them.
      [env: SHOPIFY_FLAG_APP_SECURITY_INSTRUCTIONS_COPY]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --without-app-config
      Scan --path as an app with no app configuration file. Config checks are skipped. Requires --client-id.
      [env: SHOPIFY_FLAG_WITHOUT_APP_CONFIG]

  --write=<value>
      Write the instructions to a file instead of printing them. With --json, stdout contains only the absolute path and
      Markdown format of the written file.
      [env: SHOPIFY_FLAG_APP_SECURITY_INSTRUCTIONS_WRITE]

DESCRIPTION
  Provide app security check instructions to a coding agent.

  Prints the complete workflow that a coding agent should follow to review app security check results.

  By default, the instructions are printed to stdout. Use `--copy` to copy them to the clipboard or `--write` to write
  them to a file. Standalone instructions always start by running `shopify app security check`; only that invocation's
  generated review pack is trusted as workflow input.

  The agent records its findings with `shopify app security record`. A suppression in those findings applies only to
  them, until the next `record`: `record` never changes `shopify.app-security.json`. To save a suppression that you
  approve to that file, the agent runs `shopify app security review --suppress`. Review and commit the file.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppSecurityInstructionsResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "app": {
            "$ref": "#/definitions/AppSecurityApp"
          },
          "resultsDirectory": {
            "type": "string",
            "description": "The absolute path of the results directory that the instructions use. It may not exist yet: the instructions start by running check, which creates it."
          },
          "instructions": {
            "$ref": "#/definitions/AppSecurityInstructions"
          }
        },
        "required": [
          "status",
          "app",
          "resultsDirectory",
          "instructions"
        ],
        "additionalProperties": false
      },
      {
        "$ref": "#/definitions/AppSecurityInstructionsFile"
      }
    ],
    "description": "The instructions and the app they are for. With --write, only the file they were written to.",
    "title": "AppSecurityInstructionsResult",
    "definitions": {
      "AppSecurityApp": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string",
            "description": "The absolute app directory."
          },
          "configurationPath": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "null"
              }
            ],
            "description": "The absolute path of the selected app configuration file, or null with --without-app-config."
          },
          "clientId": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The --client-id value when passed, otherwise the app configuration's client_id. Null when the app configuration isn't linked."
          }
        },
        "required": [
          "directory",
          "configurationPath",
          "clientId"
        ],
        "additionalProperties": false
      },
      "AppSecurityInstructions": {
        "type": "object",
        "properties": {
          "content": {
            "type": "string",
            "minLength": 1,
            "description": "The instructions in Markdown, as printed without --json."
          },
          "copied": {
            "type": "boolean",
            "description": "Whether the instructions were also copied to the clipboard."
          }
        },
        "required": [
          "content",
          "copied"
        ],
        "additionalProperties": false
      },
      "AppSecurityInstructionsFile": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "The absolute path of the file that the instructions were written to."
          },
          "format": {
            "type": "string",
            "const": "markdown",
            "description": "The file holds the instructions in Markdown, not a JSON result."
          }
        },
        "required": [
          "path",
          "format"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app security record`

Record agent findings from an app security check.

```
USAGE
  $ shopify app security record [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [--verbose]
    [--without-app-config [--client-id <value> | -c <value>]]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --without-app-config
      Scan --path as an app with no app configuration file. Config checks are skipped. Requires --client-id.
      [env: SHOPIFY_FLAG_WITHOUT_APP_CONFIG]

DESCRIPTION
  Record agent findings from an app security check.

  Reads a coding agent's complete findings document from stdin, validates it, and replaces `agent-findings.json` in the
  results directory, `.shopify/app-security/<results key>/`. The results key is `--client-id` when you pass it, and
  otherwise the name of the app configuration file without `.toml`. `--client-id` is checked against your Shopify
  account before anything is read, so it needs you to be logged in.

  The document must include a `scope` with the `include_dirs`, `excludes` and `no_git_ignore` values of the `check` run
  it describes, exactly as typed. It's recorded as reported and never compared with the scan's files.

  Each `check_version` must be the check's current `version`, as `agent-checks.json` gives it. A document that records a
  check for another version, such as one written before a Shopify CLI upgrade that changed the check, is rejected.

  Each finding is stored with the redacted lines of code that it cites, read from the cited files that `check` scans
  with that scope: files in the app directory and its extension and web directories, and in the `--include-dir`
  directories that the latest `check` recorded when its `include_dirs` are the same. Files that `--exclude` or Git
  ignores and files in `.git` are never read, and binary files and files that hold secrets, such as `.env`, are never
  quoted. When the lines would make `agent-findings.json` larger than 5 MB, it's written without them and the command
  warns.

  The document is recorded all or nothing: if anything is invalid, the command fails with every error, writes nothing,
  and exits with a non-zero code. It needs the results directory that `shopify app security check` creates.

  Reports the number of findings to Shopify as usage telemetry, but not finding details. See "usage reporting"
  (https://shopify.dev/docs/api/shopify-cli#usage-reporting) for details.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppSecurityRecordResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "app": {
        "$ref": "#/definitions/AppSecurityApp"
      },
      "resultsDirectory": {
        "type": "string",
        "description": "The absolute path of the results directory."
      },
      "path": {
        "type": "string",
        "description": "The absolute path of the agent-findings.json file that was written."
      },
      "checkCount": {
        "type": "integer",
        "minimum": 0,
        "description": "The number of checks recorded."
      },
      "findingCount": {
        "type": "integer",
        "minimum": 0,
        "description": "The number of findings recorded, across every check."
      }
    },
    "required": [
      "status",
      "app",
      "resultsDirectory",
      "path",
      "checkCount",
      "findingCount"
    ],
    "additionalProperties": false,
    "title": "AppSecurityRecordResult",
    "definitions": {
      "AppSecurityApp": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string",
            "description": "The absolute app directory."
          },
          "configurationPath": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "null"
              }
            ],
            "description": "The absolute path of the selected app configuration file, or null with --without-app-config."
          },
          "clientId": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The --client-id value when passed, otherwise the app configuration's client_id. Null when the app configuration isn't linked."
          }
        },
        "required": [
          "directory",
          "configurationPath",
          "clientId"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app security review`

Show the combined app security check results.

```
USAGE
  $ shopify app security review [--blocking high|medium|low|none] [--check-id <value>...] [--fail-on-unresolved]
    [--include-superseded --suppress <value>] [--interactive | -j | --sarif | ] [--json-schema] [--kind <value> ]
    [--no-color] [--no-input] [--path <value>] [--reason <value> ] [--results-digest <value> ] [--verbose]
    [--without-app-config [--client-id <value> | -c <value>]]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --blocking=<option>
      [default: none] The minimum check severity that causes a non-zero exit code when the check has active findings:
      high, medium, or low. Suppressed and superseded findings never count. Defaults to none, which never fails on
      findings.
      [env: SHOPIFY_FLAG_APP_SECURITY_BLOCKING]
      <options: high|medium|low|none>

  --check-id=<value>...
      Show only this check. Repeat the flag to show several checks.
      [env: SHOPIFY_FLAG_CHECK_ID]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --fail-on-unresolved
      Exit with code 1 when a reviewed check is unresolved or has no result, whatever --blocking is.
      [env: SHOPIFY_FLAG_APP_SECURITY_FAIL_ON_UNRESOLVED]

  --include-superseded
      With --suppress, also suppress the superseded deterministic findings of the agent finding's check in the same file,
      which check --blocking still counts.
      [env: SHOPIFY_FLAG_APP_SECURITY_INCLUDE_SUPERSEDED]

  --interactive
      Go through the active findings one at a time, most severe first, then the superseded findings that check --blocking
      still counts, and choose Suppress, Continue or Quit for each, or Re-attach for the likely finding of a stale entry.
      Needs an interactive terminal.
      [env: SHOPIFY_FLAG_APP_SECURITY_INTERACTIVE]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --kind=<value>
      Why the finding is suppressed, with --suppress: false-positive or accepted-risk. Optional when --suppress
      re-attaches a stale entry, or saves only the superseded findings of a finding that an entry already suppresses: the
      entry's kind is kept unless you pass this flag.
      [env: SHOPIFY_FLAG_APP_SECURITY_SUPPRESSION_KIND]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reason=<value>
      The reason for the suppression, with --suppress. It is saved in shopify.app-security.json. Optional when --suppress
      re-attaches a stale entry, or saves only the superseded findings of a finding that an entry already suppresses: the
      entry's reason is kept unless you pass this flag.
      [env: SHOPIFY_FLAG_APP_SECURITY_SUPPRESSION_REASON]

  --results-digest=<value>
      With --suppress, the results digest that the finding number was read with. The suppression is refused if the results
      changed since.
      [env: SHOPIFY_FLAG_APP_SECURITY_RESULTS_DIGEST]

  --sarif
      Print the reviewed checks as SARIF 2.1.0 instead of the review, for code scanning tools. Redirect the output to save
      it to a file.
      [env: SHOPIFY_FLAG_APP_SECURITY_SARIF]

  --suppress=<value>
      Suppress the finding with this number: save an entry for it to shopify.app-security.json. Requires --kind and
      --reason, unless the finding is the likely finding of a stale entry: then the command re-attaches that entry to it.
      They are optional too with --include-superseded on a finding that an entry already suppresses: its superseded
      findings get the kind and reason of that entry.
      [env: SHOPIFY_FLAG_APP_SECURITY_SUPPRESS]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --without-app-config
      Scan --path as an app with no app configuration file. Config checks are skipped. Requires --client-id.
      [env: SHOPIFY_FLAG_WITHOUT_APP_CONFIG]

DESCRIPTION
  Show the combined app security check results.

  Combines the deterministic results (`deterministic-findings.json`, written by `shopify app security check`) with the
  recorded agent results (`agent-findings.json`, written by `shopify app security record`) and shows one view of every
  check: its findings, status and source. Both files are in the results directory, `.shopify/app-security/<results
  key>/`. `--client-id` is checked against your Shopify account before any results are read, so it needs you to be
  logged in.

  The summary shows the scan directories and the scope of the latest scan, and the scope the agent reported. It notes
  when the agent findings were recorded for a different scope than the latest scan; that doesn't change the exit code.

  A check whose agent result was recorded for another version of the check than this CLI runs, such as before a Shopify
  CLI upgrade that changed the check, is unresolved until your coding agent runs it again and records it, and its agent
  result replaces no deterministic finding.

  The agent results are optional. Use `--check-id` to narrow the review to specific checks, `--verbose` for full
  reasoning and evidence, and for suppressed and superseded findings in full, and `--blocking` to exit with code 1 when
  a check with active findings is at or above a severity. Add `--fail-on-unresolved` to also exit with code 1 when a
  check is unresolved or has no result. With `--json`, the result always includes every finding in full, and how the
  entries of `shopify.app-security.json` applied.

  `shopify.app-security.json`, in the app directory, holds the findings that your team decided not to fix. Commit it, so
  that your team and CI use the same decisions. Each entry names a finding's source, check ID and file, and can name a
  `code` text of the finding. It has a kind, `false-positive` or `accepted-risk`, a reason, which is required.
  Suppressions apply to all app configurations and client-ID runs. A finding that an entry matches is suppressed: it
  doesn't count for `--blocking`, and it's always listed with its kind and reason. Findings that the agent suppressed,
  and superseded deterministic findings, which a check's prefer-agent agent result replaces, don't count either. An
  entry's `code` matches the code excerpt that the results file saved with the finding. A results file that would be
  larger than 5 MB with excerpts is saved without them, and results written before excerpts existed have none; then an
  entry with `code` matches only the finding's message. An entry that matches no finding is stale, and an entry whose
  code matches more than one finding is ambiguous. Neither suppresses anything, and the review lists both, so you can
  remove or update them. When an edit to the flagged code, such as a rename, makes an entry stale, the review names the
  entry's likely finding: the one finding of its source and check in its file that nothing suppresses and whose flagged
  line holds at least two thirds of the words of the entry's code. It names none when the entry's code or that line
  holds a redacted secret, such as `shpa[REDACTED:38:a5e9444f]`: redaction hides the only text that tells two
  credentials apart, so suppress that finding again with `--kind` and `--reason`. It names none either when the entry's
  code holds a secret that the CLI would redact, because the output of a re-attach shows the old code. Entries for
  checks without an executed result aren't evaluated. An invalid file makes the command fail with every problem.

  Every finding has a number, shown before its source, and the summary shows a digest of the results. The numbers count
  every finding of every check, so `--check-id` and `--verbose` change which findings are shown, never their numbers,
  and a number names the same finding until the results files change. To suppress a finding, pass its number to
  `--suppress` with `--kind` and `--reason`, and the digest to `--results-digest` to refuse the suppression if the
  results changed since you read the number. The command saves an entry to `shopify.app-security.json` that matches only
  that finding, then shows the review with the finding suppressed. Review and commit the file. When the finding is the
  likely finding of a stale entry, `--suppress` re-attaches that entry instead of adding one: the entry gets the code
  that names the finding alone, and keeps its kind and reason, so `--kind` and `--reason` are optional, and replace the
  entry's kind and reason when you pass them. The output shows the old and the new code. Nothing re-attaches an entry on
  its own: only `--suppress` and the Re-attach choice of `--interactive` change the file. When the finding is an agent
  finding that supersedes a deterministic finding of the same check in the same file, `check --blocking` still counts
  the deterministic finding, because it reads no agent results: the output names it, and `--include-superseded`
  suppresses it too, with the same kind and reason. Once an entry suppresses the agent finding, `--suppress` with
  `--include-superseded` saves only the deterministic finding, with the kind and reason of that entry unless you pass
  `--kind` and `--reason`. A superseded deterministic finding can also be suppressed by its own number, for example when
  the agent result has no finding in its file: the review doesn't count it, but `check --blocking` does, and the output
  says so.

  Use `--interactive` in a terminal to go through the active findings one at a time, most severe first, each shown in
  full with its number. For each finding, choose Suppress, Continue or Quit, or Re-attach when the finding is the likely
  finding of a stale entry: it shows the entry's old code and the new one, and re-attaches the entry with its kind and
  reason. Suppress asks whether the finding is a false positive or an accepted risk, and for a reason, which is
  required. Then it saves the entry at once, as `--suppress` does. When the finding has superseded deterministic
  findings that `check --blocking` still counts, it asks separately whether to suppress them too. Continue leaves the
  finding active. Quit stops the review and keeps what you saved. After the active findings, the review offers in the
  same way each superseded deterministic finding that `check --blocking` still counts, when there are any, apart from
  the ones it already asked about. At the end, the command shows the review with the findings you suppressed, and lists
  the entries it saved. `--interactive` never prompts in CI, without a terminal, or with `--no-input`: it fails before
  it reads anything. It can't be combined with `--json`, `--sarif` or `--suppress`.

  Use `--sarif` to print the reviewed checks as a "SARIF 2.1.0"
  (https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html) log instead of the review, for GitHub code scanning
  and other tools that read SARIF. Only the log goes to stdout, so redirect it to save it to a file: `shopify app
  security review --sarif > app-security.sarif`. Warnings go to stderr. Each check is a rule and each active finding a
  result, with an error, warning, or note level for a high, medium, or low severity. Suppressed and superseded findings
  are left out: GitHub code scanning ignores SARIF suppressions and would open alerts for them, so instead an open alert
  closes as fixed once its finding is suppressed. Unresolved and not applicable checks, checks with no result in either
  results file, and coverage gaps are listed as tool execution notifications, and the execution is marked unsuccessful
  when a check is unresolved or has no result, or there's no results file. A check with no result has no rule. File
  locations are absolute `file:` URIs, which GitHub's `upload-sarif` action makes relative to the repository.

  Code scanning replaces the previous analysis of the same category on each upload, and closes the alerts that are
  missing from it as fixed. A check without results reads as passing, so an upload with unresolved checks, checks with
  no result, or no results file closes alerts that may still be open; a warning says when that's the case. Have your
  coding agent record its findings before you upload the log. With `--fail-on-unresolved`, the review exits with code 1
  when a check is unresolved or has no result, so the pipeline can stop before the upload. The log holds the same checks
  as the review, so `--check-id` narrows it too, and gives it a category of its own: `automationDetails.id` is
  `shopify-app-security/check-id/<IDs>/client-id/<client ID>/`, with the sorted check IDs separated by commas, and
  without the client ID part when the app has none, so a narrowed upload leaves the alerts of a full one, and of other
  apps, open. That ID takes precedence over the `category` input of `upload-sarif`. A full run has no
  `automationDetails`, so `category` sets it.

  Reports the number of findings to Shopify as usage telemetry, but not finding details. See "usage reporting"
  (https://shopify.dev/docs/api/shopify-cli#usage-reporting) for details.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppSecurityReviewResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "valid": {
        "type": "boolean",
        "description": "Whether the review passed: no check in checks has an active finding at or above the blocking level and, with failOnUnresolved, no check is unresolved and missingCheckIds is empty. Suppressed and superseded findings don't count."
      },
      "app": {
        "$ref": "#/definitions/AppSecurityApp"
      },
      "resultsDirectory": {
        "type": "string",
        "description": "The absolute path of the results directory."
      },
      "resultsFiles": {
        "type": "object",
        "properties": {
          "deterministic": {
            "anyOf": [
              {
                "$ref": "#/definitions/AppSecurityDeterministicResultsFile"
              },
              {
                "type": "null"
              }
            ],
            "description": "deterministic-findings.json, which check writes, with the scope of the scan."
          },
          "agent": {
            "anyOf": [
              {
                "$ref": "#/definitions/AppSecurityAgentResultsFile"
              },
              {
                "type": "null"
              }
            ],
            "description": "agent-findings.json, which record writes, with the scope that the agent reported."
          }
        },
        "required": [
          "deterministic",
          "agent"
        ],
        "additionalProperties": false,
        "description": "The results files that the review combines. Null when a file does not exist."
      },
      "detection": {
        "anyOf": [
          {
            "$ref": "#/definitions/AppSecurityDetection"
          },
          {
            "type": "null"
          }
        ],
        "description": "What the latest check detected in the app, or null without deterministic-findings.json."
      },
      "coverage": {
        "anyOf": [
          {
            "$ref": "#/definitions/AppSecurityCoverage"
          },
          {
            "type": "null"
          }
        ],
        "description": "What the latest check covered, or null without deterministic-findings.json."
      },
      "scopeDiffers": {
        "type": "boolean",
        "description": "Whether the agent reported another scope than the latest scan used. False unless both results files exist."
      },
      "checks": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/AppSecurityCheck"
        },
        "description": "The checks after --check-id, most severe first, then by ID. Empty when no results file exists."
      },
      "resultsDigest": {
        "anyOf": [
          {
            "type": "string",
            "minLength": 1
          },
          {
            "type": "null"
          }
        ],
        "description": "A digest of the findings that the numbers name. Pass it to --results-digest with --suppress, so the suppression is refused if the results changed. Null when no results file exists."
      },
      "blocking": {
        "$ref": "#/definitions/AppSecurityBlocking"
      },
      "failOnUnresolved": {
        "type": "boolean",
        "description": "Whether --fail-on-unresolved was passed."
      },
      "missingCheckIds": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "The IDs of the checks after --check-id that have no result in either results file, sorted."
      },
      "suppressions": {
        "$ref": "#/definitions/AppSecuritySuppressions"
      },
      "savedSuppressions": {
        "anyOf": [
          {
            "$ref": "#/definitions/AppSecuritySavedSuppressions"
          },
          {
            "type": "null"
          }
        ],
        "description": "What --suppress saved to shopify.app-security.json, or null without --suppress. With --suppress, the rest of the result is the review after the save."
      }
    },
    "required": [
      "status",
      "valid",
      "app",
      "resultsDirectory",
      "resultsFiles",
      "detection",
      "coverage",
      "scopeDiffers",
      "checks",
      "resultsDigest",
      "blocking",
      "failOnUnresolved",
      "missingCheckIds",
      "suppressions",
      "savedSuppressions"
    ],
    "additionalProperties": false,
    "description": "The combined results of the app security check.",
    "title": "AppSecurityReviewResult",
    "definitions": {
      "AppSecurityApp": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string",
            "description": "The absolute app directory."
          },
          "configurationPath": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "null"
              }
            ],
            "description": "The absolute path of the selected app configuration file, or null with --without-app-config."
          },
          "clientId": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The --client-id value when passed, otherwise the app configuration's client_id. Null when the app configuration isn't linked."
          }
        },
        "required": [
          "directory",
          "configurationPath",
          "clientId"
        ],
        "additionalProperties": false
      },
      "AppSecurityScope": {
        "type": "object",
        "properties": {
          "includeDirs": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The --include-dir values."
          },
          "excludes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The --exclude globs."
          },
          "noGitIgnore": {
            "type": "boolean",
            "description": "Whether --no-git-ignore was passed."
          }
        },
        "required": [
          "includeDirs",
          "excludes",
          "noGitIgnore"
        ],
        "additionalProperties": false,
        "description": "The check flags that chose which files were gathered, exactly as typed."
      },
      "AppSecurityScanDirectory": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string",
            "description": "The absolute path of the directory."
          },
          "origin": {
            "type": "string",
            "enum": [
              "app-directory",
              "include-dir",
              "app-config-directory"
            ],
            "description": "Why it was scanned: it is the app directory, an --include-dir value, or an extension or web directory of the app configuration."
          }
        },
        "required": [
          "directory",
          "origin"
        ],
        "additionalProperties": false,
        "description": "A directory that check scanned."
      },
      "AppSecurityBlocking": {
        "type": "object",
        "properties": {
          "level": {
            "type": "string",
            "enum": [
              "high",
              "medium",
              "low",
              "none"
            ],
            "description": "The --blocking severity."
          },
          "blockedCheckCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of checks with an active finding and a severity at or above that level. Suppressed and superseded findings don't count. Always 0 for none."
          }
        },
        "required": [
          "level",
          "blockedCheckCount"
        ],
        "additionalProperties": false,
        "description": "The --blocking policy and the checks that fail it."
      },
      "AppSecuritySuppressions": {
        "type": "object",
        "properties": {
          "filePath": {
            "type": "string",
            "description": "The absolute path of shopify.app-security.json in the app directory, whether or not the file exists."
          },
          "entryCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of entries in the file, or 0 when the file does not exist."
          },
          "suppressedFindingCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of findings that entries of the file suppress. Findings that only the agent suppressed are not counted."
          },
          "staleEntryCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of entries with the status stale. They don't change the exit code or --blocking."
          },
          "ambiguousEntryCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of entries with the status ambiguous. They don't change the exit code or --blocking."
          },
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppSecuritySuppressionEntry"
            },
            "description": "One result for each entry, in file order. Empty when the file does not exist."
          }
        },
        "required": [
          "filePath",
          "entryCount",
          "suppressedFindingCount",
          "staleEntryCount",
          "ambiguousEntryCount",
          "entries"
        ],
        "additionalProperties": false,
        "description": "The suppressions file, shopify.app-security.json, and how its entries applied to the results. With review, the entries and the counts cover every check, whatever --check-id selects."
      },
      "AppSecuritySuppressionEntry": {
        "type": "object",
        "properties": {
          "index": {
            "type": "integer",
            "minimum": 0,
            "description": "The entry's index in the file's suppressions array, from 0."
          },
          "source": {
            "type": "string",
            "enum": [
              "deterministic",
              "agent"
            ],
            "description": "The source whose findings the entry suppresses."
          },
          "check": {
            "type": "string",
            "description": "The check ID that the entry names."
          },
          "kind": {
            "type": "string",
            "enum": [
              "false-positive",
              "accepted-risk"
            ],
            "description": "Why the finding is suppressed, as the entry's kind: false-positive, when the finding is a false positive, or accepted-risk, when the team accepts the risk."
          },
          "path": {
            "type": "string",
            "description": "The absolute path of the file that the entry names."
          },
          "status": {
            "type": "string",
            "enum": [
              "matched",
              "stale",
              "ambiguous",
              "not-evaluated"
            ],
            "description": "How the entry applied: matched, when it matched at least one finding; stale, when it matched nothing although its source's executed result for the check could hold the finding; ambiguous, when its code matched more than one finding, so it suppresses none; or not-evaluated, when the results can't hold the finding, because its source has no executed result for the check, or because its source's run didn't scan the entry's file."
          },
          "matchedFindingCount": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of findings that the entry matched. Each one is suppressed, apart from a deterministic finding that a prefer-agent agent result supersedes."
          },
          "likelyPath": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "null"
              }
            ],
            "description": "For a stale entry with code whose file no longer exists: the absolute path of the one finding of the same source and check, at another path, whose code or message holds the entry's code. The code probably moved there, but the entry still suppresses nothing. Otherwise null."
          },
          "candidateFindingCount": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": 0
              },
              {
                "type": "null"
              }
            ],
            "description": "For an ambiguous entry: the number of findings that its code matches and can't choose between. Otherwise null."
          },
          "likelyFinding": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "filePath": {
                    "type": "string",
                    "description": "The absolute path of the finding's file, the entry's file."
                  },
                  "line": {
                    "type": "integer",
                    "exclusiveMinimum": 0,
                    "description": "The finding's one-based line."
                  },
                  "findingNumber": {
                    "anyOf": [
                      {
                        "type": "integer",
                        "exclusiveMinimum": 0
                      },
                      {
                        "type": "null"
                      }
                    ],
                    "description": "With review, the finding's number, which review --suppress takes to re-attach the entry. Null with check, which doesn't number findings."
                  }
                },
                "required": [
                  "filePath",
                  "line",
                  "findingNumber"
                ],
                "additionalProperties": false
              },
              {
                "type": "null"
              }
            ],
            "description": "For a stale entry with code whose file still exists: the one finding of the same source and check in that file that nothing suppresses and whose flagged line holds at least two thirds of the words of the entry's code, when no other stale entry's code is that similar to it, and neither the entry's code nor that line holds a redacted secret such as shpa[REDACTED:38:a5e9444f], whose hidden text is the only text that tells two credentials apart, and the entry's code holds no secret that the CLI would redact. The code was probably edited there, for example by a rename. The entry still suppresses nothing: review --suppress with the finding's number re-attaches it, and keeps its kind and reason. Otherwise null."
          }
        },
        "required": [
          "index",
          "source",
          "check",
          "kind",
          "path",
          "status",
          "matchedFindingCount",
          "likelyPath",
          "candidateFindingCount",
          "likelyFinding"
        ],
        "additionalProperties": false,
        "description": "One entry of shopify.app-security.json, and how it applied to the results."
      },
      "AppSecurityDeterministicResultsFile": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "The absolute path of deterministic-findings.json."
          },
          "generatedAt": {
            "anyOf": [
              {
                "type": "string",
                "format": "date-time",
                "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
                "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
              },
              {
                "type": "null"
              }
            ],
            "description": "When check wrote the file, or null when the recorded time is not a valid instant."
          },
          "engine": {
            "type": "object",
            "properties": {
              "name": {
                "type": "string"
              },
              "version": {
                "type": "string"
              },
              "ruleset": {
                "type": "string"
              }
            },
            "required": [
              "name",
              "version",
              "ruleset"
            ],
            "additionalProperties": false
          },
          "scope": {
            "$ref": "#/definitions/AppSecurityScope"
          }
        },
        "required": [
          "path",
          "generatedAt",
          "engine",
          "scope"
        ],
        "additionalProperties": false,
        "description": "deterministic-findings.json, which check writes, with the scope of the scan."
      },
      "AppSecurityAgentResultsFile": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "The absolute path of agent-findings.json."
          },
          "generatedAt": {
            "anyOf": [
              {
                "type": "string",
                "format": "date-time",
                "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
                "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
              },
              {
                "type": "null"
              }
            ],
            "description": "When record wrote the file, or null when the recorded time is not a valid instant."
          },
          "engine": {
            "type": "object",
            "properties": {
              "name": {
                "type": "string"
              },
              "version": {
                "type": "string"
              }
            },
            "required": [
              "name",
              "version"
            ],
            "additionalProperties": false
          },
          "scope": {
            "$ref": "#/definitions/AppSecurityScope"
          }
        },
        "required": [
          "path",
          "generatedAt",
          "engine",
          "scope"
        ],
        "additionalProperties": false,
        "description": "agent-findings.json, which record writes, with the scope that the agent reported."
      },
      "AppSecurityDetection": {
        "type": "object",
        "properties": {
          "framework": {
            "type": "string",
            "enum": [
              "react-router",
              "none",
              "unknown",
              "mixed"
            ]
          },
          "surface": {
            "type": "string",
            "enum": [
              "react-router",
              "theme-app-extension",
              "config-only",
              "unknown",
              "mixed"
            ]
          },
          "languages": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string",
                  "description": "The language, such as typescript."
                },
                "support": {
                  "type": "string",
                  "enum": [
                    "supported",
                    "unsupported"
                  ],
                  "description": "Whether the deterministic checks analyze it."
                },
                "files": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "path": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "path"
                    ],
                    "additionalProperties": false
                  }
                }
              },
              "required": [
                "name",
                "support",
                "files"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "framework",
          "surface",
          "languages"
        ],
        "additionalProperties": false,
        "description": "What the latest check detected in the app."
      },
      "AppSecurityCoverage": {
        "type": "object",
        "properties": {
          "filesScanned": {
            "type": "integer",
            "minimum": 0,
            "description": "The number of files scanned."
          },
          "filesSkipped": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string"
                },
                "reason": {
                  "type": "string",
                  "enum": [
                    "too-large",
                    "unreadable"
                  ]
                },
                "sizeBytes": {
                  "anyOf": [
                    {
                      "type": "integer",
                      "minimum": 0
                    },
                    {
                      "type": "null"
                    }
                  ],
                  "description": "The file size, or null when unknown."
                },
                "detail": {
                  "anyOf": [
                    {
                      "type": "string",
                      "minLength": 1
                    },
                    {
                      "type": "null"
                    }
                  ],
                  "description": "Why the file was unreadable, or null when none is recorded."
                }
              },
              "required": [
                "path",
                "reason",
                "sizeBytes",
                "detail"
              ],
              "additionalProperties": false
            }
          },
          "gaps": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "code": {
                  "type": "string",
                  "enum": [
                    "skipped-file",
                    "unsupported-framework",
                    "unsupported-language",
                    "unresolved-check"
                  ]
                },
                "message": {
                  "type": "string"
                },
                "checkId": {
                  "type": [
                    "string",
                    "null"
                  ],
                  "description": "The check that the gap concerns, or null."
                },
                "filePath": {
                  "anyOf": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "null"
                    }
                  ],
                  "description": "The file that the gap concerns, or null."
                }
              },
              "required": [
                "code",
                "message",
                "checkId",
                "filePath"
              ],
              "additionalProperties": false
            }
          },
          "scanDirectories": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppSecurityScanDirectory"
            }
          }
        },
        "required": [
          "filesScanned",
          "filesSkipped",
          "gaps",
          "scanDirectories"
        ],
        "additionalProperties": false,
        "description": "What the latest check covered."
      },
      "AppSecurityCheck": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "description": "The check ID, such as CREDENTIAL_LOG_LEAKAGE."
          },
          "title": {
            "type": "string"
          },
          "severity": {
            "type": "string",
            "enum": [
              "high",
              "medium",
              "low"
            ]
          },
          "description": {
            "type": "string"
          },
          "guide": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "A guide to the check, or null when none is recorded."
          },
          "docsUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ],
            "description": "The check's page on shopify.dev, or null when the results files predate it."
          },
          "currentVersion": {
            "anyOf": [
              {
                "type": "integer",
                "exclusiveMinimum": 0
              },
              {
                "type": "null"
              }
            ],
            "description": "The version of the check that this CLI runs, or null when this CLI has no such check."
          },
          "precedence": {
            "type": "string",
            "enum": [
              "union",
              "prefer-agent"
            ],
            "description": "How the sources combine: union keeps both sources' findings; prefer-agent lets the agent result replace the deterministic one."
          },
          "appliedPrecedence": {
            "type": "string",
            "enum": [
              "union",
              "prefer-agent"
            ],
            "description": "The precedence that applied: union when a prefer-agent agent result is older than the deterministic one, or when the agent result is outdated (agentResultOutdated)."
          },
          "agentResultOutdated": {
            "type": "boolean",
            "description": "Whether the agent recorded the check for another version than currentVersion, such as before a Shopify CLI upgrade that changed the check. Such an agent result settles nothing: status is unresolved, and appliedPrecedence is union, until the agent records the check again."
          },
          "status": {
            "type": "string",
            "enum": [
              "executed",
              "not-applicable",
              "unresolved"
            ],
            "description": "The combined status. Under union, executed when either source executed the check. Unresolved when agentResultOutdated is true."
          },
          "bySource": {
            "type": "object",
            "properties": {
              "deterministic": {
                "anyOf": [
                  {
                    "$ref": "#/definitions/AppSecuritySourceResult"
                  },
                  {
                    "type": "null"
                  }
                ],
                "description": "One source's own result for a check."
              },
              "agent": {
                "anyOf": [
                  {
                    "$ref": "#/definitions/AppSecuritySourceResult"
                  },
                  {
                    "type": "null"
                  }
                ],
                "description": "One source's own result for a check."
              }
            },
            "required": [
              "deterministic",
              "agent"
            ],
            "additionalProperties": false,
            "description": "Each source's own result, or null when that source didn't record the check."
          },
          "findings": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppSecurityFinding"
            },
            "description": "Every finding of both sources, including suppressed and superseded ones, whatever --verbose. Sorted by file, line, then source."
          }
        },
        "required": [
          "id",
          "title",
          "severity",
          "description",
          "guide",
          "docsUrl",
          "currentVersion",
          "precedence",
          "appliedPrecedence",
          "agentResultOutdated",
          "status",
          "bySource",
          "findings"
        ],
        "additionalProperties": false,
        "description": "One check, combined from both results files."
      },
      "AppSecuritySourceResult": {
        "type": "object",
        "properties": {
          "version": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "description": "The check version: the catalog version for deterministic results, the one the agent claimed for agent results."
          },
          "status": {
            "type": "string",
            "enum": [
              "executed",
              "not-applicable",
              "unresolved"
            ],
            "description": "The source's own status for the check."
          },
          "reason": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "code": {
                    "type": "string",
                    "description": "A short code. Agent codes are free-form. Deterministic codes: capability_absent, no_relevant_files, unsupported_framework, unsupported_language, parser_unavailable, agent_investigation_required, input_rejected."
                  },
                  "message": {
                    "type": "string"
                  }
                },
                "required": [
                  "code",
                  "message"
                ],
                "additionalProperties": false
              },
              {
                "type": "null"
              }
            ],
            "description": "Why the check is unresolved or not applicable, or null when none is recorded."
          },
          "analysisMode": {
            "anyOf": [
              {
                "type": "string",
                "enum": [
                  "regex",
                  "structured-config",
                  "ast"
                ]
              },
              {
                "type": "null"
              }
            ],
            "description": "How the deterministic check analyzed the files. Null for agent results."
          },
          "generatedAt": {
            "anyOf": [
              {
                "type": "string",
                "format": "date-time",
                "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
                "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
              },
              {
                "type": "null"
              }
            ],
            "description": "When the source recorded the check, or null when the recorded time is not a valid instant."
          }
        },
        "required": [
          "version",
          "status",
          "reason",
          "analysisMode",
          "generatedAt"
        ],
        "additionalProperties": false,
        "description": "One source's own result for a check."
      },
      "AppSecurityFinding": {
        "anyOf": [
          {
            "$ref": "#/definitions/AppSecurityDeterministicFinding"
          },
          {
            "$ref": "#/definitions/AppSecurityAgentFinding"
          }
        ]
      },
      "AppSecurityDeterministicFinding": {
        "type": "object",
        "properties": {
          "source": {
            "type": "string",
            "const": "deterministic"
          },
          "number": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "description": "The finding's number, from 1, which --suppress takes. Every finding of every check has one, whatever --check-id and --verbose, in the order of checks then findings. It names the same finding for the same results files, which resultsDigest identifies."
          },
          "disposition": {
            "type": "string",
            "enum": [
              "active",
              "suppressed",
              "superseded"
            ],
            "description": "Whether the finding counts: active; suppressed, by an entry of shopify.app-security.json or by the agent, so it doesn't count for valid or blocking; or superseded, a deterministic finding that a check's prefer-agent agent result replaces."
          },
          "location": {
            "$ref": "#/definitions/AppSecurityLocation"
          },
          "message": {
            "type": "string",
            "description": "What the finding is, redacted."
          },
          "snippet": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The flagged code, redacted, or null when none is recorded."
          },
          "evidence": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppSecurityEvidence"
            }
          },
          "fix": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "description": {
                    "type": "string"
                  },
                  "guide": {
                    "anyOf": [
                      {
                        "type": "string",
                        "minLength": 1
                      },
                      {
                        "type": "null"
                      }
                    ],
                    "description": "A guide to the fix, or null when none is recorded."
                  },
                  "automated": {
                    "type": "boolean",
                    "description": "Whether the fix can be applied automatically."
                  }
                },
                "required": [
                  "description",
                  "guide",
                  "automated"
                ],
                "additionalProperties": false
              },
              {
                "type": "null"
              }
            ],
            "description": "How to fix the finding, or null when none is recorded."
          },
          "suppression": {
            "anyOf": [
              {
                "$ref": "#/definitions/AppSecurityFindingSuppression"
              },
              {
                "type": "null"
              }
            ],
            "description": "The entry of shopify.app-security.json that suppresses the finding. Also set on a superseded finding that an entry matched. Null otherwise."
          }
        },
        "required": [
          "source",
          "number",
          "disposition",
          "location",
          "message",
          "snippet",
          "evidence",
          "fix",
          "suppression"
        ],
        "additionalProperties": false,
        "description": "A finding from deterministic-findings.json."
      },
      "AppSecurityAgentFinding": {
        "type": "object",
        "properties": {
          "source": {
            "type": "string",
            "const": "agent"
          },
          "number": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "description": "The finding's number, from 1, which --suppress takes. Every finding of every check has one, whatever --check-id and --verbose, in the order of checks then findings. It names the same finding for the same results files, which resultsDigest identifies."
          },
          "disposition": {
            "type": "string",
            "enum": [
              "active",
              "suppressed",
              "superseded"
            ],
            "description": "Whether the finding counts: active; suppressed, by an entry of shopify.app-security.json or by the agent, so it doesn't count for valid or blocking; or superseded, a deterministic finding that a check's prefer-agent agent result replaces."
          },
          "location": {
            "$ref": "#/definitions/AppSecurityLocation"
          },
          "message": {
            "type": "string",
            "description": "What the finding is, redacted."
          },
          "snippet": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The flagged code, redacted, or null when none is recorded."
          },
          "evidence": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppSecurityEvidence"
            }
          },
          "confidence": {
            "anyOf": [
              {
                "type": "string",
                "enum": [
                  "high",
                  "medium",
                  "low"
                ]
              },
              {
                "type": "null"
              }
            ],
            "description": "The agent's confidence, or null when it didn't report one."
          },
          "reasoning": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The agent's reasoning, redacted, or null when none is recorded."
          },
          "suppression": {
            "anyOf": [
              {
                "$ref": "#/definitions/AppSecurityFindingSuppression"
              },
              {
                "type": "null"
              }
            ],
            "description": "What suppresses the finding: an entry of shopify.app-security.json, which comes first, or the agent's own suppression. Null when the finding is not suppressed."
          }
        },
        "required": [
          "source",
          "number",
          "disposition",
          "location",
          "message",
          "snippet",
          "evidence",
          "confidence",
          "reasoning",
          "suppression"
        ],
        "additionalProperties": false,
        "description": "A finding from agent-findings.json."
      },
      "AppSecurityLocation": {
        "type": "object",
        "properties": {
          "filePath": {
            "type": "string",
            "description": "The absolute path of the file."
          },
          "line": {
            "anyOf": [
              {
                "type": "integer",
                "exclusiveMinimum": 0
              },
              {
                "type": "null"
              }
            ],
            "description": "The one-based line, or null for the whole file."
          },
          "column": {
            "anyOf": [
              {
                "type": "integer",
                "exclusiveMinimum": 0
              },
              {
                "type": "null"
              }
            ],
            "description": "The one-based column, or null when none is recorded."
          }
        },
        "required": [
          "filePath",
          "line",
          "column"
        ],
        "additionalProperties": false,
        "description": "A place in a file."
      },
      "AppSecurityEvidence": {
        "type": "object",
        "properties": {
          "location": {
            "$ref": "#/definitions/AppSecurityLocation"
          },
          "quote": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The quoted source, redacted, or null when none is recorded."
          }
        },
        "required": [
          "location",
          "quote"
        ],
        "additionalProperties": false,
        "description": "Source that supports a finding."
      },
      "AppSecurityFindingSuppression": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "justification": {
                "type": "string",
                "description": "The entry's reason."
              },
              "origin": {
                "type": "string",
                "const": "file",
                "description": "An entry of shopify.app-security.json suppresses the finding."
              },
              "entryIndex": {
                "type": "integer",
                "minimum": 0,
                "description": "The entry's index in the file, from 0, as in suppressions.entries."
              },
              "kind": {
                "type": "string",
                "enum": [
                  "false-positive",
                  "accepted-risk"
                ],
                "description": "Why the finding is suppressed, as the entry's kind: false-positive, when the finding is a false positive, or accepted-risk, when the team accepts the risk."
              }
            },
            "required": [
              "justification",
              "origin",
              "entryIndex",
              "kind"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "justification": {
                "type": "string",
                "description": "The agent's justification."
              },
              "origin": {
                "type": "string",
                "const": "agent",
                "description": "The agent suppressed the finding when it recorded it."
              }
            },
            "required": [
              "justification",
              "origin"
            ],
            "additionalProperties": false
          }
        ],
        "description": "What suppresses a finding, and why."
      },
      "AppSecuritySavedSuppressions": {
        "type": "object",
        "properties": {
          "filePath": {
            "type": "string",
            "description": "The absolute path of shopify.app-security.json."
          },
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AppSecuritySavedSuppression"
            },
            "description": "The entries that were added or extended: the one for the --suppress finding, then one for each companion with --include-superseded."
          },
          "companionFindingNumbers": {
            "type": "array",
            "items": {
              "type": "integer",
              "exclusiveMinimum": 0
            },
            "description": "The numbers of the finding's companions that weren't suppressed because --include-superseded wasn't passed: superseded deterministic findings of the same check in the same file, which check --blocking still counts because it reads no agent results."
          }
        },
        "required": [
          "filePath",
          "entries",
          "companionFindingNumbers"
        ],
        "additionalProperties": false,
        "description": "What --suppress saved to shopify.app-security.json."
      },
      "AppSecuritySavedSuppression": {
        "type": "object",
        "properties": {
          "index": {
            "type": "integer",
            "minimum": 0,
            "description": "The entry's index in the file's suppressions array, from 0."
          },
          "change": {
            "type": "string",
            "enum": [
              "added",
              "code-replaced"
            ],
            "description": "added: a new entry at the end of the file. code-replaced: a stale entry that review --suppress re-attached to its likely finding: it got the finding's code, and kept its other fields, apart from a kind or reason that --kind or --reason replaced."
          },
          "source": {
            "type": "string",
            "enum": [
              "deterministic",
              "agent"
            ],
            "description": "The source whose findings the entry suppresses."
          },
          "check": {
            "type": "string",
            "description": "The check ID that the entry names."
          },
          "kind": {
            "type": "string",
            "enum": [
              "false-positive",
              "accepted-risk"
            ],
            "description": "Why the finding is suppressed, as the entry's kind: false-positive, when the finding is a false positive, or accepted-risk, when the team accepts the risk."
          },
          "path": {
            "type": "string",
            "description": "The absolute path of the file that the entry names."
          },
          "code": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The entry's code, redacted, which names the finding in the file. Null for a finding without a line: the entry then covers every finding of the check in the file."
          },
          "reason": {
            "type": "string",
            "description": "Why the finding is suppressed."
          },
          "previous": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "code": {
                    "anyOf": [
                      {
                        "type": "string",
                        "minLength": 1
                      },
                      {
                        "type": "null"
                      }
                    ],
                    "description": "The entry's code before the change, redacted."
                  },
                  "kind": {
                    "type": "string",
                    "enum": [
                      "false-positive",
                      "accepted-risk"
                    ],
                    "description": "Why the finding is suppressed, as the entry's kind: false-positive, when the finding is a false positive, or accepted-risk, when the team accepts the risk."
                  },
                  "reason": {
                    "type": "string",
                    "description": "The entry's reason before the change."
                  }
                },
                "required": [
                  "code",
                  "kind",
                  "reason"
                ],
                "additionalProperties": false
              },
              {
                "type": "null"
              }
            ],
            "description": "For code-replaced: the code, kind and reason that the entry had before the change. Otherwise null."
          },
          "findingNumber": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "description": "The number of the finding that the entry was saved for."
          }
        },
        "required": [
          "index",
          "change",
          "source",
          "check",
          "kind",
          "path",
          "code",
          "reason",
          "previous",
          "findingNumber"
        ],
        "additionalProperties": false,
        "description": "An entry of shopify.app-security.json that --suppress saved, as the file now holds it."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app security review

  $ shopify app security review --interactive

  $ shopify app security review --check-id COMMITTED_SECRET --verbose

  $ shopify app security review --suppress 3 --kind false-positive --reason="A fake token in a test fixture." --results-digest 1a2b3c4d5e6f

  $ shopify app security review --suppress 2 --kind accepted-risk --reason="Kept until the migration ships." --include-superseded

  $ shopify app security review --blocking high
```

## `shopify app subscription-migrations cancel`

Cancels app subscription migration operations.

```
USAGE
  $ shopify app subscription-migrations cancel --id <value>... [--auth-alias <value>] [--client-id <value> | -c <value>] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --id=<value>...
      (required) The app subscription migration operation ID. Can be specified multiple times.
      [env: SHOPIFY_FLAG_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Cancels app subscription migration operations.

  Cancels app subscription migration operations.

  Canceling stops additional unprocessed shops, but does not undo shops that have already been scheduled or migrated.
  Use `unschedule` for reversible schedules.

  Repeat `--id` to cancel every operation GID returned by a multi-batch submission. Use `--json` to output the resulting
  operation states and per-shop results as structured JSON.

  Run the command from an app project. By default, it uses the Client ID from the active app configuration. Use `--path`
  to select an app directory or `--config` to select a configuration. Pass `--client-id` to select a different app
  within the project. Use `--reset` to relink the app.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `MigrationCancellationResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "partial"
        ]
      },
      "operations": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/MigrationCancellationOutcome"
        }
      }
    },
    "required": [
      "status",
      "operations"
    ],
    "additionalProperties": false,
    "title": "MigrationCancellationResult",
    "definitions": {
      "MigrationCancellationOutcome": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "status": {
                "type": "string",
                "const": "success"
              },
              "operationGid": {
                "type": "string",
                "pattern": "^gid:\\/\\/shopify\\/AppSubscriptionMigrationOperation\\/[^/]+$",
                "description": "The Shopify AppSubscriptionMigrationOperation GID."
              },
              "operation": {
                "$ref": "#/definitions/MigrationOperation"
              }
            },
            "required": [
              "status",
              "operationGid",
              "operation"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "status": {
                "type": "string",
                "const": "failed"
              },
              "operationGid": {
                "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/0/properties/operationGid"
              },
              "operation": {
                "anyOf": [
                  {
                    "$ref": "#/definitions/MigrationOperation"
                  },
                  {
                    "type": "null"
                  }
                ]
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "type": "object",
                        "properties": {
                          "userErrors": {
                            "type": "array",
                            "items": {
                              "$ref": "#/definitions/MigrationUserError"
                            }
                          }
                        },
                        "required": [
                          "userErrors"
                        ],
                        "additionalProperties": false
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "details"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "anyOf": [
                      {
                        "type": "object",
                        "properties": {
                          "type": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/type"
                          },
                          "message": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/message"
                          },
                          "code": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/code"
                          },
                          "tryMessage": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                          },
                          "nextSteps": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                          },
                          "customSections": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/customSections"
                          },
                          "details": {
                            "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                          }
                        },
                        "required": [
                          "type",
                          "message"
                        ],
                        "additionalProperties": false
                      },
                      {
                        "type": "object",
                        "properties": {
                          "type": {
                            "type": "string",
                            "const": "bug"
                          },
                          "message": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/message"
                          },
                          "code": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/code"
                          },
                          "tryMessage": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                          },
                          "nextSteps": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                          },
                          "customSections": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/customSections"
                          },
                          "details": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/1/anyOf/0/properties/details"
                          },
                          "stack": {
                            "type": "string"
                          }
                        },
                        "required": [
                          "type",
                          "message"
                        ],
                        "additionalProperties": false
                      },
                      {
                        "type": "object",
                        "properties": {
                          "type": {
                            "type": "string",
                            "const": "external"
                          },
                          "message": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/message"
                          },
                          "code": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/code"
                          },
                          "tryMessage": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                          },
                          "nextSteps": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                          },
                          "customSections": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/0/properties/customSections"
                          },
                          "details": {
                            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/1/properties/error/anyOf/1/anyOf/0/properties/details"
                          },
                          "command": {
                            "type": "string"
                          },
                          "args": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            }
                          }
                        },
                        "required": [
                          "type",
                          "message",
                          "command",
                          "args"
                        ],
                        "additionalProperties": false
                      }
                    ]
                  }
                ]
              }
            },
            "required": [
              "status",
              "operationGid",
              "operation",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      },
      "MigrationOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "$ref": "#/definitions/MigrationCancellationOutcome/anyOf/0/properties/operationGid"
          },
          "status": {
            "type": "string",
            "minLength": 1,
            "description": "Upstream status: RUNNING, COMPLETED, FAILED, or CANCELED."
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "results": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "shopGid": {
                  "type": "string",
                  "pattern": "^gid:\\/\\/shopify\\/Shop\\/\\d+$",
                  "description": "The Shopify Shop GID."
                },
                "code": {
                  "type": "string",
                  "minLength": 1,
                  "description": "The upstream per-shop migration result code."
                }
              },
              "required": [
                "shopGid",
                "code"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "gid",
          "status",
          "total",
          "results"
        ],
        "additionalProperties": false
      },
      "MigrationUserError": {
        "type": "object",
        "properties": {
          "message": {
            "type": "string"
          },
          "fieldPath": {
            "anyOf": [
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "message",
          "fieldPath"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app subscription-migrations cancel --id <operation-id>

  $ shopify app subscription-migrations cancel --path ../my-app --config staging --id <operation-id-1> --id <operation-id-2>

  $ shopify app subscription-migrations cancel --client-id <client-id> --id <operation-id> --json
```

## `shopify app subscription-migrations list`

Lists app subscriptions eligible for migration.

```
USAGE
  $ shopify app subscription-migrations list [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--status UNSCHEDULED|SCHEDULED|MIGRATED] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --status=<option>
      Filter subscriptions by migration status.
      [env: SHOPIFY_FLAG_STATUS]
      <options: UNSCHEDULED|SCHEDULED|MIGRATED>

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Lists app subscriptions eligible for migration.

  Lists every app subscription eligible for migration.

  By default, the command writes CSV to stdout, streaming each page of results as it arrives. If a later page fails, the
  rows already written remain valid CSV. Use `--json` to fetch all pages first and then write a single JSON envelope to
  stdout. Use shell redirection to save either format, for example `shopify app subscription-migrations list >
  subscriptions.csv` or `shopify app subscription-migrations list --json > subscriptions.json`.

  Use `--status` to filter subscriptions by migration status. Supported values are `UNSCHEDULED`, `SCHEDULED`, and
  `MIGRATED`.

  Run the command from an app project. By default, it uses the Client ID from the active app configuration. Use `--path`
  to select an app directory or `--config` to select a configuration. Pass `--client-id` to select a different app
  within the project. Use `--reset` to relink the app.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `MigrationListResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "subscriptions": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/MigratableSubscription"
        },
        "description": "The complete list across every fetched page."
      }
    },
    "required": [
      "subscriptions"
    ],
    "additionalProperties": false,
    "title": "MigrationListResult",
    "definitions": {
      "MigratableSubscription": {
        "type": "object",
        "properties": {
          "shopGid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/Shop\\/\\d+$",
            "description": "The Shopify Shop GID."
          },
          "status": {
            "type": "string",
            "description": "Known values: UNSCHEDULED, SCHEDULED, MIGRATED."
          },
          "manualSubscriptionName": {
            "type": [
              "string",
              "null"
            ]
          },
          "manualSubscriptionPrice": {
            "anyOf": [
              {
                "$ref": "#/definitions/MigratableSubscriptionPrice"
              },
              {
                "type": "null"
              }
            ]
          },
          "manualSubscriptionInterval": {
            "type": "string",
            "description": "Known values: EVERY_30_DAYS, ANNUAL."
          },
          "targetPlanHandle": {
            "type": [
              "string",
              "null"
            ]
          },
          "notification": {
            "anyOf": [
              {
                "$ref": "#/definitions/MigratableSubscriptionNotification"
              },
              {
                "type": "null"
              }
            ]
          },
          "priceBehavior": {
            "type": [
              "string",
              "null"
            ],
            "description": "Known values: HONOR_BILLING_PRICE, PLAN_PRICE."
          },
          "effectiveDate": {
            "anyOf": [
              {
                "anyOf": [
                  {
                    "type": "string",
                    "format": "date"
                  },
                  {
                    "type": "string",
                    "format": "date-time",
                    "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$"
                  }
                ]
              },
              {
                "type": "null"
              }
            ],
            "description": "The upstream calendar date or whole-second UTC instant; date-only values retain their format."
          },
          "lastFailureReason": {
            "type": [
              "string",
              "null"
            ],
            "description": "Known values: SUPERSEDED, SCHEDULING_FAILED."
          }
        },
        "required": [
          "shopGid",
          "status",
          "manualSubscriptionName",
          "manualSubscriptionPrice",
          "manualSubscriptionInterval",
          "targetPlanHandle",
          "notification",
          "priceBehavior",
          "effectiveDate",
          "lastFailureReason"
        ],
        "additionalProperties": false,
        "description": "All subscription projection fields are present; unavailable values are null."
      },
      "MigratableSubscriptionPrice": {
        "type": "object",
        "properties": {
          "amount": {
            "type": "string",
            "pattern": "^-?\\d+(?:\\.\\d+)?$"
          },
          "currencyCode": {
            "type": "string",
            "pattern": "^[A-Z]{3}$"
          }
        },
        "required": [
          "amount",
          "currencyCode"
        ],
        "additionalProperties": false
      },
      "MigratableSubscriptionNotification": {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "description": "Known values: NONE, OPT_OUT, WHEN_REQUIRED."
          },
          "optOutDeadline": {
            "anyOf": [
              {
                "$ref": "#/definitions/MigratableSubscription/properties/effectiveDate/anyOf/0/anyOf/1"
              },
              {
                "type": "null"
              }
            ]
          },
          "sentAt": {
            "anyOf": [
              {
                "$ref": "#/definitions/MigratableSubscription/properties/effectiveDate/anyOf/0/anyOf/1"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "kind",
          "optOutDeadline",
          "sentAt"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app subscription-migrations list

  $ shopify app subscription-migrations list --status SCHEDULED > scheduled-subscriptions.csv

  $ shopify app subscription-migrations list --json

  $ shopify app subscription-migrations list --json > subscriptions.json

  $ shopify app subscription-migrations list --client-id <client-id> > subscriptions.csv
```

## `shopify app subscription-migrations schedule`

Schedules manual-billing subscriptions to migrate to Shopify-managed app pricing.

```
USAGE
  $ shopify app subscription-migrations schedule [--auth-alias <value>] [--client-id <value> | -c <value>] [-f] [-i <value>] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose] [--watch]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -f, --force
      Skip confirmation. Required if non interactive.
      [env: SHOPIFY_FLAG_FORCE]

  -i, --input=<value>
      Path to the migration CSV. If omitted, standard input is used.
      [env: SHOPIFY_FLAG_INPUT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --watch
      Display the current operation state while polling, then output the final outcome when every operation reaches a
      terminal status.
      [env: SHOPIFY_FLAG_WATCH]

DESCRIPTION
  Schedules manual-billing subscriptions to migrate to Shopify-managed app pricing.

  Schedules manual-billing subscriptions to migrate to Shopify-managed app pricing.

  When `--input` is omitted, the command reads CSV data from stdin. Use `--input <path>` to read from a file. `--input
  -` is also supported as an explicit stdin path.

  - Required CSV columns: `shop_id`, `target_plan_handle`, and `price_behavior`.
  - Optional CSV column: `notification`.
  - Example header: `shop_id,target_plan_handle,price_behavior,notification`.
  - Example row: `123456789,pro,HONOR_BILLING_PRICE,WHEN_REQUIRED`.

  `price_behavior` must be `HONOR_BILLING_PRICE` or `PLAN_PRICE`. `notification` can be `OPT_OUT` or `WHEN_REQUIRED` and
  defaults to `WHEN_REQUIRED` when omitted or blank.

  Validation is atomic: the command submits no operations unless the entire CSV is valid. Valid rows are submitted in
  batches of 250 shops. Preserve every operation GID printed by the command so you can check or cancel the submitted
  operations.

  Run the command from an app project. By default, it uses the Client ID from the active app configuration. Use `--path`
  to select an app directory or `--config` to select a configuration. Pass `--client-id` to select a different app
  within the project. Use `--reset` to relink the app.

  Use `--force` to skip confirmation and immediately submit every valid row. With `--watch`, human-readable output shows
  accepted identifiers before polling begins, then displays operation progress and the final outcome. With `--json
  --watch`, the command outputs one structured JSON document after every operation reaches a terminal status.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `MigrationSubmissionResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "changed": {
            "type": "boolean"
          },
          "clientId": {
            "type": "string",
            "minLength": 1,
            "description": "The app client ID, not a Shopify GID."
          },
          "action": {
            "type": "string",
            "enum": [
              "schedule",
              "unschedule"
            ]
          },
          "inputDigest": {
            "type": "string",
            "minLength": 1
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "operations": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/SubmittedMigrationOperation"
            }
          }
        },
        "required": [
          "status",
          "changed",
          "clientId",
          "action",
          "inputDigest",
          "total",
          "operations"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "partial"
          },
          "changed": {
            "type": "boolean"
          },
          "clientId": {
            "type": "string",
            "minLength": 1,
            "description": "The app client ID, not a Shopify GID."
          },
          "action": {
            "type": "string",
            "enum": [
              "schedule",
              "unschedule"
            ]
          },
          "inputDigest": {
            "type": "string",
            "minLength": 1
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "operations": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/SubmittedMigrationOperation"
            }
          },
          "failure": {
            "$ref": "#/definitions/MigrationSubmissionFailure"
          }
        },
        "required": [
          "status",
          "changed",
          "clientId",
          "action",
          "inputDigest",
          "total",
          "operations",
          "failure"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "cancelled"
          },
          "changed": {
            "type": "boolean",
            "const": false
          },
          "action": {
            "type": "string",
            "enum": [
              "schedule",
              "unschedule"
            ]
          },
          "reason": {
            "type": "string"
          }
        },
        "required": [
          "status",
          "changed",
          "action",
          "reason"
        ],
        "additionalProperties": false
      }
    ],
    "title": "MigrationSubmissionResult",
    "definitions": {
      "SubmittedMigrationOperation": {
        "type": "object",
        "properties": {
          "batchIndex": {
            "type": "integer",
            "minimum": 0
          },
          "batchPayloadDigest": {
            "type": "string",
            "minLength": 1
          },
          "operation": {
            "$ref": "#/definitions/MigrationOperation"
          }
        },
        "required": [
          "batchIndex",
          "batchPayloadDigest",
          "operation"
        ],
        "additionalProperties": false
      },
      "MigrationOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/AppSubscriptionMigrationOperation\\/[^/]+$",
            "description": "The Shopify AppSubscriptionMigrationOperation GID."
          },
          "status": {
            "type": "string",
            "minLength": 1,
            "description": "Upstream status: RUNNING, COMPLETED, FAILED, or CANCELED."
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "results": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "shopGid": {
                  "type": "string",
                  "pattern": "^gid:\\/\\/shopify\\/Shop\\/\\d+$",
                  "description": "The Shopify Shop GID."
                },
                "code": {
                  "type": "string",
                  "minLength": 1,
                  "description": "The upstream per-shop migration result code."
                }
              },
              "required": [
                "shopGid",
                "code"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "gid",
          "status",
          "total",
          "results"
        ],
        "additionalProperties": false
      },
      "MigrationSubmissionFailure": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "submission"
              },
              "batchIndex": {
                "type": "integer",
                "minimum": 0
              },
              "userErrors": {
                "type": "array",
                "items": {
                  "$ref": "#/definitions/MigrationUserError"
                }
              }
            },
            "required": [
              "type",
              "batchIndex",
              "userErrors"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "operations"
              },
              "operationGids": {
                "type": "array",
                "items": {
                  "$ref": "#/definitions/MigrationOperation/properties/gid"
                }
              }
            },
            "required": [
              "type",
              "operationGids"
            ],
            "additionalProperties": false
          }
        ]
      },
      "MigrationUserError": {
        "type": "object",
        "properties": {
          "message": {
            "type": "string"
          },
          "fieldPath": {
            "anyOf": [
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "message",
          "fieldPath"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app subscription-migrations schedule --input migrations.csv --force

  cat migrations.csv | shopify app subscription-migrations schedule --force

  $ shopify app subscription-migrations schedule --input migrations.csv --path ../my-app --config staging --force --json

  $ shopify app subscription-migrations schedule --input migrations.csv --client-id <client-id> --force

  $ shopify app subscription-migrations schedule --input - --force --watch
```

## `shopify app subscription-migrations status`

Checks the status of app subscription migration operations.

```
USAGE
  $ shopify app subscription-migrations status --id <value>... [--auth-alias <value>] [--client-id <value> | -c <value>] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose] [--watch]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --id=<value>...
      (required) The app subscription migration operation ID. Can be specified multiple times.
      [env: SHOPIFY_FLAG_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --watch
      Display the current operation state while polling, then output the final state when every operation reaches a
      terminal status.
      [env: SHOPIFY_FLAG_WATCH]

DESCRIPTION
  Checks the status of app subscription migration operations.

  Checks app subscription migration operation status.

  Repeat `--id` for every operation GID returned by a multi-batch submission. With `--watch`, the command displays the
  current state while polling and outputs the final state after all requested operations reach a terminal status.

  `RUNNING` means an operation is still processing. `COMPLETED` means processing finished, but you must inspect the
  per-shop results to confirm each outcome. `FAILED` means the operation failed, and `CANCELED` means cancellation
  stopped further processing.

  Use `--json` to output every operation and its per-shop results as structured JSON.

  Run the command from an app project. By default, it uses the Client ID from the active app configuration. Use `--path`
  to select an app directory or `--config` to select a configuration. Pass `--client-id` to select a different app
  within the project. Use `--reset` to relink the app.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `MigrationStatusResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "operations": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/MigrationOperation"
        }
      }
    },
    "required": [
      "operations"
    ],
    "additionalProperties": false,
    "title": "MigrationStatusResult",
    "definitions": {
      "MigrationOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/AppSubscriptionMigrationOperation\\/[^/]+$",
            "description": "The Shopify AppSubscriptionMigrationOperation GID."
          },
          "status": {
            "type": "string",
            "minLength": 1,
            "description": "Upstream status: RUNNING, COMPLETED, FAILED, or CANCELED."
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "results": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "shopGid": {
                  "type": "string",
                  "pattern": "^gid:\\/\\/shopify\\/Shop\\/\\d+$",
                  "description": "The Shopify Shop GID."
                },
                "code": {
                  "type": "string",
                  "minLength": 1,
                  "description": "The upstream per-shop migration result code."
                }
              },
              "required": [
                "shopGid",
                "code"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "gid",
          "status",
          "total",
          "results"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app subscription-migrations status --id <operation-id>

  $ shopify app subscription-migrations status --path ../my-app --config staging --id <operation-id-1> --id <operation-id-2> --watch

  $ shopify app subscription-migrations status --client-id <client-id> --id <operation-id> --json
```

## `shopify app subscription-migrations unschedule`

Reverses app subscription migrations that are still scheduled.

```
USAGE
  $ shopify app subscription-migrations unschedule [--auth-alias <value>] [--client-id <value> | -c <value>] [-f] [-i <value>] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose] [--watch]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -f, --force
      Skip confirmation. Required if non interactive.
      [env: SHOPIFY_FLAG_FORCE]

  -i, --input=<value>
      Path to the migration CSV. If omitted, standard input is used.
      [env: SHOPIFY_FLAG_INPUT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --watch
      Display the current operation state while polling, then output the final outcome when every operation reaches a
      terminal status.
      [env: SHOPIFY_FLAG_WATCH]

DESCRIPTION
  Reverses app subscription migrations that are still scheduled.

  Reverses scheduled app subscription migrations that have not migrated yet.

  When `--input` is omitted, the command reads CSV data from stdin. Use `--input <path>` to read from a file. `--input
  -` is also supported as an explicit stdin path.

  - Required CSV header: `shop_id`.
  - Example row: `123456789`.

  The CSV can contain only the `shop_id` header, or it can reuse the complete CSV supplied to `schedule`; schedule-only
  columns are ignored.

  Unscheduling is not a rollback after a subscription has migrated. The command validates the entire CSV before sending
  any mutation. Use `--force` to skip confirmation and immediately submit every valid row.

  Operations are submitted in batches of 250 shops. Preserve every operation GID printed by the command so you can check
  or cancel the submitted operations. With `--watch`, human-readable output shows accepted identifiers before polling
  begins, then displays operation progress and the final outcome. With `--json --watch`, the command outputs one
  structured JSON document after every operation reaches a terminal status.

  Run the command from an app project. By default, it uses the Client ID from the active app configuration. Use `--path`
  to select an app directory or `--config` to select a configuration. Pass `--client-id` to select a different app
  within the project. Use `--reset` to relink the app.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `MigrationSubmissionResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "changed": {
            "type": "boolean"
          },
          "clientId": {
            "type": "string",
            "minLength": 1,
            "description": "The app client ID, not a Shopify GID."
          },
          "action": {
            "type": "string",
            "enum": [
              "schedule",
              "unschedule"
            ]
          },
          "inputDigest": {
            "type": "string",
            "minLength": 1
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "operations": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/SubmittedMigrationOperation"
            }
          }
        },
        "required": [
          "status",
          "changed",
          "clientId",
          "action",
          "inputDigest",
          "total",
          "operations"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "partial"
          },
          "changed": {
            "type": "boolean"
          },
          "clientId": {
            "type": "string",
            "minLength": 1,
            "description": "The app client ID, not a Shopify GID."
          },
          "action": {
            "type": "string",
            "enum": [
              "schedule",
              "unschedule"
            ]
          },
          "inputDigest": {
            "type": "string",
            "minLength": 1
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "operations": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/SubmittedMigrationOperation"
            }
          },
          "failure": {
            "$ref": "#/definitions/MigrationSubmissionFailure"
          }
        },
        "required": [
          "status",
          "changed",
          "clientId",
          "action",
          "inputDigest",
          "total",
          "operations",
          "failure"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "cancelled"
          },
          "changed": {
            "type": "boolean",
            "const": false
          },
          "action": {
            "type": "string",
            "enum": [
              "schedule",
              "unschedule"
            ]
          },
          "reason": {
            "type": "string"
          }
        },
        "required": [
          "status",
          "changed",
          "action",
          "reason"
        ],
        "additionalProperties": false
      }
    ],
    "title": "MigrationSubmissionResult",
    "definitions": {
      "SubmittedMigrationOperation": {
        "type": "object",
        "properties": {
          "batchIndex": {
            "type": "integer",
            "minimum": 0
          },
          "batchPayloadDigest": {
            "type": "string",
            "minLength": 1
          },
          "operation": {
            "$ref": "#/definitions/MigrationOperation"
          }
        },
        "required": [
          "batchIndex",
          "batchPayloadDigest",
          "operation"
        ],
        "additionalProperties": false
      },
      "MigrationOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/AppSubscriptionMigrationOperation\\/[^/]+$",
            "description": "The Shopify AppSubscriptionMigrationOperation GID."
          },
          "status": {
            "type": "string",
            "minLength": 1,
            "description": "Upstream status: RUNNING, COMPLETED, FAILED, or CANCELED."
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "results": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "shopGid": {
                  "type": "string",
                  "pattern": "^gid:\\/\\/shopify\\/Shop\\/\\d+$",
                  "description": "The Shopify Shop GID."
                },
                "code": {
                  "type": "string",
                  "minLength": 1,
                  "description": "The upstream per-shop migration result code."
                }
              },
              "required": [
                "shopGid",
                "code"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "gid",
          "status",
          "total",
          "results"
        ],
        "additionalProperties": false
      },
      "MigrationSubmissionFailure": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "submission"
              },
              "batchIndex": {
                "type": "integer",
                "minimum": 0
              },
              "userErrors": {
                "type": "array",
                "items": {
                  "$ref": "#/definitions/MigrationUserError"
                }
              }
            },
            "required": [
              "type",
              "batchIndex",
              "userErrors"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "operations"
              },
              "operationGids": {
                "type": "array",
                "items": {
                  "$ref": "#/definitions/MigrationOperation/properties/gid"
                }
              }
            },
            "required": [
              "type",
              "operationGids"
            ],
            "additionalProperties": false
          }
        ]
      },
      "MigrationUserError": {
        "type": "object",
        "properties": {
          "message": {
            "type": "string"
          },
          "fieldPath": {
            "anyOf": [
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "message",
          "fieldPath"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify app subscription-migrations unschedule --input migrations.csv --force

  cat migrations.csv | shopify app subscription-migrations unschedule --force

  $ shopify app subscription-migrations unschedule --input migrations.csv --path ../my-app --config staging --force --json

  $ shopify app subscription-migrations unschedule --input migrations.csv --client-id <client-id> --force

  $ shopify app subscription-migrations unschedule --input - --force --watch
```

## `shopify app versions list`

List deployed versions of your app.

```
USAGE
  $ shopify app versions list [--auth-alias <value>] [--client-id <value> | -c <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--reset | ] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  List deployed versions of your app.

  Lists the deployed app versions. An app version is a snapshot of your app extensions.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppVersionsListResult` schema.

  ```json
  {
    "type": "array",
    "items": {
      "$ref": "#/definitions/AppVersion"
    },
    "title": "AppVersionsListResult",
    "definitions": {
      "AppVersion": {
        "type": "object",
        "properties": {
          "createdAt": {
            "type": "string"
          },
          "createdBy": {
            "type": "string"
          },
          "versionTag": {
            "type": [
              "string",
              "null"
            ]
          },
          "status": {
            "type": "string"
          },
          "versionId": {
            "type": "string"
          },
          "message": {
            "type": "string"
          }
        },
        "required": [
          "createdAt",
          "createdBy",
          "status",
          "versionId",
          "message"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify app webhook trigger`

Trigger delivery of a sample webhook topic payload to a designated address.

```
USAGE
  $ shopify app webhook trigger [--address <value>] [--api-version <value>] [--auth-alias <value>] [--client-id <value> |
    -c <value>] [--client-secret <value>] [--delivery-method http|google-pub-sub|event-bridge] [--help] [-j]
    [--json-schema] [--no-color] [--no-input] [--path <value>] [--reset | ] [--topic <value>] [--verbose]

FLAGS
  -c, --config=<value>
      The name of the app configuration.
      [env: SHOPIFY_FLAG_APP_CONFIG]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --address=<value>
      The URL where the webhook payload should be sent.
      You will need a different address type for each delivery-method:
      · For remote HTTP testing, use a URL that starts with https://
      · For local HTTP testing, use http://localhost:{port}/{url-path}
      · For Google Pub/Sub, use pubsub://{project-id}:{topic-id}
      · For Amazon EventBridge, use an Amazon Resource Name (ARN) starting with arn:aws:events:. Required if non
      interactive.
      [env: SHOPIFY_FLAG_ADDRESS]

  --api-version=<value>
      The API Version of the webhook topic. Required if non interactive.
      [env: SHOPIFY_FLAG_API_VERSION]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --client-id=<value>
      The Client ID of your app.
      [env: SHOPIFY_FLAG_CLIENT_ID]

  --client-secret=<value>
      Your app's client secret. This secret allows us to return the X-Shopify-Hmac-SHA256 header that lets you validate
      the origin of the response that you receive.
      [env: SHOPIFY_FLAG_CLIENT_SECRET]

  --delivery-method=<option>
      Method chosen to deliver the topic payload. If not passed, it's inferred from the address.
      [env: SHOPIFY_FLAG_DELIVERY_METHOD]
      <options: http|google-pub-sub|event-bridge>

  --help
      This help. When you run the trigger command the CLI will prompt you for any information that isn't passed using
      flags.
      [env: SHOPIFY_FLAG_HELP]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to your app directory.
      [env: SHOPIFY_FLAG_PATH]

  --reset
      Reset all your settings.
      [env: SHOPIFY_FLAG_RESET]

  --topic=<value>
      The requested webhook topic. Required if non interactive.
      [env: SHOPIFY_FLAG_TOPIC]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Trigger delivery of a sample webhook topic payload to a designated address.


  Triggers the delivery of a sample Admin API event topic payload to a designated address.

  You should use this command to experiment with webhooks, to initially test your webhook configuration, or for unit
  testing. However, to test your webhook configuration from end to end, you should always trigger webhooks by performing
  the related action in Shopify.

  Because most webhook deliveries use remote endpoints, you can trigger the command from any directory where you can use
  Shopify CLI, and send the webhook to any of the supported endpoint types. For example, you can run the command from
  your app's local directory, but send the webhook to a staging environment endpoint.

  To learn more about using webhooks in a Shopify app, refer to "Webhooks overview"
  (https://shopify.dev/docs/apps/webhooks).

  ### Limitations

  - Webhooks triggered using this method always have the same payload, so they can't be used to test scenarios that
  differ based on the payload contents.
  - Webhooks triggered using this method aren't retried when they fail.
  - Trigger requests are rate-limited using the "Partner API rate limit"
  (https://shopify.dev/docs/api/partner#rate_limits).
  - You can't use this method to validate your API webhook subscriptions.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AppWebhookTriggerResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "delivery": {
        "$ref": "#/definitions/AppWebhookDelivery"
      }
    },
    "required": [
      "status",
      "delivery"
    ],
    "additionalProperties": false,
    "title": "AppWebhookTriggerResult",
    "definitions": {
      "AppWebhookDelivery": {
        "type": "object",
        "properties": {
          "topic": {
            "type": "string"
          },
          "apiVersion": {
            "type": "string"
          },
          "deliveryMethod": {
            "type": "string",
            "enum": [
              "localhost",
              "http",
              "google-pub-sub",
              "event-bridge"
            ]
          },
          "address": {
            "type": "string"
          },
          "status": {
            "type": "string",
            "enum": [
              "delivered",
              "enqueued"
            ],
            "description": "Remote delivery is enqueued, not confirmed received."
          }
        },
        "required": [
          "topic",
          "apiVersion",
          "deliveryMethod",
          "address",
          "status"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify auth login`

Logs you in to your Shopify account.

```
USAGE
  $ shopify auth login [--alias <value>] [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --alias=<value>
      Alias of an existing session you want to use. Required if non interactive.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Logs you in to your Shopify account.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AuthLoginResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "alias": {
        "type": "string"
      }
    },
    "required": [
      "status",
      "alias"
    ],
    "additionalProperties": false,
    "title": "AuthLoginResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify auth logout`

Logs you out of the Shopify account or Partner account and store.

```
USAGE
  $ shopify auth logout [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Logs you out of the Shopify account or Partner account and store.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AuthLogoutResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      }
    },
    "required": [
      "status"
    ],
    "additionalProperties": false,
    "title": "AuthLogoutResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify commands`

List all shopify commands.

```
USAGE
  $ shopify commands [-c id|plugin|summary|type... | --tree] [--deprecated] [-x | ] [--hidden] [--json]
    [--no-truncate | ] [--sort id|plugin|summary|type | ]

FLAGS
  -c, --columns=<option>...
      Only show provided columns (comma-separated).
      <options: id|plugin|summary|type>

  -x, --extended
      Show extra columns.

  --deprecated
      Show deprecated commands.

  --hidden
      Show hidden commands.

  --no-truncate
      Do not truncate output.

  --sort=<option>
      [default: id] Property to sort by.
      <options: id|plugin|summary|type>

  --tree
      Show tree of commands.

GLOBAL FLAGS
  --json
      Format output as json.

DESCRIPTION
  List all shopify commands.
```

## `shopify config autocorrect off`

Disable autocorrect. Off by default.

```
USAGE
  $ shopify config autocorrect off [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Disable autocorrect. Off by default.

  Disable autocorrect. Off by default.

  When autocorrection is enabled, Shopify CLI automatically runs a corrected version of your command if a correction is
  available.

  When autocorrection is disabled, you need to confirm that you want to run corrections for mistyped commands.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AutocorrectResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "enabled": {
        "type": "boolean"
      }
    },
    "required": [
      "enabled"
    ],
    "additionalProperties": false,
    "title": "AutocorrectResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify config autocorrect on`

Enable autocorrect. Off by default.

```
USAGE
  $ shopify config autocorrect on [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Enable autocorrect. Off by default.

  Enable autocorrect. Off by default.

  When autocorrection is enabled, Shopify CLI automatically runs a corrected version of your command if a correction is
  available.

  When autocorrection is disabled, you need to confirm that you want to run corrections for mistyped commands.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AutocorrectResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "enabled": {
        "type": "boolean"
      }
    },
    "required": [
      "enabled"
    ],
    "additionalProperties": false,
    "title": "AutocorrectResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify config autocorrect status`

Check whether autocorrect is enabled or disabled. On by default.

```
USAGE
  $ shopify config autocorrect status [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Check whether autocorrect is enabled or disabled. On by default.

  Check whether autocorrect is enabled or disabled. On by default.

  When autocorrection is enabled, Shopify CLI automatically runs a corrected version of your command if a correction is
  available.

  When autocorrection is disabled, you need to confirm that you want to run corrections for mistyped commands.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AutocorrectResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "enabled": {
        "type": "boolean"
      }
    },
    "required": [
      "enabled"
    ],
    "additionalProperties": false,
    "title": "AutocorrectResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify config autoupgrade off`

Disable automatic upgrades for Shopify CLI.

```
USAGE
  $ shopify config autoupgrade off [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Disable automatic upgrades for Shopify CLI.

  Disable automatic upgrades for Shopify CLI.

  When auto-upgrade is disabled, Shopify CLI won't automatically update. Run `shopify upgrade` to update manually.

  To enable auto-upgrade, run `shopify config autoupgrade on`.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AutoUpgradeResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "enabled": {
        "type": "boolean"
      }
    },
    "required": [
      "enabled"
    ],
    "additionalProperties": false,
    "title": "AutoUpgradeResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify config autoupgrade on`

Enable automatic upgrades for Shopify CLI.

```
USAGE
  $ shopify config autoupgrade on [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Enable automatic upgrades for Shopify CLI.

  Enable automatic upgrades for Shopify CLI.

  When auto-upgrade is enabled, Shopify CLI automatically updates to the latest version once per day. Major version
  upgrades are skipped and must be done manually.

  To disable auto-upgrade, run `shopify config autoupgrade off`.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AutoUpgradeResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "enabled": {
        "type": "boolean"
      }
    },
    "required": [
      "enabled"
    ],
    "additionalProperties": false,
    "title": "AutoUpgradeResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify config autoupgrade status`

Check whether auto-upgrade is enabled or disabled.

```
USAGE
  $ shopify config autoupgrade status [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Check whether auto-upgrade is enabled or disabled.

  Check whether auto-upgrade is enabled or disabled.

  When auto-upgrade is enabled, Shopify CLI automatically updates to the latest version once per day. Major version
  upgrades are skipped and must be done manually.

  Run `shopify config autoupgrade on` or `shopify config autoupgrade off` to configure it.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `AutoUpgradeResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "enabled": {
        "type": "boolean"
      }
    },
    "required": [
      "enabled"
    ],
    "additionalProperties": false,
    "title": "AutoUpgradeResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify doc fetch`

Download a complete document from shopify.dev. Every page on shopify.dev has a Markdown version, and that is what this tool returns. Use this to pull an entire document verbatim — for example, a set of instructions an agent follows like a centrally-served skill. Pass `--language` for the language of the app you are building so code examples match your stack. For finding the relevant pieces of content across shopify.dev instead, use `doc search`.

```
USAGE
  $ shopify doc fetch --url <value> [-j] [--json-schema] [--language
    javascript|typescript|python|ruby|php|rust|curl|liquid|graphql|html] [--no-color] [--no-input] [--output <value>]
    [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --language=<option>
      Filter code examples in the returned Markdown to this language. Supply the language of the app you are building so
      examples match your stack. Optional — if omitted, or if shopify.dev does not recognize the language for a given
      page, the document includes examples in every language.
      [env: SHOPIFY_FLAG_LANGUAGE]
      <options: javascript|typescript|python|ruby|php|rust|curl|liquid|graphql|html>

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --output=<value>
      Write the document to this file path instead of printing it to stdout. With --json, stdout contains the absolute
      path and Markdown format of the written file.
      [env: SHOPIFY_FLAG_OUTPUT]

  --url=<value>
      (required) The shopify.dev URL to fetch.
      [env: SHOPIFY_FLAG_URL]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Download a complete document from shopify.dev. Every page on shopify.dev has a Markdown version, and that is what this
  tool returns. Use this to pull an entire document verbatim — for example, a set of instructions an agent follows like
  a centrally-served skill. Pass `--language` for the language of the app you are building so code examples match your
  stack. For finding the relevant pieces of content across shopify.dev instead, use `doc search`.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `DocFetchResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "document": {
            "$ref": "#/definitions/Document"
          }
        },
        "required": [
          "document"
        ],
        "additionalProperties": false
      },
      {
        "$ref": "#/definitions/DocumentFile"
      }
    ],
    "title": "DocFetchResult",
    "definitions": {
      "Document": {
        "type": "object",
        "properties": {
          "url": {
            "type": "string",
            "format": "uri",
            "description": "The requested shopify.dev document URL."
          },
          "content": {
            "type": "string",
            "description": "The document in Markdown, with the requested language filter applied."
          }
        },
        "required": [
          "url",
          "content"
        ],
        "additionalProperties": false
      },
      "DocumentFile": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "pattern": "^(?:\\/|[A-Za-z]:[\\\\/]|\\\\\\\\)",
            "description": "The absolute native path of the written file."
          },
          "format": {
            "type": "string",
            "const": "markdown",
            "description": "The file contains the original Markdown document, not a JSON wrapper."
          }
        },
        "required": [
          "path",
          "format"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  # fetch the Markdown version of a Shopify.dev page

    $ shopify doc fetch --url https://shopify.dev/docs/api/shopify-cli

  # filter code examples to the language of the app you are building

    $ shopify doc fetch --url https://shopify.dev/docs/api/shopify-cli --language ruby

  # save the document to a file instead of printing it

    $ shopify doc fetch --url https://shopify.dev/docs/api/shopify-cli --output docs/shopify-cli.md

  # return a typed document as JSON

    $ shopify doc fetch --url https://shopify.dev/docs/api/shopify-cli --json
```

## `shopify doc search`

Query the shopify.dev vector store and print the most relevant documentation chunks as JSON. Best for programmatic discovery — surfacing the relevant pieces of documentation for a topic, rather than retrieving a whole document. To download a full document verbatim, use `doc fetch`.

```
USAGE
  $ shopify doc search --query <value> [--api-name <value>] [--api-version <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --api-name=<value>
      Limit results to a specific API (for example: admin, storefront, hydrogen, functions). Unrecognized values are
      ignored.
      [env: SHOPIFY_FLAG_API_NAME]

  --api-version=<value>
      Limit results to a specific API version (for example: 2025-10, latest, current).
      [env: SHOPIFY_FLAG_API_VERSION]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --query=<value>
      (required) The search query.
      [env: SHOPIFY_FLAG_QUERY]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Query the shopify.dev vector store and print the most relevant documentation chunks as JSON. Best for programmatic
  discovery — surfacing the relevant pieces of documentation for a topic, rather than retrieving a whole document. To
  download a full document verbatim, use `doc fetch`.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `DocSearchResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "results": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/DocumentationSearchEntry"
        },
        "description": "The top matching chunks from one search request."
      },
      "pageInfo": {
        "$ref": "#/definitions/PageInfo"
      }
    },
    "required": [
      "results",
      "pageInfo"
    ],
    "additionalProperties": false,
    "title": "DocSearchResult",
    "definitions": {
      "DocumentationSearchEntry": {
        "type": "object",
        "properties": {
          "score": {
            "type": "number",
            "description": "The relevance score returned by shopify.dev."
          },
          "content": {
            "type": "string",
            "description": "The matching documentation chunk."
          },
          "url": {
            "type": "string",
            "format": "uri",
            "description": "The URL of the matching document."
          },
          "title": {
            "type": "string",
            "description": "The title of the matching document."
          },
          "domain": {
            "type": [
              "string",
              "null"
            ],
            "description": "The documentation domain, or null when unavailable."
          }
        },
        "required": [
          "score",
          "content",
          "url",
          "title",
          "domain"
        ],
        "additionalProperties": false
      },
      "PageInfo": {
        "type": "object",
        "properties": {
          "hasNextPage": {
            "type": [
              "boolean",
              "null"
            ],
            "description": "Whether more results are available, or null when unknown."
          }
        },
        "required": [
          "hasNextPage"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  # search shopify.dev for a topic
      shopify doc search --query "subscribe to webhooks"
      # narrow the search to a specific API and version
      shopify doc search --query "create a product" --api-name admin --api-version latest

  # return typed documentation results as a JSON object

    $ shopify doc search --query "subscribe to webhooks" --json
```

## `shopify help [command] [flags]`

Display help for Shopify CLI

```
USAGE
  $ shopify help [command] [flags]

ARGUMENTS
  [COMMAND...]  Command to show help for.

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -n, --nested-commands
      Include all nested commands in the output.
      [env: SHOPIFY_FLAG_CLI_NESTED_COMMANDS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

DESCRIPTION
  Display help for Shopify CLI

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HelpResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "const": "root"
          },
          "commands": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/HelpCommandSummary"
            }
          },
          "topics": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/HelpTopic"
            }
          }
        },
        "required": [
          "kind",
          "commands",
          "topics"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "const": "topic"
          },
          "topic": {
            "$ref": "#/definitions/HelpTopic"
          },
          "commands": {
            "$ref": "#/definitions/HelpResult/anyOf/0/properties/commands"
          },
          "topics": {
            "$ref": "#/definitions/HelpResult/anyOf/0/properties/topics"
          }
        },
        "required": [
          "kind",
          "topic",
          "commands",
          "topics"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "const": "command"
          },
          "command": {
            "$ref": "#/definitions/HelpCommand"
          },
          "commands": {
            "$ref": "#/definitions/HelpResult/anyOf/0/properties/commands"
          },
          "topics": {
            "$ref": "#/definitions/HelpResult/anyOf/0/properties/topics"
          }
        },
        "required": [
          "kind",
          "command",
          "commands",
          "topics"
        ],
        "additionalProperties": false
      }
    ],
    "title": "HelpResult",
    "definitions": {
      "HelpCommandSummary": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "summary": {
            "type": "string"
          },
          "hidden": {
            "type": "boolean",
            "default": false
          }
        },
        "required": [
          "id"
        ],
        "additionalProperties": false
      },
      "HelpTopic": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "hidden": {
            "type": "boolean",
            "default": false
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false
      },
      "HelpArgument": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "required": {
            "type": "boolean",
            "default": false
          },
          "hidden": {
            "type": "boolean",
            "default": false
          },
          "options": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "default": {}
        },
        "required": [
          "name"
        ],
        "additionalProperties": false
      },
      "HelpFlag": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "boolean",
              "option"
            ]
          },
          "char": {
            "type": "string"
          },
          "summary": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "env": {
            "type": "string"
          },
          "required": {
            "type": "boolean",
            "default": false
          },
          "hidden": {
            "type": "boolean",
            "default": false
          },
          "options": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "default": {},
          "multiple": {
            "type": "boolean"
          },
          "allowNo": {
            "type": "boolean"
          },
          "aliases": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "dependsOn": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "exclusive": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "exactlyOne": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "name",
          "type"
        ],
        "additionalProperties": false
      },
      "HelpCommand": {
        "type": "object",
        "properties": {
          "id": {
            "$ref": "#/definitions/HelpCommandSummary/properties/id"
          },
          "summary": {
            "$ref": "#/definitions/HelpCommandSummary/properties/summary"
          },
          "hidden": {
            "$ref": "#/definitions/HelpCommandSummary/properties/hidden"
          },
          "description": {
            "type": "string"
          },
          "aliases": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "usage": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            ]
          },
          "examples": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "object",
                  "properties": {
                    "description": {
                      "type": "string"
                    },
                    "command": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "description",
                    "command"
                  ],
                  "additionalProperties": false
                }
              ]
            }
          },
          "strict": {
            "type": "boolean",
            "default": true
          },
          "args": {
            "type": "object",
            "additionalProperties": {
              "$ref": "#/definitions/HelpArgument"
            }
          },
          "flags": {
            "type": "object",
            "additionalProperties": {
              "$ref": "#/definitions/HelpFlag"
            }
          }
        },
        "required": [
          "id",
          "aliases",
          "args",
          "flags"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen build`

Builds a Hydrogen storefront for production. The client and app worker files are compiled to a `/dist` folder in your Hydrogen project directory. With `--json --watch`, emits JSONL lifecycle and build records to stdout and diagnostics to stderr until stopped.

```
USAGE
  $ shopify hydrogen build [--bundle-stats] [--codegen-config-path <value> --codegen] [--disable-route-warning]
    [--entry <value>] [--force-client-sourcemap] [-j] [--json-schema] [--lockfile-check] [--no-color] [--no-input]
    [--path <value>] [--sourcemap] [--verbose] [--watch]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --[no-]bundle-stats
      Show a bundle size summary after building. Defaults to true, use `--no-bundle-stats` to disable.

  --codegen
      Automatically generates GraphQL types for your project’s Storefront API queries.

  --codegen-config-path=<value>
      Specifies a path to a codegen configuration file. Defaults to `<root>/codegen.ts` if this file exists.

  --disable-route-warning
      Disables any warnings about missing standard routes.
      [env: SHOPIFY_HYDROGEN_FLAG_DISABLE_ROUTE_WARNING]

  --entry=<value>
      Entry file for the worker. Defaults to `./server`.
      [env: SHOPIFY_HYDROGEN_FLAG_ENTRY]

  --force-client-sourcemap
      Client sourcemapping is avoided by default because it makes backend code visible in the browser. Use this flag to
      force enabling it.
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE_CLIENT_SOURCEMAP]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --[no-]lockfile-check
      Checks that there is exactly one valid lockfile in the project. Defaults to `true`. Deactivate with
      `--no-lockfile-check`.
      [env: SHOPIFY_HYDROGEN_FLAG_LOCKFILE_CHECK]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --[no-]sourcemap
      Controls whether server sourcemaps are generated. Default to `true`. Deactivate `--no-sourcemaps`.
      [env: SHOPIFY_HYDROGEN_FLAG_SOURCEMAP]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --watch
      Watches for changes and rebuilds the project writing output to disk.
      [env: SHOPIFY_HYDROGEN_FLAG_WATCH]

DESCRIPTION
  Builds a Hydrogen storefront for production. The client and app worker files are compiled to a `/dist` folder in your
  Hydrogen project directory. With `--json --watch`, emits JSONL lifecycle and build records to stdout and diagnostics
  to stderr until stopped.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenBuildOutput` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/HydrogenBuildResult"
      },
      {
        "$ref": "#/definitions/HydrogenBuildWatchRecord"
      }
    ],
    "title": "HydrogenBuildOutput",
    "definitions": {
      "HydrogenBuildResult": {
        "type": "object",
        "properties": {
          "directory": {
            "type": "string"
          },
          "clientDirectory": {
            "$ref": "#/definitions/HydrogenBuildResult/properties/directory"
          },
          "serverDirectory": {
            "$ref": "#/definitions/HydrogenBuildResult/properties/directory"
          },
          "serverPath": {
            "$ref": "#/definitions/HydrogenBuildResult/properties/directory"
          }
        },
        "required": [
          "directory",
          "clientDirectory",
          "serverDirectory",
          "serverPath"
        ],
        "additionalProperties": false
      },
      "HydrogenBuildWatchRecord": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "watch-started"
              },
              "directory": {
                "$ref": "#/definitions/HydrogenBuildResult/properties/directory"
              }
            },
            "required": [
              "type",
              "directory"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "build-started"
              },
              "cycle": {
                "type": "integer",
                "exclusiveMinimum": 0
              }
            },
            "required": [
              "type",
              "cycle"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "build-completed"
              },
              "cycle": {
                "$ref": "#/definitions/HydrogenBuildWatchRecord/anyOf/1/properties/cycle"
              },
              "directory": {
                "$ref": "#/definitions/HydrogenBuildResult/properties/directory"
              },
              "clientDirectory": {
                "$ref": "#/definitions/HydrogenBuildResult/properties/directory"
              },
              "serverDirectory": {
                "$ref": "#/definitions/HydrogenBuildResult/properties/directory"
              },
              "serverPath": {
                "$ref": "#/definitions/HydrogenBuildResult/properties/directory"
              }
            },
            "required": [
              "type",
              "cycle",
              "directory",
              "clientDirectory",
              "serverDirectory",
              "serverPath"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "build-failed"
              },
              "cycle": {
                "$ref": "#/definitions/HydrogenBuildWatchRecord/anyOf/1/properties/cycle"
              },
              "error": {
                "type": "object",
                "properties": {
                  "message": {
                    "type": "string"
                  },
                  "tryMessage": {
                    "type": "string"
                  }
                },
                "required": [
                  "message"
                ],
                "additionalProperties": false
              }
            },
            "required": [
              "type",
              "cycle",
              "error"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "watch-stopped"
              }
            },
            "required": [
              "type"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen check RESOURCE`

Checks whether your Hydrogen app includes a set of standard Shopify routes.

```
USAGE
  $ shopify hydrogen check RESOURCE [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [--verbose]

ARGUMENTS
  RESOURCE  (routes) The resource to check. Currently only 'routes' is supported.

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Checks whether your Hydrogen app includes a set of standard Shopify routes.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenCheckResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "valid": {
        "type": "boolean"
      },
      "missingRoutes": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "reservedRoutes": {
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    },
    "required": [
      "valid",
      "missingRoutes",
      "reservedRoutes"
    ],
    "additionalProperties": false,
    "title": "HydrogenCheckResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen codegen`

Automatically generates GraphQL types for your project’s Storefront API queries. With `--json --watch`, emits JSONL lifecycle and generation records to stdout and diagnostics to stderr until stopped.

```
USAGE
  $ shopify hydrogen codegen [--codegen-config-path <value>] [-j] [--json-schema] [--no-color] [--no-input] [--path
    <value>] [--verbose] [--watch]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --codegen-config-path=<value>
      Specify a path to a codegen configuration file. Defaults to `<root>/codegen.ts` if it exists.

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --watch
      Watch the project for changes to update types on file save.

DESCRIPTION
  Automatically generates GraphQL types for your project’s Storefront API queries. With `--json --watch`, emits JSONL
  lifecycle and generation records to stdout and diagnostics to stderr until stopped.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenCodegenOutput` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/HydrogenCodegenResult"
      },
      {
        "$ref": "#/definitions/HydrogenCodegenWatchRecord"
      }
    ],
    "title": "HydrogenCodegenOutput",
    "definitions": {
      "HydrogenCodegenResult": {
        "type": "object",
        "properties": {
          "files": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string"
                },
                "sources": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  },
                  "description": "Source patterns from the GraphQL codegen configuration."
                }
              },
              "required": [
                "path",
                "sources"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "files"
        ],
        "additionalProperties": false
      },
      "HydrogenCodegenWatchRecord": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "watch-started"
              },
              "directory": {
                "$ref": "#/definitions/HydrogenCodegenResult/properties/files/items/properties/path"
              }
            },
            "required": [
              "type",
              "directory"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "generation-started"
              },
              "cycle": {
                "type": "integer",
                "exclusiveMinimum": 0
              }
            },
            "required": [
              "type",
              "cycle"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "generation-completed"
              },
              "cycle": {
                "$ref": "#/definitions/HydrogenCodegenWatchRecord/anyOf/1/properties/cycle"
              },
              "files": {
                "$ref": "#/definitions/HydrogenCodegenResult/properties/files"
              }
            },
            "required": [
              "type",
              "cycle",
              "files"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "generation-failed"
              },
              "cycle": {
                "$ref": "#/definitions/HydrogenCodegenWatchRecord/anyOf/1/properties/cycle"
              },
              "error": {
                "type": "object",
                "properties": {
                  "message": {
                    "type": "string"
                  },
                  "tryMessage": {
                    "type": "string"
                  }
                },
                "required": [
                  "message"
                ],
                "additionalProperties": false
              }
            },
            "required": [
              "type",
              "cycle",
              "error"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "watch-stopped"
              }
            },
            "required": [
              "type"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen customer-account-push`

Push project configuration to admin

```
USAGE
  $ shopify hydrogen customer-account-push --dev-origin <value> [--javascript-origin <value>] [-j] [--json-schema] [--no-color]
    [--no-input] [--path <value>] [--relative-logout-uri <value>] [--relative-redirect-uri <value>] [--storefront-id
    <value>] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --dev-origin=<value>
      (required) The development domain of your application.

  --javascript-origin=<value>
      The origin to register as the allowed JavaScript origin for the Customer Account API OAuth flow. Defaults to
      --dev-origin. Must not include a port (Shopify rejects origins with ports); use this to register a portless origin
      while keeping a portful --dev-origin.

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --relative-logout-uri=<value>
      The relative url of allowed url that will be redirected to post-logout for Customer Account API OAuth flow. Default
      to nothing.

  --relative-redirect-uri=<value>
      The relative url of allowed callback url for Customer Account API OAuth flow. Default is '/account/authorize'

  --storefront-id=<value>
      The id of the storefront the configuration should be pushed to. Must start with 'gid://shopify/HydrogenStorefront/'

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Push project configuration to admin

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenCustomerAccountPushResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "storefrontGid": {
        "type": "string",
        "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefront\\/\\d+$",
        "description": "A Shopify HydrogenStorefront GID."
      },
      "redirectUri": {
        "type": "string",
        "format": "uri"
      },
      "javascriptOrigin": {
        "type": "string",
        "format": "uri"
      },
      "logoutUri": {
        "type": "string",
        "format": "uri"
      }
    },
    "required": [
      "storefrontGid",
      "redirectUri",
      "javascriptOrigin",
      "logoutUri"
    ],
    "additionalProperties": false,
    "title": "HydrogenCustomerAccountPushResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen debug cpu`

Builds the app and runs the resulting code to profile the server startup time, watching for changes. This command can be used to "debug slow app startup times" (https://shopify.dev/docs/custom-storefronts/hydrogen/debugging/cpu-startup) that cause failed deployments in Oxygen.

```
USAGE
  $ shopify hydrogen debug cpu [--entry <value>] [-j] [--json-schema] [--no-color] [--no-input] [--output <value>]
    [--path <value>] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --entry=<value>
      Entry file for the worker. Defaults to `./server`.
      [env: SHOPIFY_HYDROGEN_FLAG_ENTRY]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --output=<value>
      [default: startup.cpuprofile] Specify a path to generate the profile file. Defaults to "startup.cpuprofile".

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Builds the app and runs the resulting code to profile the server startup time, watching for changes. This command can
  be used to "debug slow app startup times" (https://shopify.dev/docs/custom-storefronts/hydrogen/debugging/cpu-startup)
  that cause failed deployments in Oxygen.

  The profiling results are written to a `.cpuprofile` file that can be viewed with certain tools such as "Flame Chart
  Visualizer for Visual Studio Code"
  (https://marketplace.visualstudio.com/items?itemName=ms-vscode.vscode-js-profile-flame).

  With `--json`, emits JSONL lifecycle, build, and profile records to stdout and diagnostics to stderr until stopped.
  Failed records include `error.message` and may include `error.tryMessage` with recovery guidance; JSON consumers
  should read both fields. The native profile file format is unchanged.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenCpuWatchRecord` schema.

  ```json
  {
    "$ref": "#/definitions/HydrogenCpuWatchRecord",
    "title": "HydrogenCpuWatchRecord",
    "definitions": {
      "HydrogenCpuWatchRecord": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "watch-started"
              },
              "directory": {
                "type": "string"
              }
            },
            "required": [
              "type",
              "directory"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "build-started"
              },
              "cycle": {
                "type": "integer",
                "exclusiveMinimum": 0
              }
            },
            "required": [
              "type",
              "cycle"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "build-completed"
              },
              "cycle": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/1/properties/cycle"
              },
              "directory": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/0/properties/directory"
              },
              "clientDirectory": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/0/properties/directory"
              },
              "serverDirectory": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/0/properties/directory"
              },
              "serverPath": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/0/properties/directory"
              }
            },
            "required": [
              "type",
              "cycle",
              "directory",
              "clientDirectory",
              "serverDirectory",
              "serverPath"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "build-failed"
              },
              "cycle": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/1/properties/cycle"
              },
              "error": {
                "type": "object",
                "properties": {
                  "message": {
                    "type": "string"
                  },
                  "tryMessage": {
                    "type": "string"
                  }
                },
                "required": [
                  "message"
                ],
                "additionalProperties": false
              }
            },
            "required": [
              "type",
              "cycle",
              "error"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "watch-stopped"
              }
            },
            "required": [
              "type"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "profile-started"
              },
              "cycle": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/1/properties/cycle"
              }
            },
            "required": [
              "type",
              "cycle"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "profile-completed"
              },
              "cycle": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/1/properties/cycle"
              },
              "path": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/0/properties/directory"
              },
              "format": {
                "type": "string",
                "const": "cpuprofile"
              },
              "totalTimeMs": {
                "type": "number",
                "minimum": 0
              },
              "totalScriptTimeMs": {
                "type": "number",
                "minimum": 0
              }
            },
            "required": [
              "type",
              "cycle",
              "path",
              "format",
              "totalTimeMs",
              "totalScriptTimeMs"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "const": "profile-failed"
              },
              "cycle": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/1/properties/cycle"
              },
              "error": {
                "$ref": "#/definitions/HydrogenCpuWatchRecord/anyOf/3/properties/error"
              }
            },
            "required": [
              "type",
              "cycle",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen deploy`

Builds and deploys your Hydrogen storefront to Oxygen. Requires an Oxygen deployment token to be set with the `--token` flag or an environment variable (`SHOPIFY_HYDROGEN_DEPLOYMENT_TOKEN`). If the storefront is "linked" (https://shopify.dev/docs/api/shopify-cli/hydrogen/hydrogen-link) then the Oxygen deployment token for the linked storefront will be used automatically.

```
USAGE
  $ shopify hydrogen deploy [--assets-dir <value>] [--auth-bypass-token-duration <value> --auth-bypass-token]
    [--build-command <value>] [--entry <value>] [--env <value> | --env-branch <value>] [--env-file <value>] [-f]
    [--force-client-sourcemap] [-j] [--json-output] [--json-schema] [--lockfile-check] [--metadata-description <value>]
    [--metadata-user <value>] [--no-color] [--no-input] [--path <value>] [--preview] [-s <value>] [-t <value>]
    [--verbose] [--worker-dir <value>]

FLAGS
  -f, --force
      Forces a deployment to proceed if there are uncommitted changes in its Git repository, and skips confirmation
      prompts for non-preview environments.
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --shop=<value>
      Shop URL. It can be the shop prefix (janes-apparel) or the full myshopify.com URL (janes-apparel.myshopify.com,
      https://janes-apparel.myshopify.com).
      [env: SHOPIFY_SHOP]

  -t, --token=<value>
      Oxygen deployment token. Defaults to the linked storefront's token if available.
      [env: SHOPIFY_HYDROGEN_DEPLOYMENT_TOKEN]

  --assets-dir=<value>
      Directory containing the client assets to deploy, relative to the project root. Defaults to the detected Vite client
      output directory, then falls back to `dist/client`.
      [env: SHOPIFY_HYDROGEN_FLAG_ASSETS_DIR]

  --auth-bypass-token
      Generate an authentication bypass token, which can be used to perform end-to-end tests against the deployment.
      [env: AUTH_BYPASS_TOKEN]

  --auth-bypass-token-duration=<value>
      Specify the duration (in hours) up to 12 hours for the authentication bypass token. Defaults to `2`
      [env: AUTH_BYPASS_TOKEN_DURATION]

  --build-command=<value>
      Specify a build command to run before deploying. If not specified, the Hydrogen build pipeline will be used. When
      custom output directories are configured, defaults to `node --run build`.

  --entry=<value>
      Entry file for the worker. Defaults to `./server`.
      [env: SHOPIFY_HYDROGEN_FLAG_ENTRY]

  --env=<value>
      Specifies the environment to perform the operation using its handle. Fetch the handle using the `env list` command.

  --env-branch=<value>
      Specifies the environment to perform the operation using its Git branch name.
      [env: SHOPIFY_HYDROGEN_ENVIRONMENT_BRANCH]

  --env-file=<value>
      Path to an environment file to override existing environment variables for the deployment.

  --force-client-sourcemap
      Client sourcemapping is avoided by default because it makes backend code visible in the browser. Use this flag to
      force enabling it.
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE_CLIENT_SOURCEMAP]

  --[no-]json-output
      Create a JSON file containing the deployment details in CI environments. Defaults to true, use `--no-json-output` to
      disable.

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --[no-]lockfile-check
      Checks that there is exactly one valid lockfile in the project. Defaults to `true`. Deactivate with
      `--no-lockfile-check`.
      [env: SHOPIFY_HYDROGEN_FLAG_LOCKFILE_CHECK]

  --metadata-description=<value>
      Description of the changes in the deployment. Defaults to the commit message of the latest commit if there are no
      uncommitted changes.
      [env: SHOPIFY_HYDROGEN_FLAG_METADATA_DESCRIPTION]

  --metadata-user=<value>
      User that initiated the deployment. Will be saved and displayed in the Shopify admin
      [env: SHOPIFY_HYDROGEN_FLAG_METADATA_USER]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --preview
      Deploys to the Preview environment.

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --worker-dir=<value>
      Directory containing the Oxygen worker entry point (`index.js` or `index.mjs`), relative to the project root.
      Defaults to the detected Vite server output directory, then falls back to `dist/server`.
      [env: SHOPIFY_HYDROGEN_FLAG_WORKER_DIR]

DESCRIPTION
  Builds and deploys your Hydrogen storefront to Oxygen. Requires an Oxygen deployment token to be set with the
  `--token` flag or an environment variable (`SHOPIFY_HYDROGEN_DEPLOYMENT_TOKEN`). If the storefront is "linked"
  (https://shopify.dev/docs/api/shopify-cli/hydrogen/hydrogen-link) then the Oxygen deployment token for the linked
  storefront will be used automatically.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenDeployResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "cancelled"
        ]
      },
      "deployment": {
        "anyOf": [
          {
            "$ref": "#/definitions/Deployment"
          },
          {
            "type": "null"
          }
        ]
      }
    },
    "required": [
      "status",
      "deployment"
    ],
    "additionalProperties": false,
    "description": "The command result. The existing h2_deploy_log.json file retains Oxygen CompletedDeployment format, independently of this result.",
    "title": "HydrogenDeployResult",
    "definitions": {
      "Deployment": {
        "type": "object",
        "properties": {
          "url": {
            "type": "string",
            "format": "uri"
          },
          "authBypassToken": {
            "type": [
              "string",
              "null"
            ]
          }
        },
        "required": [
          "url",
          "authBypassToken"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen dev`

Runs a Hydrogen storefront in a local runtime that emulates an Oxygen worker for development.

```
USAGE
  $ shopify hydrogen dev [--codegen-config-path <value> --codegen] [--customer-account-push] [--debug]
    [--disable-deps-optimizer] [--disable-version-check] [--disable-virtual-routes] [--entry <value>] [--env <value> |
    --env-branch <value>] [--env-file <value>] [--host] [--inspector-port <value>] [-j] [--json-schema] [--no-color]
    [--no-input] [--path <value>] [--port <value>] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --codegen
      Automatically generates GraphQL types for your project’s Storefront API queries.

  --codegen-config-path=<value>
      Specifies a path to a codegen configuration file. Defaults to `<root>/codegen.ts` if this file exists.

  --customer-account-push
      Use tunneling for local development and push the tunneling domain to admin. Required to use Customer Account API's
      OAuth flow
      [env: SHOPIFY_HYDROGEN_FLAG_CUSTOMER_ACCOUNT_PUSH]

  --debug
      Enables inspector connections to the server with a debugger such as Visual Studio Code or Chrome DevTools.
      [env: SHOPIFY_HYDROGEN_FLAG_DEBUG]

  --disable-deps-optimizer
      Disable adding dependencies to Vite's `ssr.optimizeDeps.include` automatically
      [env: SHOPIFY_HYDROGEN_FLAG_DISABLE_DEPS_OPTIMIZER]

  --disable-version-check
      Skip the version check when running `hydrogen dev`

  --disable-virtual-routes
      Disable rendering fallback routes when a route file doesn't exist.
      [env: SHOPIFY_HYDROGEN_FLAG_DISABLE_VIRTUAL_ROUTES]

  --entry=<value>
      Entry file for the worker. Defaults to `./server`.
      [env: SHOPIFY_HYDROGEN_FLAG_ENTRY]

  --env=<value>
      Specifies the environment to perform the operation using its handle. Fetch the handle using the `env list` command.

  --env-branch=<value>
      Specifies the environment to perform the operation using its Git branch name.
      [env: SHOPIFY_HYDROGEN_ENVIRONMENT_BRANCH]

  --env-file=<value>
      [default: .env] Path to an environment file to override existing environment variables. Defaults to the '.env'
      located in your project path `--path`.

  --host
      Expose the server to the local network

  --inspector-port=<value>
      The port where the inspector is available. Defaults to 9229.
      [env: SHOPIFY_HYDROGEN_FLAG_INSPECTOR_PORT]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --port=<value>
      The port to run the server on. Defaults to 3000.
      [env: SHOPIFY_HYDROGEN_FLAG_PORT]

  --verbose
      Outputs more information about the command's execution.
      [env: SHOPIFY_HYDROGEN_FLAG_VERBOSE]

DESCRIPTION
  Runs a Hydrogen storefront in a local runtime that emulates an Oxygen worker for development.

  If your project is "linked" (https://shopify.dev/docs/api/shopify-cli/hydrogen/hydrogen-link) to a Hydrogen
  storefront, then its environment variables will be loaded with the runtime.

  Session status and JSONL logs are stored in your project's `.shopify/dev/` directory. The instance JSON includes the
  PID, session ID, `logFile`, and `details.urls`. Status becomes `running` when the server is ready.

  Only one dev session can run for the same project, environment, environment branch, and environment file, even with a
  different port. Shutdown removes the instance and lock files and retains the log. The log resets on each run.

  Use `--json` to stream the same JSONL records to stdout. Readiness URLs appear in the `Ready: ...` message and
  `details.urls`. Diagnostics use stderr. Fatal errors write the standard JSON error envelope to stdout and exit
  nonzero; they are excluded from the session log. There is no final success result. JSON output does not disable
  prompts; use `--no-input` to disable interactivity.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenDevLogEntry` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "timestamp": {
        "type": "string",
        "format": "date-time",
        "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
        "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
      },
      "source": {
        "type": "string",
        "description": "What produced the line, for example a process prefix like web or extensions, when needed."
      },
      "level": {
        "type": "string",
        "enum": [
          "debug",
          "info",
          "warning",
          "error"
        ]
      },
      "message": {
        "type": "string"
      }
    },
    "required": [
      "timestamp",
      "message"
    ],
    "additionalProperties": false,
    "title": "HydrogenDevLogEntry",
    "definitions": {
      "HydrogenRuntimeDetails": {
        "type": "object",
        "properties": {
          "environment": {
            "type": [
              "string",
              "null"
            ]
          },
          "environmentBranch": {
            "type": [
              "string",
              "null"
            ]
          },
          "envFile": {
            "type": "string"
          },
          "urls": {
            "type": "array",
            "items": {
              "type": "string",
              "format": "uri"
            }
          },
          "watch": {
            "type": "boolean"
          }
        },
        "required": [
          "environment",
          "environmentBranch",
          "envFile",
          "urls",
          "watch"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen env list`

Lists all environments available on the linked Hydrogen storefront.

```
USAGE
  $ shopify hydrogen env list [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Lists all environments available on the linked Hydrogen storefront.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenEnvListResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "cancelled"
        ]
      },
      "storefront": {
        "anyOf": [
          {
            "$ref": "#/definitions/Storefront"
          },
          {
            "type": "null"
          }
        ]
      },
      "environments": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/Environment"
        }
      }
    },
    "required": [
      "status",
      "storefront",
      "environments"
    ],
    "additionalProperties": false,
    "description": "The complete environment list for the linked storefront.",
    "title": "HydrogenEnvListResult",
    "definitions": {
      "Environment": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefrontEnvironment\\/\\d+$",
            "description": "A Shopify HydrogenStorefrontEnvironment GID."
          },
          "name": {
            "type": "string"
          },
          "handle": {
            "type": "string"
          },
          "branch": {
            "type": [
              "string",
              "null"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "type": {
            "type": "string",
            "description": "Upstream environment type; known values are PREVIEW, PRODUCTION, CUSTOM."
          },
          "url": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "name",
          "handle",
          "branch",
          "createdAt",
          "type",
          "url"
        ],
        "additionalProperties": false
      },
      "Storefront": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefront\\/\\d+$",
            "description": "A Shopify HydrogenStorefront GID."
          },
          "name": {
            "type": "string"
          },
          "productionUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "name",
          "productionUrl"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen env pull`

Pulls environment variables from the linked Hydrogen storefront and writes them to an `.env` file.

```
USAGE
  $ shopify hydrogen env pull [--env <value> | --env-branch <value>] [--env-file <value>] [-f] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--verbose]

FLAGS
  -f, --force
      Overwrites the destination directory and files if they already exist.
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --env=<value>
      Specifies the environment to perform the operation using its handle. Fetch the handle using the `env list` command.

  --env-branch=<value>
      Specifies the environment to perform the operation using its Git branch name.
      [env: SHOPIFY_HYDROGEN_ENVIRONMENT_BRANCH]

  --env-file=<value>
      [default: .env] Path to an environment file to override existing environment variables. Defaults to the '.env'
      located in your project path `--path`.

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Pulls environment variables from the linked Hydrogen storefront and writes them to an `.env` file.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenEnvPullResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "cancelled"
        ]
      },
      "changed": {
        "type": "boolean"
      },
      "path": {
        "type": "string"
      },
      "storefrontGid": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefront\\/\\d+$",
            "description": "A Shopify HydrogenStorefront GID."
          },
          {
            "type": "null"
          }
        ],
        "description": "A Shopify HydrogenStorefront GID."
      },
      "storefrontName": {
        "type": [
          "string",
          "null"
        ]
      },
      "environment": {
        "anyOf": [
          {
            "$ref": "#/definitions/Environment"
          },
          {
            "type": "null"
          }
        ]
      },
      "variables": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/Variable"
        }
      }
    },
    "required": [
      "status",
      "changed",
      "path",
      "storefrontGid",
      "storefrontName",
      "environment",
      "variables"
    ],
    "additionalProperties": false,
    "description": "The dotenv file keeps its native format. The result reports variable metadata without values.",
    "title": "HydrogenEnvPullResult",
    "definitions": {
      "Environment": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefrontEnvironment\\/\\d+$",
            "description": "A Shopify HydrogenStorefrontEnvironment GID."
          },
          "name": {
            "type": "string"
          },
          "handle": {
            "type": "string"
          },
          "branch": {
            "type": [
              "string",
              "null"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "type": {
            "type": "string",
            "description": "Upstream environment type; known values are PREVIEW, PRODUCTION, CUSTOM."
          },
          "url": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "name",
          "handle",
          "branch",
          "createdAt",
          "type",
          "url"
        ],
        "additionalProperties": false
      },
      "Variable": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal HydrogenStorefrontEnvironmentVariable ID, not a GID."
          },
          "isSecret": {
            "type": "boolean"
          },
          "readOnly": {
            "type": "boolean"
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false,
        "description": "Metadata only: variable spelling is preserved and values are never included. Unknown metadata is omitted."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen env push`

Push environment variables from the local .env file to your linked Hydrogen storefront.

```
USAGE
  $ shopify hydrogen env push [--dry-run | -f] [--env <value> | ] [--env-file <value>] [-j] [--json-schema]
    [--no-color] [--no-input] [--path <value>] [--verbose]

FLAGS
  -f, --force
      Push environment variable changes without confirmation.
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --dry-run
      Preview environment variable changes without pushing them.
      [env: SHOPIFY_HYDROGEN_FLAG_DRY_RUN]

  --env=<value>
      Specifies the environment to perform the operation using its handle. Fetch the handle using the `env list` command.

  --env-file=<value>
      [default: .env] Path to an environment file to override existing environment variables. Defaults to the '.env'
      located in your project path `--path`.

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Push environment variables from the local .env file to your linked Hydrogen storefront.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenEnvPushResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "cancelled"
        ]
      },
      "changed": {
        "type": "boolean"
      },
      "wouldChange": {
        "type": "boolean",
        "description": "Whether the compared local and remote variables differ, excluding protected variables."
      },
      "dryRun": {
        "type": "boolean"
      },
      "path": {
        "type": "string"
      },
      "environment": {
        "anyOf": [
          {
            "$ref": "#/definitions/Environment"
          },
          {
            "type": "null"
          }
        ]
      },
      "variables": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/Variable"
        }
      },
      "skipped": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/Variable"
        }
      }
    },
    "required": [
      "status",
      "changed",
      "wouldChange",
      "dryRun",
      "path",
      "environment",
      "variables",
      "skipped"
    ],
    "additionalProperties": false,
    "title": "HydrogenEnvPushResult",
    "definitions": {
      "Environment": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefrontEnvironment\\/\\d+$",
            "description": "A Shopify HydrogenStorefrontEnvironment GID."
          },
          "name": {
            "type": "string"
          },
          "handle": {
            "type": "string"
          },
          "branch": {
            "type": [
              "string",
              "null"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "type": {
            "type": "string",
            "description": "Upstream environment type; known values are PREVIEW, PRODUCTION, CUSTOM."
          },
          "url": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "name",
          "handle",
          "branch",
          "createdAt",
          "type",
          "url"
        ],
        "additionalProperties": false
      },
      "Variable": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal HydrogenStorefrontEnvironmentVariable ID, not a GID."
          },
          "isSecret": {
            "type": "boolean"
          },
          "readOnly": {
            "type": "boolean"
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false,
        "description": "Metadata only: variable spelling is preserved and values are never included. Unknown metadata is omitted."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen init`

Creates a new Hydrogen storefront.

```
USAGE
  $ shopify hydrogen init [-f] [--git] [--install-deps] [-j] [--json-schema] [--language <value>] [--markets
    <value>] [--mock-shop] [--no-color] [--no-input] [--path <value>] [--quickstart] [--shortcut] [--styling <value>]
    [--template <value>] [--verbose]

FLAGS
  -f, --force
      Overwrites the destination directory and files if they already exist.
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --[no-]git
      Init Git and create initial commits.
      [env: SHOPIFY_HYDROGEN_FLAG_GIT]

  --[no-]install-deps
      Auto installs dependencies using the active package manager.
      [env: SHOPIFY_HYDROGEN_FLAG_INSTALL_DEPS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --language=<value>
      Sets the template language to use. One of `js` or `ts`.
      [env: SHOPIFY_HYDROGEN_FLAG_LANGUAGE]

  --markets=<value>
      Sets the URL structure to support multiple markets. Must be one of: `subfolders`, `domains`, `subdomains`, `none`.
      Example: `--markets subfolders`.
      [env: SHOPIFY_HYDROGEN_FLAG_I18N]

  --mock-shop
      Use mock.shop as the data source for the storefront.
      [env: SHOPIFY_HYDROGEN_FLAG_MOCK_DATA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the new Hydrogen storefront.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --quickstart
      Scaffolds a new Hydrogen project with a set of sensible defaults. Equivalent to `shopify hydrogen init --path
      hydrogen-quickstart --mock-shop --language js --shortcut --markets none`
      [env: SHOPIFY_HYDROGEN_FLAG_QUICKSTART]

  --[no-]shortcut
      Creates a global h2 shortcut for Shopify CLI using shell aliases. Deactivate with `--no-shortcut`.
      [env: SHOPIFY_HYDROGEN_FLAG_SHORTCUT]

  --styling=<value>
      Sets the styling strategy to use. One of `tailwind`, `vanilla-extract`, `css-modules`, `postcss`, `none`.
      [env: SHOPIFY_HYDROGEN_FLAG_STYLING]

  --template=<value>
      Scaffolds project based on a template: `skeleton` (the default), `demo-store` or a URL to a git repository.
      [env: SHOPIFY_HYDROGEN_FLAG_TEMPLATE]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Creates a new Hydrogen storefront.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenInitResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "partial",
          "skipped",
          "cancelled"
        ]
      },
      "project": {
        "anyOf": [
          {
            "$ref": "#/definitions/Project"
          },
          {
            "type": "null"
          }
        ],
        "description": "All projected fields are present; unavailable settings are null. Route values are relative route names."
      },
      "failures": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "dependencies",
            "markets",
            "routes"
          ]
        }
      }
    },
    "required": [
      "status",
      "project",
      "failures"
    ],
    "additionalProperties": false,
    "title": "HydrogenInitResult",
    "definitions": {
      "Project": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "directory": {
            "type": "string"
          },
          "storefrontName": {
            "type": [
              "string",
              "null"
            ]
          },
          "language": {
            "anyOf": [
              {
                "type": "string",
                "enum": [
                  "js",
                  "ts"
                ]
              },
              {
                "type": "null"
              }
            ]
          },
          "packageManager": {
            "type": "string",
            "enum": [
              "npm",
              "pnpm",
              "yarn",
              "bun",
              "unknown"
            ]
          },
          "dependenciesInstalled": {
            "type": "boolean"
          },
          "cssStrategy": {
            "anyOf": [
              {
                "type": "string",
                "enum": [
                  "none",
                  "tailwind",
                  "vanilla-extract",
                  "css-modules",
                  "postcss"
                ]
              },
              {
                "type": "null"
              }
            ]
          },
          "i18n": {
            "anyOf": [
              {
                "type": "string",
                "enum": [
                  "none",
                  "subfolders",
                  "domains",
                  "subdomains"
                ]
              },
              {
                "type": "null"
              }
            ]
          },
          "routes": {
            "anyOf": [
              {
                "type": "object",
                "additionalProperties": {
                  "anyOf": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    }
                  ]
                }
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "name",
          "directory",
          "storefrontName",
          "language",
          "packageManager",
          "dependenciesInstalled",
          "cssStrategy",
          "i18n",
          "routes"
        ],
        "additionalProperties": false,
        "description": "All projected fields are present; unavailable settings are null. Route values are relative route names."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen link`

Links your local development environment to a remote Hydrogen storefront. You can link an unlimited number of development environments to a single Hydrogen storefront.

```
USAGE
  $ shopify hydrogen link [--create-storefront | --storefront <value>] [-f] [-j] [--json-schema] [--name <value> |
    ] [--no-color] [--no-input] [--path <value>] [-s <value>] [--verbose]

FLAGS
  -f, --force
      Overwrites the destination directory and files if they already exist.
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --shop=<value>
      Shop URL. It can be the shop prefix (janes-apparel) or the full myshopify.com URL (janes-apparel.myshopify.com,
      https://janes-apparel.myshopify.com).
      [env: SHOPIFY_SHOP]

  --create-storefront
      Create a new Hydrogen storefront.
      [env: SHOPIFY_HYDROGEN_FLAG_CREATE_STOREFRONT]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --name=<value>
      The name to use when creating a new Hydrogen storefront.
      [env: SHOPIFY_HYDROGEN_FLAG_NAME]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --storefront=<value>
      The name of a Hydrogen Storefront (e.g. "Jane's Apparel")
      [env: SHOPIFY_HYDROGEN_STOREFRONT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Links your local development environment to a remote Hydrogen storefront. You can link an unlimited number of
  development environments to a single Hydrogen storefront.

  Linking to a Hydrogen storefront enables you to run "dev"
  (https://shopify.dev/docs/api/shopify-cli/hydrogen/hydrogen-dev) and automatically inject your linked Hydrogen
  storefront's environment variables directly into the server runtime.

  After you run the `link` command, you can access the "env list"
  (https://shopify.dev/docs/api/shopify-cli/hydrogen/hydrogen-env-list), "env pull"
  (https://shopify.dev/docs/api/shopify-cli/hydrogen/hydrogen-env-pull), and "unlink"
  (https://shopify.dev/docs/api/shopify-cli/hydrogen/hydrogen-unlink) commands.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenLinkResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "partial",
          "skipped",
          "cancelled"
        ]
      },
      "changed": {
        "type": "boolean"
      },
      "storeDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ]
      },
      "storefront": {
        "anyOf": [
          {
            "$ref": "#/definitions/Storefront"
          },
          {
            "type": "null"
          }
        ],
        "description": "All projected fields are present; unavailable productionUrl is null."
      }
    },
    "required": [
      "status",
      "changed",
      "storeDomain",
      "storefront"
    ],
    "additionalProperties": false,
    "title": "HydrogenLinkResult",
    "definitions": {
      "Storefront": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefront\\/\\d+$",
            "description": "A Shopify HydrogenStorefront GID."
          },
          "name": {
            "type": "string"
          },
          "productionUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "name",
          "productionUrl"
        ],
        "additionalProperties": false,
        "description": "All projected fields are present; unavailable productionUrl is null."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen list`

Lists all remote Hydrogen storefronts available to link to your local development environment.

```
USAGE
  $ shopify hydrogen list [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Lists all remote Hydrogen storefronts available to link to your local development environment.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenListResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "storeDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ]
      },
      "storefronts": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/Storefront"
        }
      }
    },
    "required": [
      "storeDomain",
      "storefronts"
    ],
    "additionalProperties": false,
    "description": "The complete list of Hydrogen storefronts for the store.",
    "title": "HydrogenListResult",
    "definitions": {
      "Storefront": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefront\\/\\d+$",
            "description": "A Shopify HydrogenStorefront GID."
          },
          "name": {
            "type": "string"
          },
          "productionUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "currentProductionDeployment": {
            "anyOf": [
              {
                "$ref": "#/definitions/Deployment"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "name",
          "productionUrl",
          "currentProductionDeployment"
        ],
        "additionalProperties": false,
        "description": "All projected fields are present; unavailable productionUrl is null."
      },
      "Deployment": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefrontDeployment\\/\\d+$",
            "description": "A Shopify HydrogenStorefrontDeployment GID."
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "commitMessage": {
            "type": [
              "string",
              "null"
            ]
          }
        },
        "required": [
          "gid",
          "createdAt",
          "commitMessage"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen login`

Logs in to the specified shop and saves the shop domain to the project.

```
USAGE
  $ shopify hydrogen login [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [-s <value>] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --shop=<value>
      Shop URL. It can be the shop prefix (janes-apparel) or the full myshopify.com URL (janes-apparel.myshopify.com,
      https://janes-apparel.myshopify.com).
      [env: SHOPIFY_SHOP]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Logs in to the specified shop and saves the shop domain to the project.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenLoginResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "storeDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ]
      },
      "name": {
        "type": [
          "string",
          "null"
        ]
      },
      "email": {
        "anyOf": [
          {
            "type": "string",
            "format": "email"
          },
          {
            "type": "null"
          }
        ]
      }
    },
    "required": [
      "storeDomain",
      "name",
      "email"
    ],
    "additionalProperties": false,
    "title": "HydrogenLoginResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen logout`

Log out from the current shop.

```
USAGE
  $ shopify hydrogen logout [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Log out from the current shop.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenLogoutResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "loggedOut": {
        "type": "boolean",
        "const": true
      }
    },
    "required": [
      "status",
      "loggedOut"
    ],
    "additionalProperties": false,
    "title": "HydrogenLogoutResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen preview`

Runs a server in your local development environment that serves your Hydrogen app's production build.

```
USAGE
  $ shopify hydrogen preview [--codegen-config-path <value> [--codegen --build]] [--debug] [--entry <value> ] [--env
    <value> | --env-branch <value>] [--env-file <value>] [--inspector-port <value>] [-j] [--json-schema] [--no-color]
    [--no-input] [--path <value>] [--port <value>] [--verbose] [--watch ]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --build
      Builds the app before starting the preview server.

  --codegen
      Automatically generates GraphQL types for your project’s Storefront API queries.

  --codegen-config-path=<value>
      Specifies a path to a codegen configuration file. Defaults to `<root>/codegen.ts` if this file exists.

  --debug
      Enables inspector connections to the server with a debugger such as Visual Studio Code or Chrome DevTools.
      [env: SHOPIFY_HYDROGEN_FLAG_DEBUG]

  --entry=<value>
      Entry file for the worker. Defaults to `./server`.
      [env: SHOPIFY_HYDROGEN_FLAG_ENTRY]

  --env=<value>
      Specifies the environment to perform the operation using its handle. Fetch the handle using the `env list` command.

  --env-branch=<value>
      Specifies the environment to perform the operation using its Git branch name.
      [env: SHOPIFY_HYDROGEN_ENVIRONMENT_BRANCH]

  --env-file=<value>
      [default: .env] Path to an environment file to override existing environment variables. Defaults to the '.env'
      located in your project path `--path`.

  --inspector-port=<value>
      The port where the inspector is available. Defaults to 9229.
      [env: SHOPIFY_HYDROGEN_FLAG_INSPECTOR_PORT]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --port=<value>
      The port to run the server on. Defaults to 3000.
      [env: SHOPIFY_HYDROGEN_FLAG_PORT]

  --verbose
      Outputs more information about the command's execution.
      [env: SHOPIFY_HYDROGEN_FLAG_VERBOSE]

  --watch
      Watches for changes and rebuilds the project.

DESCRIPTION
  Runs a server in your local development environment that serves your Hydrogen app's production build.

  Run the "build" (https://shopify.dev/docs/api/shopify-cli/hydrogen/hydrogen-build) command first, or use `--build` to
  build before starting the server.

  Session status and JSONL logs are stored in your project's `.shopify/dev/` directory. The instance JSON includes the
  PID, session ID, `logFile`, and `details.urls`. Status becomes `running` when the server is ready.

  Only one preview session can run for the same project, environment, environment branch, and environment file, even
  with a different port. Shutdown removes the instance and lock files and retains the log. The log resets on each run.
  Dev and preview use separate sessions. With `--build --watch`, each completed rebuild reloads the worker and adds log
  messages.

  Use `--json` to stream the same JSONL records to stdout. Readiness URLs appear in the `Ready: ...` message and
  `details.urls`. Diagnostics use stderr. Fatal errors write the standard JSON error envelope to stdout and exit
  nonzero; they are excluded from the session log. There is no final success result. JSON output does not disable
  prompts; use `--no-input` to disable interactivity.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenDevLogEntry` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "timestamp": {
        "type": "string",
        "format": "date-time",
        "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
        "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
      },
      "source": {
        "type": "string",
        "description": "What produced the line, for example a process prefix like web or extensions, when needed."
      },
      "level": {
        "type": "string",
        "enum": [
          "debug",
          "info",
          "warning",
          "error"
        ]
      },
      "message": {
        "type": "string"
      }
    },
    "required": [
      "timestamp",
      "message"
    ],
    "additionalProperties": false,
    "title": "HydrogenDevLogEntry",
    "definitions": {
      "HydrogenRuntimeDetails": {
        "type": "object",
        "properties": {
          "environment": {
            "type": [
              "string",
              "null"
            ]
          },
          "environmentBranch": {
            "type": [
              "string",
              "null"
            ]
          },
          "envFile": {
            "type": "string"
          },
          "urls": {
            "type": "array",
            "items": {
              "type": "string",
              "format": "uri"
            }
          },
          "watch": {
            "type": "boolean"
          }
        },
        "required": [
          "environment",
          "environmentBranch",
          "envFile",
          "urls",
          "watch"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen setup`

Scaffold routes and core functionality.

```
USAGE
  $ shopify hydrogen setup [-f] [--install-deps] [-j] [--json-schema] [--markets <value>] [--no-color] [--no-input]
    [--path <value>] [--shortcut] [--verbose]

FLAGS
  -f, --force
      Overwrites the destination directory and files if they already exist.
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --[no-]install-deps
      Auto installs dependencies using the active package manager.
      [env: SHOPIFY_HYDROGEN_FLAG_INSTALL_DEPS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --markets=<value>
      Sets the URL structure to support multiple markets. Must be one of: `subfolders`, `domains`, `subdomains`, `none`.
      Example: `--markets subfolders`.
      [env: SHOPIFY_HYDROGEN_FLAG_I18N]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --[no-]shortcut
      Creates a global h2 shortcut for Shopify CLI using shell aliases. Deactivate with `--no-shortcut`.
      [env: SHOPIFY_HYDROGEN_FLAG_SHORTCUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Scaffold routes and core functionality.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenSetupResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "changed": {
        "type": "boolean"
      },
      "directory": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "i18n": {
        "anyOf": [
          {
            "type": "string",
            "enum": [
              "subfolders",
              "domains",
              "subdomains"
            ]
          },
          {
            "type": "null"
          }
        ]
      },
      "routes": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "sourceRoute": {
              "type": "string"
            },
            "destinationRoute": {
              "type": "string"
            },
            "operation": {
              "type": "string",
              "enum": [
                "created",
                "skipped",
                "replaced"
              ]
            },
            "skipReason": {
              "type": "string",
              "enum": [
                "declined",
                "exists"
              ]
            }
          },
          "required": [
            "sourceRoute",
            "destinationRoute",
            "operation"
          ],
          "additionalProperties": false
        }
      },
      "routeGroups": {
        "type": "object",
        "additionalProperties": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "shortcut": {
        "type": "boolean"
      }
    },
    "required": [
      "status",
      "changed",
      "directory",
      "name",
      "i18n",
      "routes",
      "routeGroups",
      "shortcut"
    ],
    "additionalProperties": false,
    "title": "HydrogenSetupResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen setup css [STRATEGY]`

Adds support for certain CSS strategies to your project.

```
USAGE
  $ shopify hydrogen setup css [STRATEGY] [-f] [--install-deps] [-j] [--json-schema] [--no-color] [--no-input] [--path
    <value>] [--verbose]

ARGUMENTS
  [STRATEGY]  (tailwind|vanilla-extract|css-modules|postcss) The CSS strategy to setup. One of
              tailwind,vanilla-extract,css-modules,postcss

FLAGS
  -f, --force
      Overwrites the destination directory and files if they already exist.
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --[no-]install-deps
      Auto installs dependencies using the active package manager.
      [env: SHOPIFY_HYDROGEN_FLAG_INSTALL_DEPS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Adds support for certain CSS strategies to your project.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenSetupCssResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "cancelled"
        ]
      },
      "changed": {
        "type": "boolean"
      },
      "directory": {
        "$ref": "#/definitions/AbsolutePath"
      },
      "strategy": {
        "type": "string",
        "enum": [
          "tailwind",
          "vanilla-extract",
          "css-modules",
          "postcss"
        ]
      },
      "filePaths": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/AbsolutePath"
        }
      },
      "dependenciesInstalled": {
        "type": "boolean"
      },
      "needsNpmReinstall": {
        "type": "boolean"
      }
    },
    "required": [
      "status",
      "changed",
      "directory",
      "strategy",
      "filePaths",
      "dependenciesInstalled",
      "needsNpmReinstall"
    ],
    "additionalProperties": false,
    "title": "HydrogenSetupCssResult",
    "definitions": {
      "AbsolutePath": {
        "type": "string"
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen setup markets [STRATEGY]`

Adds support for multiple "markets" (https://shopify.dev/docs/custom-storefronts/hydrogen/markets) to your project by using the URL structure.

```
USAGE
  $ shopify hydrogen setup markets [STRATEGY] [-j] [--json-schema] [--no-color] [--no-input] [--path <value>]
  [--verbose]

ARGUMENTS
  [STRATEGY]  (subfolders|domains|subdomains) The URL structure strategy to setup multiple markets. One of
              subfolders,domains,subdomains

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Adds support for multiple "markets" (https://shopify.dev/docs/custom-storefronts/hydrogen/markets) to your project by
  using the URL structure.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenSetupMarketsResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "changed": {
        "type": "boolean",
        "const": true
      },
      "directory": {
        "$ref": "#/definitions/AbsolutePath"
      },
      "strategy": {
        "type": "string",
        "enum": [
          "subfolders",
          "domains",
          "subdomains"
        ]
      },
      "serverPath": {
        "anyOf": [
          {
            "$ref": "#/definitions/AbsolutePath"
          },
          {
            "type": "null"
          }
        ]
      }
    },
    "required": [
      "status",
      "changed",
      "directory",
      "strategy",
      "serverPath"
    ],
    "additionalProperties": false,
    "title": "HydrogenSetupMarketsResult",
    "definitions": {
      "AbsolutePath": {
        "type": "string"
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen setup vite`

EXPERIMENTAL: Upgrades the project to use Vite.

```
USAGE
  $ shopify hydrogen setup vite [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  EXPERIMENTAL: Upgrades the project to use Vite.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenSetupViteResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "changed": {
        "type": "boolean",
        "const": true
      },
      "directory": {
        "$ref": "#/definitions/AbsolutePath"
      },
      "viteConfigPath": {
        "$ref": "#/definitions/AbsolutePath"
      },
      "serverPath": {
        "$ref": "#/definitions/AbsolutePath"
      },
      "dependenciesInstalled": {
        "type": "boolean",
        "const": true
      },
      "needsMdxSetup": {
        "type": "boolean"
      }
    },
    "required": [
      "status",
      "changed",
      "directory",
      "viteConfigPath",
      "serverPath",
      "dependenciesInstalled",
      "needsMdxSetup"
    ],
    "additionalProperties": false,
    "title": "HydrogenSetupViteResult",
    "definitions": {
      "AbsolutePath": {
        "type": "string"
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen shortcut`

Creates a global h2 shortcut for Shopify CLI using shell aliases.

```
USAGE
  $ shopify hydrogen shortcut [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Creates a global h2 shortcut for Shopify CLI using shell aliases.

  The following shells are supported:

  - Bash (using `~/.bashrc`)
  - ZSH (using `~/.zshrc`)
  - Fish (using `~/.config/fish/functions`)
  - PowerShell (added to `$PROFILE`)

  After the alias is created, you can call Shopify CLI from anywhere in your project using `h2 <command>`.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenShortcutResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "changed": {
        "type": "boolean"
      },
      "alias": {
        "type": "string"
      },
      "shells": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "bash",
            "zsh",
            "fish",
            "powershell",
            "powershell-7",
            "cmd"
          ]
        },
        "minItems": 1
      }
    },
    "required": [
      "status",
      "changed",
      "alias",
      "shells"
    ],
    "additionalProperties": false,
    "title": "HydrogenShortcutResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen unlink`

Unlinks your local development environment from a remote Hydrogen storefront.

```
USAGE
  $ shopify hydrogen unlink [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Unlinks your local development environment from a remote Hydrogen storefront.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenUnlinkResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "changed": {
        "type": "boolean"
      },
      "storefront": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "gid": {
                "type": "string",
                "pattern": "^gid:\\/\\/shopify\\/HydrogenStorefront\\/\\d+$",
                "description": "A Shopify HydrogenStorefront GID."
              },
              "name": {
                "type": "string"
              }
            },
            "required": [
              "gid",
              "name"
            ],
            "additionalProperties": false
          },
          {
            "type": "null"
          }
        ]
      }
    },
    "required": [
      "status",
      "changed",
      "storefront"
    ],
    "additionalProperties": false,
    "title": "HydrogenUnlinkResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify hydrogen upgrade`

Upgrade Hydrogen project dependencies, preview features, fixes and breaking changes. The command also generates an instruction file for each upgrade.

```
USAGE
  $ shopify hydrogen upgrade [-f] [-j] [--json-schema] [--no-color] [--no-input] [--path <value>] [--verbose] [-v
    <value>]

FLAGS
  -f, --force
      Ignore warnings and force the upgrade to the target version
      [env: SHOPIFY_HYDROGEN_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -v, --version=<value>
      A target hydrogen version to update to

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path to the directory of the Hydrogen storefront. Defaults to the current directory where the command is run.
      [env: SHOPIFY_HYDROGEN_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Upgrade Hydrogen project dependencies, preview features, fixes and breaking changes. The command also generates an
  instruction file for each upgrade.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `HydrogenUpgradeResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "directory": {
            "$ref": "#/definitions/AbsolutePath"
          },
          "previousVersion": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "changed": {
            "type": "boolean",
            "const": true
          },
          "packages": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "removedPackages": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "instructionsPath": {
            "anyOf": [
              {
                "$ref": "#/definitions/AbsolutePath"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "status",
          "directory",
          "previousVersion",
          "version",
          "changed",
          "packages",
          "removedPackages",
          "instructionsPath"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "directory": {
            "$ref": "#/definitions/AbsolutePath"
          },
          "previousVersion": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "changed": {
            "type": "boolean",
            "const": false
          },
          "packages": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "minItems": 0,
            "maxItems": 0
          },
          "removedPackages": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "minItems": 0,
            "maxItems": 0
          },
          "instructionsPath": {
            "type": "null"
          }
        },
        "required": [
          "status",
          "directory",
          "previousVersion",
          "version",
          "changed",
          "packages",
          "removedPackages",
          "instructionsPath"
        ],
        "additionalProperties": false
      }
    ],
    "title": "HydrogenUpgradeResult",
    "definitions": {
      "AbsolutePath": {
        "type": "string"
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify organization list`

List Shopify organizations you have access to.

```
USAGE
  $ shopify organization list [--auth-alias <value>] [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  List Shopify organizations you have access to.

  Lists the Shopify organizations that you have access to, along with their organization IDs.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `OrganizationListResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "organizations": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/OrganizationListEntry"
        }
      }
    },
    "required": [
      "organizations"
    ],
    "additionalProperties": false,
    "title": "OrganizationListResult",
    "definitions": {
      "OrganizationListEntry": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "gid": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "status": {
            "type": "string",
            "enum": [
              "ACTIVE",
              "LOCKED"
            ]
          },
          "shopCount": {
            "type": [
              "number",
              "null"
            ]
          },
          "url": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "gid",
          "name",
          "status",
          "shopCount",
          "url"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify plugins add PLUGIN`

Installs a plugin into shopify.

```
USAGE
  $ shopify plugins add PLUGIN... [-f] [-h] [--json] [-s | -v]

ARGUMENTS
  PLUGIN...  Plugin to install.

FLAGS
  -f, --force
      Force npm to fetch remote resources even if a local copy exists on disk.

  -h, --help
      Show CLI help.

  -s, --silent
      Silences npm output.

  -v, --verbose
      Show verbose npm output.

GLOBAL FLAGS
  --json
      Format output as json.

ALIASES
  $ shopify plugins add

EXAMPLES
  Install a plugin from npm registry.

    $ shopify plugins add myplugin

  Install a plugin from a github url.

    $ shopify plugins add https://github.com/someuser/someplugin

  Install a plugin from a github slug.

    $ shopify plugins add someuser/someplugin
```

## `shopify plugins:inspect PLUGIN...`

Displays installation properties of a plugin.

```
USAGE
  $ shopify plugins inspect PLUGIN...

ARGUMENTS
  PLUGIN...  [default: .] Plugin to inspect.

FLAGS
  -h, --help
      Show CLI help.

  -v, --verbose

GLOBAL FLAGS
  --json
      Format output as json.

DESCRIPTION
  Displays installation properties of a plugin.

EXAMPLES
  $ shopify plugins inspect myplugin
```

## `shopify plugins install PLUGIN`

Installs a plugin into shopify.

```
USAGE
  $ shopify plugins install PLUGIN... [-f] [-h] [--json] [-s | -v]

ARGUMENTS
  PLUGIN...  Plugin to install.

FLAGS
  -f, --force
      Force npm to fetch remote resources even if a local copy exists on disk.

  -h, --help
      Show CLI help.

  -s, --silent
      Silences npm output.

  -v, --verbose
      Show verbose npm output.

GLOBAL FLAGS
  --json
      Format output as json.

ALIASES
  $ shopify plugins add

EXAMPLES
  Install a plugin from npm registry.

    $ shopify plugins install myplugin

  Install a plugin from a github url.

    $ shopify plugins install https://github.com/someuser/someplugin

  Install a plugin from a github slug.

    $ shopify plugins install someuser/someplugin
```

## `shopify plugins link PATH`

Links a plugin into the CLI for development.

```
USAGE
  $ shopify plugins link PATH [-h] [--install] [-v]

ARGUMENTS
  PATH  [default: .] path to plugin

FLAGS
  -h, --help
      Show CLI help.

  -v, --verbose

  --[no-]install
      Install dependencies after linking the plugin.

DESCRIPTION
  Links a plugin into the CLI for development.

  Installation of a linked plugin will override a user-installed or core plugin.

  e.g. If you have a user-installed or core plugin that has a 'hello' command, installing a linked plugin with a 'hello'
  command will override the user-installed or core plugin implementation. This is useful for development work.


EXAMPLES
  $ shopify plugins link myplugin
```

## `shopify plugins remove [PLUGIN]`

Removes a plugin from the CLI.

```
USAGE
  $ shopify plugins remove [PLUGIN...] [-h] [-v]

ARGUMENTS
  [PLUGIN...]  plugin to uninstall

FLAGS
  -h, --help
      Show CLI help.

  -v, --verbose

DESCRIPTION
  Removes a plugin from the CLI.

ALIASES
  $ shopify plugins unlink
  $ shopify plugins remove

EXAMPLES
  $ shopify plugins remove myplugin
```

## `shopify plugins reset`

Remove all user-installed and linked plugins.

```
USAGE
  $ shopify plugins reset [--hard] [--reinstall]

FLAGS
  --hard
      Delete node_modules and package manager related files in addition to uninstalling plugins.

  --reinstall
      Reinstall all plugins after uninstalling.
```

## `shopify plugins uninstall [PLUGIN]`

Removes a plugin from the CLI.

```
USAGE
  $ shopify plugins uninstall [PLUGIN...] [-h] [-v]

ARGUMENTS
  [PLUGIN...]  plugin to uninstall

FLAGS
  -h, --help
      Show CLI help.

  -v, --verbose

DESCRIPTION
  Removes a plugin from the CLI.

ALIASES
  $ shopify plugins unlink
  $ shopify plugins remove

EXAMPLES
  $ shopify plugins uninstall myplugin
```

## `shopify plugins unlink [PLUGIN]`

Removes a plugin from the CLI.

```
USAGE
  $ shopify plugins unlink [PLUGIN...] [-h] [-v]

ARGUMENTS
  [PLUGIN...]  plugin to uninstall

FLAGS
  -h, --help
      Show CLI help.

  -v, --verbose

DESCRIPTION
  Removes a plugin from the CLI.

ALIASES
  $ shopify plugins unlink
  $ shopify plugins remove

EXAMPLES
  $ shopify plugins unlink myplugin
```

## `shopify plugins update`

Update installed plugins.

```
USAGE
  $ shopify plugins update [-h] [-v]

FLAGS
  -h, --help
      Show CLI help.

  -v, --verbose

DESCRIPTION
  Update installed plugins.
```

## `shopify search [query]`

Search shopify.dev for the most relevant content matching a query. Best for discovery — surfacing the relevant pieces of documentation for a topic, rather than retrieving a whole document. To download a full document verbatim, use `doc fetch`.

```
USAGE
  $ shopify search [query]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Search shopify.dev for the most relevant content matching a query. Best for discovery — surfacing the relevant pieces
  of documentation for a topic, rather than retrieving a whole document. To download a full document verbatim, use `doc
  fetch`.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `SearchResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "url": {
        "type": "string",
        "format": "uri"
      }
    },
    "required": [
      "url"
    ],
    "additionalProperties": false,
    "title": "SearchResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  # open the search modal on Shopify.dev
      shopify search
      # search for a term on Shopify.dev
      shopify search <query>
      # search for a phrase on Shopify.dev
      shopify search "<a search query separated by spaces>"
```

## `shopify store auth`

Authenticate an app against a store for store commands.

```
USAGE
  $ shopify store auth --scopes <value> -s <value> [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      (required) The myshopify.com domain of the store.
      [env: SHOPIFY_FLAG_STORE]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --scopes=<value>
      (required) Comma-separated Admin API scopes to request for the app.
      [env: SHOPIFY_FLAG_SCOPES]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Authenticate an app against a store for store commands.

  Authenticates the app against the specified store for store commands and stores an online access token for later
  reuse.

  Re-run this command if the stored token is missing, expires, or no longer has the scopes you need.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `StoreAuthResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "store": {
        "type": "string"
      },
      "userId": {
        "type": "string"
      },
      "scopes": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "acquiredAt": {
        "type": "string"
      },
      "expiresAt": {
        "type": "string"
      },
      "refreshTokenExpiresAt": {
        "type": "string"
      },
      "hasRefreshToken": {
        "type": "boolean"
      },
      "associatedUser": {
        "$ref": "#/definitions/StoreAuthAssociatedUser"
      }
    },
    "required": [
      "store",
      "userId",
      "scopes",
      "acquiredAt",
      "hasRefreshToken"
    ],
    "additionalProperties": false,
    "title": "StoreAuthResult",
    "definitions": {
      "StoreAuthAssociatedUser": {
        "type": "object",
        "properties": {
          "id": {
            "type": "number"
          },
          "email": {
            "type": "string"
          },
          "firstName": {
            "type": "string"
          },
          "lastName": {
            "type": "string"
          },
          "accountOwner": {
            "type": "boolean"
          }
        },
        "required": [
          "id"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store auth --store shop.myshopify.com --scopes read_products,write_products

  $ shopify store auth --store shop.myshopify.com --scopes read_products,write_products --json
```

## `shopify store auth list`

List stores authenticated directly with store auth.

```
USAGE
  $ shopify store auth list [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  List stores authenticated directly with store auth.

  Lists stores authenticated directly on this machine with `shopify store auth`.

  Use this command to find stores that can be used with store-authenticated commands such as `shopify store execute`.
  To list stores in a Shopify organization, run `shopify store list`.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `StoreAuthListResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "sessions": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/StoreAuthListSession"
        }
      },
      "message": {
        "type": "string"
      }
    },
    "required": [
      "sessions"
    ],
    "additionalProperties": false,
    "title": "StoreAuthListResult",
    "definitions": {
      "StoreAuthListSession": {
        "type": "object",
        "properties": {
          "subdomain": {
            "type": "string"
          },
          "connected": {
            "type": "string"
          },
          "store": {
            "type": "string"
          },
          "userId": {
            "type": "string"
          },
          "scopes": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "acquiredAt": {
            "type": "string",
            "description": "When the stored token was acquired, in ISO 8601 format."
          },
          "expiresAt": {
            "type": "string",
            "description": "When the stored access token expires, in ISO 8601 format."
          },
          "refreshTokenExpiresAt": {
            "type": "string",
            "description": "When the stored refresh token expires, in ISO 8601 format."
          },
          "associatedUser": {
            "$ref": "#/definitions/StoreAuthAssociatedUser"
          }
        },
        "required": [
          "subdomain",
          "connected"
        ],
        "additionalProperties": false
      },
      "StoreAuthAssociatedUser": {
        "type": "object",
        "properties": {
          "id": {
            "type": "number"
          },
          "email": {
            "type": "string"
          },
          "firstName": {
            "type": "string"
          },
          "lastName": {
            "type": "string"
          },
          "accountOwner": {
            "type": "boolean"
          }
        },
        "required": [
          "id"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store auth list

  $ shopify store auth list --json
```

## `shopify store bulk cancel`

Cancel a bulk operation on a store.

```
USAGE
  $ shopify store bulk cancel --id <value> -s <value> [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      (required) The myshopify.com domain of the store.
      [env: SHOPIFY_FLAG_STORE]

  --id=<value>
      (required) The bulk operation ID to cancel (numeric ID or full GID).
      [env: SHOPIFY_FLAG_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Cancel a bulk operation on a store.

  Cancels a running bulk operation by ID, using previously stored app authentication.

  Run `shopify store auth` first to create stored auth for the store.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `CancelBulkOperationResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "storeDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ]
      },
      "apiVersion": {
        "type": [
          "string",
          "null"
        ],
        "description": "The API version selected for the request."
      },
      "status": {
        "type": "string",
        "const": "success"
      },
      "operation": {
        "$ref": "#/definitions/BulkOperation"
      }
    },
    "required": [
      "storeDomain",
      "apiVersion",
      "status",
      "operation"
    ],
    "additionalProperties": false,
    "title": "CancelBulkOperationResult",
    "definitions": {
      "BulkOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/BulkOperation\\/[^/]+$",
            "description": "The Shopify global ID of a bulk operation."
          },
          "type": {
            "type": "string"
          },
          "status": {
            "type": "string"
          },
          "errorCode": {
            "type": [
              "string",
              "null"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "completedAt": {
            "anyOf": [
              {
                "$ref": "#/definitions/BulkOperation/properties/createdAt"
              },
              {
                "type": "null"
              }
            ],
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "objectCount": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "A nonnegative decimal count, without loss of integer precision."
          },
          "url": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "partialDataUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "type",
          "status",
          "errorCode",
          "createdAt",
          "completedAt",
          "objectCount",
          "url",
          "partialDataUrl"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store bulk cancel --store shop.myshopify.com --id 123456789
```

## `shopify store bulk execute`

Execute bulk operations on a store.

```
USAGE
  $ shopify store bulk execute -s <value> [--allow-mutations] [-j] [--json-schema] [--no-color] [--no-input]
    [--output-file <value> --watch] [-q <value>] [--query-file <value>] [--variable-file <value> | -v <value>...]
    [--verbose] [--version <value>]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -q, --query=<value>
      The GraphQL query or mutation to run as a bulk operation.
      [env: SHOPIFY_FLAG_QUERY]

  -s, --store=<value>
      (required) The myshopify.com domain of the store.
      [env: SHOPIFY_FLAG_STORE]

  -v, --variables=<value>...
      The values for any GraphQL variables in your mutation, in JSON format. Can be specified multiple times.
      [env: SHOPIFY_FLAG_VARIABLES]

  --allow-mutations
      Allow GraphQL mutations to run against the target store.
      [env: SHOPIFY_FLAG_ALLOW_MUTATIONS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --output-file=<value>
      The file path where results should be written if --watch is specified. If not specified, results will be written to
      STDOUT.
      [env: SHOPIFY_FLAG_OUTPUT_FILE]

  --query-file=<value>
      Path to a file containing the GraphQL query or mutation. Can't be used with --query.
      [env: SHOPIFY_FLAG_QUERY_FILE]

  --variable-file=<value>
      Path to a file containing GraphQL variables in JSONL format (one JSON object per line). Can't be used with
      --variables.
      [env: SHOPIFY_FLAG_VARIABLE_FILE]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --version=<value>
      The API version to use for the bulk operation. If not specified, uses the latest stable version.
      [env: SHOPIFY_FLAG_VERSION]

  --watch
      Wait for bulk operation results before exiting. Defaults to false.
      [env: SHOPIFY_FLAG_WATCH]

DESCRIPTION
  Execute bulk operations on a store.

  Executes an Admin API GraphQL query or mutation on the specified store as a bulk operation, using previously stored
  app authentication.

  Run `shopify store auth` first to create stored auth for the store.

  Bulk operations allow you to process large amounts of data asynchronously. Learn more about "bulk query operations"
  (https://shopify.dev/docs/api/usage/bulk-operations/queries) and "bulk mutation operations"
  (https://shopify.dev/docs/api/usage/bulk-operations/imports).

  Mutations are disabled by default. Re-run with `--allow-mutations` if you intend to modify store data.

  Use "`store bulk status`" (https://shopify.dev/docs/api/shopify-cli/store/store-bulk-status) to check the status of
  your bulk operations.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ExecuteBulkOperationResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ExecuteBulkOperationResult"
      },
      {
        "$ref": "#/definitions/BulkOperationFile"
      }
    ],
    "title": "ExecuteBulkOperationResult",
    "definitions": {
      "BulkOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/BulkOperation\\/[^/]+$",
            "description": "The Shopify global ID of a bulk operation."
          },
          "type": {
            "type": "string"
          },
          "status": {
            "type": "string"
          },
          "errorCode": {
            "type": [
              "string",
              "null"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "completedAt": {
            "anyOf": [
              {
                "$ref": "#/definitions/BulkOperation/properties/createdAt"
              },
              {
                "type": "null"
              }
            ],
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "objectCount": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "A nonnegative decimal count, without loss of integer precision."
          },
          "url": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "partialDataUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "type",
          "status",
          "errorCode",
          "createdAt",
          "completedAt",
          "objectCount",
          "url",
          "partialDataUrl"
        ],
        "additionalProperties": false
      },
      "ExecuteBulkOperationResult": {
        "type": "object",
        "properties": {
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "apiVersion": {
            "type": [
              "string",
              "null"
            ],
            "description": "The API version selected for the request."
          },
          "status": {
            "type": "string",
            "enum": [
              "success",
              "partial",
              "cancelled"
            ]
          },
          "reason": {
            "type": "string",
            "const": "watch-aborted"
          },
          "operation": {
            "$ref": "#/definitions/BulkOperation"
          },
          "resultsJsonl": {
            "type": "string",
            "description": "Downloaded results in their native JSONL format."
          }
        },
        "required": [
          "storeDomain",
          "apiVersion",
          "status",
          "operation"
        ],
        "additionalProperties": false
      },
      "BulkOperationFile": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "The absolute path of the downloaded results file."
          },
          "format": {
            "type": "string",
            "const": "jsonl"
          }
        },
        "required": [
          "path",
          "format"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store bulk execute --store shop.myshopify.com --query "query { products { edges { node { id } } } }"

  $ shopify store bulk execute --store shop.myshopify.com --query-file ./operation.graphql --watch

  $ shopify store bulk execute --store shop.myshopify.com --query-file ./mutation.graphql --variable-file ./variables.jsonl --allow-mutations
```

## `shopify store bulk status`

Check the status of bulk operations on a store.

```
USAGE
  $ shopify store bulk status -s <value> [--id <value>] [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      (required) The myshopify.com domain of the store.
      [env: SHOPIFY_FLAG_STORE]

  --id=<value>
      The bulk operation ID (numeric ID or full GID). If not provided, lists all bulk operations on this store in the last
      7 days.
      [env: SHOPIFY_FLAG_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Check the status of bulk operations on a store.

  Check the status of a specific bulk operation by ID, or list all bulk operations on this store in the last 7 days,
  using previously stored app authentication.

  Run `shopify store auth` first to create stored auth for the store.

  Use "`store bulk execute`" (https://shopify.dev/docs/api/shopify-cli/store/store-bulk-execute) to start a new bulk
  operation.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `BulkOperationStatusResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/GetBulkOperationStatusResult"
      },
      {
        "$ref": "#/definitions/ListBulkOperationsResult"
      }
    ],
    "title": "BulkOperationStatusResult",
    "definitions": {
      "GetBulkOperationStatusResult": {
        "type": "object",
        "properties": {
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "apiVersion": {
            "type": [
              "string",
              "null"
            ],
            "description": "The API version selected for the request."
          },
          "operationGid": {
            "type": "string",
            "pattern": "^gid:\\/\\/shopify\\/BulkOperation\\/[^/]+$",
            "description": "The Shopify global ID of a bulk operation."
          },
          "operation": {
            "anyOf": [
              {
                "$ref": "#/definitions/BulkOperation"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "storeDomain",
          "apiVersion",
          "operationGid",
          "operation"
        ],
        "additionalProperties": false
      },
      "ListBulkOperationsResult": {
        "type": "object",
        "properties": {
          "storeDomain": {
            "$ref": "#/definitions/GetBulkOperationStatusResult/properties/storeDomain"
          },
          "apiVersion": {
            "$ref": "#/definitions/GetBulkOperationStatusResult/properties/apiVersion"
          },
          "operations": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ListedBulkOperation"
            }
          },
          "pageInfo": {
            "type": "object",
            "properties": {
              "hasNextPage": {
                "type": [
                  "boolean",
                  "null"
                ],
                "description": "Unknown when the API result reaches the fetch limit."
              }
            },
            "required": [
              "hasNextPage"
            ],
            "additionalProperties": false
          }
        },
        "required": [
          "storeDomain",
          "apiVersion",
          "operations",
          "pageInfo"
        ],
        "additionalProperties": false
      },
      "BulkOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "$ref": "#/definitions/GetBulkOperationStatusResult/properties/operationGid"
          },
          "type": {
            "type": "string"
          },
          "status": {
            "type": "string"
          },
          "errorCode": {
            "type": [
              "string",
              "null"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "completedAt": {
            "anyOf": [
              {
                "$ref": "#/definitions/BulkOperation/properties/createdAt"
              },
              {
                "type": "null"
              }
            ],
            "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
          },
          "objectCount": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "A nonnegative decimal count, without loss of integer precision."
          },
          "url": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "partialDataUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "gid",
          "type",
          "status",
          "errorCode",
          "createdAt",
          "completedAt",
          "objectCount",
          "url",
          "partialDataUrl"
        ],
        "additionalProperties": false
      },
      "ListedBulkOperation": {
        "type": "object",
        "properties": {
          "gid": {
            "$ref": "#/definitions/GetBulkOperationStatusResult/properties/operationGid"
          },
          "status": {
            "$ref": "#/definitions/BulkOperation/properties/status"
          },
          "errorCode": {
            "$ref": "#/definitions/BulkOperation/properties/errorCode"
          },
          "createdAt": {
            "$ref": "#/definitions/BulkOperation/properties/createdAt"
          },
          "completedAt": {
            "$ref": "#/definitions/BulkOperation/properties/completedAt"
          },
          "objectCount": {
            "$ref": "#/definitions/BulkOperation/properties/objectCount"
          },
          "url": {
            "$ref": "#/definitions/BulkOperation/properties/url"
          },
          "partialDataUrl": {
            "$ref": "#/definitions/BulkOperation/properties/partialDataUrl"
          }
        },
        "required": [
          "gid",
          "status",
          "errorCode",
          "createdAt",
          "completedAt",
          "objectCount",
          "url",
          "partialDataUrl"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store bulk status --store shop.myshopify.com

  $ shopify store bulk status --store shop.myshopify.com --id 123456789
```

## `shopify store create dev`

Create a new dev store.

```
USAGE
  $ shopify store create dev [--country <value>] [--demo-data] [--feature-preview <value>] [-j] [--json-schema]
    [--name <value>] [--no-color] [--no-input] [--organization-id <value>] [--plan basic|grow|advanced|plus] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --country=<value>
      Two-letter country code for the store, such as US, CA, or GB. Follows the ISO 3166-1 alpha-2 standard.
      [env: SHOPIFY_FLAG_STORE_COUNTRY]

  --[no-]demo-data
      Populate the new dev store with demo data.
      [env: SHOPIFY_FLAG_STORE_DEMO_DATA]

  --feature-preview=<value>
      The handle of a feature preview to enable on the new dev store.
      [env: SHOPIFY_FLAG_STORE_FEATURE_PREVIEW]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --name=<value>
      Name for the new dev store. Required if non interactive.
      [env: SHOPIFY_FLAG_STORE_NAME]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --organization-id=<value>
      The numeric organization ID. Auto-selects if you belong to a single organization. Required if non interactive.
      [env: SHOPIFY_FLAG_ORGANIZATION_ID]

  --plan=<option>
      The Shopify plan to use for the new dev store. Required if non interactive.
      [env: SHOPIFY_FLAG_STORE_PLAN]
      <options: basic|grow|advanced|plus>

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Create a new dev store.

  Creates a new dev store in your organization.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `CreateDevStoreResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "store": {
            "$ref": "#/definitions/CreatedDevStore"
          },
          "organization": {
            "$ref": "#/definitions/StoreOrganization"
          }
        },
        "required": [
          "store",
          "organization"
        ],
        "additionalProperties": false
      },
      {
        "$ref": "#/definitions/StoreCommandError"
      }
    ],
    "title": "CreateDevStoreResult",
    "definitions": {
      "CreatedDevStore": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "domain": {
            "type": "string"
          },
          "adminUrl": {
            "type": [
              "string",
              "null"
            ]
          },
          "plan": {
            "type": "string",
            "enum": [
              "basic",
              "grow",
              "advanced",
              "plus"
            ]
          },
          "featurePreview": {
            "type": "string"
          },
          "country": {
            "type": "string"
          },
          "demoData": {
            "type": "boolean"
          }
        },
        "required": [
          "name",
          "domain",
          "plan",
          "demoData"
        ],
        "additionalProperties": false
      },
      "StoreOrganization": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "name"
        ],
        "additionalProperties": false
      },
      "StoreCommandError": {
        "type": "object",
        "properties": {
          "error": {
            "type": "boolean",
            "const": true
          },
          "message": {
            "type": "string"
          },
          "nextSteps": {
            "type": "array",
            "items": {},
            "description": "Suggested next steps, as text or formatted UI tokens."
          },
          "exitCode": {
            "type": "number",
            "const": 1
          }
        },
        "required": [
          "error",
          "message",
          "nextSteps",
          "exitCode"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store create dev

  $ shopify store create dev --name "Lavender Candles" --organization-id 1234567 --plan basic

  $ shopify store create dev --name "Lavender Candles" --organization-id 1234567 --plan basic --demo-data

  $ shopify store create dev --name "Lavender Candles" --organization-id 1234567 --plan basic --json
```

## `shopify store create preview`

Create a preview Shopify store.

```
USAGE
  $ shopify store create preview [--country <value>] [-j] [--json-schema] [--name <value>] [--no-color] [--no-input]
    [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --country=<value>
      Two-letter country code for the store, such as US, CA, or GB. Follows the ISO 3166-1 alpha-2 standard.
      [env: SHOPIFY_FLAG_STORE_COUNTRY]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --name=<value>
      The name of the store.
      [env: SHOPIFY_FLAG_PREVIEW_STORE_NAME]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Create a preview Shopify store.

  Creates a new Shopify store, with no need for an existing account.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `CreatePreviewStoreResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "const": "success"
      },
      "message": {
        "type": "string"
      },
      "store": {
        "$ref": "#/definitions/PreviewStore"
      },
      "next_steps": {
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    },
    "required": [
      "status",
      "message",
      "store",
      "next_steps"
    ],
    "additionalProperties": false,
    "title": "CreatePreviewStoreResult",
    "definitions": {
      "PreviewStore": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "subdomain": {
            "type": "string"
          },
          "country": {
            "type": "string"
          },
          "storefrontUrl": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "const": "preview"
          },
          "authScopes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "Preapproved Admin API scopes for the preview store."
          }
        },
        "required": [
          "id",
          "name",
          "subdomain",
          "storefrontUrl"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store create preview --name "Lavender Candles"

  $ shopify store create preview --name "Lavender Candles" --country US

  $ shopify store create preview --name "Lavender Candles" --json
```

## `shopify store delete`

Delete a dev store.

```
USAGE
  $ shopify store delete -s <value> [-f] [-j] [--json-schema] [--no-color] [--no-input] [--organization-id
    <value>] [--verbose]

FLAGS
  -f, --force
      Skip confirmation. Required if non interactive.
      [env: SHOPIFY_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      (required) The myshopify.com domain of the store.
      [env: SHOPIFY_FLAG_STORE]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --organization-id=<value>
      The numeric organization ID. Auto-selects if you belong to a single organization.
      [env: SHOPIFY_FLAG_ORGANIZATION_ID]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Delete a dev store.

  Deletes a dev store from your organization.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `DeleteDevStoreResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "store": {
            "$ref": "#/definitions/DeletedStore"
          },
          "organization": {
            "$ref": "#/definitions/StoreOrganization"
          },
          "message": {
            "type": "string"
          }
        },
        "required": [
          "store",
          "organization"
        ],
        "additionalProperties": false
      },
      {
        "$ref": "#/definitions/StoreCommandError"
      }
    ],
    "title": "DeleteDevStoreResult",
    "definitions": {
      "DeletedStore": {
        "type": "object",
        "properties": {
          "domain": {
            "type": "string"
          },
          "deletionRequested": {
            "type": "boolean",
            "const": true
          },
          "deletionConfirmed": {
            "type": "boolean"
          }
        },
        "required": [
          "domain",
          "deletionRequested",
          "deletionConfirmed"
        ],
        "additionalProperties": false
      },
      "StoreOrganization": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "name"
        ],
        "additionalProperties": false
      },
      "StoreCommandError": {
        "type": "object",
        "properties": {
          "error": {
            "type": "boolean",
            "const": true
          },
          "message": {
            "type": "string"
          },
          "nextSteps": {
            "type": "array",
            "items": {},
            "description": "Suggested next steps, as text or formatted UI tokens."
          },
          "exitCode": {
            "type": "number",
            "const": 1
          }
        },
        "required": [
          "error",
          "message",
          "nextSteps",
          "exitCode"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store delete --store shop.myshopify.com --organization-id 1234567

  $ shopify store delete --store shop.myshopify.com --organization-id 1234567 --json

  $ shopify store delete --store shop.myshopify.com --organization-id 1234567 --force
```

## `shopify store execute`

Execute GraphQL queries and mutations on a store.

```
USAGE
  $ shopify store execute -s <value> [--allow-mutations] [-j] [--json-schema] [--no-color] [--no-input]
    [--output-file <value>] [-q <value>] [--query-file <value>] [--variable-file <value> | -v <value>] [--verbose]
    [--version <value>]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -q, --query=<value>
      The GraphQL query or mutation, as a string.
      [env: SHOPIFY_FLAG_QUERY]

  -s, --store=<value>
      (required) The myshopify.com domain of the store.
      [env: SHOPIFY_FLAG_STORE]

  -v, --variables=<value>
      The values for any GraphQL variables in your query or mutation, in JSON format.
      [env: SHOPIFY_FLAG_VARIABLES]

  --allow-mutations
      Allow GraphQL mutations to run against the target store.
      [env: SHOPIFY_FLAG_ALLOW_MUTATIONS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --output-file=<value>
      The file name where results should be written, instead of STDOUT.
      [env: SHOPIFY_FLAG_OUTPUT_FILE]

  --query-file=<value>
      Path to a file containing the GraphQL query or mutation. Can't be used with --query.
      [env: SHOPIFY_FLAG_QUERY_FILE]

  --variable-file=<value>
      Path to a file containing GraphQL variables in JSON format. Can't be used with --variables.
      [env: SHOPIFY_FLAG_VARIABLE_FILE]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --version=<value>
      The API version to use for the query or mutation. Defaults to the latest stable version.
      [env: SHOPIFY_FLAG_VERSION]

DESCRIPTION
  Execute GraphQL queries and mutations on a store.

  Executes an Admin API GraphQL query or mutation on the specified store using previously stored app authentication.

  Run `shopify store auth` first to create stored auth for the store.

  Mutations are disabled by default. Re-run with `--allow-mutations` if you intend to modify store data.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `StoreExecuteResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "data": {
        "anyOf": [
          {
            "type": "object",
            "additionalProperties": {}
          },
          {
            "type": "null"
          }
        ],
        "description": "GraphQL response data, preserving query fields and aliases."
      },
      "extensions": {
        "type": "object",
        "additionalProperties": {},
        "description": "Response-level GraphQL metadata, when returned by the API."
      }
    },
    "required": [
      "data"
    ],
    "additionalProperties": false,
    "title": "StoreExecuteResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store execute --store shop.myshopify.com --query "query { shop { name } }"

  $ shopify store execute --store shop.myshopify.com --query-file ./operation.graphql --variables '{"id":"gid://shopify/Product/1"}'

  $ shopify store execute --store shop.myshopify.com --query "mutation { shop { id } }" --allow-mutations

  $ shopify store execute --store shop.myshopify.com --query "query { shop { name } }" --json
```

## `shopify store graphiql`

Open a local GraphiQL UI for a store.

```
USAGE
  $ shopify store graphiql -s <value> [--allow-mutations] [-j] [--json-schema] [--no-color] [--no-input] [--port
    <value>] [-v <value>] [--verbose] [--version <value>]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      (required) The myshopify.com domain of the store.
      [env: SHOPIFY_FLAG_STORE]

  -v, --variables=<value>
      The values for any GraphQL variables in your query or mutation, in JSON format.
      [env: SHOPIFY_FLAG_VARIABLES]

  --allow-mutations
      Allow GraphQL mutations to run against the target store.
      [env: SHOPIFY_FLAG_ALLOW_MUTATIONS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --port=<value>
      Local port for the GraphiQL server. Must be between 1 and 65535.
      [env: SHOPIFY_FLAG_PORT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

  --version=<value>
      The API version to use in GraphiQL. Defaults to the latest stable version.
      [env: SHOPIFY_FLAG_VERSION]

DESCRIPTION
  Open a local GraphiQL UI for a store.

  Opens an authenticated Admin API GraphiQL UI for the specified store using previously stored app authentication.

  Run `shopify store auth` first to create stored auth for the store.

  Mutations are disabled by default. Re-run with `--allow-mutations` if you intend to modify store data.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `GraphiQLRecord` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "starting"
          },
          "timestamp": {
            "$ref": "#/definitions/GraphiQLTimestamp"
          },
          "storeDomain": {
            "$ref": "#/definitions/GraphiQLStoreDomain"
          }
        },
        "required": [
          "type",
          "timestamp",
          "storeDomain"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "ready"
          },
          "timestamp": {
            "$ref": "#/definitions/GraphiQLTimestamp"
          },
          "url": {
            "type": "string",
            "format": "uri",
            "description": "Local browser URL, including the session authentication key."
          },
          "storeDomain": {
            "$ref": "#/definitions/GraphiQLStoreDomain"
          },
          "api": {
            "type": "string",
            "const": "admin"
          },
          "apiVersion": {
            "type": [
              "string",
              "null"
            ],
            "description": "Requested API version; null uses the latest stable version."
          },
          "mutationsAllowed": {
            "type": "boolean"
          },
          "app": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "name": {
                    "type": "string"
                  },
                  "url": {
                    "type": "string",
                    "format": "uri"
                  }
                },
                "required": [
                  "name",
                  "url"
                ],
                "additionalProperties": false
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "type",
          "timestamp",
          "url",
          "storeDomain",
          "api",
          "apiVersion",
          "mutationsAllowed",
          "app"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "const": "stopped"
          },
          "timestamp": {
            "$ref": "#/definitions/GraphiQLTimestamp"
          },
          "reason": {
            "type": "string",
            "enum": [
              "cancelled",
              "sigint",
              "sigterm",
              "sigquit"
            ]
          }
        },
        "required": [
          "type",
          "timestamp",
          "reason"
        ],
        "additionalProperties": false
      }
    ],
    "title": "GraphiQLRecord",
    "definitions": {
      "GraphiQLTimestamp": {
        "type": "string",
        "format": "date-time",
        "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
        "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
      },
      "GraphiQLStoreDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ],
        "description": "The canonical *.myshopify.com hostname, or null when unknown."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store graphiql --store shop.myshopify.com

  $ shopify store graphiql --store shop.myshopify.com --allow-mutations

  $ shopify store graphiql --store shop.myshopify.com --port 9123
```

## `shopify store info`

Surface metadata about a Shopify store.

```
USAGE
  $ shopify store info -s <value> [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      (required) The myshopify.com domain of the store.
      [env: SHOPIFY_FLAG_STORE]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Surface metadata about a Shopify store.

  Returns available metadata about a store you have access to, such as its id, display name, subdomain, organization,
  store owner, type, plan, feature preview, admin URL, and access and save URLs for preview stores.

  Some details may be omitted when they are not available for the store.

  Use `--json` for machine-readable output.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `StoreInfoResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "displayName": {
        "type": "string"
      },
      "subdomain": {
        "type": "string"
      },
      "organizationId": {
        "type": "string"
      },
      "organizationName": {
        "type": "string"
      },
      "storeOwner": {
        "$ref": "#/definitions/StoreInfoStoreOwner"
      },
      "type": {
        "type": "string"
      },
      "country": {
        "type": "string",
        "description": "The country selected when creating the preview store, if specified."
      },
      "plan": {
        "type": "string"
      },
      "featurePreview": {
        "type": "string"
      },
      "adminUrl": {
        "type": "string"
      },
      "accessUrl": {
        "type": "string"
      },
      "saveUrl": {
        "type": "string"
      },
      "authScopes": {
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    },
    "required": [
      "subdomain"
    ],
    "additionalProperties": false,
    "title": "StoreInfoResult",
    "definitions": {
      "StoreInfoStoreOwner": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "email": {
            "type": "string"
          }
        },
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store info --store shop.myshopify.com

  $ shopify store info --store shop.myshopify.com --json
```

## `shopify store list`

List stores in a Shopify organization.

```
USAGE
  $ shopify store list [-j] [--json-schema] [--no-color] [--no-input] [--organization-id <value>] [--type
    dev|production|client-transfer|collaborator] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --organization-id=<value>
      The numeric organization ID. Auto-selects if you belong to a single organization. Required if non interactive when
      more than one organization is available.
      [env: SHOPIFY_FLAG_ORGANIZATION_ID]

  --type=<option>
      List only stores of this type.
      [env: SHOPIFY_FLAG_STORE_TYPE]
      <options: dev|production|client-transfer|collaborator>

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  List stores in a Shopify organization.

  Lists stores in a Shopify organization available to the current CLI account.

  When more than one organization is available, the command prompts you to pick one unless you provide
  `--organization-id`. In that case, `--organization-id` is required in non-interactive environments.

  Run `shopify organization list` to find organization IDs.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `StoreListResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "stores": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/StoreListEntry"
        }
      },
      "organization": {
        "$ref": "#/definitions/StoreListOrganization"
      },
      "storeType": {
        "type": "string",
        "enum": [
          "dev",
          "production",
          "client-transfer",
          "collaborator"
        ]
      },
      "notice": {
        "type": "string"
      },
      "truncated": {
        "type": "boolean"
      }
    },
    "required": [
      "stores"
    ],
    "additionalProperties": false,
    "title": "StoreListResult",
    "definitions": {
      "StoreListEntry": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "store": {
            "type": "string"
          },
          "primaryDomain": {
            "type": "string",
            "description": "The primary storefront hostname, which may be a custom domain."
          },
          "createdAt": {
            "type": "string"
          },
          "organizationId": {
            "type": "string"
          },
          "organizationName": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string"
          },
          "plan": {
            "type": "string"
          }
        },
        "required": [
          "store",
          "createdAt",
          "organizationId",
          "organizationName"
        ],
        "additionalProperties": false
      },
      "StoreListOrganization": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "name"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store list

  $ shopify store list --organization-id 1234567

  $ shopify store list --type dev

  $ shopify store list --json
```

## `shopify store open`

Open your Shopify store in the default web browser.

```
USAGE
  $ shopify store open -s <value> [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      (required) The myshopify.com domain of the store.
      [env: SHOPIFY_FLAG_STORE]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Open your Shopify store in the default web browser.

  Opens the storefront for a store you have access to in your default web browser.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `OpenStoreResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "storeDomain": {
        "anyOf": [
          {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
          },
          {
            "type": "null"
          }
        ]
      },
      "url": {
        "type": "string",
        "format": "uri"
      },
      "opened": {
        "type": "boolean"
      }
    },
    "required": [
      "storeDomain",
      "url",
      "opened"
    ],
    "additionalProperties": false,
    "title": "OpenStoreResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify store open --store shop.myshopify.com
```

## `shopify theme check`

Validate the theme.

```
USAGE
  $ shopify theme check [--allow-custom-checks] [--auth-alias <value>] [-a] [-C <value>] [-e <value>...]
    [--fail-level crash|error|suggestion|style|warning|info] [-j | --init | -v | --print | --list] [--json-schema]
    [--no-color] [--no-input] [-o text|json] [--path <value>] [--verbose]

FLAGS
  -C, --config=<value>
      Path to a config file to use, overriding .theme-check.yml if present
      Use --path to set the theme directory
      Supports all theme-check: config values, e.g., theme-check:theme-app-extension,
      theme-check:recommended, theme-check:all
      For backwards compatibility, :theme_app_extension is also supported
      [env: SHOPIFY_FLAG_CONFIG]

  -a, --auto-correct
      Automatically fix offenses
      [env: SHOPIFY_FLAG_AUTO_CORRECT]

  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -o, --output=<option>
      [default: text] The output format to use
      [env: SHOPIFY_FLAG_OUTPUT]
      <options: text|json>

  -v, --version
      Print Theme Check version
      [env: SHOPIFY_FLAG_VERSION]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --fail-level=<option>
      [default: error] Minimum severity for exit with error code
      [env: SHOPIFY_FLAG_FAIL_LEVEL]
      <options: crash|error|suggestion|style|warning|info>

  --init
      Generate a .theme-check.yml file
      [env: SHOPIFY_FLAG_INIT]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --list
      List enabled checks
      [env: SHOPIFY_FLAG_LIST]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --print
      Output active config to STDOUT
      [env: SHOPIFY_FLAG_PRINT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Validate the theme.

  Calls and runs "Theme Check" (https://shopify.dev/docs/themes/tools/theme-check) to analyze your theme code for errors
  and to ensure that it follows theme and Liquid best practices. "Learn more about the checks that Theme Check runs."
  (https://shopify.dev/docs/themes/tools/theme-check/checks)

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeCheckResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeCheckResult",
    "definitions": {
      "ThemeCheckIssue": {
        "type": "object",
        "properties": {
          "filePath": {
            "type": "string",
            "description": "The absolute native path of the file."
          },
          "check": {
            "type": "string"
          },
          "severity": {
            "type": "string",
            "enum": [
              "error",
              "warning",
              "info"
            ]
          },
          "startRow": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "description": "The one-based starting line."
          },
          "startColumn": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "description": "The one-based starting column."
          },
          "endRow": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "description": "The one-based ending line."
          },
          "endColumn": {
            "type": "integer",
            "exclusiveMinimum": 0,
            "description": "The one-based ending column."
          },
          "message": {
            "type": "string"
          }
        },
        "required": [
          "filePath",
          "check",
          "severity",
          "startRow",
          "startColumn",
          "endRow",
          "endColumn",
          "message"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "valid": {
                        "type": "boolean",
                        "description": "Whether the validation passes the selected blocking policy."
                      },
                      "issues": {
                        "type": "array",
                        "items": {
                          "$ref": "#/definitions/ThemeCheckIssue"
                        }
                      },
                      "errorCount": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "warningCount": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "infoCount": {
                        "type": "integer",
                        "minimum": 0
                      }
                    },
                    "required": [
                      "valid",
                      "issues",
                      "errorCount",
                      "warningCount",
                      "infoCount"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme console`

Shopify Liquid REPL (read-eval-print loop) tool

```
USAGE
  $ shopify theme console
  $ shopify theme console --url /products/classic-leather-jacket

FLAGS
  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --script=<value>...
      Liquid command to evaluate. Repeat to run commands in order and exit.
      [env: SHOPIFY_FLAG_SCRIPT]

  --script-file=<value>
      File containing one Liquid command per line. Evaluates the commands and exits.
      [env: SHOPIFY_FLAG_SCRIPT_FILE]

  --store-password=<value>
      The password for storefronts with password protection.
      [env: SHOPIFY_FLAG_STORE_PASSWORD]

  --url=<value>
      [default: /] The url to be used as context
      [env: SHOPIFY_FLAG_URL]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Shopify Liquid REPL (read-eval-print loop) tool

  Starts the Shopify Liquid REPL (read-eval-print loop) tool. This tool provides an interactive terminal interface for
  evaluating Liquid code and exploring Liquid objects, filters, and tags using real store data.

  You can also provide context to the console using a URL, as some Liquid objects are context-specific.

  Use repeatable `--script` flags or `--script-file` to evaluate commands sequentially in one session and exit. Script
  files contain one console command per line; blank lines are ignored. Stop at the first error and skip remaining
  commands.

  `--json` requires `--script` or `--script-file` and returns one object with ordered results. Use `--no-input` as well
  to prevent authentication and password prompts.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeConsoleResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeConsoleResult",
    "definitions": {
      "ConsoleInputResult": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "input": {
                "type": "string"
              },
              "status": {
                "type": "string",
                "const": "success"
              },
              "value": {
                "anyOf": [
                  {
                    "type": "string"
                  },
                  {
                    "type": "number"
                  },
                  {
                    "type": "boolean"
                  },
                  {
                    "type": "null"
                  },
                  {
                    "type": "array",
                    "items": {
                      "$ref": "#/definitions/LiquidValue"
                    }
                  },
                  {
                    "type": "object",
                    "additionalProperties": {
                      "$ref": "#/definitions/LiquidValue"
                    }
                  }
                ],
                "description": "The native Liquid value. Assignments return null."
              }
            },
            "required": [
              "input",
              "status",
              "value"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "input": {
                "type": "string"
              },
              "status": {
                "type": "string",
                "const": "failed"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "input",
              "status",
              "error"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "input": {
                "type": "string"
              },
              "status": {
                "type": "string",
                "const": "skipped"
              },
              "reason": {
                "type": "string",
                "const": "previous-input-failed"
              }
            },
            "required": [
              "input",
              "status",
              "reason"
            ],
            "additionalProperties": false
          }
        ]
      },
      "LiquidValue": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "number"
          },
          {
            "type": "boolean"
          },
          {
            "type": "null"
          },
          {
            "type": "array",
            "items": {
              "$ref": "#/definitions/LiquidValue"
            }
          },
          {
            "type": "object",
            "additionalProperties": {
              "$ref": "#/definitions/LiquidValue"
            }
          }
        ]
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "enum": [
                          "success",
                          "partial"
                        ]
                      },
                      "results": {
                        "type": "array",
                        "items": {
                          "$ref": "#/definitions/ConsoleInputResult"
                        }
                      }
                    },
                    "required": [
                      "status",
                      "results"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "$ref": "#/definitions/ConsoleInputResult/anyOf/1/properties/error"
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```

EXAMPLES
  $ shopify theme console --store example --script "shop.name" --script "shop.currency" --json --no-input

  $ shopify theme console --store example --script-file ./commands.txt --json --no-input
```

## `shopify theme delete`

Delete remote themes from the connected store. This command can't be undone.

```
USAGE
  $ shopify theme delete [--allow-custom-checks] [--auth-alias <value>] [-d] [-e <value>...] [-f] [-j]
    [--json-schema] [--no-color] [--no-input] [--password <value>] [--path <value>] [-a] [-s <value>] [-t <value>...]
    [--verbose]

FLAGS
  -a, --show-all
      Include other development themes in the theme list. Use --show-all, --development, or --theme in non-interactive
      environments.
      [env: SHOPIFY_FLAG_SHOW_ALL]

  -d, --development
      Delete your development theme. Use --show-all, --development, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_DEVELOPMENT]

  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -f, --force
      Skip confirmation. Required if non interactive.
      [env: SHOPIFY_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>...
      Theme ID or name of the remote theme. Use --show-all, --development, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_THEME_ID]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Delete remote themes from the connected store. This command can't be undone.

  Deletes a theme from your store.

  You can specify multiple themes by ID. If no theme is specified, then you're prompted to select the theme that you
  want to delete from the list of themes in your store.

  You're asked to confirm that you want to delete the specified themes before they are deleted. You can skip this
  confirmation using the `--force` flag.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeDeleteResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeDeleteResult",
    "definitions": {
      "Theme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          },
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "processing": {
            "type": "boolean"
          },
          "sourceUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "id",
          "name",
          "role",
          "storeDomain",
          "processing",
          "sourceUrl"
        ],
        "additionalProperties": false,
        "description": "The selected theme projection; sourceUrl is null when the upstream source URL is unavailable."
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "enum": [
                          "success",
                          "partial"
                        ]
                      },
                      "changed": {
                        "type": "boolean"
                      },
                      "themes": {
                        "type": "array",
                        "items": {
                          "$ref": "#/definitions/Theme"
                        }
                      },
                      "errors": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "themeId": {
                              "type": "string",
                              "pattern": "^\\d+$"
                            },
                            "error": {
                              "type": "object",
                              "properties": {
                                "type": {
                                  "type": "string",
                                  "const": "abort"
                                },
                                "message": {
                                  "type": "string"
                                }
                              },
                              "required": [
                                "type",
                                "message"
                              ],
                              "additionalProperties": false
                            }
                          },
                          "required": [
                            "themeId",
                            "error"
                          ],
                          "additionalProperties": false
                        }
                      }
                    },
                    "required": [
                      "status",
                      "changed",
                      "themes"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme dev`

Uploads the current theme as a development theme to the connected store, then prints theme editor and preview URLs to your terminal. While running, changes will push to the store in real time.

```
USAGE
  $ shopify theme dev [--allow-custom-checks] [-a] [--auth-alias <value>] [-e <value>...] [--error-overlay
    silent|default] [--host <value>] [-x <value>...] [-j] [--json-schema] [--listing <value>] [--live-reload
    hot-reload|full-page|off] [--no-color] [--no-input] [-n] [--notify <value>] [-o <value>...] [--open] [--password
    <value>] [--path <value>] [--port <value>] [--reconciliation-strategy keep-local|keep-remote|abort
    --theme-editor-sync] [--standard-events-inspector] [-s <value>] [--store-password <value>] [-t <value>] [--verbose]

FLAGS
  -a, --allow-live
      Allow development on a live theme.
      [env: SHOPIFY_FLAG_ALLOW_LIVE]

  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -n, --nodelete
      Prevents files from being deleted in the remote theme when a file has been deleted locally. This applies to files
      that are deleted while the command is running, and files that have been deleted locally before the command is run.
      [env: SHOPIFY_FLAG_NODELETE]

  -o, --only=<value>...
      Hot reload only files that match the specified pattern.
      [env: SHOPIFY_FLAG_ONLY]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme.
      [env: SHOPIFY_FLAG_THEME_ID]

  -x, --ignore=<value>...
      Skip hot reloading any files that match the specified pattern.
      [env: SHOPIFY_FLAG_IGNORE]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --error-overlay=<option>
      [default: default] Controls the visibility of the error overlay when an theme asset upload fails:
      - silent Prevents the error overlay from appearing.
      - default Displays the error overlay.

      [env: SHOPIFY_FLAG_ERROR_OVERLAY]
      <options: silent|default>

  --host=<value>
      Set which network interface the web server listens on. The default value is 127.0.0.1.
      [env: SHOPIFY_FLAG_HOST]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --listing=<value>
      The listing preset to use for multi-preset themes. Applies preset files from listings/[preset-name] directory.
      [env: SHOPIFY_FLAG_LISTING]

  --live-reload=<option>
      [default: hot-reload] The live reload mode switches the server behavior when a file is modified:
      - hot-reload Hot reloads local changes to CSS and sections (default)
      - full-page  Always refreshes the entire page
      - off        Deactivate live reload
      [env: SHOPIFY_FLAG_LIVE_RELOAD]
      <options: hot-reload|full-page|off>

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --notify=<value>
      The file path or URL. The file path is to a file that you want updated on idle. The URL path is where you want a
      webhook posted to report on file changes.
      [env: SHOPIFY_FLAG_NOTIFY]

  --open
      Automatically launch the theme preview in your default web browser.
      [env: SHOPIFY_FLAG_OPEN]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --port=<value>
      Local port to serve theme preview from. Must be between 1 and 65535.
      [env: SHOPIFY_FLAG_PORT]

  --reconciliation-strategy=<option>
      How to resolve JSON conflicts when --theme-editor-sync is enabled. Use keep-local to keep local files, keep-remote
      to keep remote files, or abort to fail instead of prompting.
      [env: SHOPIFY_FLAG_RECONCILIATION_STRATEGY]
      <options: keep-local|keep-remote|abort>

  --standard-events-inspector
      Inject the standard events inspector into storefront HTML.
      [env: SHOPIFY_FLAG_STANDARD_EVENTS_INSPECTOR]

  --store-password=<value>
      The password for storefronts with password protection.
      [env: SHOPIFY_FLAG_STORE_PASSWORD]

  --theme-editor-sync
      Synchronize Theme Editor updates in the local theme files.
      [env: SHOPIFY_FLAG_THEME_EDITOR_SYNC]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Uploads the current theme as a development theme to the connected store, then prints theme editor and preview URLs to
  your terminal. While running, changes will push to the store in real time.


  Uploads the current theme as the specified theme, or a "development theme"
  (https://shopify.dev/docs/themes/tools/cli#development-themes), to a store so you can preview it.

  This command returns the following information:

  - A link to your development theme at http://127.0.0.1:9292. This URL can hot reload local changes to CSS and
  sections, or refresh the entire page when a file changes, enabling you to preview changes in real time using the
  store's data.

  You can specify a different network interface and port using `--host` and `--port`.

  - A link to the "editor" (https://shopify.dev/docs/themes/tools/online-editor) for the theme in the Shopify admin.

  - A "preview link"
  (https://help.shopify.com/manual/online-store/themes/adding-themes#share-a-theme-preview-with-others) that you can
  share with other developers.

  If you already have a development theme for your current environment, then this command replaces the development theme
  with your local theme. You can override this using the `--theme-editor-sync` flag.

  > Note: You can't preview checkout customizations using http://127.0.0.1:9292.

  Development themes are deleted when you run `shopify auth logout`. If you need a preview link that can be used after
  you log out, then you should "share" (https://shopify.dev/docs/api/shopify-cli/theme/theme-share) your theme or "push"
  (https://shopify.dev/docs/api/shopify-cli/theme/theme-push) to an unpublished theme on your store.

  You can run this command only in a directory that matches the "default Shopify theme folder structure"
  (https://shopify.dev/docs/themes/tools/cli#directory-structure).

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `DevInstanceLogEntry` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "timestamp": {
        "type": "string",
        "format": "date-time",
        "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$",
        "description": "A UTC ISO 8601 instant with whole seconds and the Z timezone marker."
      },
      "source": {
        "type": "string",
        "description": "What produced the line, for example a process prefix like web or extensions, when needed."
      },
      "level": {
        "type": "string",
        "enum": [
          "debug",
          "info",
          "warning",
          "error"
        ]
      },
      "message": {
        "type": "string"
      }
    },
    "required": [
      "timestamp",
      "message"
    ],
    "additionalProperties": false,
    "title": "DevInstanceLogEntry",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme duplicate`

Duplicates a theme from your theme library.

```
USAGE
  $ shopify theme duplicate
  $ shopify theme duplicate --theme 10 --name 'New Theme'

FLAGS
  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -f, --force
      Force the duplicate operation to run without prompts or confirmations. Required if non interactive outside CI.
      [env: SHOPIFY_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -n, --name=<value>
      Name of the newly duplicated theme.
      [env: SHOPIFY_FLAG_NAME]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme. Required if non interactive.
      [env: SHOPIFY_FLAG_THEME_ID]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Duplicates a theme from your theme library.

  If you want to duplicate your local theme, you need to run `shopify theme push` first.

  If no theme ID is specified, you're prompted to select the theme that you want to duplicate from the list of themes in
  your store. You're asked to confirm that you want to duplicate the specified theme.

  Prompts and confirmations are not shown when duplicate is run in a CI environment or the `--force` flag is used,
  therefore you must specify a theme ID using the `--theme` flag.

  You can optionally name the duplicated theme using the `--name` flag.

  If you use the `--json` flag, then theme information is returned in JSON format, which can be used as a
  machine-readable input for scripts or continuous integration.

  Successful JSON results include `status`, `changed`, and explicit `originalTheme` and `theme` resources with decimal
  string IDs. Failures use the shared `{error}` document.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeDuplicateResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeDuplicateResult",
    "definitions": {
      "Theme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          }
        },
        "required": [
          "id",
          "name",
          "role"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "success"
                      },
                      "changed": {
                        "type": "boolean"
                      },
                      "originalTheme": {
                        "$ref": "#/definitions/Theme"
                      },
                      "theme": {
                        "type": "object",
                        "properties": {
                          "id": {
                            "$ref": "#/definitions/Theme/properties/id"
                          },
                          "name": {
                            "$ref": "#/definitions/Theme/properties/name"
                          },
                          "role": {
                            "$ref": "#/definitions/Theme/properties/role"
                          },
                          "storeDomain": {
                            "anyOf": [
                              {
                                "type": "string",
                                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
                              },
                              {
                                "type": "null"
                              }
                            ]
                          },
                          "previewUrl": {
                            "anyOf": [
                              {
                                "type": "string",
                                "format": "uri"
                              },
                              {
                                "type": "null"
                              }
                            ]
                          }
                        },
                        "required": [
                          "id",
                          "name",
                          "role",
                          "storeDomain",
                          "previewUrl"
                        ],
                        "additionalProperties": false
                      }
                    },
                    "required": [
                      "status",
                      "changed",
                      "originalTheme",
                      "theme"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme info`

Displays information about your theme environment, including your current store. Can also retrieve information about a specific theme.

```
USAGE
  $ shopify theme info [--allow-custom-checks] [--auth-alias <value>] [-d] [-e <value>...] [-j] [--json-schema]
    [--no-color] [--no-input] [--password <value>] [--path <value>] [-s <value>] [-t <value>] [--verbose]

FLAGS
  -d, --development
      Retrieve info from your development theme.
      [env: SHOPIFY_FLAG_DEVELOPMENT]

  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme.
      [env: SHOPIFY_FLAG_THEME_ID]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Displays information about your theme environment, including your current store. Can also retrieve information about a
  specific theme.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeInfoResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeInfoResult",
    "definitions": {
      "Theme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          },
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "previewUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "editorUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "id",
          "name",
          "role",
          "storeDomain",
          "previewUrl",
          "editorUrl"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironmentInfo": {
        "type": "object",
        "properties": {
          "storeDomain": {
            "$ref": "#/definitions/Theme/properties/storeDomain"
          },
          "developmentThemeId": {
            "anyOf": [
              {
                "$ref": "#/definitions/Theme/properties/id"
              },
              {
                "type": "null"
              }
            ],
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "cliVersion": {
            "type": "string"
          },
          "os": {
            "type": "string"
          },
          "shell": {
            "type": [
              "string",
              "null"
            ]
          },
          "nodeVersion": {
            "type": "string"
          }
        },
        "required": [
          "storeDomain",
          "developmentThemeId",
          "cliVersion",
          "os",
          "shell",
          "nodeVersion"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "anyOf": [
                      {
                        "type": "object",
                        "properties": {
                          "theme": {
                            "$ref": "#/definitions/Theme"
                          }
                        },
                        "required": [
                          "theme"
                        ],
                        "additionalProperties": false
                      },
                      {
                        "$ref": "#/definitions/ThemeEnvironmentInfo"
                      }
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme init [name] [flags]`

Clones a Git repository to use as a starting point for building a new theme.

```
USAGE
  $ shopify theme init [name] [flags]

ARGUMENTS
  [NAME]  Name of the new theme

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -l, --latest
      Downloads the latest release of the `clone-url`
      [env: SHOPIFY_FLAG_LATEST]

  -u, --clone-url=<value>
      [default: https://github.com/Shopify/skeleton-theme.git] The Git URL to clone from. Defaults to Shopify's Skeleton
      theme.
      [env: SHOPIFY_FLAG_CLONE_URL]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Clones a Git repository to use as a starting point for building a new theme.

  Clones a Git repository to your local machine to use as the starting point for building a theme.

  If no Git repository is specified, then this command creates a copy of Shopify's "Skeleton theme"
  (https://github.com/Shopify/skeleton-theme.git), with the specified name in the current folder. If no name is
  provided, then you're prompted to enter one.

  > Caution: If you're building a theme for the Shopify Theme Store, then you can use our example theme as a starting
  point. However, the theme that you submit needs to be "substantively different from existing themes"
  (https://shopify.dev/docs/themes/store/requirements#uniqueness) so that it provides added value for users.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeInitResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "success",
          "partial"
        ]
      },
      "changed": {
        "type": "boolean",
        "const": true
      },
      "directory": {
        "$ref": "#/definitions/AbsolutePath"
      },
      "repoUrl": {
        "type": "string",
        "minLength": 1,
        "description": "The source Git remote (including HTTPS, SSH, or SCP-style Git URLs)."
      },
      "latest": {
        "type": "boolean"
      },
      "aiInstructions": {
        "anyOf": [
          {
            "type": "string",
            "enum": [
              "all",
              "github",
              "cursor",
              "claude"
            ]
          },
          {
            "type": "null"
          }
        ]
      },
      "instructionFilePaths": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "$ref": "#/definitions/AbsolutePath"
            }
          },
          {
            "type": "null"
          }
        ],
        "description": "Created instruction files, or null when setup failed before their completion could be established."
      },
      "reason": {
        "type": [
          "string",
          "null"
        ],
        "description": "The reason for incomplete setup, or null when setup completed."
      }
    },
    "required": [
      "status",
      "changed",
      "directory",
      "repoUrl",
      "latest",
      "aiInstructions",
      "instructionFilePaths",
      "reason"
    ],
    "additionalProperties": false,
    "title": "ThemeInitResult",
    "definitions": {
      "AbsolutePath": {
        "type": "string",
        "description": "An absolute native filesystem path."
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme language-server`

Start a Language Server Protocol server.

```
USAGE
  $ shopify theme language-server [--allow-custom-checks] [--auth-alias <value>] [-j] [--json-schema] [--no-color]
    [--no-input] [--verbose]

FLAGS
  -j, --json
      Accepted for consistency. Preserves native LSP output and stderr diagnostics.
      [env: SHOPIFY_FLAG_JSON]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Start a Language Server Protocol server.

  Starts the "Language Server" (https://shopify.dev/docs/themes/tools/cli/language-server).

  Communicates using Language Server Protocol (LSP) JSON-RPC messages on stdin and stdout, framed with Content-Length
  headers. CLI diagnostics use stderr.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeLanguageServerMessage` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/LspRequest"
      },
      {
        "$ref": "#/definitions/LspNotification"
      },
      {
        "$ref": "#/definitions/LspSuccessResponse"
      },
      {
        "$ref": "#/definitions/LspErrorResponse"
      }
    ],
    "description": "The JSON body of one native LSP message, framed with Content-Length headers on stdout. Method-specific params, results, and error data follow the Language Server Protocol specification.",
    "title": "ThemeLanguageServerMessage",
    "definitions": {
      "LspValue": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "boolean"
          },
          {
            "type": "number"
          },
          {
            "type": "string"
          },
          {
            "type": "array",
            "items": {
              "$ref": "#/definitions/LspValue"
            }
          },
          {
            "type": "object",
            "additionalProperties": {
              "$ref": "#/definitions/LspValue"
            }
          }
        ]
      },
      "LspRequest": {
        "type": "object",
        "properties": {
          "jsonrpc": {
            "type": "string",
            "const": "2.0"
          },
          "id": {
            "anyOf": [
              {
                "type": "integer",
                "minimum": -2147483648,
                "maximum": 2147483647
              },
              {
                "type": "string"
              }
            ]
          },
          "method": {
            "type": "string"
          },
          "params": {
            "anyOf": [
              {
                "type": "object",
                "additionalProperties": {
                  "$ref": "#/definitions/LspValue"
                }
              },
              {
                "type": "array",
                "items": {
                  "$ref": "#/definitions/LspValue"
                }
              }
            ]
          }
        },
        "required": [
          "jsonrpc",
          "id",
          "method"
        ],
        "additionalProperties": false
      },
      "LspNotification": {
        "type": "object",
        "properties": {
          "jsonrpc": {
            "$ref": "#/definitions/LspRequest/properties/jsonrpc"
          },
          "method": {
            "$ref": "#/definitions/LspRequest/properties/method"
          },
          "params": {
            "$ref": "#/definitions/LspRequest/properties/params"
          }
        },
        "required": [
          "jsonrpc",
          "method"
        ],
        "additionalProperties": false
      },
      "LspSuccessResponse": {
        "type": "object",
        "properties": {
          "jsonrpc": {
            "type": "string",
            "const": "2.0"
          },
          "id": {
            "anyOf": [
              {
                "$ref": "#/definitions/LspRequest/properties/id"
              },
              {
                "type": "null"
              }
            ]
          },
          "result": {
            "$ref": "#/definitions/LspValue"
          }
        },
        "required": [
          "jsonrpc",
          "id",
          "result"
        ],
        "additionalProperties": false
      },
      "LspErrorResponse": {
        "type": "object",
        "properties": {
          "jsonrpc": {
            "type": "string",
            "const": "2.0"
          },
          "id": {
            "anyOf": [
              {
                "$ref": "#/definitions/LspRequest/properties/id"
              },
              {
                "type": "null"
              }
            ]
          },
          "error": {
            "type": "object",
            "properties": {
              "code": {
                "$ref": "#/definitions/LspRequest/properties/id/anyOf/0"
              },
              "message": {
                "type": "string"
              },
              "data": {
                "$ref": "#/definitions/LspValue"
              }
            },
            "required": [
              "code",
              "message"
            ],
            "additionalProperties": false
          }
        },
        "required": [
          "jsonrpc",
          "id",
          "error"
        ],
        "additionalProperties": false
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme list`

Lists the themes in your store, along with their IDs and statuses.

```
USAGE
  $ shopify theme list [--allow-custom-checks] [--auth-alias <value>] [-e <value>...] [--id <value>] [-j]
    [--json-schema] [--name <value>] [--no-color] [--no-input] [--password <value>] [--path <value>] [--role
    live|unpublished|development] [-s <value>] [--verbose]

FLAGS
  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --id=<value>
      Only list theme with the given ID.
      [env: SHOPIFY_FLAG_ID]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --name=<value>
      Only list themes that contain the given name.
      [env: SHOPIFY_FLAG_NAME]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --role=<option>
      Only list themes with the given role.
      [env: SHOPIFY_FLAG_ROLE]
      <options: live|unpublished|development>

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Lists the themes in your store, along with their IDs and statuses.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeListResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeListResult",
    "definitions": {
      "Theme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          }
        },
        "required": [
          "id",
          "name",
          "role"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "themes": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "id": {
                              "$ref": "#/definitions/Theme/properties/id"
                            },
                            "name": {
                              "$ref": "#/definitions/Theme/properties/name"
                            },
                            "role": {
                              "$ref": "#/definitions/Theme/properties/role"
                            },
                            "processing": {
                              "type": "boolean"
                            }
                          },
                          "required": [
                            "id",
                            "name",
                            "role",
                            "processing"
                          ],
                          "additionalProperties": false
                        }
                      }
                    },
                    "required": [
                      "themes"
                    ],
                    "additionalProperties": false,
                    "description": "The complete theme library after applying the requested filters."
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme metafields pull`

Download metafields definitions from your shop into a local file.

```
USAGE
  $ shopify theme metafields pull [--allow-custom-checks] [--auth-alias <value>] [-e <value>...] [-j] [--json-schema]
    [--no-color] [--no-input] [--password <value>] [--path <value>] [-s <value>] [--verbose]

FLAGS
  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Download metafields definitions from your shop into a local file.

  Retrieves metafields from Shopify Admin.

  If the metafields file already exists, it will be overwritten.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeMetafieldsPullResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeMetafieldsPullResult",
    "definitions": {
      "MetafieldDefinition": {
        "type": "object",
        "properties": {
          "ownerType": {
            "type": "string",
            "description": "The upstream owner type, such as PRODUCT or COMPANY_LOCATION."
          },
          "key": {
            "type": "string"
          },
          "namespace": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "description": {
            "type": [
              "string",
              "null"
            ]
          },
          "type": {
            "type": "object",
            "properties": {
              "name": {
                "type": "string",
                "description": "The upstream metafield type, such as single_line_text_field."
              },
              "category": {
                "type": "string",
                "description": "The upstream metafield category."
              }
            },
            "required": [
              "name",
              "category"
            ],
            "additionalProperties": false
          }
        },
        "required": [
          "ownerType",
          "key",
          "namespace",
          "name",
          "description",
          "type"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "anyOf": [
                      {
                        "type": "object",
                        "properties": {
                          "status": {
                            "type": "string",
                            "enum": [
                              "success",
                              "partial"
                            ]
                          },
                          "changed": {
                            "type": "boolean",
                            "const": true
                          },
                          "path": {
                            "type": "string",
                            "description": "The absolute path of the native language-server metafields JSON artifact."
                          },
                          "definitions": {
                            "type": "array",
                            "items": {
                              "$ref": "#/definitions/MetafieldDefinition"
                            },
                            "description": "All fetched definitions, flattened across owner types."
                          },
                          "failedOwnerTypes": {
                            "type": "array",
                            "items": {
                              "type": "string"
                            },
                            "description": "Upstream owner types whose fetch failed."
                          }
                        },
                        "required": [
                          "status",
                          "changed",
                          "path",
                          "definitions",
                          "failedOwnerTypes"
                        ],
                        "additionalProperties": false
                      },
                      {
                        "type": "object",
                        "properties": {
                          "status": {
                            "type": "string",
                            "const": "skipped"
                          },
                          "reason": {
                            "type": "string",
                            "const": "not-a-theme"
                          }
                        },
                        "required": [
                          "status",
                          "reason"
                        ],
                        "additionalProperties": false
                      }
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme open`

Opens the preview of your remote theme.

```
USAGE
  $ shopify theme open [--allow-custom-checks] [--auth-alias <value>] [-d] [-E] [-e <value>...] [-j]
    [--json-schema] [-l] [--no-color] [--no-input] [--password <value>] [--path <value>] [-s <value>] [-t <value>]
    [--verbose]

FLAGS
  -E, --editor
      Open the theme editor for the specified theme in the browser.
      [env: SHOPIFY_FLAG_EDITOR]

  -d, --development
      Open your development theme. Use --development, --live, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_DEVELOPMENT]

  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -l, --live
      Open your live (published) theme. Use --development, --live, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_LIVE]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme. Use --development, --live, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_THEME_ID]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Opens the preview of your remote theme.

  Returns links that let you preview the specified theme. The following links are returned:

  - A link to the "editor" (https://shopify.dev/docs/themes/tools/online-editor) for the theme in the Shopify admin.
  - A "preview link"
  (https://help.shopify.com/manual/online-store/themes/adding-themes#share-a-theme-preview-with-others) that you can
  share with other developers.

  If you don't specify a theme, then you're prompted to select the theme to open from the list of the themes in your
  store.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeOpenResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeOpenResult",
    "definitions": {
      "Theme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          }
        },
        "required": [
          "id",
          "name",
          "role"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "theme": {
                        "type": "object",
                        "properties": {
                          "id": {
                            "$ref": "#/definitions/Theme/properties/id"
                          },
                          "name": {
                            "$ref": "#/definitions/Theme/properties/name"
                          },
                          "role": {
                            "$ref": "#/definitions/Theme/properties/role"
                          },
                          "storeDomain": {
                            "anyOf": [
                              {
                                "type": "string",
                                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
                              },
                              {
                                "type": "null"
                              }
                            ]
                          },
                          "previewUrl": {
                            "type": "string",
                            "format": "uri"
                          },
                          "editorUrl": {
                            "type": "string",
                            "format": "uri"
                          },
                          "processing": {
                            "type": "boolean"
                          },
                          "sourceUrl": {
                            "anyOf": [
                              {
                                "type": "string",
                                "format": "uri"
                              },
                              {
                                "type": "null"
                              }
                            ]
                          }
                        },
                        "required": [
                          "id",
                          "name",
                          "role",
                          "storeDomain",
                          "previewUrl",
                          "editorUrl",
                          "processing",
                          "sourceUrl"
                        ],
                        "additionalProperties": false
                      }
                    },
                    "required": [
                      "theme"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme package`

Package your theme into a .zip file, ready to upload to the Online Store.

```
USAGE
  $ shopify theme package [--auth-alias <value>] [-j] [--json-schema] [--no-color] [--no-input] [--path <value>]
    [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Package your theme into a .zip file, ready to upload to the Online Store.

  Packages your local theme files into a ZIP file that can be uploaded to Shopify.

  Only folders that match the "default Shopify theme folder structure"
  (https://shopify.dev/docs/storefronts/themes/tools/cli#directory-structure) are included in the package.

  The package includes the `listings` directory if present (required for multi-preset themes per "Theme Store
  requirements"
  (https://shopify.dev/docs/storefronts/themes/store/requirements#adding-presets-to-your-theme-zip-submission)).

  The ZIP file uses the name `theme_name-theme_version.zip`, based on parameters in your "settings_schema.json"
  (https://shopify.dev/docs/storefronts/themes/architecture/config/settings-schema-json) file.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemePackageResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "path": {
        "type": "string",
        "description": "The absolute native path of the ZIP archive."
      }
    },
    "required": [
      "path"
    ],
    "additionalProperties": false,
    "title": "ThemePackageResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme preview`

Applies JSON overrides to a theme and returns a preview URL.

```
USAGE
  $ shopify theme preview [--allow-custom-checks] [--auth-alias <value>] [-e <value>...] [-j] [--json-schema]
    [--no-color] [--no-input] [--open] [--overrides <value>] [--password <value>] [--path <value>] [--preview-id
    <value>] [-s <value>] [-t <value>] [--verbose]

FLAGS
  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the preview URL and identifier as JSON.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme.
      [env: SHOPIFY_FLAG_THEME_ID]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --open
      Automatically launch the theme preview in your default web browser.
      [env: SHOPIFY_FLAG_OPEN]

  --overrides=<value>
      Path to a JSON overrides file.
      [env: SHOPIFY_FLAG_OVERRIDES]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --preview-id=<value>
      An existing preview identifier to update instead of creating a new preview.
      [env: SHOPIFY_FLAG_PREVIEW_ID]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Applies JSON overrides to a theme and returns a preview URL.

  Applies a JSON overrides file to a theme and creates or updates a preview. This lets you quickly preview changes.

  The command returns a preview URL and a preview identifier. You can reuse the preview identifier with `--preview-id`
  to update an existing preview instead of creating a new one.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemePreviewResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemePreviewResult",
    "definitions": {
      "ThemePreview": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "description": "The opaque Storefront preview identifier, not a theme ID or Shopify GID."
          },
          "url": {
            "type": "string",
            "format": "uri"
          }
        },
        "required": [
          "id",
          "url"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "success"
                      },
                      "preview": {
                        "$ref": "#/definitions/ThemePreview"
                      }
                    },
                    "required": [
                      "status",
                      "preview"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme profile`

Profile the Liquid rendering of a theme page.

```
USAGE
  $ shopify theme profile
  $ shopify theme profile --url /products/classic-leather-jacket

FLAGS
  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme.
      [env: SHOPIFY_FLAG_THEME_ID]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --store-password=<value>
      The password for storefronts with password protection.
      [env: SHOPIFY_FLAG_STORE_PASSWORD]

  --url=<value>
      [default: /] The path of the page to profile, with an optional query string. For a full URL, only the path and query
      string are used.
      [env: SHOPIFY_FLAG_URL]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Profile the Liquid rendering of a theme page.

  Profile the Shopify Liquid on a given page.

  This command will open a web page with the Speedscope profiler detailing the time spent executing Liquid on the given
  page.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeProfileResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeProfileResult",
    "definitions": {
      "ProfileFrame": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "file": {
            "type": "string"
          },
          "line": {
            "type": "number"
          },
          "col": {
            "type": "number"
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": true
      },
      "ProfileEvent": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "O",
              "C"
            ]
          },
          "at": {
            "type": "number"
          },
          "frame": {
            "type": "number"
          }
        },
        "required": [
          "type",
          "at",
          "frame"
        ],
        "additionalProperties": true
      },
      "ProfileShared": {
        "type": "object",
        "properties": {
          "frames": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ProfileFrame"
            }
          }
        },
        "required": [
          "frames"
        ],
        "additionalProperties": true
      },
      "EventedProfile": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "unit": {
            "type": "string",
            "enum": [
              "bytes",
              "microseconds",
              "milliseconds",
              "nanoseconds",
              "none",
              "seconds"
            ]
          },
          "startValue": {
            "type": "number"
          },
          "endValue": {
            "type": "number"
          },
          "type": {
            "type": "string",
            "const": "evented"
          },
          "events": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ProfileEvent"
            }
          }
        },
        "required": [
          "name",
          "unit",
          "startValue",
          "endValue",
          "type",
          "events"
        ],
        "additionalProperties": true
      },
      "SampledProfile": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/definitions/EventedProfile/properties/name"
          },
          "unit": {
            "$ref": "#/definitions/EventedProfile/properties/unit"
          },
          "startValue": {
            "$ref": "#/definitions/EventedProfile/properties/startValue"
          },
          "endValue": {
            "$ref": "#/definitions/EventedProfile/properties/endValue"
          },
          "type": {
            "type": "string",
            "const": "sampled"
          },
          "samples": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "weights": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "name",
          "unit",
          "startValue",
          "endValue",
          "type",
          "samples",
          "weights"
        ],
        "additionalProperties": true
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "$schema": {
                        "type": "string",
                        "const": "https://www.speedscope.app/file-format-schema.json"
                      },
                      "shared": {
                        "$ref": "#/definitions/ProfileShared"
                      },
                      "profiles": {
                        "type": "array",
                        "items": {
                          "anyOf": [
                            {
                              "$ref": "#/definitions/EventedProfile"
                            },
                            {
                              "$ref": "#/definitions/SampledProfile"
                            }
                          ]
                        }
                      },
                      "name": {
                        "type": "string"
                      },
                      "exporter": {
                        "type": "string"
                      },
                      "activeProfileIndex": {
                        "type": "number"
                      }
                    },
                    "required": [
                      "$schema",
                      "shared",
                      "profiles"
                    ],
                    "additionalProperties": true,
                    "description": "The native Speedscope file format, defined by its $schema URL. Original keys and extension fields are preserved."
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme publish`

Set a remote theme as the live theme.

```
USAGE
  $ shopify theme publish [--allow-custom-checks] [--auth-alias <value>] [-e <value>...] [-f] [-j] [--json-schema]
    [--no-color] [--no-input] [--password <value>] [--path <value>] [-s <value>] [-t <value>] [--verbose]

FLAGS
  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -f, --force
      Skip confirmation. Required if non interactive.
      [env: SHOPIFY_FLAG_FORCE]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme. Required if non interactive.
      [env: SHOPIFY_FLAG_THEME_ID]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Set a remote theme as the live theme.

  Publishes an unpublished theme from your theme library.

  If no theme ID is specified, then you're prompted to select the theme that you want to publish from the list of themes
  in your store.

  You can run this command only in a directory that matches the "default Shopify theme folder structure"
  (https://shopify.dev/docs/themes/tools/cli#directory-structure).

  If you want to publish your local theme, then you need to run `shopify theme push` first. You're asked to confirm that
  you want to publish the specified theme. You can skip this confirmation using the `--force` flag.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemePublishResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemePublishResult",
    "definitions": {
      "Theme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          },
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "processing": {
            "type": "boolean"
          },
          "sourceUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "id",
          "name",
          "role",
          "storeDomain",
          "processing",
          "sourceUrl"
        ],
        "additionalProperties": false,
        "description": "The selected theme projection; sourceUrl is null when the upstream source URL is unavailable."
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "success"
                      },
                      "changed": {
                        "type": "boolean"
                      },
                      "theme": {
                        "$ref": "#/definitions/Theme"
                      }
                    },
                    "required": [
                      "status",
                      "changed",
                      "theme"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme pull`

Download your remote theme files locally.

```
USAGE
  $ shopify theme pull [--allow-custom-checks] [--auth-alias <value>] [-d] [-e <value>...] [-x <value>...] [-j]
    [--json-schema] [-l] [--no-color] [--no-input] [-n] [-o <value>...] [--password <value>] [--path <value>] [-s
    <value>] [-t <value>] [--verbose]

FLAGS
  -d, --development
      Pull theme files from your remote development theme. Use --development, --live, or --theme in non-interactive
      environments.
      [env: SHOPIFY_FLAG_DEVELOPMENT]

  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -l, --live
      Pull theme files from your remote live theme. Use --development, --live, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_LIVE]

  -n, --nodelete
      Prevent deleting local files that don't exist remotely.
      [env: SHOPIFY_FLAG_NODELETE]

  -o, --only=<value>...
      Download only the specified files (Multiple flags allowed). Wrap the value in double quotes if you're using
      wildcards.
      [env: SHOPIFY_FLAG_ONLY]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme. Use --development, --live, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_THEME_ID]

  -x, --ignore=<value>...
      Skip downloading the specified files (Multiple flags allowed). Wrap the value in double quotes if you're using
      wildcards.
      [env: SHOPIFY_FLAG_IGNORE]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Download your remote theme files locally.

  Retrieves theme files from Shopify.

  If no theme is specified, then you're prompted to select the theme to pull from the list of the themes in your store.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemePullResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemePullResult",
    "definitions": {
      "ThemePullTheme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          },
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "previewUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "editorUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "processing": {
            "type": "boolean"
          },
          "sourceUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "id",
          "name",
          "role",
          "storeDomain",
          "previewUrl",
          "editorUrl",
          "processing",
          "sourceUrl"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "anyOf": [
                      {
                        "type": "object",
                        "properties": {
                          "status": {
                            "type": "string",
                            "const": "success"
                          },
                          "changed": {
                            "type": "boolean"
                          },
                          "directory": {
                            "type": "string"
                          },
                          "theme": {
                            "$ref": "#/definitions/ThemePullTheme"
                          }
                        },
                        "required": [
                          "status",
                          "changed",
                          "directory",
                          "theme"
                        ],
                        "additionalProperties": false
                      },
                      {
                        "type": "object",
                        "properties": {
                          "status": {
                            "type": "string",
                            "const": "skipped"
                          },
                          "reason": {
                            "type": "string",
                            "const": "unsafe-directory"
                          }
                        },
                        "required": [
                          "status",
                          "reason"
                        ],
                        "additionalProperties": false
                      }
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme push`

Uploads your local theme files to the connected store, overwriting the remote version if specified.

```
USAGE
  $ shopify theme push
  $ shopify theme push --unpublished --json

FLAGS
  -a, --allow-live
      Allow push to a live theme. Required in non-interactive environments when targeting the live theme.
      [env: SHOPIFY_FLAG_ALLOW_LIVE]

  -c, --development-context=<value>
      Unique identifier for a development theme context (e.g., PR number, branch name). Reuses an existing development
      theme with this context name, or creates one if none exists.
      [env: SHOPIFY_FLAG_DEVELOPMENT_CONTEXT]

  -d, --development
      Push theme files from your remote development theme. Use --development, --live, --theme, or --unpublished in
      non-interactive environments.
      [env: SHOPIFY_FLAG_DEVELOPMENT]

  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -l, --live
      Push theme files from your remote live theme. Use --development, --live, --theme, or --unpublished in
      non-interactive environments.
      [env: SHOPIFY_FLAG_LIVE]

  -n, --nodelete
      Prevent deleting remote files that don't exist locally.
      [env: SHOPIFY_FLAG_NODELETE]

  -o, --only=<value>...
      Upload only the specified files (Multiple flags allowed). Wrap the value in double quotes if you're using wildcards.
      [env: SHOPIFY_FLAG_ONLY]

  -p, --publish
      Publish as the live theme after uploading.
      [env: SHOPIFY_FLAG_PUBLISH]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme. Use --development, --live, --theme, or --unpublished in non-interactive
      environments. When using --unpublished without --development, use --theme to provide the new theme name.
      [env: SHOPIFY_FLAG_THEME_ID]

  -u, --unpublished
      Create a new unpublished theme and push to it. Use --development, --live, --theme, or --unpublished in
      non-interactive environments. When using --unpublished without --development, use --theme to provide the new theme
      name.
      [env: SHOPIFY_FLAG_UNPUBLISHED]

  -x, --ignore=<value>...
      Skip uploading the specified files (Multiple flags allowed). Wrap the value in double quotes if you're using
      wildcards.
      [env: SHOPIFY_FLAG_IGNORE]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this. Requires --strict.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --listing=<value>
      The listing preset to use for multi-preset themes. Applies preset files from listings/[preset-name] directory.
      [env: SHOPIFY_FLAG_LISTING]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --strict
      Require theme check to pass without errors before pushing. Warnings are allowed.
      [env: SHOPIFY_FLAG_STRICT_PUSH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Uploads your local theme files to the connected store, overwriting the remote version if specified.

  Uploads your local theme files to Shopify, overwriting the remote version if specified.

  If no theme is specified, then you're prompted to select the theme to overwrite from the list of the themes in your
  store.

  You can run this command only in a directory that matches the "default Shopify theme folder structure"
  (https://shopify.dev/docs/themes/tools/cli#directory-structure).

  This command returns the following information:

  - A link to the "editor" (https://shopify.dev/docs/themes/tools/online-editor) for the theme in the Shopify admin.
  - A "preview link"
  (https://help.shopify.com/manual/online-store/themes/adding-themes#share-a-theme-preview-with-others) that you can
  share with others.

  If you use the `--json` flag, then theme information is returned in JSON format, which can be used as a
  machine-readable input for scripts or continuous integration.

  Sample output:

    ```json
    {
      "status": "success",
      "changed": true,
      "issues": [],
      "theme": {
        "id": "108267175958",
        "name": "MyTheme",
        "role": "unpublished",
        "storeDomain": "mystore.myshopify.com",
        "editorUrl": "https://mystore.myshopify.com/admin/themes/108267175958/editor",
        "previewUrl": "https://mystore.myshopify.com/?preview_theme_id=108267175958"
      }
    }
    ```


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemePushJsonResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemePushJsonResult",
    "definitions": {
      "ThemePushTheme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          },
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "previewUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "editorUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "id",
          "name",
          "role",
          "storeDomain",
          "previewUrl",
          "editorUrl"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "anyOf": [
                      {
                        "type": "object",
                        "properties": {
                          "status": {
                            "type": "string",
                            "enum": [
                              "success",
                              "partial"
                            ]
                          },
                          "changed": {
                            "type": "boolean"
                          },
                          "theme": {
                            "$ref": "#/definitions/ThemePushTheme"
                          },
                          "issues": {
                            "type": "array",
                            "items": {
                              "type": "object",
                              "properties": {
                                "filePath": {
                                  "type": "string"
                                },
                                "message": {
                                  "type": "string"
                                }
                              },
                              "required": [
                                "filePath",
                                "message"
                              ],
                              "additionalProperties": false
                            }
                          }
                        },
                        "required": [
                          "status",
                          "changed",
                          "theme",
                          "issues"
                        ],
                        "additionalProperties": false
                      },
                      {
                        "type": "object",
                        "properties": {
                          "status": {
                            "type": "string",
                            "const": "skipped"
                          },
                          "reason": {
                            "type": "string",
                            "const": "unsafe-directory"
                          }
                        },
                        "required": [
                          "status",
                          "reason"
                        ],
                        "additionalProperties": false
                      }
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme rename`

Renames an existing theme.

```
USAGE
  $ shopify theme rename [--allow-custom-checks] [--auth-alias <value>] [-d] [-e <value>...] [-j] [--json-schema]
    [-l] [-n <value>] [--no-color] [--no-input] [--password <value>] [--path <value>] [-s <value>] [-t <value>]
    [--verbose]

FLAGS
  -d, --development
      Rename your development theme. Use --development, --live, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_DEVELOPMENT]

  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -l, --live
      Rename your remote live theme. Use --development, --live, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_LIVE]

  -n, --name=<value>
      The new name for the theme. Required if non interactive.
      [env: SHOPIFY_FLAG_NEW_NAME]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  -t, --theme=<value>
      Theme ID or name of the remote theme. Use --development, --live, or --theme in non-interactive environments.
      [env: SHOPIFY_FLAG_THEME_ID]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Renames an existing theme.

  Renames a theme in your store.

  If no theme is specified, then you're prompted to select the theme that you want to rename from the list of themes in
  your store.


  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeRenameResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeRenameResult",
    "definitions": {
      "Theme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          },
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "processing": {
            "type": "boolean"
          },
          "sourceUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "id",
          "name",
          "role",
          "storeDomain",
          "processing",
          "sourceUrl"
        ],
        "additionalProperties": false,
        "description": "The selected theme projection; sourceUrl is null when the upstream source URL is unavailable."
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "success"
                      },
                      "changed": {
                        "type": "boolean"
                      },
                      "originalName": {
                        "type": "string"
                      },
                      "theme": {
                        "$ref": "#/definitions/Theme"
                      }
                    },
                    "required": [
                      "status",
                      "changed",
                      "originalName",
                      "theme"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify theme share`

Creates a shareable, unpublished, and new theme on your theme library with a randomized name.

```
USAGE
  $ shopify theme share [--allow-custom-checks] [--auth-alias <value>] [-e <value>...] [-j] [--json-schema]
    [--listing <value>] [--no-color] [--no-input] [--password <value>] [--path <value>] [-s <value>] [--verbose]

FLAGS
  -e, --environment=<value>...
      The environment to apply to the current command.
      [env: SHOPIFY_FLAG_ENVIRONMENT]

  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  -s, --store=<value>
      Store URL. It can be the store prefix (example) or the full myshopify.com URL (example.myshopify.com,
      https://example.myshopify.com).
      [env: SHOPIFY_FLAG_STORE]

  --[no-]allow-custom-checks
      Allow custom Theme Check JavaScript to run with your user permissions. Only enable this for trusted themes and
      checks. Only command-line arguments or the process environment can enable this.
      [env: SHOPIFY_FLAG_ALLOW_CUSTOM_CHECKS]

  --auth-alias=<value>
      Alias of the Shopify account to use for authentication.
      [env: SHOPIFY_FLAG_AUTH_ALIAS]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --listing=<value>
      The listing preset to use for multi-preset themes. Applies preset files from listings/[preset-name] directory.
      [env: SHOPIFY_FLAG_LISTING]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --password=<value>
      Password generated from the Theme Access app or an Admin API token.
      [env: SHOPIFY_CLI_THEME_TOKEN]

  --path=<value>
      The path where you want to run the command. Defaults to the current working directory.
      [env: SHOPIFY_FLAG_PATH]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Creates a shareable, unpublished, and new theme on your theme library with a randomized name.

  Uploads your theme as a new, unpublished theme in your theme library. The theme is given a randomized name.

  This command returns a "preview link"
  (https://help.shopify.com/manual/online-store/themes/adding-themes#share-a-theme-preview-with-others) that you can
  share with others.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `ThemeShareResult` schema.

  ```json
  {
    "anyOf": [
      {
        "$ref": "#/definitions/ThemeEnvironment/anyOf/0/properties/result"
      },
      {
        "type": "object",
        "properties": {
          "environments": {
            "type": "array",
            "items": {
              "$ref": "#/definitions/ThemeEnvironment"
            }
          }
        },
        "required": [
          "environments"
        ],
        "additionalProperties": false
      }
    ],
    "title": "ThemeShareResult",
    "definitions": {
      "ThemePushTheme": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^\\d+$",
            "description": "The decimal Online Store theme ID, not a Shopify GID."
          },
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string",
            "description": "The upstream theme role; known values include live, unpublished, and development."
          },
          "storeDomain": {
            "anyOf": [
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]*\\.myshopify\\.com$"
              },
              {
                "type": "null"
              }
            ]
          },
          "previewUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          },
          "editorUrl": {
            "anyOf": [
              {
                "type": "string",
                "format": "uri"
              },
              {
                "type": "null"
              }
            ]
          }
        },
        "required": [
          "id",
          "name",
          "role",
          "storeDomain",
          "previewUrl",
          "editorUrl"
        ],
        "additionalProperties": false
      },
      "ThemeEnvironment": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "result": {
                "anyOf": [
                  {
                    "anyOf": [
                      {
                        "type": "object",
                        "properties": {
                          "status": {
                            "type": "string",
                            "enum": [
                              "success",
                              "partial"
                            ]
                          },
                          "changed": {
                            "type": "boolean"
                          },
                          "theme": {
                            "$ref": "#/definitions/ThemePushTheme"
                          },
                          "issues": {
                            "type": "array",
                            "items": {
                              "type": "object",
                              "properties": {
                                "filePath": {
                                  "type": "string"
                                },
                                "message": {
                                  "type": "string"
                                }
                              },
                              "required": [
                                "filePath",
                                "message"
                              ],
                              "additionalProperties": false
                            }
                          }
                        },
                        "required": [
                          "status",
                          "changed",
                          "theme",
                          "issues"
                        ],
                        "additionalProperties": false
                      },
                      {
                        "type": "object",
                        "properties": {
                          "status": {
                            "type": "string",
                            "const": "skipped"
                          },
                          "reason": {
                            "type": "string",
                            "const": "unsafe-directory"
                          }
                        },
                        "required": [
                          "status",
                          "reason"
                        ],
                        "additionalProperties": false
                      }
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "status": {
                        "type": "string",
                        "const": "cancelled"
                      }
                    },
                    "required": [
                      "status"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "result"
            ],
            "additionalProperties": false
          },
          {
            "type": "object",
            "properties": {
              "environment": {
                "type": "string"
              },
              "error": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "abort"
                      },
                      "message": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string",
                        "minLength": 1,
                        "description": "A stable error code, included only when known."
                      },
                      "tryMessage": {
                        "type": "string"
                      },
                      "nextSteps": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "customSections": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "title": {
                              "type": "string"
                            },
                            "body": {
                              "anyOf": [
                                {
                                  "type": "string"
                                },
                                {
                                  "type": "array",
                                  "items": {
                                    "type": "array",
                                    "items": {
                                      "type": "string"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "required": [
                            "body"
                          ],
                          "additionalProperties": false
                        }
                      },
                      "details": {
                        "description": "Selected domain details, preserving native API payloads such as GraphQL errors, extensions, and data."
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "bug"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "stack": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "type",
                      "message"
                    ],
                    "additionalProperties": false
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "type": "string",
                        "const": "external"
                      },
                      "message": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/message"
                      },
                      "code": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/code"
                      },
                      "tryMessage": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/tryMessage"
                      },
                      "nextSteps": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/nextSteps"
                      },
                      "customSections": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/customSections"
                      },
                      "details": {
                        "$ref": "#/definitions/ThemeEnvironment/anyOf/1/properties/error/anyOf/0/properties/details"
                      },
                      "command": {
                        "type": "string"
                      },
                      "args": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "type",
                      "message",
                      "command",
                      "args"
                    ],
                    "additionalProperties": false
                  }
                ]
              }
            },
            "required": [
              "environment",
              "error"
            ],
            "additionalProperties": false
          }
        ]
      }
    },
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify upgrade`

Upgrades Shopify CLI.

```
USAGE
  $ shopify upgrade [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Upgrades Shopify CLI.

  Upgrades Shopify CLI using your package manager.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `UpgradeResult` schema.

  ```json
  {
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "changed": {
            "type": "boolean",
            "description": "Whether the verified installed version differs from previousVersion."
          },
          "scope": {
            "type": "string",
            "const": "global"
          },
          "previousVersion": {
            "type": "string",
            "minLength": 1
          },
          "version": {
            "type": "string",
            "minLength": 1
          },
          "packageManager": {
            "type": "string",
            "enum": [
              "npm",
              "pnpm",
              "yarn",
              "bun",
              "homebrew"
            ]
          }
        },
        "required": [
          "status",
          "changed",
          "scope",
          "previousVersion",
          "version",
          "packageManager"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "success"
          },
          "changed": {
            "type": "null",
            "description": "Null because local dependency changes and installed versions are not verified."
          },
          "scope": {
            "type": "string",
            "const": "local"
          },
          "directory": {
            "type": "string"
          },
          "previousVersion": {
            "type": "string",
            "minLength": 1
          },
          "availableVersion": {
            "anyOf": [
              {
                "type": "string",
                "minLength": 1
              },
              {
                "type": "null"
              }
            ],
            "description": "The available registry version, or null when unknown."
          },
          "packages": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            }
          }
        },
        "required": [
          "status",
          "changed",
          "scope",
          "directory",
          "previousVersion",
          "availableVersion",
          "packages"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "status": {
            "type": "string",
            "const": "skipped"
          },
          "reason": {
            "type": "string",
            "enum": [
              "development",
              "local-autoupgrade",
              "dependency-not-found",
              "dependency-not-upgradable"
            ]
          },
          "scope": {
            "type": "string",
            "enum": [
              "global",
              "local"
            ]
          }
        },
        "required": [
          "status",
          "reason",
          "scope"
        ],
        "additionalProperties": false
      }
    ],
    "title": "UpgradeResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```

## `shopify version`

Shopify CLI version currently installed.

```
USAGE
  $ shopify version [-j] [--json-schema] [--no-color] [--no-input] [--verbose]

FLAGS
  -j, --json
      Output the result as JSON. Automatically disables color output.
      [env: SHOPIFY_FLAG_JSON]

  --json-schema
      Print the command's JSON schemas.
      [env: SHOPIFY_FLAG_JSON_SCHEMA]

  --no-color
      Disable color output.
      [env: SHOPIFY_FLAG_NO_COLOR]

  --no-input
      Disable interactive prompts and browser authentication.
      [env: SHOPIFY_FLAG_NO_INPUT]

  --verbose
      Increase the verbosity of the output. May include sensitive data.
      [env: SHOPIFY_FLAG_VERBOSE]

DESCRIPTION
  Shopify CLI version currently installed.

  Use `--json-schema` to print the result, error, and event schemas.

  Output from `--json` conforms to the `VersionResult` schema.

  ```json
  {
    "type": "object",
    "properties": {
      "version": {
        "type": "string"
      }
    },
    "required": [
      "version"
    ],
    "additionalProperties": false,
    "title": "VersionResult",
    "$schema": "http://json-schema.org/draft-07/schema#"
  }
  ```
```
<!-- commandsstop -->
