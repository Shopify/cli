/**
 * Paths of global installations, package runners and CI environments that the launcher's tests and cli-kit's agree on:
 * the launcher keeps its own copy of these rules, because it can't load cli-kit's private modules and must stay small.
 */

/** Paths of the `@shopify/cli` package that pnpm installed globally. */
export const pnpmPaths: [string, string][] = [
  [
    'the store of pnpm 10 and earlier',
    '/Users/dev/Library/pnpm/global/5/.pnpm/@shopify+cli@5.2.0/node_modules/@shopify/cli',
  ],
  [
    'the store of pnpm 10 in another home folder',
    '/home/dev/tools/global/5/.pnpm/@shopify+cli@5.2.0/node_modules/@shopify/cli',
  ],
  [
    'the store of pnpm 11 and later',
    '/home/dev/tools/store/v11/links/@shopify/cli/5.2.0/1a2b3c/node_modules/@shopify/cli',
  ],
  [
    "pnpm 11's store in a folder named .pnpm-store",
    '/home/dev/.pnpm-store/v11/links/@shopify/cli/5.2.0/bebffa8aab1fe246/node_modules/@shopify/cli',
  ],
  [
    "pnpm 11's store in a folder of another name",
    '/srv/caches/packages/v11/links/@shopify/cli/5.2.0/bebffa8aab1fe246/node_modules/@shopify/cli',
  ],
  ["pnpm's home folder on macOS", '/Users/dev/Library/pnpm/global/5/node_modules/@shopify/cli'],
  ["pnpm's home folder on Linux", '/home/dev/.local/share/pnpm/global/5/node_modules/@shopify/cli'],
  ["pnpm's home folder on Windows", 'C:\\Users\\dev\\AppData\\Local\\pnpm\\global\\5\\node_modules\\@shopify\\cli'],
]

/** Paths of the `@shopify/cli` package that other package managers installed globally. */
export const otherPaths: [string, string][] = [
  ['npm', '/usr/local/lib/node_modules/@shopify/cli'],
  ['npm in a home folder named ubuntu', '/home/ubuntu/.nvm/versions/node/v24.5.0/lib/node_modules/@shopify/cli'],
  ['npm in a folder whose name holds pnpm', '/home/dev/pnpm-tools/lib/node_modules/@shopify/cli'],
  ['npm on Windows', 'C:\\Users\\dev\\AppData\\Roaming\\npm\\node_modules\\@shopify\\cli'],
  ['Yarn', '/Users/dev/.config/yarn/global/node_modules/@shopify/cli'],
  ['Bun', '/Users/dev/.bun/install/global/node_modules/@shopify/cli'],
  ['npm in folders named like the ones of a store', '/home/dev/v2/links/node_modules/@shopify/cli'],
]

/** Paths of the `@shopify/cli` package that Bun installed globally, and of the links to its script. */
export const bunPaths: [string, string][] = [
  ["Bun's global folder", '/Users/dev/.bun/install/global/node_modules/@shopify/cli'],
  ["Bun's links", '/Users/dev/.bun/bin/shopify'],
  ["Bun's global folder on Windows", 'C:\\Users\\dev\\.bun\\install\\global\\node_modules\\@shopify\\cli'],
  ["Bun's global folder in a folder of another name", '/opt/tools/b/install/global/node_modules/@shopify/cli'],
]

/**
 * Scripts of the CLI that pnpm 11 and later run, as they were run, `process.argv[1]`, and their real path, and whether
 * a package runner runs them. pnpm's `dlx` runs a package straight from its store, while a global installation runs
 * from a link outside the store whose real path is in the store.
 */
export const pnpmStoreScripts: [string, {scriptPath: string; realPath: string}, boolean][] = [
  [
    'a global installation of pnpm 11',
    {
      scriptPath: '/Users/dev/Library/pnpm/global/v11/62e6c95808c1466d/node_modules/@shopify/cli/bin/run.js',
      realPath:
        '/Users/dev/Library/pnpm/store/v11/links/@shopify/cli/5.2.0/bebffa8aab1fe246/node_modules/@shopify/cli/bin/run.js',
    },
    false,
  ],
  [
    'pnpm 11 dlx',
    {
      scriptPath:
        '/Users/dev/Library/pnpm/store/v11/links/@shopify/cli/5.2.0/bebffa8aab1fe246/node_modules/@shopify/cli/bin/run.js',
      realPath:
        '/Users/dev/Library/pnpm/store/v11/links/@shopify/cli/5.2.0/bebffa8aab1fe246/node_modules/@shopify/cli/bin/run.js',
    },
    true,
  ],
]

