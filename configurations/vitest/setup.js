import {afterEach, beforeEach, expect} from 'vitest'
import {z} from 'zod/v3'
import {rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

process.env.SHOPIFY_UNIT_TEST = '1'
// `shopify config autoupgrade off` writes into the folder of the CLI's installed copies, which must not be the one of
// the person running the tests. Each test gets its own folder, because `status` reads what `off` leaves there.
let installsFolders = 0
const installsFolder = () => join(tmpdir(), `shopify-cli-test-installs-${process.pid}-${installsFolders}`)
process.env.SHOPIFY_CLI_INSTALLS_DIRECTORY = installsFolder()
beforeEach(() => {
  installsFolders += 1
  process.env.SHOPIFY_CLI_INSTALLS_DIRECTORY = installsFolder()
})
afterEach(() => {
  rmSync(installsFolder(), {recursive: true, force: true})
})
// Tests that expect no client secret must not pick one up from the shell running them.
delete process.env.SHOPIFY_CLI_APP_CLIENT_SECRET
process.removeAllListeners('warning')

// This is a workaround for the issue with zod not supporting vitest's custom equality tester
// https://github.com/vitest-dev/vitest/issues/7315#issuecomment-2606572923
expect.addEqualityTesters([
  function (a, b) {
    const aOk = a instanceof z.ZodError
    const bOk = b instanceof z.ZodError
    if (aOk && bOk) {
      return this.equals(a.message, b.message) && this.equals(a.issues, b.issues)
    }
    return aOk !== bOk ? false : undefined
  },
])
