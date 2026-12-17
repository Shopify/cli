import {ensureAuthenticated, setCommandSessionId} from './session.js'
import {UnreadableSessionStoreError} from './session/store.js'
import {
  exchangeAccessForApplicationTokens,
  refreshAccessToken,
  InvalidGrantError,
  InvalidRequestError,
} from './session/exchange.js'
import {applicationId} from './session/identity.js'
import {allDefaultScopes} from './session/scopes.js'
import * as confStore from './conf-store.js'
import * as fqdnModule from '../../public/node/context/fqdn.js'
import {LocalStorage} from '../../public/node/local-storage.js'
import {inTemporaryDirectory} from '../../public/node/fs.js'
import {sleep} from '../../public/node/system.js'
import {logout} from '../../public/node/session.js'
import {beforeEach, describe, expect, test, vi} from 'vitest'
import type {ConfSchema} from './conf-store.js'
import type {ApplicationToken, IdentityToken, Session, Sessions} from './session/schema.js'

vi.mock('./session/exchange.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./session/exchange.js')>()
  return {
    ...actual,
    refreshAccessToken: vi.fn(),
    exchangeAccessForApplicationTokens: vi.fn(),
    revokeRefreshToken: vi.fn().mockResolvedValue(true),
  }
})
vi.mock('../../public/node/system.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../public/node/system.js')>()
  return {
    ...actual,
    sleep: vi.fn().mockResolvedValue(undefined),
  }
})

const FQDN = 'accounts.shopify.com'
const SCOPES = allDefaultScopes([])
const PAST = new Date(Date.now() - 60 * 60 * 1000)
const FUTURE = new Date(Date.now() + 60 * 60 * 1000)

function makeIdentity(
  userId: string,
  refreshToken: string,
  expiresAt: Date,
  accessToken = `access-${userId}`,
): IdentityToken {
  return {
    accessToken,
    refreshToken,
    expiresAt,
    scopes: SCOPES,
    userId,
    alias: `${userId}@example.com`,
  }
}

function makeAppToken(accessToken: string, expiresAt = FUTURE): ApplicationToken {
  return {
    accessToken,
    expiresAt,
    scopes: SCOPES,
  }
}

function makeSession(
  userId: string,
  refreshToken: string,
  expiresAt: Date,
  applications: Record<string, ApplicationToken> = {},
  accessToken = `access-${userId}`,
): Session {
  return {
    identity: makeIdentity(userId, refreshToken, expiresAt, accessToken),
    applications,
  }
}

async function withRealConfigStore(
  initialSessions: Sessions | string | undefined,
  currentSessionId: string | undefined,
  run: (storage: LocalStorage<ConfSchema>) => Promise<void>,
) {
  await inTemporaryDirectory(async (tmpDir) => {
    const storage = new LocalStorage<ConfSchema>({cwd: tmpDir})
    if (typeof initialSessions === 'string') {
      storage.set('sessionStore', initialSessions)
    } else if (initialSessions) {
      storage.set('sessionStore', JSON.stringify(initialSessions))
    }
    if (currentSessionId) {
      storage.set('currentSessionId', currentSessionId)
    }

    vi.spyOn(confStore, 'getSessions').mockImplementation(() => storage.get('sessionStore'))
    vi.spyOn(confStore, 'setSessions').mockImplementation((value) => storage.set('sessionStore', value))
    vi.spyOn(confStore, 'removeSessions').mockImplementation(() => storage.delete('sessionStore'))
    vi.spyOn(confStore, 'getCurrentSessionId').mockImplementation(() => storage.get('currentSessionId'))
    vi.spyOn(confStore, 'setCurrentSessionId').mockImplementation((value) => storage.set('currentSessionId', value))
    vi.spyOn(confStore, 'removeCurrentSessionId').mockImplementation(() => storage.delete('currentSessionId'))

    await run(storage)
  })
}

function readStoredSessions(storage: LocalStorage<ConfSchema>): Sessions | undefined {
  const raw = storage.get('sessionStore')
  return raw ? (JSON.parse(raw) as Sessions) : undefined
}

