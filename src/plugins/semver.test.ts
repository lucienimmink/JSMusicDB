import { describe, expect, it } from 'vitest';
import { isNewer, satisfies } from './semver';

describe('satisfies', () => {
  it.each([
    ['4.7.0', '^4.6', true],
    ['4.6.0', '^4.6', true],
    ['5.0.0', '^4.6', false],
    ['4.5.9', '^4.6', false],
    ['0.3.4', '^0.3', true],
    ['0.4.0', '^0.3', false],
    ['4.6.3', '~4.6.1', true],
    ['4.7.0', '~4.6.1', false],
    ['4.7.0', '>=4.6 <5', true],
    ['5.0.0', '>=4.6 <5', false],
    ['4.7.0', '>= 4.6', true],
    ['4.7.0', '4.x', true],
    ['5.1.0', '4.x', false],
    ['4.7.0', '4.7.0', true],
    ['4.7.1', '4.7.0', false],
    ['4.7.1', '4.7', true],
    ['9.9.9', '*', true],
    ['4.7.0', '^3 || ^4', true],
    ['4.7.0', '>4.6', true],
    ['4.6.5', '>4.6', false],
    ['4.6.5', '<=4.6', true],
    ['4.7.0', '<=4.6', false],
  ])('%s in %s: %s', (version, range, expected) => {
    expect(satisfies(version, range)).toBe(expected);
  });

  it('matches nothing for an invalid range', () => {
    expect(satisfies('4.7.0', 'latest')).toBe(false);
    expect(satisfies('4.7.0', '')).toBe(false);
  });
});

describe('isNewer', () => {
  it.each([
    ['1.0.1', '1.0.0', true],
    ['1.10.0', '1.9.0', true],
    ['1.0.0', '1.0.0', false],
    ['1.0.0', '1.0.1', false],
    ['1.0.0', '1.0.0-beta.1', true],
    ['1.0.0-beta.1', '1.0.0', false],
    ['1.0.0-beta.10', '1.0.0-beta.9', true],
    ['1.0.0+2', '1.0.0+1', false],
    ['new', '1.0.0', false],
  ])('%s over %s: %s', (version, other, expected) => {
    expect(isNewer(version, other)).toBe(expected);
  });
});
