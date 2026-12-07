const isExpectedAbort = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === 'AbortError' ||
    (error.name === 'InvalidStateError' &&
      error.message.includes('Document hidden')));

export const startViewTransition = (
  callback: () => void | Promise<void>,
  types?: string[],
) => {
  if (document.hidden) return callback();

  const transition = document.startViewTransition({ update: callback, types });
  const reportedErrors = new Set<unknown>();
  const handleError = (error: unknown) => {
    if (reportedErrors.has(error) || isExpectedAbort(error)) return;
    reportedErrors.add(error);
    console.error('View transition failed:', error);
  };
  void transition.ready.catch(handleError);
  void transition.updateCallbackDone.catch(handleError);
  void transition.finished.catch(handleError);
};
