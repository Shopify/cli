import {fileExistsSync} from '../../public/node/fs.js'
import {joinPath} from '../../public/node/path.js'
import {homedir} from 'node:os'

interface ManifestPathOptions {
  legacyDirectory?: string
  homeDirectory?: string
}

export function manifestPath(
  segments: string[],
  {legacyDirectory = '/opt/nginx/etc/manifest', homeDirectory}: ManifestPathOptions = {},
): string {
  if (fileExistsSync(legacyDirectory)) return joinPath(legacyDirectory, ...segments)
  return joinPath(homeDirectory ?? homedir(), '.local/share/dev/nginx/etc/manifest', ...segments)
}
