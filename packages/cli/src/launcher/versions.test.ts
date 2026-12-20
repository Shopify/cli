import {compareVersions, isReleaseVersion, majorVersion, satisfiesComparatorSets} from './versions.js'
import {describe, expect, test} from 'vitest'

describe('isReleaseVersion', () => {
  test.each(['5.4.1', '0.0.0', '10.20.30'])('accepts %s', (version) => {
    expect(isReleaseVersion(version)).toBe(true)
  })

  test.each([
    '5.4.1-nightly',
    '0.0.0-nightly-20261215',
    '5.4',
    'v5.4.1',
    '05.4.1',
    '5.4.1/../../evil',
    '../5.4.1',
    '5.4.1 ',
    '',
    undefined,
    5,
  ])('rejects %s', (version) => {
    expect(isReleaseVersion(version)).toBe(false)
  })
})

describe('majorVersion', () => {
  test('returns the major version', () => {
    expect(majorVersion('5.4.1')).toBe(5)
    expect(majorVersion('12.0.0')).toBe(12)
  })
})

describe('compareVersions', () => {
  test.each([
    ['5.4.1', '5.4.0', 1],
    ['5.4.0', '5.4.1', -1],
    ['5.10.0', '5.9.9', 1],
    ['10.0.0', '9.99.99', 1],
    ['5.4.1', '5.4.1', 0],
    ['23.0.0-0', '23.0.0', -1],
    ['23.0.0', '23.0.0-0', 1],
    ['22.99.0', '23.0.0-0', -1],
    ['1.0.0-alpha', '1.0.0-alpha.1', -1],
    ['1.0.0-alpha.1', '1.0.0-alpha.beta', -1],
    ['1.0.0-alpha.beta', '1.0.0-beta', -1],
    ['1.0.0-beta.2', '1.0.0-beta.11', -1],
    ['1.0.0-beta.11', '1.0.0-rc.1', -1],
    ['1.0.0-rc.1', '1.0.0', -1],
    ['1.0.0+build.5', '1.0.0', 0],
  ])('compares %s with %s', (left, right, sign) => {
    expect(Math.sign(compareVersions(left, right))).toBe(sign)
  })

  test('throws for a value that is not a version', () => {
    expect(() => compareVersions('latest', '1.0.0')).toThrow('Invalid version: latest')
  })
})

describe('satisfiesComparatorSets', () => {
  // `^22.20.0 || >=24.5.0`, as semver expands it.
  const nodeRange: [string, string][][] = [
    [
      ['>=', '22.20.0'],
      ['<', '23.0.0-0'],
    ],
    [['>=', '24.5.0']],
  ]

  test.each([
    ['22.20.0', true],
    ['22.21.3', true],
    ['22.19.9', false],
    ['23.0.0', false],
    ['24.4.9', false],
    ['24.5.0', true],
    ['26.12.1', true],
  ])('Node %s is in ^22.20.0 || >=24.5.0: %s', (version, expected) => {
    expect(satisfiesComparatorSets(version, nodeRange)).toBe(expected)
  })

  test.each([
    ['', '22.20.0', '22.20.0', true],
    ['=', '22.20.0', '22.20.1', false],
    ['>', '22.20.0', '22.20.0', false],
    ['<=', '22.20.0', '22.20.0', true],
  ])('applies the %s operator', (operator, comparedVersion, version, expected) => {
    expect(satisfiesComparatorSets(version, [[[operator, comparedVersion]]])).toBe(expected)
  })

  test('accepts any version for a set without comparators', () => {
    expect(satisfiesComparatorSets('22.0.0', [[]])).toBe(true)
  })

  test('rejects an unknown operator or an invalid version', () => {
    expect(satisfiesComparatorSets('22.20.0', [[['~', '22.0.0']]])).toBe(false)
    expect(satisfiesComparatorSets('22.20.0', [[['>=', 'twenty-two']]])).toBe(false)
  })

  test('rejects every version when there are no sets', () => {
    expect(satisfiesComparatorSets('22.20.0', [])).toBe(false)
  })
})
