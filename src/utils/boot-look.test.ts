// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { dropBootSkin, saveBootLook } from './boot-look';

describe('the look the app starts with', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the theme and the skin, each when it changes', () => {
    saveBootLook({ theme: 'dark' });
    saveBootLook({ skin: ':root { --radius-large: 0px; }' });
    saveBootLook({ theme: 'light' });
    expect(JSON.parse(localStorage.getItem('look')!)).toEqual({
      theme: 'light',
      skin: ':root { --radius-large: 0px; }',
    });
  });

  it('lets go of the skin it started with, and of no other sheet', () => {
    const other = new CSSStyleSheet();
    window.bootSkin = new CSSStyleSheet();
    document.adoptedStyleSheets = [window.bootSkin, other];
    dropBootSkin();
    expect(document.adoptedStyleSheets).toEqual([other]);
    expect(window.bootSkin).toBeUndefined();
    dropBootSkin();
    expect(document.adoptedStyleSheets).toEqual([other]);
  });
});