describe('lock-free session refresh and failure isolation', () => {
  beforeEach(() => {
    vi.spyOn(fqdnModule, 'identityFqdn').mockResolvedValue(FQDN)
    setCommandSessionId(undefined)
  })

  test('removes only the failing account on invalid_grant with noPrompt and keeps currentSessionId', async () => {
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'bad-refresh', PAST),
        'user-2': makeSession('user-2', 'good-refresh', FUTURE, {
          [applicationId('partners')]: makeAppToken('partners-2'),
        }),
      },
    }
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new InvalidGrantError())

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      await expect(ensureAuthenticated({partnersApi: {scopes: []}}, process.env, {noPrompt: true})).rejects.toThrow(
        'The currently available CLI credentials are invalid.',
      )

      const after = readStoredSessions(storage)
      expect(after?.[FQDN]?.['user-1']).toBeUndefined()
      expect(after?.[FQDN]?.['user-2']?.identity.refreshToken).toBe('good-refresh')
      expect(storage.get('currentSessionId')).toBe('user-1')

      // Next non-interactive command fails instead of switching silently to user-2.
      await expect(ensureAuthenticated({partnersApi: {scopes: []}}, process.env, {noPrompt: true})).rejects.toThrow(
        'The currently available CLI credentials are invalid.',
      )
      expect(readStoredSessions(storage)?.[FQDN]?.['user-2']?.identity.refreshToken).toBe('good-refresh')
    })
  })

  test('removes only the failing account on invalid_request and keeps other accounts', async () => {
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'bad-refresh', PAST),
        'user-2': makeSession('user-2', 'good-refresh', FUTURE),
      },
    }
    vi.mocked(refreshAccessToken).mockRejectedValueOnce(new InvalidRequestError('invalid token'))

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      await expect(ensureAuthenticated({partnersApi: {scopes: []}})).rejects.toThrow('Error validating auth session')

      const after = readStoredSessions(storage)
      expect(after?.[FQDN]?.['user-1']).toBeUndefined()
      expect(after?.[FQDN]?.['user-2']?.identity.refreshToken).toBe('good-refresh')
      expect(storage.get('currentSessionId')).toBe('user-1')
    })
  })

  test('keeps an unreadable session store untouched until logout clears it', async () => {
    await withRealConfigStore('{broken json', 'user-1', async (storage) => {
      await expect(ensureAuthenticated({partnersApi: {scopes: []}})).rejects.toThrow(UnreadableSessionStoreError)
      expect(storage.get('sessionStore')).toBe('{broken json')
      expect(storage.get('currentSessionId')).toBe('user-1')

      await logout()
      expect(storage.get('sessionStore')).toBeUndefined()
      expect(storage.get('currentSessionId')).toBeUndefined()
    })
  })

  test('persists the rotated refresh token before app-token exchange fails', async () => {
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST, {
          [`store1.myshopify.com-${applicationId('admin')}`]: makeAppToken('admin-store1'),
        }),
      },
    }
    vi.mocked(refreshAccessToken).mockResolvedValueOnce(makeIdentity('user-1', 'refresh-v2', FUTURE, 'access-v2'))
    vi.mocked(exchangeAccessForApplicationTokens).mockRejectedValueOnce(new Error('transient 502'))

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      await expect(ensureAuthenticated({adminApi: {storeFqdn: 'store2.myshopify.com', scopes: []}})).rejects.toThrow(
        'transient 502',
      )

      const saved = readStoredSessions(storage)?.[FQDN]?.['user-1']
      expect(saved?.identity.refreshToken).toBe('refresh-v2')
      expect(saved?.identity.accessToken).toBe('access-v2')
      expect(saved?.applications[`store1.myshopify.com-${applicationId('admin')}`]?.accessToken).toBe('admin-store1')
    })
  })

  test('does not resurrect a logged-out account when an in-flight refresh finishes after logout', async () => {
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      vi.mocked(refreshAccessToken).mockImplementationOnce(async () => {
        await logout()
        return makeIdentity('user-1', 'refresh-v2', FUTURE, 'access-v2')
      })
      vi.mocked(exchangeAccessForApplicationTokens).mockResolvedValueOnce({
        [applicationId('partners')]: makeAppToken('partners-v2'),
      })

      const tokens = await ensureAuthenticated({partnersApi: {scopes: []}})
      expect(tokens.partners).toBe('partners-v2')
      expect(readStoredSessions(storage)).toBeUndefined()
      expect(storage.get('currentSessionId')).toBeUndefined()
    })
  })

  test('recovers immediately on invalid_grant when another process already wrote a rotated session', async () => {
    const partnersAppId = applicationId('partners')
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST, {
          [partnersAppId]: makeAppToken('partners-v1', PAST),
        }),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      vi.mocked(refreshAccessToken).mockImplementationOnce(async () => {
        // Simulate Process A winning and writing the rotated session before Process B fails.
        const updated: Sessions = {
          [FQDN]: {
            'user-1': makeSession(
              'user-1',
              'refresh-v2',
              FUTURE,
              {[partnersAppId]: makeAppToken('partners-v2')},
              'access-v2',
            ),
          },
        }
        storage.set('sessionStore', JSON.stringify(updated))
        throw new InvalidGrantError()
      })

      const tokens = await ensureAuthenticated({partnersApi: {scopes: []}}, process.env, {noPrompt: true})

      expect(tokens.partners).toBe('partners-v2')
      expect(sleep).not.toHaveBeenCalled()
      expect(exchangeAccessForApplicationTokens).not.toHaveBeenCalled()
      expect(readStoredSessions(storage)?.[FQDN]?.['user-1']?.identity.refreshToken).toBe('refresh-v2')
    })
  })

  test('waits with bounded backoff on invalid_grant for a slow winner to write its rotated token', async () => {
    const partnersAppId = applicationId('partners')
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST, {
          [partnersAppId]: makeAppToken('partners-v1', PAST),
        }),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      vi.mocked(refreshAccessToken).mockRejectedValueOnce(new InvalidGrantError())
      let sleepCalls = 0
      vi.mocked(sleep).mockImplementation(async () => {
        sleepCalls += 1
        if (sleepCalls === 2) {
          const updated: Sessions = {
            [FQDN]: {
              'user-1': makeSession(
                'user-1',
                'refresh-v2',
                FUTURE,
                {[partnersAppId]: makeAppToken('partners-v2')},
                'access-v2',
              ),
            },
          }
          storage.set('sessionStore', JSON.stringify(updated))
        }
      })

      const tokens = await ensureAuthenticated({partnersApi: {scopes: []}}, process.env, {noPrompt: true})

      expect(tokens.partners).toBe('partners-v2')
      expect(sleep).toHaveBeenCalledTimes(2)
      expect(readStoredSessions(storage)?.[FQDN]?.['user-1']?.identity.refreshToken).toBe('refresh-v2')
    })
  })

  test('exchanges a fresh store2 Admin token on forceRefresh when another process rotated only store1', async () => {
    const store1Key = `store1.myshopify.com-${applicationId('admin')}`
    const store2Key = `store2.myshopify.com-${applicationId('admin')}`
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession(
          'user-1',
          'refresh-v1',
          FUTURE,
          {
            [store1Key]: makeAppToken('admin-store1-v1'),
            [store2Key]: makeAppToken('admin-store2-stale'),
          },
          'access-v1',
        ),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      vi.mocked(refreshAccessToken).mockImplementationOnce(async () => {
        const updated: Sessions = {
          [FQDN]: {
            'user-1': makeSession(
              'user-1',
              'refresh-v2',
              FUTURE,
              {
                [store1Key]: makeAppToken('admin-store1-v2'),
                [store2Key]: makeAppToken('admin-store2-stale'),
              },
              'access-v2',
            ),
          },
        }
        storage.set('sessionStore', JSON.stringify(updated))
        throw new InvalidGrantError()
      })
      vi.mocked(exchangeAccessForApplicationTokens).mockResolvedValueOnce({
        [store2Key]: makeAppToken('admin-store2-fresh'),
      })

      const tokens = await ensureAuthenticated(
        {adminApi: {storeFqdn: 'store2.myshopify.com', scopes: []}},
        process.env,
        {noPrompt: true, forceRefresh: true},
      )

      expect(tokens.admin?.token).toBe('admin-store2-fresh')
      expect(exchangeAccessForApplicationTokens).toHaveBeenCalledWith(
        expect.objectContaining({accessToken: 'access-v2'}),
        expect.anything(),
        'store2.myshopify.com',
      )
      const saved = readStoredSessions(storage)?.[FQDN]?.['user-1']
      expect(saved?.identity.refreshToken).toBe('refresh-v2')
      expect(saved?.applications[store1Key]?.accessToken).toBe('admin-store1-v2')
      expect(saved?.applications[store2Key]?.accessToken).toBe('admin-store2-fresh')
    })
  })

  test('recovers via backoff on invalid_request when another process writes a rotated token', async () => {
    const partnersAppId = applicationId('partners')
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST, {
          [partnersAppId]: makeAppToken('partners-v1', PAST),
        }),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      vi.mocked(refreshAccessToken).mockRejectedValueOnce(new InvalidRequestError('rejected'))
      vi.mocked(sleep).mockImplementationOnce(async () => {
        const updated: Sessions = {
          [FQDN]: {
            'user-1': makeSession(
              'user-1',
              'refresh-v2',
              FUTURE,
              {[partnersAppId]: makeAppToken('partners-v2')},
              'access-v2',
            ),
          },
        }
        storage.set('sessionStore', JSON.stringify(updated))
      })

      const tokens = await ensureAuthenticated({partnersApi: {scopes: []}}, process.env, {noPrompt: true})

      expect(tokens.partners).toBe('partners-v2')
      expect(sleep).toHaveBeenCalledOnce()
    })
  })

  test('exchanges expired businessPlatformApi token during recovery and after an earlier exchange failure', async () => {
    const bpAppId = applicationId('business-platform')
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST, {
          [bpAppId]: makeAppToken('bp-expired', PAST),
        }),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      // Process A rotated identity first, then its app-token exchange failed with 502.
      vi.mocked(refreshAccessToken).mockResolvedValueOnce(makeIdentity('user-1', 'refresh-v2', FUTURE, 'access-v2'))
      vi.mocked(exchangeAccessForApplicationTokens).mockRejectedValueOnce(new Error('transient 502'))

      await expect(
        ensureAuthenticated({businessPlatformApi: {scopes: []}}, process.env, {noPrompt: true}),
      ).rejects.toThrow('transient 502')

      // Next command sees the fresh identity paired with the still-expired business-platform token and refreshes it.
      vi.mocked(refreshAccessToken).mockResolvedValueOnce(makeIdentity('user-1', 'refresh-v3', FUTURE, 'access-v3'))
      vi.mocked(exchangeAccessForApplicationTokens).mockResolvedValueOnce({
        [bpAppId]: makeAppToken('bp-fresh'),
      })

      const tokens = await ensureAuthenticated({businessPlatformApi: {scopes: []}}, process.env, {noPrompt: true})

      expect(tokens.businessPlatform).toBe('bp-fresh')
      expect(readStoredSessions(storage)?.[FQDN]?.['user-1']?.applications[bpAppId]?.accessToken).toBe('bp-fresh')
    })
  })

  test('exchanges expired businessPlatformApi token when recovering from another process that only saved identity', async () => {
    const bpAppId = applicationId('business-platform')
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST, {
          [bpAppId]: makeAppToken('bp-expired', PAST),
        }),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      vi.mocked(refreshAccessToken).mockImplementationOnce(async () => {
        const updated: Sessions = {
          [FQDN]: {
            'user-1': makeSession(
              'user-1',
              'refresh-v2',
              FUTURE,
              {[bpAppId]: makeAppToken('bp-expired', PAST)},
              'access-v2',
            ),
          },
        }
        storage.set('sessionStore', JSON.stringify(updated))
        throw new InvalidGrantError()
      })
      vi.mocked(exchangeAccessForApplicationTokens).mockResolvedValueOnce({
        [bpAppId]: makeAppToken('bp-fresh'),
      })

      const tokens = await ensureAuthenticated({businessPlatformApi: {scopes: []}}, process.env, {noPrompt: true})

      expect(tokens.businessPlatform).toBe('bp-fresh')
      expect(exchangeAccessForApplicationTokens).toHaveBeenCalledWith(
        expect.objectContaining({accessToken: 'access-v2'}),
        expect.anything(),
        undefined,
      )
    })
  })

  test('removes the newly rotated session when app-token exchange fails with invalid_request', async () => {
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST),
        'user-2': makeSession('user-2', 'refresh-other', FUTURE),
      },
    }
    vi.mocked(refreshAccessToken).mockResolvedValueOnce(makeIdentity('user-1', 'refresh-v2', FUTURE, 'access-v2'))
    vi.mocked(exchangeAccessForApplicationTokens).mockRejectedValueOnce(new InvalidRequestError('bad subject_token'))

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      await expect(ensureAuthenticated({partnersApi: {scopes: []}})).rejects.toThrow('Error validating auth session')

      const after = readStoredSessions(storage)
      expect(after?.[FQDN]?.['user-1']).toBeUndefined()
      expect(after?.[FQDN]?.['user-2']?.identity.refreshToken).toBe('refresh-other')
      expect(storage.get('currentSessionId')).toBe('user-1')
    })
  })

  test('preserves a newer identity written concurrently during app-token exchange', async () => {
    const partnersAppId = applicationId('partners')
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      vi.mocked(refreshAccessToken).mockResolvedValueOnce(makeIdentity('user-1', 'refresh-v2', FUTURE, 'access-v2'))
      vi.mocked(exchangeAccessForApplicationTokens).mockImplementationOnce(async () => {
        const concurrent: Sessions = {
          [FQDN]: {
            'user-1': makeSession('user-1', 'refresh-v3', FUTURE, {}, 'access-v3'),
          },
        }
        storage.set('sessionStore', JSON.stringify(concurrent))
        return {[partnersAppId]: makeAppToken('partners-v2')}
      })

      await ensureAuthenticated({partnersApi: {scopes: []}})

      const saved = readStoredSessions(storage)?.[FQDN]?.['user-1']
      expect(saved?.identity.refreshToken).toBe('refresh-v3')
      expect(saved?.applications[partnersAppId]?.accessToken).toBe('partners-v2')
    })
  })

  test('persists a slow winner rotation even if a losing noPrompt process removed the account first', async () => {
    const partnersAppId = applicationId('partners')
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST, {
          [partnersAppId]: makeAppToken('partners-v1', PAST),
        }),
        'user-2': makeSession('user-2', 'refresh-other', FUTURE),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      let resolveWinner!: (token: IdentityToken) => void
      const winnerIdentity = new Promise<IdentityToken>((resolve) => {
        resolveWinner = resolve
      })

      vi.mocked(refreshAccessToken)
        .mockImplementationOnce(() => winnerIdentity)
        .mockRejectedValueOnce(new InvalidGrantError())
      vi.mocked(exchangeAccessForApplicationTokens).mockResolvedValueOnce({
        [partnersAppId]: makeAppToken('partners-v2'),
      })

      const winnerPromise = ensureAuthenticated({partnersApi: {scopes: []}}, process.env, {noPrompt: true})

      // Losing process B gets invalid_grant and exhausts backoff before A finishes, removing user-1.
      await expect(ensureAuthenticated({partnersApi: {scopes: []}}, process.env, {noPrompt: true})).rejects.toThrow(
        'The currently available CLI credentials are invalid.',
      )
      expect(readStoredSessions(storage)?.[FQDN]?.['user-1']).toBeUndefined()
      expect(storage.get('currentSessionId')).toBe('user-1')

      // Slow winner A now receives refresh-v2 and persists it instead of dropping the rotation.
      resolveWinner(makeIdentity('user-1', 'refresh-v2', FUTURE, 'access-v2'))
      const tokens = await winnerPromise

      expect(tokens.partners).toBe('partners-v2')
      const after = readStoredSessions(storage)
      expect(after?.[FQDN]?.['user-1']?.identity.refreshToken).toBe('refresh-v2')
      expect(after?.[FQDN]?.['user-1']?.applications[partnersAppId]?.accessToken).toBe('partners-v2')
      expect(after?.[FQDN]?.['user-2']?.identity.refreshToken).toBe('refresh-other')
    })
  })

  test('does not delete a rotated session whose identity is already expired when noPrompt is true', async () => {
    const sessions: Sessions = {
      [FQDN]: {
        'user-1': makeSession('user-1', 'refresh-v1', PAST),
      },
    }

    await withRealConfigStore(sessions, 'user-1', async (storage) => {
      vi.mocked(refreshAccessToken).mockImplementationOnce(async () => {
        const updated: Sessions = {
          [FQDN]: {
            'user-1': makeSession('user-1', 'refresh-v2', PAST, {}, 'access-v2'),
          },
        }
        storage.set('sessionStore', JSON.stringify(updated))
        throw new InvalidGrantError()
      })

      await expect(ensureAuthenticated({partnersApi: {scopes: []}}, process.env, {noPrompt: true})).rejects.toThrow(
        'The currently available CLI credentials are invalid.',
      )

      expect(exchangeAccessForApplicationTokens).not.toHaveBeenCalled()
      expect(readStoredSessions(storage)?.[FQDN]?.['user-1']?.identity.refreshToken).toBe('refresh-v2')
    })
  })
})
