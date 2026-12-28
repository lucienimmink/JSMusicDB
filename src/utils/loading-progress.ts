import type { ProgressLine } from '../components/progress-line/progress-line';

/**
 * Shows how far loading is, from 0 to 1, on the screen while the app starts
 * (index.html). Undefined when that isn't known: it has its spinner then.
 */
export const showLoadingProgress = (done: number | undefined) => {
  const bar = document.querySelector<ProgressLine>('.loader progress-line');
  if (!bar) return;
  bar.hidden = done === undefined;
  if (done === undefined) return;
  bar.value = done * 100;
  // only a slow first start needs it: it is not in the app's first download
  void import('../components/progress-line/progress-line').catch(
    () => undefined,
  );
};
