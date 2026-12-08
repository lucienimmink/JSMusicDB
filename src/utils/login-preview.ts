/**
 * Dev server only: show a sign-in screen on top of the app without signing
 * out, to work on its look and feel. Call `toggleLogin()` or
 * `toggleLogin('lastfm')` in the browser console; pass `false` as the second
 * argument to hide the preview banner, for example
 * `toggleLogin('mp3stream', false)`. Production builds leave all of this out.
 */
export type LoginPreview = 'mp3stream' | 'lastfm';

export function isLoginPreview(value: unknown): value is LoginPreview {
  return value === 'mp3stream' || value === 'lastfm';
}

/** What `toggleLogin(kind)` shows: `kind`, or nothing if it already shows. */
export function toggledLoginPreview(
  current: LoginPreview | null,
  kind: LoginPreview,
): LoginPreview | null {
  return current === kind ? null : kind;
}

/** Fired by a previewed sign-in screen to close itself. */
export const CLOSE_LOGIN_PREVIEW = 'close-login-preview';

/**
 * Adds `window.toggleLogin`. Returns a function that removes it again.
 */
export function initLoginPreview(
  get: () => LoginPreview | null,
  set: (preview: LoginPreview | null, showBanner: boolean) => void,
): () => void {
  const toggleLogin = (kind: LoginPreview = 'mp3stream', showBanner = true) => {
    if (!isLoginPreview(kind)) {
      console.warn(`toggleLogin: use 'mp3stream' or 'lastfm'`);
      return;
    }
    set(toggledLoginPreview(get(), kind), showBanner !== false);
  };
  Object.assign(window, { toggleLogin });
  return () => {
    Reflect.deleteProperty(window, 'toggleLogin');
  };
}
