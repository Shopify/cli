import {configurationFileNames, versions} from '../../constants.js'
import {AppLinkedInterface} from '../../models/app/app.js'
import {Project} from '../../models/project/project.js'
import {buildGraphqlTypes, PREFERRED_FUNCTION_NPM_PACKAGE_MAJOR_VERSION} from '../function/build.js'
import {GenerateExtensionContentOutput} from '../../prompts/generate/extension.js'
import {ExtensionFlavor, ExtensionTemplate} from '../../models/app/template.js'
import {ensureDownloadedExtensionFlavorExists, ensureExtensionDirectoryExists} from '../extensions/common.js'
import {DeveloperPlatformClient} from '../../utilities/developer-platform-client.js'
import {reloadApp} from '../../models/app/loader.js'
import {
  addNPMDependenciesIfNeeded,
  addResolutionOrOverride,
  DependencyVersion,
  installNodeModules,
  readAndParsePackageJson,
} from '@shopify/cli-kit/node/node-package-manager'
import {recursiveLiquidTemplateCopy} from '@shopify/cli-kit/node/liquid'
import {renderTasks, renderWarning} from '@shopify/cli-kit/node/ui'
import {downloadGitRepository} from '@shopify/cli-kit/node/git'
import {fileExists, inTemporaryDirectory, mkdir, moveFile, removeFile, glob} from '@shopify/cli-kit/node/fs'
import {joinPath, relativizePath} from '@shopify/cli-kit/node/path'
import {slugify} from '@shopify/cli-kit/common/string'
import {nonRandomUUID} from '@shopify/cli-kit/node/crypto'
import {AbortError} from '@shopify/cli-kit/node/error'
import {formatPackageManagerCommand} from '@shopify/cli-kit/node/output'
import {upgradeOutputStreams} from '@shopify/cli-kit/node/upgrade/output'

export interface GenerateExtensionTemplateOptions {
  app: AppLinkedInterface
  project: Project
  cloneUrl?: string
  extensionChoices: GenerateExtensionContentOutput
  extensionTemplate: ExtensionTemplate
  developerPlatformClient: DeveloperPlatformClient

  // Override the default git clone behavior
  onGetTemplateRepository?: (url: string, destination: string) => Promise<void>
}

export const extensionFlavorValues = [
  'vanilla-js',
  'preact',
  'react',
  'typescript',
  'typescript-react',
  'rust',
  'wasm',
  'liquid',
  'config-only',
] as const

export type ExtensionFlavorValue = (typeof extensionFlavorValues)[number]

export type TemplateLanguage = 'javascript' | 'rust' | 'wasm' | undefined
function getTemplateLanguage(flavor: ExtensionFlavorValue | undefined): TemplateLanguage {
  switch (flavor) {
    case 'vanilla-js':
    case 'preact':
    case 'react':
    case 'typescript':
    case 'typescript-react':
      return 'javascript'
    case 'rust':
    case 'wasm':
      return flavor
    case undefined:
    case 'liquid':
    case 'config-only':
      return undefined
  }
}

export interface GeneratedExtension {
  directory: string
  extensionTemplate: ExtensionTemplate
}

interface ExtensionInitOptions {
  directory: string
  url: string
  app: AppLinkedInterface
  project: Project
  type: string
  name: string
  extensionFlavor: ExtensionFlavor | undefined
  onGetTemplateRepository: (url: string, destination: string) => Promise<void>
}

export async function generateExtensionTemplate(
  options: GenerateExtensionTemplateOptions,
): Promise<GeneratedExtension> {
  const extensionName: string = options.extensionChoices.name
  const extensionFlavorValue = options.extensionChoices.flavor
  const extensionFlavor = options.extensionTemplate.supportedFlavors.find(
    (flavor) => flavor.value === extensionFlavorValue,
  )
  const directory = await ensureExtensionDirectoryExists({app: options.app, name: extensionName})
  const url = options.cloneUrl ?? options.extensionTemplate.url

  const initOptions: ExtensionInitOptions = {
    directory,
    url,
    app: options.app,
    project: options.project,
    type: options.extensionTemplate.type,
    name: extensionName,
    extensionFlavor,
    onGetTemplateRepository:
      options.onGetTemplateRepository ??
      (async (url, destination) => {
        await downloadGitRepository({repoUrl: url, destination, shallow: true})
      }),
  }
  await extensionInit(initOptions)
  return {directory: relativizePath(directory), extensionTemplate: options.extensionTemplate}
}

