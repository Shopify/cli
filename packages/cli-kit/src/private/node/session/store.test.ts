import {Sessions} from './schema.js'
import {
  fetch,
  remove,
  removeSession,
  updateSession,
  withSessionStoreLock,
  UnreadableSessionStoreError,
  getSessionAlias,
  setSessionAlias,
  findSessionByAlias,
} from './store.js'

import {
  getSessionStoreLockPath,
  getSessions,
  removeSessions,
  setSessions,
  removeCurrentSessionId,
} from '../conf-store.js'
import {identityFqdn} from '../../../public/node/context/fqdn.js'
import {joinPath} from '../../../public/node/path.js'

import {afterAll, beforeEach, describe, expect, vi, test} from 'vitest'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'

vi.mock('../conf-store.js')
vi.mock('../../../public/node/context/fqdn.js')

const sessionStoreLockPath = mkdtempSync(joinPath(tmpdir(), 'shopify-cli-session-store-'))

const mockSessions: Sessions = {
  'identity.fqdn.com': {
    user1: {
      identity: {
        accessToken: 'token1',
        refreshToken: 'refresh1',
        expiresAt: new Date(),
        scopes: ['scope1'],
        userId: 'user1',
        alias: 'Work Account',
      },
      applications: {},
    },
    user2: {
      identity: {
        accessToken: 'token2',
        refreshToken: 'refresh2',
        expiresAt: new Date(),
        scopes: ['scope2'],
        userId: 'user2',
      },
      applications: {},
    },
  },
}

