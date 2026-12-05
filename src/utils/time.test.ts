import { describe, expect, it } from 'vitest';
import { formatClock } from './time';

describe('formatClock', () => {
  it('formats times under an hour as mm:ss', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(161_000)).toBe('02:41');
    expect(formatClock(3_599_999)).toBe('59:59');
  });

  it('adds hours from one hour on', () => {
    expect(formatClock(3_600_000)).toBe('01:00:00');
    expect(formatClock(3_725_000)).toBe('01:02:05');
  });

  it('adds hours for every position when the duration is an hour or more', () => {
    expect(formatClock(161_000, 4_000_000)).toBe('00:02:41');
    expect(formatClock(161_000, 300_000)).toBe('02:41');
  });

  it('drops partial seconds and clamps negatives to zero', () => {
    expect(formatClock(59_999)).toBe('00:59');
    expect(formatClock(-500)).toBe('00:00');
  });
});
