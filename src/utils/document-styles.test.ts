// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { setDocumentStyles } from './document-styles';

const sheet = () => new CSSStyleSheet();

describe('document stylesheets', () => {
  it('puts the accent colour above the sheets already there', () => {
    const foreign = sheet();
    document.adoptedStyleSheets = [foreign];
    const accent = sheet();

    setDocumentStyles('accent', accent);

    expect(document.adoptedStyleSheets).toEqual([foreign, accent]);
  });

  it('replaces and removes the accent without touching other sheets', () => {
    const foreign = sheet();
    const later = sheet();
    document.adoptedStyleSheets = [foreign];
    setDocumentStyles('accent', ':root { --primary: red; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, later];

    setDocumentStyles('accent', ':root { --primary: blue; }');
    expect(document.adoptedStyleSheets).toHaveLength(3);
    expect(document.adoptedStyleSheets.at(-1)?.cssRules[0].cssText).toContain(
      'blue',
    );

    setDocumentStyles('accent', undefined);
    expect(document.adoptedStyleSheets).toEqual([foreign, later]);
  });
});
