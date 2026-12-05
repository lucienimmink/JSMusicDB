import { describe, expect, it } from 'vitest';
import { formatClock, formatDuration } from './time';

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

describe('formatDuration', () => {
  it('formats days, hours and minutes, leaving out zero units', () => {
    expect(formatDuration(93_900_000)).toBe('1 day, 2 hrs, 5 mins');
    expect(formatDuration(2_520_000)).toBe('42 mins');
    expect(formatDuration(259_200_000)).toBe('3 days');
  });

  it('gives an empty string for less than a minute', () => {
    expect(formatDuration(59_999)).toBe('');
    expect(formatDuration(0)).toBe('');
  });
});
