import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRelativeTime } from './date';

const at = (text: string) => new Date(text).getTime();

describe('getRelativeTime', () => {
  const zone = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = 'Europe/Amsterdam';
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it.each([
    ['2026-12-19T21:00', '2026-12-19T00:01', 'today'],
    ['2026-12-19T00:05', '2026-12-18T23:55', 'yesterday'],
    ['2026-12-19T21:00', '2026-12-14T23:00', '5 days ago'],
    // the day before has 23 hours, and 25
    ['2026-03-30T09:00', '2026-03-29T12:00', 'yesterday'],
    ['2026-10-26T09:00', '2026-10-25T12:00', 'yesterday'],
    // a service whose clock is ahead
    ['2026-12-19T23:59', '2026-12-20T00:01', 'today'],
  ])('on %s, %s was %s', (now, then, expected) => {
    vi.setSystemTime(at(now));
    expect(getRelativeTime(at(then))).toBe(expected);
  });

  it('leaves today out when asked', () => {
    vi.setSystemTime(at('2026-12-19T21:00'));
    expect(getRelativeTime(at('2026-12-19T20:00'), { skipToday: true })).toBe(
      '',
    );
  });
});
