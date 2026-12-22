import {fileExists, inTemporaryDirectory, readFile} from './fs.js'
import {isProcessAlive} from './dev-instance.js'
import {joinPath} from './path.js'
import {execa} from 'execa'
import {describe, expect, test} from 'vitest'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'

const tsNodeLoaderUrl = pathToFileURL(createRequire(import.meta.url).resolve('ts-node/esm')).href
const treeKillUrl = new URL('./tree-kill.ts', import.meta.url).href
const tsconfigPath = fileURLToPath(new URL('../../../tsconfig.json', import.meta.url))

async function runTreeKillInDirectory(directory: string, pidFile: string, killRoot: boolean) {
  const script = `
    import {spawn} from 'node:child_process'
    import {existsSync} from 'node:fs'
    import {setTimeout as delay} from 'node:timers/promises'
    const {treeKill} = await import(${JSON.stringify(treeKillUrl)})
    const pidFile = ${JSON.stringify(pidFile)}
    const childCode = \`require('node:fs').writeFileSync(\${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000)\`
    const child = spawn(process.execPath, ['-e', childCode], {stdio: 'ignore'})
    for (let deadline = Date.now() + 10000; !existsSync(pidFile) && Date.now() < deadline; ) await delay(25)
    if (!existsSync(pidFile) || !child.pid || child.exitCode !== null || child.signalCode !== null) process.exit(2)
    const childExited = new Promise((resolve) => {
      child.once('exit', () => resolve(true))
    })
    await new Promise((resolve, reject) => {
      treeKill(${killRoot ? 'child.pid' : 'process.pid'}, ${killRoot ? "'SIGTERM'" : "'SIGINT'"}, ${killRoot ? 'true' : 'false'}, (err) =>
        err ? reject(err) : resolve(),
      )
    })
    const exitTimeout = new AbortController()
    const exited = await Promise.race([
      childExited,
      delay(5000, false, {signal: exitTimeout.signal}).catch(() => false),
    ])
    exitTimeout.abort()
    if (!exited) {
      console.error('Timed out waiting for child process to exit')
      process.exit(3)
    }
    console.log('completed')
    process.exit(0)
  `
  return execa(process.execPath, ['--loader', tsNodeLoaderUrl, '--input-type=module', '--eval', script], {
    cwd: directory,
    env: {...process.env, NODE_NO_WARNINGS: '1', SHOPIFY_UNIT_TEST: 'false', TS_NODE_PROJECT: tsconfigPath},
    reject: false,
  })
}

describe('treeKill process cleanup', () => {
  test.each([
    {label: 'killRoot=true stops the target child process', killRoot: true},
    {label: 'killRoot=false stops child processes while preserving the root', killRoot: false},
  ])('$label', {timeout: 30000}, async ({killRoot}) => {
    await inTemporaryDirectory(async (directory) => {
      const pidFile = joinPath(directory, 'child.pid')
      let childPid: number | undefined
      try {
        const result = await runTreeKillInDirectory(directory, pidFile, killRoot)
        if (await fileExists(pidFile)) childPid = Number((await readFile(pidFile)).trim())

        expect(result.exitCode, result.stderr).toBe(0)
        expect(result.stdout.trim()).toBe('completed')
        expect(childPid).toBeGreaterThan(0)
        await expect.poll(() => isProcessAlive(childPid!), {timeout: 5000}).toBe(false)
      } finally {
        if (childPid && isProcessAlive(childPid)) {
          try {
            process.kill(childPid, 'SIGKILL')
            // eslint-disable-next-line no-catch-all/no-catch-all, no-empty
          } catch {}
        }
      }
    })
  })
})
