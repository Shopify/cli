import {EVENT_COLLECTOR_ANALYTICS_DEFAULT, eventCollectorAnalyticsEnabled} from './opt-in.js'
import {describe, expect, test} from 'vitest'

describe('eventCollectorAnalyticsEnabled', () => {
  test('is off by default', () => {
    expect(EVENT_COLLECTOR_ANALYTICS_DEFAULT).toBe(false)
    expect(eventCollectorAnalyticsEnabled({})).toBe(false)
  })

  test.each([
    ['unset', false, false, undefined],
    ['unset', true, true, undefined],
    ['empty', false, false, ''],
    ['empty', true, true, ''],
    ['1', false, true, '1'],
    ['1', true, true, '1'],
    ['0', false, false, '0'],
    ['0', true, false, '0'],
    ['false', true, false, 'false'],
    ['True', true, false, 'True'],
    ['on', true, false, 'on'],
    ['off', true, false, 'off'],
    ['no', true, false, 'no'],
    ["' 1'", true, false, ' 1'],
  ])('with the variable %s and the default %s, is %s', (_, defaultValue, expected, value) => {
    const env = value === undefined ? {} : {SHOPIFY_CLI_EVENT_COLLECTOR_ANALYTICS: value}
    expect(eventCollectorAnalyticsEnabled(env, defaultValue)).toBe(expected)
  })
})
