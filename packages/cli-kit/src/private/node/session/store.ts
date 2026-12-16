import {SessionsSchema} from './schema.js'
import {getSessions, removeCurrentSessionId, removeSessions, setSessions} from '../conf-store.js'
import {identityFqdn} from '../../../public/node/context/fqdn.js'
import {AbortError} from '../../../public/node/error.js'
import type {Session, Sessions} from './schema.js'

function writeSessions(sessions: Sessions) {
  setSessions(JSON.stringify(sessions))
}

export class UnreadableSessionStoreError extends AbortError {
  constructor() {
    super("The CLI couldn't read your saved accounts.", 'Run `shopify auth logout` to clear them, then log in again.')
  }
}

export async function fetch(): Promise<Sessions | undefined> {
  const content = getSessions()

  if (!content) {
    return undefined
  }

  let contentJson: unknown
  try {
    contentJson = JSON.parse(content)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    throw new UnreadableSessionStoreError()
  }

  const parsedSessions = await SessionsSchema.safeParseAsync(contentJson)
  if (parsedSessions.success) {
    return parsedSessions.data
  } else {
    throw new UnreadableSessionStoreError()
  }
}

export async function remove() {
  removeSessions()
  removeCurrentSessionId()
}

export async function removeSession(fqdn: string, rejectedSession: Session): Promise<boolean> {
  let sessions: Sessions | undefined
  try {
    sessions = await fetch()
  } catch (error) {
    if (error instanceof UnreadableSessionStoreError) return false
    throw error
  }
  const userId = rejectedSession.identity.userId
  const fqdnSessions = sessions?.[fqdn]
  if (!sessions || !fqdnSessions) return false
  // Another process rotated the refresh token after this attempt failed.
  if (fqdnSessions[userId]?.identity.refreshToken !== rejectedSession.identity.refreshToken) return false

  const {[userId]: _removed, ...remainingForFqdn} = fqdnSessions
  const {[fqdn]: _fqdnSessions, ...otherFqdns} = sessions
  const updatedSessions: Sessions =
    Object.keys(remainingForFqdn).length > 0 ? {...otherFqdns, [fqdn]: remainingForFqdn} : otherFqdns

  // Keep currentSessionId unchanged so the next command prompts instead of switching accounts.
  if (Object.keys(updatedSessions).length > 0) {
    writeSessions(updatedSessions)
  } else {
    removeSessions()
  }
  return true
}

export async function updateSession(
  fqdn: string,
  userId: string,
  update: (existing: Session | undefined) => Session | undefined,
): Promise<Session | undefined> {
  const sessions = (await fetch()) ?? {}
  const next = update(sessions[fqdn]?.[userId])
  if (!next) return undefined
  writeSessions({...sessions, [fqdn]: {...sessions[fqdn], [userId]: next}})
  return next
}

/**
 * Gets the session alias for a given user ID.
 *
 * @param userId - The user ID of the session to get the alias for.
 * @returns The alias for the session if it exists, otherwise undefined.
 */
export async function getSessionAlias(userId: string): Promise<string | undefined> {
  const sessions = await fetch()
  if (!sessions) return undefined

  const fqdn = await identityFqdn()
  if (!sessions[fqdn] || !sessions[fqdn][userId]) return undefined
  return sessions[fqdn][userId].identity.alias
}

export async function setSessionAlias(userId: string, alias: string): Promise<void> {
  const fqdn = await identityFqdn()
  await updateSession(fqdn, userId, (existing) =>
    existing ? {...existing, identity: {...existing.identity, alias}} : undefined,
  )
}

/**
 * Finds a session by its alias.
 *
 * @param alias - The alias to search for
 * @returns The user ID if found, otherwise undefined
 */
export async function findSessionByAlias(alias: string): Promise<string | undefined> {
  const sessions = await fetch()
  if (!sessions) return undefined

  const fqdn = await identityFqdn()
  const fqdnSessions = sessions[fqdn]
  if (!fqdnSessions) return undefined

  for (const [userId, session] of Object.entries(fqdnSessions)) {
    if (session.identity.alias === alias || userId === alias) {
      return userId
    }
  }

  return undefined
}
