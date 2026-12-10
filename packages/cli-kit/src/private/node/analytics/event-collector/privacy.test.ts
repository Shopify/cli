import {credentialPseudonymId} from './privacy.js'
import {nonRandomUserId} from './test-helpers.js'
import {describe, expect, test, vi} from 'vitest'

vi.mock('../../../../public/node/http.js')

describe('credentialPseudonymId', () => {
  test('keeps the UUID-shaped prefix of a token-derived user ID', () => {
    expect(credentialPseudonymId(nonRandomUserId)).toBe('11111111-2222-3333-4444-555555555555')
  })

  test('is undefined for a user ID without a UUID-shaped prefix', () => {
    expect(credentialPseudonymId('unknown')).toBeUndefined()
  })
})
