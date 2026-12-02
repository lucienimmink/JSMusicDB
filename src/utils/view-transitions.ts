export const startViewTransition = (callback: () => void | Promise<void>) => {
  const start = document.startViewTransition;
  if (typeof start !== 'function') return callback();

  const transition = start.call(document, callback);
  void transition.finished.catch((error: unknown) => {
    if (
      typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      error.name === 'AbortError'
    ) {
      return;
    }
    console.error('View transition failed:', error);
  });
};
