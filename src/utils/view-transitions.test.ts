import { afterEach, describe, expect, it, vi } from 'vitest';
import { startViewTransition } from './view-transitions';

describe('view transitions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('runs the update callback when view transitions are unavailable', () => {
    vi.stubGlobal('document', {});
    const update = vi.fn();

    startViewTransition(update);

    expect(update).toHaveBeenCalledOnce();
  });

  it('ignores the abort from a superseded transition', async () => {
    let rejectFinished!: (error: DOMException) => void;
    const finished = new Promise<void>((_, reject) => {
      rejectFinished = reject;
    });
    vi.stubGlobal('document', {
      startViewTransition: vi.fn(() => ({ finished })),
    });
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});

    startViewTransition(() => {});
    rejectFinished(new DOMException('Transition was skipped', 'AbortError'));
    await Promise.resolve();

    expect(logError).not.toHaveBeenCalled();
  });

  it('reports non-abort transition errors', async () => {
    let rejectFinished!: (error: Error) => void;
    const finished = new Promise<void>((_, reject) => {
      rejectFinished = reject;
    });
    vi.stubGlobal('document', {
      startViewTransition: vi.fn(() => ({ finished })),
    });
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('Transition failed');

    startViewTransition(() => {});
    rejectFinished(error);
    await Promise.resolve();

    expect(logError).toHaveBeenCalledWith('View transition failed:', error);
  });
});
