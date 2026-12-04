function projectFactory(name: string, schemaName: string, project: string = 'app', scalars: Record<string, string> = {}) {
  return {
    schema: `./packages/${project}/src/cli/api/graphql/${name}/${schemaName}`,
    documents: [
      `./packages/${project}/src/cli/api/graphql/${name}/queries/**/*.graphql`,
      `./packages/${project}/src/cli/api/graphql/${name}/mutations/**/*.graphql`,
    ],
    extensions: {
      codegen: {
        generates: {
          [`./packages/${project}/src/cli/api/graphql/${name}/generated/types.d.ts`]: {
            plugins: [
              // graphql-codegen-typescript-operation-types, without the scalars that no operation uses.
              {'./bin/graphql-codegen/operation-types-plugin.js': {enumsAsTypes: true, useTypeImports: true}},
              {
                add: {
                  content:
                    "/* eslint-disable @typescript-eslint/consistent-type-definitions, @typescript-eslint/naming-convention, @typescript-eslint/no-explicit-any, tsdoc/syntax, @typescript-eslint/no-duplicate-type-constituents, @typescript-eslint/no-redundant-type-constituents, @nx/enforce-module-boundaries  */\nimport {JsonMapType} from '@shopify/cli-kit/node/toml'",
                },
              },
            ],
            config: {
              omitObjectTypes: true,
              scalars: {
                GlobalID: 'string',
                PropertyId: 'string',
                PropertyPublicID: 'string',
                JSON: {input: 'JsonMapType | string', output: 'JsonMapType'},
                URL: 'string',
                ...scalars,
              },
            },
          },
          [`./packages/${project}/src/cli/api/graphql/${name}/generated/`]: {
            preset: 'near-operation-file',
            plugins: [
              {
                add: {
                  content:
                    "/* eslint-disable @typescript-eslint/consistent-type-definitions, @typescript-eslint/naming-convention, @typescript-eslint/no-duplicate-type-constituents, @typescript-eslint/no-redundant-type-constituents, @nx/enforce-module-boundaries */\nimport {JsonMapType} from '@shopify/cli-kit/node/toml'",
                },
              },
              {
                'typescript-operations': {
                  preResolveTypes: true,
                  skipTypename: true,
                  useTypeImports: true,
                  onlyOperationTypes: true,
                  scalars: {
                    GlobalID: 'string',
                    PropertyId: 'string',
                    PropertyPublicID: 'string',
                    JSON: {input: 'JsonMapType | string', output: 'JsonMapType'},
                    URL: 'string',
                    ...scalars,
                  },
                },
              },
              {
                'typed-document-node': {
                  addTypenameToSelectionSets: true,
                },
              },
            ],
            presetConfig: {
              extension: '.ts',
              typesPath: './types.js',
              baseTypesPath: './types.js',
              folder: '../generated',
              useTypeImports: true,
            },
          },
        },
      },
    },
  }
}

export default {
  projects: {
    businessPlatformDestinations: projectFactory('business-platform-destinations', 'destinations_schema.graphql'),
    businessPlatformOrganizations: projectFactory('business-platform-organizations', 'organizations_schema.graphql'),
    appDev: projectFactory('app-dev', 'app_dev_schema.graphql'),
    appManagement: projectFactory('app-management', 'app_management_schema.graphql'),
    appLogs: projectFactory('app-logs', 'app_logs_schema.graphql', 'app', {DateTime: 'string'}),
    admin: projectFactory('admin', 'admin_schema.graphql', 'cli-kit'),
    bulkOperations: projectFactory('bulk-operations', 'admin_schema.graphql', 'cli-kit'),
    webhooks: projectFactory('webhooks', 'webhooks_schema.graphql'),
    functions: projectFactory('functions', 'functions_cli_schema.graphql', 'app'),
    adminAsApp: projectFactory('admin', 'admin_schema.graphql'),
    organizationsDestinations: projectFactory('business-platform-destinations', 'destinations_schema.graphql', 'organizations'),
    organizationsBusinessPlatformOrganizations: projectFactory(
      'business-platform-organizations',
      'organizations_schema.graphql',
      'organizations',
    ),
    storeBusinessPlatformDestinations: projectFactory('business-platform-destinations', 'destinations_schema.graphql', 'store'),
    storeBusinessPlatformOrganizations: projectFactory('business-platform-organizations', 'organizations_schema.graphql', 'store'),
  },
}
