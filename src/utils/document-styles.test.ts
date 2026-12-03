// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { setDocumentStyles } from './document-styles';

const sheet = () => new CSSStyleSheet();

describe('document stylesheets', () => {
  it('keeps the accent colour above the theme whichever is set last', () => {
    const foreign = sheet();
    document.adoptedStyleSheets = [foreign];
    const accent = sheet();
    const theme = sheet();

    setDocumentStyles('accent', accent);
    setDocumentStyles('theme', theme);

    expect(document.adoptedStyleSheets).toEqual([foreign, theme, accent]);
  });

  it('replaces and removes a slot without touching other sheets', () => {
    const foreign = sheet();
    const oldTheme = sheet();
    const newTheme = sheet();
    document.adoptedStyleSheets = [foreign];
    setDocumentStyles('theme', oldTheme);
    setDocumentStyles('accent', ':root { --primary: red; }');

    setDocumentStyles('theme', newTheme);
    setDocumentStyles('accent', undefined);

    expect(document.adoptedStyleSheets).toEqual([foreign, newTheme]);
  });
});
