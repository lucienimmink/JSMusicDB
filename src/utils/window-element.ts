import { LitElement, type CSSResultOrNative } from 'lit';
import { copySheet } from './window-styles';

/**
 * A LitElement that also keeps its styles in a window of its own
 * (`host.floatingWindow`): the browser does not let a document use the
 * stylesheets of another, so there it gets copies.
 */
export class WindowElement extends LitElement {
  private copyStyles(root: ShadowRoot) {
    const view = this.ownerDocument.defaultView as
      (Window & typeof globalThis) | null;
    if (!view) return;
    const styles = (this.constructor as typeof LitElement)
      .elementStyles as CSSResultOrNative[];
    root.adoptedStyleSheets = styles.map(style => {
      const sheet = 'styleSheet' in style ? style.styleSheet! : style;
      return view === window ? sheet : copySheet(sheet as CSSStyleSheet, view);
    }) as CSSStyleSheet[];
  }

  protected createRenderRoot(): HTMLElement | DocumentFragment {
    if (this.ownerDocument === document) return super.createRenderRoot();
    const root =
      this.shadowRoot ??
      this.attachShadow(
        (this.constructor as typeof LitElement).shadowRootOptions,
      );
    this.copyStyles(root);
    return root;
  }

  /** Moved to another document: the browser dropped its stylesheets. */
  adoptedCallback() {
    if (this.shadowRoot && this.renderRoot === this.shadowRoot) {
      this.copyStyles(this.shadowRoot);
    }
  }
}
