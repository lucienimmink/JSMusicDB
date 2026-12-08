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
      stop = initLoginPreview(
        () => preview,
        value => (preview = value),
      );
      return () => preview;
    };
    const toggleLogin = (kind?: LoginPreview) =>
      (
        window as unknown as { toggleLogin: (k?: LoginPreview) => void }
      ).toggleLogin(kind);

    it('adds window.toggleLogin', () => {
      const current = start();
      toggleLogin();
      expect(current()).toBe('mp3stream');
      toggleLogin('lastfm');
      expect(current()).toBe('lastfm');
      toggleLogin('lastfm');
      expect(current()).toBeNull();
    });

    it('cleans up', () => {
      start();
      stop?.();
      stop = undefined;
      expect('toggleLogin' in window).toBe(false);
    });
  });
});
