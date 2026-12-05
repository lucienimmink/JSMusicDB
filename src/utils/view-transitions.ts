/*
 * Starts a view transition around `callback`, or just runs it where view
 * transitions are unavailable. `types` name the transition for CSS
 * (`:active-view-transition-type(...)`); a browser without types support
 * runs the callback without a transition rather than animate it the
 * default way.
 */
export const startViewTransition = (
  callback: () => void | Promise<void>,
  types?: string[],
) => {
  const start = document.startViewTransition;
  if (typeof start !== 'function') return callback();
  if (document.hidden) return callback();
  if (types && !('types' in ViewTransition.prototype)) return callback();

  const transition = start.call(
    document,
    types ? { update: callback, types } : callback,
  );
  const reportedErrors = new Set<unknown>();
  const handleError = (error: unknown) => {
    if (reportedErrors.has(error)) {
      return;
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      (error.name === 'AbortError' ||
        (error.name === 'InvalidStateError' &&
          'message' in error &&
          typeof error.message === 'string' &&
          error.message.includes('Document hidden')))
    ) {
      return;
    }

    reportedErrors.add(error);
    console.error('View transition failed:', error);
  };
  void transition.ready.catch(handleError);
  void transition.updateCallbackDone.catch(handleError);
  void transition.finished.catch(handleError);
};
