/**
 * Dev server only: show the scan progress in the header bar without a scan on
 * the server, to work on its look and feel. In the browser console:
 *
 * - `fakeScan(42)`: the progress ring at 42%.
 * - `fakeScan()`: a scan without a percentage, the spinner.
 * - `fakeScan('run')`: a scan from 0 to 100% in 10 seconds, then done;
 *   `fakeScan('run', 30)` takes 30 seconds.
 * - `fakeScan(false)`: done, the ring goes away.
 *
 * It only changes what the header bar shows: the app is not told that a scan
 * finished, so the collection is not reloaded. Production builds leave all of
 * this out.
 */

/** What the header bar shows: a percentage, no percentage, or nothing. */
export type ScanPreview = number | undefined | false;

const TICK = 250;

/** Adds `window.fakeScan`. Returns a function that removes it again. */
export function initScanPreview(show: (progress: ScanPreview) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stopRun = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const run = (seconds: number) => {
    const steps = Math.max(1, Math.round((seconds * 1000) / TICK));
    let step = 0;
    const tick = () => {
      if (step > steps) {
        timer = undefined;
        show(false);
        return;
      }
      show(Math.round((step / steps) * 100));
      step++;
      timer = setTimeout(tick, TICK);
    };
    tick();
  };

  const fakeScan = (progress?: number | false | 'run', seconds = 10) => {
    stopRun();
    if (progress === 'run') {
      run(Number(seconds) > 0 ? Number(seconds) : 10);
    } else if (progress === false || progress === undefined) {
      show(progress);
    } else if (typeof progress === 'number' && Number.isFinite(progress)) {
      show(Math.min(100, Math.max(0, Math.round(progress))));
    } else {
      console.warn(
        "fakeScan: use a percentage, nothing, 'run' (and seconds) or false",
      );
    }
  };

  Object.assign(window, { fakeScan });
  return () => {
    stopRun();
    Reflect.deleteProperty(window, 'fakeScan');
  };
}
