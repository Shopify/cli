// Tests for release-e2e-session.mjs. Run from the CLI's root with:
// node --test .github/scripts/release-e2e-session.test.mjs
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {afterEach, test} from 'node:test'
import {
  BROWSER_STATE,
  CLI_CONFIG,
  FORMAT,
  IV_BYTES,
  MAX_AGE_MINUTES,
  cliConfigFolder,
  encrypt,
  pack,
  readKey,
  unpack,
} from './release-e2e-session.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), 'release-e2e-session.mjs')
const scratchDirs = []
afterEach(() => {
  for (const dir of scratchDirs.splice(0)) rmSync(dir, {recursive: true, force: true})
})

function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'release-e2e-session-'))
  scratchDirs.push(dir)
  return dir
}

const keyEnv = () => ({E2E_SESSION_KEY: randomBytes(32).toString('base64')})

// A global-auth folder as the harness leaves it after a login on Linux, with its empty folders.
function globalAuth() {
  const folder = join(scratch(), 'global-auth')
  for (const xdg of ['XDG_DATA_HOME', 'XDG_STATE_HOME', 'XDG_CACHE_HOME']) mkdirSync(join(folder, xdg), {recursive: true})
  mkdirSync(join(folder, dirname(CLI_CONFIG)), {recursive: true})
  writeFileSync(join(folder, CLI_CONFIG), '{"sessionStore":"cli"}')
  writeFileSync(join(folder, BROWSER_STATE), '{"cookies":[]}')
  return folder
}

test('unpacks the files and empty folders it packed', () => {
  const env = keyEnv()
  const file = join(scratch(), 'login.bin')
  pack({folder: globalAuth(), file, env})

  const target = join(scratch(), 'global-auth')
  unpack({file, folder: target, env, platform: 'linux'})

  assert.equal(readFileSync(join(target, CLI_CONFIG), 'utf8'), '{"sessionStore":"cli"}')
  assert.equal(readFileSync(join(target, BROWSER_STATE), 'utf8'), '{"cookies":[]}')
  for (const xdg of ['XDG_DATA_HOME', 'XDG_STATE_HOME', 'XDG_CACHE_HOME']) assert.ok(existsSync(join(target, xdg)))
})

test('the packed file shows none of the session', () => {
  const env = keyEnv()
  const file = join(scratch(), 'login.bin')
  pack({folder: globalAuth(), file, env})

  const packed = readFileSync(file)
  assert.equal(packed.includes('sessionStore'), false)
  assert.equal(packed.includes('cookies'), false)
})

test('puts the CLI session where the CLI reads it on macOS and Windows', () => {
  const env = keyEnv()
  const file = join(scratch(), 'login.bin')
  pack({folder: globalAuth(), file, env})
  const home = scratch()

  const {configFolder} = unpack({file, folder: join(scratch(), 'global-auth'), env, platform: 'darwin', home})

  assert.equal(configFolder, join(home, 'Library', 'Preferences', 'shopify-cli-kit-nodejs'))
  assert.equal(readFileSync(join(configFolder, 'config.json'), 'utf8'), '{"sessionStore":"cli"}')
})

test('names the CLI config folder of each system', () => {
  const home = join('/', 'home', 'runner')
  assert.equal(
    cliConfigFolder({platform: 'darwin', home, env: {}}),
    join(home, 'Library', 'Preferences', 'shopify-cli-kit-nodejs'),
  )
  assert.equal(
    cliConfigFolder({platform: 'win32', home, env: {APPDATA: join('/', 'AppData')}}),
    join('/', 'AppData', 'shopify-cli-kit-nodejs', 'Config'),
  )
  assert.equal(
    cliConfigFolder({platform: 'win32', home, env: {}}),
    join(home, 'AppData', 'Roaming', 'shopify-cli-kit-nodejs', 'Config'),
  )
  assert.equal(cliConfigFolder({platform: 'linux', home, env: {}}), undefined)
})

test('refuses another key', () => {
  const file = join(scratch(), 'login.bin')
  pack({folder: globalAuth(), file, env: keyEnv()})

  assert.throws(() => unpack({file, folder: join(scratch(), 'global-auth'), env: keyEnv(), platform: 'linux'}), {
    message: /E2E_SESSION_KEY doesn't match/,
  })
})

test('refuses a damaged file', () => {
  const env = keyEnv()
  const file = join(scratch(), 'login.bin')
  pack({folder: globalAuth(), file, env})
  const packed = readFileSync(file)
  packed[packed.length - 1] ^= 1
  writeFileSync(file, packed)

  assert.throws(() => unpack({file, folder: join(scratch(), 'global-auth'), env, platform: 'linux'}), {
    message: /the file is damaged/,
  })
})

test('refuses a file whose authentication tag was changed', () => {
  const env = keyEnv()
  const file = join(scratch(), 'login.bin')
  pack({folder: globalAuth(), file, env})
  const packed = readFileSync(file)
  packed[FORMAT.length + IV_BYTES] ^= 1
  writeFileSync(file, packed)

  assert.throws(() => unpack({file, folder: join(scratch(), 'global-auth'), env, platform: 'linux'}), {
    message: /the file is damaged/,
  })
})

test('refuses a login older than the limit, or from the future', () => {
  const env = keyEnv()
  const file = join(scratch(), 'login.bin')
  const createdAt = new Date('2026-12-08T18:00:00Z')
  pack({folder: globalAuth(), file, env, now: createdAt})
  const unpackAt = (minutes) =>
    unpack({
      file,
      folder: join(scratch(), 'global-auth'),
      env,
      platform: 'linux',
      now: new Date(createdAt.getTime() + minutes * 60_000),
    })

  assert.doesNotThrow(() => unpackAt(MAX_AGE_MINUTES))
  assert.throws(() => unpackAt(MAX_AGE_MINUTES + 1), {message: /Re-run all jobs/})
  assert.throws(() => unpackAt(-10), {message: /in the future/})
})

test('refuses a path outside the global-auth folder', () => {
  const env = keyEnv()
  const file = join(scratch(), 'login.bin')
  const entries = [{path: '../outside.json', content: Buffer.from('{}').toString('base64')}]
  writeFileSync(file, encrypt({createdAt: new Date().toISOString(), entries}, readKey(env)))
  const parent = scratch()

  assert.throws(() => unpack({file, folder: join(parent, 'global-auth'), env, platform: 'linux'}), {
    message: /outside its folder/,
  })
  assert.equal(existsSync(join(parent, 'outside.json')), false)
})

test('refuses to pack a folder without a login', () => {
  const folder = globalAuth()
  rmSync(join(folder, BROWSER_STATE))

  assert.throws(() => pack({folder, file: join(scratch(), 'login.bin'), env: keyEnv()}), {
    message: /has no browser-storage-state.json/,
  })
})

test('refuses a key that is not 32 bytes', () => {
  assert.throws(() => readKey({}), {message: /32-byte key/})
  assert.throws(() => readKey({E2E_SESSION_KEY: randomBytes(16).toString('base64')}), {message: /32-byte key/})
})

test('the command fails without printing the key', () => {
  const env = keyEnv()
  const missing = join(scratch(), 'missing-global-auth')

  let output = ''
  assert.throws(() => {
    try {
      execFileSync(process.execPath, [script, 'pack', missing, join(scratch(), 'login.bin')], {
        env: {...process.env, ...env},
        stdio: 'pipe',
      })
    } catch (error) {
      output = `${error.stdout}${error.stderr}`
      throw error
    }
  })
  assert.ok(output.length > 0)
  assert.equal(output.includes(env.E2E_SESSION_KEY), false)
})