async function extensionInit(options: ExtensionInitOptions) {
  try {
    switch (options.type) {
      case 'theme':
        await themeExtensionInit(options)
        break
      case 'function':
        await functionExtensionInit(options)
        break
      default:
        await uiExtensionInit(options)
        break
    }
    const lockFilePath = joinPath(options.directory, configurationFileNames.lockFile)
    await removeFile(lockFilePath)
  } catch (error) {
    await removePartiallyGeneratedExtension(options.directory)
    if (options.project.packageManager === 'pnpm' && isPnpmBlockedBuildsError(error)) {
      throw new AbortError(
        "Your extension couldn't be generated because pnpm blocked the build scripts of some of its dependencies.",
        null,
        [
          ['Run', {command: 'pnpm approve-builds'}, 'in your app directory to approve the build scripts.'],
          [
            'Run',
            {command: formatPackageManagerCommand(options.project.packageManager, 'shopify app generate extension')},
            'again.',
          ],
        ],
      )
    }
    throw error
  }
}

// Retries transient removal errors, such as an antivirus lock on the freshly written files.
// If removal still fails, we warn about the leftover directory rather than throwing, so the
// original error isn't lost.
async function removePartiallyGeneratedExtension(directory: string): Promise<void> {
  try {
    await removeFile(directory, {maxRetries: 10, retryDelay: 100})
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    renderWarning({
      headline: ["Couldn't remove", {filePath: directory}, {char: '.'}],
      body: 'Delete this directory manually before generating an extension with the same name.',
    })
  }
}

// pnpm can't prompt to approve build scripts during a non-interactive install like this one,
// so recent versions fail the install outright instead.
function isPnpmBlockedBuildsError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('ERR_PNPM_IGNORED_BUILDS')
}

async function themeExtensionInit({
  directory,
  url,
  type,
  name,
  extensionFlavor,
  onGetTemplateRepository,
}: ExtensionInitOptions) {
  return inTemporaryDirectory(async (tmpDir) => {
    const templateDirectory = await downloadOrFindTemplateDirectory(
      url,
      extensionFlavor,
      tmpDir,
      onGetTemplateRepository,
    )
    await recursiveLiquidTemplateCopy(templateDirectory, directory, {name, type, uid: nonRandomUUID(slugify(name))})
  })
}

async function functionExtensionInit({
  directory,
  url,
  app,
  project,
  name,
  extensionFlavor,
  onGetTemplateRepository,
}: ExtensionInitOptions) {
  const templateLanguage = getTemplateLanguage(extensionFlavor?.value)
  const taskList = []

  taskList.push({
    title: `Generating function extension`,
    task: async () => {
      await inTemporaryDirectory(async (tmpDir) => {
        const templateDirectory = await downloadOrFindTemplateDirectory(
          url,
          extensionFlavor,
          tmpDir,
          onGetTemplateRepository,
        )
        await recursiveLiquidTemplateCopy(templateDirectory, directory, {
          name,
          handle: slugify(name),
          flavor: extensionFlavor?.value,
          uid: nonRandomUUID(slugify(name)),
        })
      })

      if (templateLanguage === 'javascript') {
        const srcFileExtension = getSrcFileExtension(extensionFlavor?.value ?? 'rust')
        await changeIndexFileExtension(directory, srcFileExtension, '!(*.graphql)')
      }
    },
  })

  if (templateLanguage === 'javascript') {
    taskList.push({
      title: 'Installing additional dependencies',
      task: async () => {
        // We need to run install once to setup the workspace correctly
        if (project.usesWorkspaces) {
          await installNodeModules({packageManager: project.packageManager, directory: project.directory})
        }

        const requiredDependencies = getFunctionRuntimeDependencies(templateLanguage)
        await addNPMDependenciesIfNeeded(requiredDependencies, {
          packageManager: project.packageManager,
          type: 'prod',
          directory: project.usesWorkspaces ? directory : project.directory,
        })
      },
    })
  }

  if (templateLanguage === 'javascript') {
    taskList.push({
      title: `Building GraphQL types`,
      task: async () => {
        const streams = upgradeOutputStreams()
        try {
          await buildGraphqlTypes({directory, isJavaScript: true}, {...streams, app})
        } finally {
          if (streams.stdout !== process.stdout) streams.stdout.end()
          if (streams.stderr !== process.stderr) streams.stderr.end()
        }
      },
    })
  }

  await renderTasks(taskList)
}

