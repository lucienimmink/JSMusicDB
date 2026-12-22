import { describe, expect, it } from 'vitest';
import { estimateRemaining, formatRemaining } from './estimate';

describe('estimating the time left', () => {
  it('goes by the pace since the first percentage seen', () => {
    // 40% to 50% in a minute: 50% left is five more
    expect(
      estimateRemaining({ progress: 40, at: 0 }, { progress: 50, at: 60_000 }),
    ).toBe(300_000);
  });

  it('waits until the work has run and moved a little', () => {
    expect(
      estimateRemaining({ progress: 10, at: 0 }, { progress: 20, at: 4_000 }),
    ).toBeUndefined();
    expect(
      estimateRemaining({ progress: 10, at: 0 }, { progress: 10, at: 60_000 }),
    ).toBeUndefined();
    expect(
      estimateRemaining({ progress: 10, at: 0 }, { progress: 100, at: 60_000 }),
    ).toBe(0);
  });

  it('rounds as far as an estimate deserves', () => {
    expect(formatRemaining(20_000)).toBe('Less than a minute left');
    expect(formatRemaining(60_000)).toBe('About 1 minute left');
    expect(formatRemaining(170_000)).toBe('About 3 minutes left');
    expect(formatRemaining(59 * 60_000)).toBe('About 59 minutes left');
    expect(formatRemaining(80 * 60_000)).toBe('About 1.5 hours left');
    expect(formatRemaining(130 * 60_000)).toBe('About 2 hours left');
  });
});