describe('session store', () => {
  beforeEach(() => {
    vi.mocked(identityFqdn).mockResolvedValue('identity.fqdn.com')
    vi.mocked(getSessionStoreLockPath).mockReturnValue(sessionStoreLockPath)
  })

  afterAll(() => rmSync(sessionStoreLockPath, {recursive: true, force: true}))

  describe('fetch', () => {
    test('returns undefined when no sessions exist', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(undefined)

      // When
      const result = await fetch()

      // Then
      expect(result).toBeUndefined()
    })

    test('returns parsed sessions when valid JSON exists', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      const result = await fetch()

      // Then
      expect(result).toEqual(mockSessions)
    })

    test('throws UnreadableSessionStoreError without discarding malformed JSON session content', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue('{not valid json')

      // When / Then
      await expect(fetch()).rejects.toThrow(UnreadableSessionStoreError)
      expect(removeSessions).not.toHaveBeenCalled()
      expect(removeCurrentSessionId).not.toHaveBeenCalled()
    })

    test('throws UnreadableSessionStoreError without discarding schema-invalid session content', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify({not: 'a valid sessions object'}))

      // When / Then
      await expect(fetch()).rejects.toThrow(UnreadableSessionStoreError)
      expect(removeSessions).not.toHaveBeenCalled()
      expect(removeCurrentSessionId).not.toHaveBeenCalled()
    })

    test('rethrows non-SyntaxError parse failures without discarding sessions', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // Then
      await expect(
        withSessionStoreLock(async (store) => {
          const parseSpy = vi.spyOn(JSON, 'parse').mockImplementationOnce(() => {
            throw new Error('unexpected parse failure')
          })
          try {
            await store.fetch()
          } finally {
            parseSpy.mockRestore()
          }
        }),
      ).rejects.toThrow('unexpected parse failure')
      expect(removeSessions).not.toHaveBeenCalled()
      expect(removeCurrentSessionId).not.toHaveBeenCalled()
    })
  })

  describe('remove', () => {
    test('removes sessions and current session ID', async () => {
      // When
      await remove()

      // Then
      expect(removeSessions).toHaveBeenCalled()
      expect(removeCurrentSessionId).toHaveBeenCalled()
    })
  })

  describe('removeSession', () => {
    test('removes only the rejected session and keeps other accounts and currentSessionId', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      const removed = await removeSession('identity.fqdn.com', mockSessions['identity.fqdn.com']!.user1!)

      // Then
      expect(removed).toBe(true)
      const storedSessions = JSON.parse(vi.mocked(setSessions).mock.calls[0]![0])
      expect(storedSessions['identity.fqdn.com'].user1).toBeUndefined()
      expect(storedSessions['identity.fqdn.com'].user2).toBeDefined()
      expect(removeCurrentSessionId).not.toHaveBeenCalled()
    })

    test('removes the fqdn entry when removing its last account while keeping other fqdns', async () => {
      // Given
      const multiFqdn: Sessions = {
        'identity.fqdn.com': {user1: mockSessions['identity.fqdn.com']!.user1!},
        'other.fqdn.com': {user2: mockSessions['identity.fqdn.com']!.user2!},
      }
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(multiFqdn))

      // When
      const removed = await removeSession('identity.fqdn.com', mockSessions['identity.fqdn.com']!.user1!)

      // Then
      expect(removed).toBe(true)
      const storedSessions = JSON.parse(vi.mocked(setSessions).mock.calls[0]![0])
      expect(storedSessions['identity.fqdn.com']).toBeUndefined()
      expect(storedSessions['other.fqdn.com'].user2).toBeDefined()
      expect(removeCurrentSessionId).not.toHaveBeenCalled()
    })

    test('removes sessions without clearing currentSessionId when removing the last account overall', async () => {
      // Given
      const singleSession: Sessions = {
        'identity.fqdn.com': {user1: mockSessions['identity.fqdn.com']!.user1!},
      }
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(singleSession))

      // When
      const removed = await removeSession('identity.fqdn.com', mockSessions['identity.fqdn.com']!.user1!)

      // Then
      expect(removed).toBe(true)
      expect(removeSessions).toHaveBeenCalledOnce()
      expect(setSessions).not.toHaveBeenCalled()
      expect(removeCurrentSessionId).not.toHaveBeenCalled()
    })

    test('keeps the session when its saved refresh token differs from the rejected one', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))
      const staleRejected = {
        ...mockSessions['identity.fqdn.com']!.user1!,
        identity: {...mockSessions['identity.fqdn.com']!.user1!.identity, refreshToken: 'older-refresh'},
      }

      // When
      const removed = await removeSession('identity.fqdn.com', staleRejected)

      // Then
      expect(removed).toBe(false)
      expect(setSessions).not.toHaveBeenCalled()
      expect(removeSessions).not.toHaveBeenCalled()
    })

    test('returns false without clearing when stored sessions are unreadable', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue('{not valid json')

      // When
      const removed = await removeSession('identity.fqdn.com', mockSessions['identity.fqdn.com']!.user1!)

      // Then
      expect(removed).toBe(false)
      expect(removeSessions).not.toHaveBeenCalled()
      expect(removeCurrentSessionId).not.toHaveBeenCalled()
    })
  })

  describe('updateSession', () => {
    test('updates one account while keeping other saved accounts intact', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      const saved = await updateSession('identity.fqdn.com', 'user1', (existing) =>
        existing ? {...existing, identity: {...existing.identity, refreshToken: 'rotated'}} : undefined,
      )

      // Then
      expect(saved?.identity.refreshToken).toBe('rotated')
      const storedSessions = JSON.parse(vi.mocked(setSessions).mock.calls[0]![0])
      expect(storedSessions['identity.fqdn.com'].user1.identity.refreshToken).toBe('rotated')
      expect(storedSessions['identity.fqdn.com'].user2.identity.refreshToken).toBe('refresh2')
    })

    test('skips writing when the updater returns undefined', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      const saved = await updateSession('identity.fqdn.com', 'user1', () => undefined)

      // Then
      expect(saved).toBeUndefined()
      expect(setSessions).not.toHaveBeenCalled()
    })

    test('serializes concurrent updates so neither account overwrites the other', async () => {
      // Given
      let savedSessions = JSON.stringify(mockSessions)
      vi.mocked(getSessions).mockImplementation(() => savedSessions)
      vi.mocked(setSessions).mockImplementation((value) => {
        savedSessions = value
      })

      // When
      await Promise.all([
        updateSession('identity.fqdn.com', 'user1', (existing) =>
          existing ? {...existing, identity: {...existing.identity, alias: 'Updated work'}} : undefined,
        ),
        updateSession('identity.fqdn.com', 'user2', (existing) =>
          existing ? {...existing, identity: {...existing.identity, alias: 'Updated personal'}} : undefined,
        ),
      ])

      // Then
      const storedSessions = JSON.parse(savedSessions)
      expect(storedSessions['identity.fqdn.com'].user1.identity.alias).toBe('Updated work')
      expect(storedSessions['identity.fqdn.com'].user2.identity.alias).toBe('Updated personal')
    })
  })

  describe('getSessionAlias', () => {
    test('returns alias for existing user', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      const result = await getSessionAlias('user1')

      // Then
      expect(result).toBe('Work Account')
    })

    test('returns undefined for non-existent user', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      const result = await getSessionAlias('nonexistent')

      // Then
      expect(result).toBeUndefined()
    })

    test('returns undefined when no sessions exist', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(undefined)

      // When
      const result = await getSessionAlias('user1')

      // Then
      expect(result).toBeUndefined()
    })

    test('returns undefined when fqdn does not exist', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))
      vi.mocked(identityFqdn).mockResolvedValue('different.fqdn.com')

      // When
      const result = await getSessionAlias('user1')

      // Then
      expect(result).toBeUndefined()
    })
  })

  describe('setSessionAlias', () => {
    test('updates alias for an existing user', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      await setSessionAlias('user1', 'New Alias')

      // Then
      const storedSessions = JSON.parse(vi.mocked(setSessions).mock.calls[0]![0])
      expect(storedSessions['identity.fqdn.com'].user1.identity.alias).toBe('New Alias')
    })

    test('does nothing when no sessions exist', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(undefined)

      // When
      await setSessionAlias('user1', 'New Alias')

      // Then
      expect(setSessions).not.toHaveBeenCalled()
    })

    test('does nothing when user does not exist', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      await setSessionAlias('nonexistent', 'New Alias')

      // Then
      expect(setSessions).not.toHaveBeenCalled()
    })

    test('does nothing when fqdn does not match', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))
      vi.mocked(identityFqdn).mockResolvedValue('different.fqdn.com')

      // When
      await setSessionAlias('user1', 'New Alias')

      // Then
      expect(setSessions).not.toHaveBeenCalled()
    })
  })

  describe('findSessionByAlias', () => {
    test('returns userId for existing alias', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      const result = await findSessionByAlias('Work Account')

      // Then
      expect(result).toBe('user1')
    })

    test('returns undefined for non-existent alias', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      const result = await findSessionByAlias('Nonexistent Alias')

      // Then
      expect(result).toBeUndefined()
    })

    test('returns undefined when no sessions exist', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(undefined)

      // When
      const result = await findSessionByAlias('Work Account')

      // Then
      expect(result).toBeUndefined()
    })

    test('returns undefined when fqdn does not exist', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))
      vi.mocked(identityFqdn).mockResolvedValue('different.fqdn.com')

      // When
      const result = await findSessionByAlias('Work Account')

      // Then
      expect(result).toBeUndefined()
    })

    test('returns userId when alias matches userId directly', async () => {
      // Given
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(mockSessions))

      // When
      const result = await findSessionByAlias('user1')

      // Then
      expect(result).toBe('user1')
    })

    test('returns first matching userId when multiple sessions have same alias', async () => {
      // Given
      const sessionsWithDuplicateAlias = {
        'identity.fqdn.com': {
          user1: {
            identity: {
              ...mockSessions['identity.fqdn.com']!.user1!.identity,
              alias: 'Duplicate Alias',
            },
            applications: mockSessions['identity.fqdn.com']!.user1!.applications,
          },
          user2: {
            identity: {
              ...mockSessions['identity.fqdn.com']!.user2!.identity,
              alias: 'Duplicate Alias',
            },
            applications: mockSessions['identity.fqdn.com']!.user2!.applications,
          },
        },
      }
      vi.mocked(getSessions).mockReturnValue(JSON.stringify(sessionsWithDuplicateAlias))

      // When
      const result = await findSessionByAlias('Duplicate Alias')

      // Then
      expect(result).toMatch(/^user[12]$/)
    })
  })
})
