import { toAddress } from '../../utils/base-path';
import { html, LitElement, nothing } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { customElement, property } from 'lit/decorators.js';
import appLink from '../../styles/app-link';

/**
 * A link in the app's styles. A plain link: the app shell intercepts the
 * navigation (Navigation API), so Ctrl+click and the like work as anywhere.
 */
@customElement('app-link')
export default class Link extends LitElement {
  @property()
  href?: string;
  @property()
  title = '';
  @property({ type: Boolean })
  inline = false;
  @property({ type: Boolean })
  flex = false;
  @property({ type: Boolean })
  letter = false;
  @property({ type: Boolean })
  menu = false;
  @property({ type: Boolean })
  text = false;
  /** Passed to the link as aria-current, such as "page". */
  @property({ reflect: true })
  current?: string;
  static styles = [appLink];
  render() {
    return html`
      <a
        title="${this.title || nothing}"
        href="${ifDefined(this.href && toAddress(this.href))}"
        aria-current="${ifDefined(this.current)}"
        class="${this.inline ? 'inline ' : ''}${this.flex ? 'flex ' : ''}${
          this.letter ? 'letter ' : ''
        }
            ${this.menu ? 'menu ' : ''}${this.text ? 'text ' : ''}
          "
      >
        <span><slot></slot></span>
      </a>
    `;
  }
}
