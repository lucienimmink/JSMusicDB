const isExpectedAbort = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === 'AbortError' ||
    (error.name === 'InvalidStateError' &&
      error.message.includes('Document hidden')));

/**
 * Runs `callback` in a view transition, or straight away when the document
 * is hidden. `done` runs once it is over: the transition finished (or was
 * skipped), or the callback settled.
 */
export const startViewTransition = (
  callback: () => void | Promise<void>,
  types?: string[],
  done?: () => void,
) => {
  if (document.hidden) {
    const result = callback();
    if (done) void Promise.resolve(result).finally(done);
    return result;
  }

  const transition = document.startViewTransition({ update: callback, types });
  const reportedErrors = new Set<unknown>();
  const handleError = (error: unknown) => {
    if (reportedErrors.has(error) || isExpectedAbort(error)) return;
    reportedErrors.add(error);
    console.error('View transition failed:', error);
  };
  void transition.ready.catch(handleError);
  void transition.updateCallbackDone.catch(handleError);
  void transition.finished.catch(handleError).finally(() => done?.());
};
