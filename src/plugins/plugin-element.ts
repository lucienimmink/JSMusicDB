import { LitElement as Base, type CSSResultOrNative } from 'lit';
import { copySheet } from '../utils/window-styles';

/**
 * Lit's own element, which also keeps its styles in a window of its own
 * (`host.floatingWindow`): the browser does not let a document use the
 * stylesheets of another, so there it gets copies.
 */
export class LitElement extends Base {
  private copyStyles(root: ShadowRoot) {
    const view = this.ownerDocument.defaultView as
      (Window & typeof globalThis) | null;
    if (!view) return;
    const styles = (this.constructor as typeof Base)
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
      this.attachShadow((this.constructor as typeof Base).shadowRootOptions);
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
