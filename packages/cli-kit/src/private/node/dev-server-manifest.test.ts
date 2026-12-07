import {manifestPath} from './dev-server-manifest.js'
import {inTemporaryDirectory, mkdir} from '../../public/node/fs.js'
import {joinPath} from '../../public/node/path.js'
import {expect, test} from 'vitest'

test('prefers the legacy manifest directory even when the home manifest directory also exists', async () => {
  await inTemporaryDirectory(async (tmpDir) => {
    const legacyDirectory = joinPath(tmpDir, 'opt/nginx/etc/manifest')
    const homeDirectory = joinPath(tmpDir, 'home')
    await mkdir(legacyDirectory)
    await mkdir(joinPath(homeDirectory, '.local/share/dev/nginx/etc/manifest'))

    expect(manifestPath(['project', 'current', 'edition-2024'], {legacyDirectory, homeDirectory})).toBe(
      joinPath(legacyDirectory, 'project/current/edition-2024'),
    )
  })
})

test('uses the home manifest directory when the legacy manifest directory is absent', async () => {
  await inTemporaryDirectory(async (tmpDir) => {
    const legacyDirectory = joinPath(tmpDir, 'opt/nginx/etc/manifest')
    const homeDirectory = joinPath(tmpDir, 'home')
    await mkdir(joinPath(homeDirectory, '.local/share/dev/nginx/etc/manifest'))

    expect(manifestPath(['project', 'current'], {legacyDirectory, homeDirectory})).toBe(
      joinPath(homeDirectory, '.local/share/dev/nginx/etc/manifest/project/current'),
    )
  })
})
