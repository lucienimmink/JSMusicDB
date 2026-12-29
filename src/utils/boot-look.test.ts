// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { dropBootSkin } from './boot-look';

describe('the look the app starts with', () => {
  it('lets go of the skin it started with, and of no other sheet', () => {
    const other = new CSSStyleSheet();
    window.bootSkin = new CSSStyleSheet();
    document.adoptedStyleSheets = [window.bootSkin, other];
    dropBootSkin();
    expect(document.adoptedStyleSheets).toEqual([other]);
    expect(window.bootSkin).toBeNull();
    dropBootSkin();
    expect(document.adoptedStyleSheets).toEqual([other]);
  });
});
