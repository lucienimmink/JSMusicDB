import { afterEach, describe, expect, it, vi } from 'vitest';
import { preloadWhenIdle } from './idle-preload';

describe('preloadWhenIdle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('runs each loader in its own idle callback, one after another', async () => {
    const idle: Array<() => void> = [];
    vi.stubGlobal('requestIdleCallback', (callback: () => void) =>
      idle.push(callback),
    );
    vi.stubGlobal('navigator', {});
    const calls: string[] = [];
    let finishFirst!: () => void;
    const first = vi.fn(
      () =>
        new Promise<void>(resolve => {
          calls.push('first');
          finishFirst = resolve;
        }),
    );
    const second = vi.fn(() => calls.push('second'));

    const done = preloadWhenIdle([first, second]);
    await Promise.resolve();
    expect(calls).toEqual([]);

    idle.shift()!();
    await vi.waitFor(() => expect(calls).toEqual(['first']));
    expect(idle).toHaveLength(0);

    finishFirst();
    await vi.waitFor(() => expect(idle).toHaveLength(1));
    idle.shift()!();
    await done;
    expect(calls).toEqual(['first', 'second']);
  });

  it('stops after a loader fails', async () => {
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => callback());
    vi.stubGlobal('navigator', {});
    const second = vi.fn();

    await preloadWhenIdle([() => Promise.reject(new Error('offline')), second]);

    expect(second).not.toHaveBeenCalled();
  });

  it('skips preloading when the user asks to save data', async () => {
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => callback());
    vi.stubGlobal('navigator', { connection: { saveData: true } });
    const loader = vi.fn();

    await preloadWhenIdle([loader]);

    expect(loader).not.toHaveBeenCalled();
  });
});
