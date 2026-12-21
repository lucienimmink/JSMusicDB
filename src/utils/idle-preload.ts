type Loader = () => unknown;

/**
 * Resolves once the browser is idle, or after `timeout` ms at most. Without
 * requestIdleCallback (Safari), after a second.
 */
export const whenIdle = (timeout?: number) =>
  new Promise<void>(resolve => {
    if ('requestIdleCallback' in globalThis) {
      requestIdleCallback(() => resolve(), timeout ? { timeout } : undefined);
    } else {
      setTimeout(resolve, 1000);
    }
  });

const prefersSavingData = () =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    ?.saveData === true;

export const preloadWhenIdle = async (loaders: Loader[]) => {
  if (prefersSavingData()) return;
  for (const load of loaders) {
    await whenIdle();
    try {
      await load();
    } catch {
      return;
    }
  }
};
