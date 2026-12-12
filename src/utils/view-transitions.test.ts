import { afterEach, describe, expect, it, vi } from 'vitest';
import { startViewTransition } from './view-transitions';

describe('view transitions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('runs the update callback without a transition when the document is hidden', () => {
    const nativeStartViewTransition = vi.fn();
    vi.stubGlobal('document', {
      hidden: true,
      startViewTransition: nativeStartViewTransition,
    });
    const update = vi.fn();

    startViewTransition(update);

    expect(update).toHaveBeenCalledOnce();
    expect(nativeStartViewTransition).not.toHaveBeenCalled();
  });

  it('passes the transition types along', () => {
    const nativeStartViewTransition = vi.fn(() => ({
      ready: Promise.resolve(),
      updateCallbackDone: Promise.resolve(),
      finished: Promise.resolve(),
    }));
    vi.stubGlobal('document', {
      hidden: false,
      startViewTransition: nativeStartViewTransition,
    });
    const update = vi.fn();

    startViewTransition(update, ['theme']);

    expect(nativeStartViewTransition).toHaveBeenCalledWith({
      update,
      types: ['theme'],
    });
  });

  it('ignores the abort from a superseded transition', async () => {
    let rejectFinished!: (error: DOMException) => void;
    const finished = new Promise<void>((_, reject) => {
      rejectFinished = reject;
    });
    vi.stubGlobal('document', {
      hidden: false,
      startViewTransition: vi.fn(() => ({
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
        finished,
      })),
    });
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});

    startViewTransition(() => {});
    rejectFinished(new DOMException('Transition was skipped', 'AbortError'));
    await Promise.resolve();

    expect(logError).not.toHaveBeenCalled();
  });

  it('handles a transition aborted because the document became hidden', async () => {
    let rejectReady!: (error: DOMException) => void;
    const ready = new Promise<void>((_, reject) => {
      rejectReady = reject;
    });
    const documentStub = {
      hidden: false,
      startViewTransition: vi.fn(() => ({
        ready,
        updateCallbackDone: Promise.resolve(),
        finished: Promise.resolve(),
      })),
    };
    vi.stubGlobal('document', documentStub);
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});

    startViewTransition(() => {});
    documentStub.hidden = true;
    rejectReady(
      new DOMException(
        'Transition was aborted because of invalid state. Document hidden',
        'InvalidStateError',
      ),
    );
    await Promise.resolve();

    expect(logError).not.toHaveBeenCalled();
  });

  it('reports non-abort transition errors', async () => {
    let rejectFinished!: (error: Error) => void;
    const finished = new Promise<void>((_, reject) => {
      rejectFinished = reject;
    });
    const documentStub = {
      hidden: false,
      startViewTransition: vi.fn(() => ({
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
        finished,
      })),
    };
    vi.stubGlobal('document', documentStub);
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('Transition failed');

    startViewTransition(() => {});
    documentStub.hidden = true;
    rejectFinished(error);
    await Promise.resolve();

    expect(logError).toHaveBeenCalledWith('View transition failed:', error);
  });

  it('calls done once the transition has finished, or was skipped', async () => {
    let rejectFinished!: (error: DOMException) => void;
    const finished = new Promise<void>((_, reject) => {
      rejectFinished = reject;
    });
    vi.stubGlobal('document', {
      hidden: false,
      startViewTransition: vi.fn(() => ({
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
        finished,
      })),
    });
    const done = vi.fn();

    startViewTransition(() => {}, undefined, done);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();

    rejectFinished(new DOMException('Transition was skipped', 'AbortError'));
    await vi.waitFor(() => expect(done).toHaveBeenCalledOnce());
  });

  it('calls done after the update when the document is hidden', async () => {
    vi.stubGlobal('document', { hidden: true, startViewTransition: vi.fn() });
    const done = vi.fn();

    startViewTransition(async () => {}, undefined, done);

    await vi.waitFor(() => expect(done).toHaveBeenCalledOnce());
  });
});
