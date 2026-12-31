import { runsAsApp } from './device';

/** The attribute on <html> while the installed app's window is not the one in
 *  use: a skin says what changes then, with --headerbar-inactive-…. */
export const INACTIVE = 'data-inactive';

const HAPTIC_MS = 10;

/**
 * What a system does around an app and a browser does not. An installed app's
 * window fades its header bar while another window is in use; a tab doesn't,
 * as the browser has a title bar of its own. And on a phone, with a skin that
 * has --haptics: 1, a switch can be felt.
 */
export const followSystemFeel = (signal: AbortSignal) => {
  const root = document.documentElement;
  const sync = () =>
    root.toggleAttribute(INACTIVE, runsAsApp() && !document.hasFocus());
  window.addEventListener('focus', sync, { signal });
  window.addEventListener('blur', sync, { signal });
  signal.addEventListener('abort', () => root.removeAttribute(INACTIVE));
  sync();

  window.addEventListener(
    'click',
    event => {
      const [target] = event.composedPath();
      if (
        (event as PointerEvent).pointerType === 'touch' &&
        target instanceof HTMLInputElement &&
        target.getAttribute('role') === 'switch' &&
        getComputedStyle(root).getPropertyValue('--haptics').trim() === '1'
      )
        navigator.vibrate?.(HAPTIC_MS);
    },
    { signal, passive: true },
  );
};