/** Scripts of the CLI that a package runner installed for one run. */
export const packageRunnerPaths: [string, string][] = [
  ['npx', '/Users/dev/.npm/_npx/9dfaefb6dc6ac94c/node_modules/@shopify/cli/bin/run.js'],
  [
    'npx on Windows',
    'C:\\Users\\dev\\AppData\\Local\\npm-cache\\_npx\\9dfaefb6\\node_modules\\@shopify\\cli\\bin\\run.js',
  ],
  [
    'pnpm dlx',
    '/Users/dev/Library/Caches/pnpm/dlx/837bafc490a4e33b/1a27acc9c22-d03/node_modules/@shopify/cli/bin/run.js',
  ],
  [
    'pnpm 9 dlx',
    '/Users/dev/Library/Caches/pnpm/dlx/meuaskdiim4m3iwmzfwmi5tcpm/1a2909e7a15-152f8/node_modules/@shopify/cli/bin/run.js',
  ],
  ['an older pnpm dlx', '/tmp/dlx-4242/node_modules/@shopify/cli/bin/run.js'],
  ['yarn dlx', '/tmp/xfs-1a2b3c4d/dlx-4242/node_modules/@shopify/cli/bin/run.js'],
  ['bunx before Bun 1.5', '/tmp/bunx-501-@shopify/cli@latest/node_modules/@shopify/cli/bin/run.js'],
  [
    'bunx before Bun 1.5 with an unscoped package',
    '/tmp/bunx-501-shopify-cli-wrapper@1.0.0/node_modules/@shopify/cli/bin/run.js',
  ],
  [
    'bunx on Windows',
    'C:\\Users\\dev\\AppData\\Local\\Temp\\bunx-1234567-@shopify\\cli@latest\\node_modules\\@shopify\\cli\\bin\\run.js',
  ],
  [
    'bunx of Bun 1.5',
    '/Users/dev/.bun/install/cache/.bunx-501/@shopify/cli@latest/node_modules/@shopify/cli/bin/run.js',
  ],
  [
    'bunx of Bun 1.5 with an unscoped package, in the temporary folder',
    '/tmp/.bunx-1000/shopify-cli-wrapper@1.0.0/node_modules/@shopify/cli/bin/run.js',
  ],
  // With BUN_INSTALL_CACHE_DIR, Bun's cache can be anywhere, with no `.bun` folder above it.
  [
    'bunx of Bun 1.5 in a custom cache folder',
    '/home/dev/caches/js-packages/.bunx-1000/@shopify/cli@latest/node_modules/@shopify/cli/bin/run.js',
  ],
]

/** Scripts of global installations in folders whose names look like a package runner's. */
export const globalLookalikePaths: [string, string][] = [
  ['a folder named dlx', '/Users/dev/dlx/lib/node_modules/@shopify/cli/bin/run.js'],
  ['a folder named dlx-2024', '/home/dev/dlx-2024/lib/node_modules/@shopify/cli/bin/run.js'],
  ['a folder named bunx-tools', '/home/dev/bunx-tools/lib/node_modules/@shopify/cli/bin/run.js'],
  ['a folder named .bunx-tools', '/home/dev/.bunx-tools/lib/node_modules/@shopify/cli/bin/run.js'],
  ['a folder named _npx', '/home/dev/_npx/lib/node_modules/@shopify/cli/bin/run.js'],
]

/** Environments, and whether a CI system runs the CLI in each. */
export const ciEnvironments: [string, NodeJS.ProcessEnv, boolean][] = [
  ['CI=true', {CI: 'true'}, true],
  ['CI=1', {CI: '1'}, true],
  ['CI=True, as AppVeyor sets it', {CI: 'True'}, true],
  ['CI=woodpecker, as Woodpecker sets it', {CI: 'woodpecker'}, true],
  ['APPVEYOR', {APPVEYOR: 'True'}, true],
  ['Azure Pipelines', {TF_BUILD: 'True'}, true],
  ['Jenkins', {JENKINS_URL: 'https://ci.example.com/'}, true],
  ['TeamCity', {TEAMCITY_VERSION: '2025.11'}, true],
  ['AWS CodeBuild', {CODEBUILD_BUILD_ID: 'project:1'}, true],
  ['Bamboo', {bamboo_buildKey: 'PROJ-PLAN-JOB1'}, true],
  ['Google Cloud Build', {BUILDER_OUTPUT: '/builder/outputs'}, true],
  ['GoCD', {GO_PIPELINE_LABEL: '42'}, true],
  ['CI=false', {CI: 'false'}, false],
  ['CI=FALSE', {CI: 'FALSE'}, false],
  ['CI=0', {CI: '0'}, false],
  ['CI=no', {CI: 'no'}, false],
  ['an empty CI', {CI: ''}, false],
  ['a blank CI and a blank JENKINS_URL', {CI: ' ', JENKINS_URL: ' '}, false],
  ['no CI variables', {}, false],
]