async function uiExtensionInit({
  directory,
  url,
  app,
  project,
  name,
  extensionFlavor,
  onGetTemplateRepository,
}: ExtensionInitOptions) {
  const templateLanguage = getTemplateLanguage(extensionFlavor?.value)

  const tasks = [
    {
      title: `Generating extension`,
      task: async () => {
        const srcFileExtension = getSrcFileExtension(extensionFlavor?.value ?? 'vanilla-js')

        await inTemporaryDirectory(async (tmpDir) => {
          const templateDirectory = await downloadOrFindTemplateDirectory(
            url,
            extensionFlavor,
            tmpDir,
            onGetTemplateRepository,
          )
          await recursiveLiquidTemplateCopy(templateDirectory, directory, {
            srcFileExtension,
            name,
            handle: slugify(name),
            flavor: extensionFlavor?.value ?? '',
            uid: nonRandomUUID(slugify(name)),
          })
        })

        if (templateLanguage === 'javascript') {
          await changeIndexFileExtension(directory, srcFileExtension)
        }
      },
    },
    {
      title: 'Installing dependencies',
      task: async () => {
        const packageManager = project.packageManager
        if (project.usesWorkspaces) {
          // Only install dependencies if the extension is javascript
          if (getTemplateLanguage(extensionFlavor?.value) === 'javascript') {
            await installNodeModules({
              packageManager,
              directory: project.directory,
            })
          }
        } else {
          await addResolutionOrOverrideIfNeeded(project.directory, extensionFlavor?.value)
          const extensionPackageJsonPath = joinPath(directory, 'package.json')
          const requiredDependencies = await getProdDependencies(extensionPackageJsonPath)
          await addNPMDependenciesIfNeeded(requiredDependencies, {
            packageManager,
            type: 'prod',
            directory: project.directory,
          })
          await removeFile(extensionPackageJsonPath)
        }
      },
    },
  ]

  tasks.push({
    title: 'Update shared type definition',
    task: async () => {
      await reloadApp(app)
    },
  })

  await renderTasks(tasks)
}

type SrcFileExtension = 'ts' | 'tsx' | 'js' | 'jsx' | 'rs' | 'wasm' | 'liquid' | ''
function getSrcFileExtension(extensionFlavor: ExtensionFlavorValue): SrcFileExtension {
  const flavorToSrcFileExtension: {[key in ExtensionFlavorValue]: SrcFileExtension} = {
    'vanilla-js': 'js',
    preact: 'jsx',
    react: 'jsx',
    typescript: 'ts',
    'typescript-react': 'tsx',
    rust: 'rs',
    wasm: 'wasm',
    liquid: 'liquid',
    'config-only': '',
  }

  return flavorToSrcFileExtension[extensionFlavor] ?? 'js'
}

export function getFunctionRuntimeDependencies(templateLanguage: string): DependencyVersion[] {
  const dependencies: DependencyVersion[] = []
  if (templateLanguage === 'javascript') {
    dependencies.push({
      name: '@shopify/shopify_function',
      version: `~${PREFERRED_FUNCTION_NPM_PACKAGE_MAJOR_VERSION}.0.0`,
    })
  }
  return dependencies
}

async function changeIndexFileExtension(extensionDirectory: string, fileExtension: SrcFileExtension, renameGlob = '*') {
  const srcFilePaths = await glob(joinPath(extensionDirectory, 'src', renameGlob))
  const srcFileExtensionsToChange = []

  for (const srcFilePath of srcFilePaths) {
    srcFileExtensionsToChange.push(moveFile(srcFilePath, `${srcFilePath}.${fileExtension}`))
  }

  await Promise.all(srcFileExtensionsToChange)
}

async function addResolutionOrOverrideIfNeeded(directory: string, extensionFlavor: ExtensionFlavorValue | undefined) {
  if (extensionFlavor === 'typescript-react') {
    await addResolutionOrOverride(directory, {'@types/react': versions.reactTypes})
  }
}

async function getProdDependencies(packageJsonPath: string): Promise<DependencyVersion[]> {
  if (!(await fileExists(packageJsonPath))) return []

  const packageJsonContent = await readAndParsePackageJson(packageJsonPath)
  return Object.entries(packageJsonContent?.dependencies ?? {}).map(([name, version]) => ({name, version}))
}

async function downloadOrFindTemplateDirectory(
  url: string,
  extensionFlavor: ExtensionFlavor | undefined,
  tmpDir: string,
  onGetTemplateRepository: (url: string, destination: string) => Promise<void>,
) {
  const templateDownloadDir = joinPath(tmpDir, 'download')
  await mkdir(templateDownloadDir)
  await onGetTemplateRepository(url, templateDownloadDir)
  return ensureDownloadedExtensionFlavorExists(extensionFlavor, templateDownloadDir)
}
