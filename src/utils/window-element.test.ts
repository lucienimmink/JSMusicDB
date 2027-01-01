// @vitest-environment happy-dom
import { Window as PageWindow } from 'happy-dom';
import { css, html } from 'lit';
import { describe, expect, it } from 'vitest';
import { WindowElement } from './window-element';

class Demo extends WindowElement {
  static styles = css`
    p {
      color: red;
    }
  `;
  render() {
    return html`<p>Hello</p>`;
  }
}
customElements.define('demo-element', Demo);

const text = (element: Demo) =>
  element
    .shadowRoot!.adoptedStyleSheets.flatMap(sheet => [...sheet.cssRules])
    .map(rule => rule.cssText)
    .join('');

describe('an element for other windows', () => {
  it("has Lit's own stylesheets on the page", async () => {
    const element = new Demo();
    document.body.append(element);
    await element.updateComplete;
    expect(element.shadowRoot!.adoptedStyleSheets).toEqual(
      [
        Demo.elementStyles.map(
          style => (style as typeof Demo.styles).styleSheet,
        ),
      ].flat(),
    );
  });

  it('gets copies that belong to another window', () => {
    const view = new PageWindow() as unknown as Window & typeof globalThis;
    const element = new Demo();
    view.document.body.append(element);
    // happy-dom does not call this, or run it there, by itself
    Object.defineProperty(element, 'ownerDocument', { value: view.document });
    element.connectedCallback();
    element.adoptedCallback();
    expect(text(element)).toContain('red');
    expect(element.shadowRoot!.adoptedStyleSheets[0]).toBeInstanceOf(
      view.CSSStyleSheet,
    );
  });
});
