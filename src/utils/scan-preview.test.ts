// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initScanPreview, type ScanPreview } from './scan-preview';

type FakeScan = (
  progress?: number | false | 'run' | string,
  seconds?: number,
) => void;
const fakeScan: FakeScan = (...args) =>
  (window as unknown as { fakeScan: FakeScan }).fakeScan(...args);

describe('scan preview', () => {
  let stop: (() => void) | undefined;
  afterEach(() => {
    stop?.();
    vi.useRealTimers();
  });
  const start = () => {
    const shown: ScanPreview[] = [];
    stop = initScanPreview(progress => shown.push(progress));
    return shown;
  };

  it('shows a percentage, a scan without one, or nothing', () => {
    const shown = start();
    fakeScan(42);
    fakeScan();
    fakeScan(false);
    fakeScan(140);
    fakeScan(12.6);
    expect(shown).toEqual([42, undefined, false, 100, 13]);
  });

  it('runs a scan from 0 to 100% and then ends it', () => {
    vi.useFakeTimers();
    const shown = start();
    fakeScan('run', 1);
    vi.advanceTimersByTime(2000);
    expect(shown[0]).toBe(0);
    expect(shown.at(-2)).toBe(100);
    expect(shown.at(-1)).toBe(false);
    // rising all the way
    const numbers = shown.filter(value => typeof value === 'number');
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });

  it('stops a run when called again', () => {
    vi.useFakeTimers();
    const shown = start();
    fakeScan('run', 10);
    fakeScan(50);
    vi.advanceTimersByTime(5000);
    expect(shown).toEqual([0, 50]);
  });

  it('warns about anything else', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const shown = start();
    fakeScan('soon');
    expect(shown).toEqual([]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('cleans up', () => {
    start();
    stop?.();
    stop = undefined;
    expect('fakeScan' in window).toBe(false);
  });
});
