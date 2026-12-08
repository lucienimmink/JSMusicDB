// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  initLoginPreview,
  type LoginPreview,
  toggledLoginPreview,
} from './login-preview';

describe('login preview', () => {
  it('toggles a preview on and off', () => {
    expect(toggledLoginPreview(null, 'lastfm')).toBe('lastfm');
    expect(toggledLoginPreview('lastfm', 'lastfm')).toBeNull();
    expect(toggledLoginPreview('mp3stream', 'lastfm')).toBe('lastfm');
  });

  describe('initLoginPreview', () => {
    let stop: (() => void) | undefined;
    afterEach(() => stop?.());

    const start = () => {
      let preview: LoginPreview | null = null;
      let banner = true;
      stop = initLoginPreview(
        () => preview,
        (value, showBanner) => {
          preview = value;
          banner = showBanner;
        },
      );
      return () => ({ preview, banner });
    };
    const toggleLogin = (kind?: LoginPreview, showBanner?: boolean) =>
      (
        window as unknown as {
          toggleLogin: (k?: LoginPreview, b?: boolean) => void;
        }
      ).toggleLogin(kind, showBanner);

    it('adds window.toggleLogin', () => {
      const current = start();
      toggleLogin();
      expect(current()).toEqual({ preview: 'mp3stream', banner: true });
      toggleLogin('lastfm');
      expect(current()).toEqual({ preview: 'lastfm', banner: true });
      toggleLogin('lastfm');
      expect(current().preview).toBeNull();
    });

    it('hides the banner when the second argument is false', () => {
      const current = start();
      toggleLogin('mp3stream', false);
      expect(current()).toEqual({ preview: 'mp3stream', banner: false });
      toggleLogin('mp3stream');
      toggleLogin('mp3stream');
      expect(current()).toEqual({ preview: 'mp3stream', banner: true });
    });

    it('cleans up', () => {
      start();
      stop?.();
      stop = undefined;
      expect('toggleLogin' in window).toBe(false);
    });
  });
});
