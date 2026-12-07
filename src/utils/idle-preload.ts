type Loader = () => unknown;

const whenIdle = () =>
  new Promise<void>(resolve => requestIdleCallback(() => resolve()));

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
