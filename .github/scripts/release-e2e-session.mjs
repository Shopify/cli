// Shares one login with every job of a Release E2E run. The login job packs the E2E harness's
// global-auth folder, which holds the CLI's session and the browser's storage state, into one file
// encrypted with E2E_SESSION_KEY. Each test job unpacks it into its own global-auth folder.
//
// Usage, from the CLI's root:
//   node .github/scripts/release-e2e-session.mjs pack <global-auth folder> <file>
//   node .github/scripts/release-e2e-session.mjs unpack <file> <global-auth folder>
//
// E2E_SESSION_KEY holds a base64-encoded 32-byte key. The file is encrypted with AES-256-GCM because
// the artifact that carries it between jobs can be downloaded by anyone who can read the repository.
// The script never prints the key or the session.
import {createCipheriv, createDecipheriv, randomBytes} from 'node:crypto'
import {copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path'
import {fileURLToPath} from 'node:url'

// The file is FORMAT, then the IV, then GCM's authentication tag, then the encrypted JSON.
export const FORMAT = Buffer.from('release-e2e-session-v1')
export const IV_BYTES = 12
const TAG_BYTES = 16

// A rerun of a failed job can come hours later, when the session may have expired. The test jobs
// refuse an older login, so the rerun fails clearly instead of in the middle of the tests.
export const MAX_AGE_MINUTES = 60
// Runners' clocks can differ a little.
const CLOCK_SKEW_MINUTES = 5

// Paths inside the global-auth folder, as the harness writes them on Linux.
export const CLI_CONFIG = 'XDG_CONFIG_HOME/shopify-cli-kit-nodejs/config.json'
export const BROWSER_STATE = 'browser-storage-state.json'

export function readKey(env = process.env) {
  const key = Buffer.from(env.E2E_SESSION_KEY ?? '', 'base64')
  if (key.length !== 32) throw new Error('E2E_SESSION_KEY must hold a base64-encoded 32-byte key.')
  return key
}

/** Every folder and file under `folder`, with paths relative to it, separated by `/`. */
export function readFolder(folder) {
  const entries = []
  const visit = (relativeFolder) => {
    for (const dirent of readdirSync(join(folder, relativeFolder), {withFileTypes: true})) {
      const entryPath = relativeFolder ? `${relativeFolder}/${dirent.name}` : dirent.name
      if (dirent.isDirectory()) {
        entries.push({path: entryPath, folder: true})
        visit(entryPath)
      } else if (dirent.isFile()) {
        entries.push({path: entryPath, content: readFileSync(join(folder, entryPath)).toString('base64')})
      }
    }
  }
  visit('')
  return entries
}

export function writeFolder(folder, entries) {
  for (const entry of entries) {
    const target = join(folder, ...entry.path.split('/'))
    const inside = relative(folder, target)
    if (inside === '' || inside.split(sep)[0] === '..' || isAbsolute(inside)) {
      throw new Error(`The login holds a path outside its folder: ${entry.path}`)
    }
    if (entry.folder) {
      mkdirSync(target, {recursive: true, mode: 0o700})
    } else {
      mkdirSync(dirname(target), {recursive: true, mode: 0o700})
      writeFileSync(target, Buffer.from(entry.content, 'base64'), {mode: 0o600})
    }
  }
}

export function encrypt(payload, key) {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(FORMAT)
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()])
  return Buffer.concat([FORMAT, iv, cipher.getAuthTag(), ciphertext])
}

export function decrypt(data, key) {
  if (!data.subarray(0, FORMAT.length).equals(FORMAT)) throw new Error("This file isn't a Release E2E login.")
  const ivEnd = FORMAT.length + IV_BYTES
  const tagEnd = ivEnd + TAG_BYTES
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(FORMAT.length, ivEnd))
    decipher.setAAD(FORMAT)
    decipher.setAuthTag(data.subarray(ivEnd, tagEnd))
    const plaintext = Buffer.concat([decipher.update(data.subarray(tagEnd)), decipher.final()])
    return JSON.parse(plaintext.toString('utf8'))
    // eslint-disable-next-line no-catch-all/no-catch-all
  } catch {
    throw new Error("Couldn't decrypt the login: E2E_SESSION_KEY doesn't match the login job's, or the file is damaged.")
  }
}

export function checkAge(createdAt, now = new Date()) {
  const ageMinutes = (now.getTime() - Date.parse(createdAt)) / 60_000
  if (!(ageMinutes >= -CLOCK_SKEW_MINUTES)) {
    throw new Error(`The login's creation time, ${createdAt}, isn't valid or is in the future.`)
  }
  if (ageMinutes > MAX_AGE_MINUTES) {
    throw new Error(
      `This run's login is ${Math.round(ageMinutes)} minutes old, more than ${MAX_AGE_MINUTES}. Re-run all jobs, so the run logs in again.`,
    )
  }
}

/**
 * Where the CLI reads its session on this system. It uses env-paths, which honours XDG_CONFIG_HOME
 * only on Linux. There, each test worker points XDG_CONFIG_HOME at its own copy of the global-auth
 * folder, so nothing else is needed.
 */
export function cliConfigFolder({platform = process.platform, home = homedir(), env = process.env} = {}) {
  const name = 'shopify-cli-kit-nodejs'
  if (platform === 'darwin') return join(home, 'Library', 'Preferences', name)
  if (platform === 'win32') return join(env.APPDATA || join(home, 'AppData', 'Roaming'), name, 'Config')
  return undefined
}

export function pack({folder, file, env = process.env, now = new Date()}) {
  const key = readKey(env)
  const entries = readFolder(folder)
  for (const required of [CLI_CONFIG, BROWSER_STATE]) {
    if (!entries.some((entry) => entry.path === required)) throw new Error(`The login in ${folder} has no ${required}.`)
  }
  writeFileSync(file, encrypt({createdAt: now.toISOString(), entries}, key), {mode: 0o600})
  return entries.length
}

export function unpack({file, folder, env = process.env, now = new Date(), platform, home}) {
  const {createdAt, entries} = decrypt(readFileSync(file), readKey(env))
  checkAge(createdAt, now)
  writeFolder(folder, entries)
  const configFolder = cliConfigFolder({platform, home, env})
  if (configFolder) {
    mkdirSync(configFolder, {recursive: true, mode: 0o700})
    copyFileSync(join(folder, ...CLI_CONFIG.split('/')), join(configFolder, 'config.json'))
  }
  return {entries: entries.length, configFolder}
}

function main([command, source, destination]) {
  if (command === 'pack' && source && destination) {
    const count = pack({folder: source, file: destination})
    console.log(`Packed this run's login: ${count} files and folders.`)
  } else if (command === 'unpack' && source && destination) {
    const {entries, configFolder} = unpack({file: source, folder: destination})
    const cliSession = configFolder ? `, and the CLI's session into ${configFolder}` : ''
    console.log(`Unpacked this run's login: ${entries} files and folders${cliSession}.`)
  } else {
    console.error('Usage: release-e2e-session.mjs pack <global-auth folder> <file> | unpack <file> <global-auth folder>')
    process.exitCode = 2
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(`::error::${error.message}`)
    process.exitCode = 1
  }
}
