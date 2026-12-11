import { html, LitElement, nothing } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { customElement, property } from 'lit/decorators.js';
import appLink from '../../styles/app-link';
import { navigationContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';

@customElement('app-link')
export default class Link extends LitElement {
  @property()
  href?: string;
  @property()
  title: string;
  @property({ type: Boolean })
  inline: boolean;
  @property({ type: Boolean })
  flex: boolean;
  @property({ type: Boolean })
  letter: boolean;
  @property({ type: Boolean })
  menu: boolean;
  @property({ type: Boolean })
  text: boolean;
  /** Passed to the link as aria-current, such as "page". */
  @property({ reflect: true })
  current?: string;
  static get styles() {
    return [appLink];
  }
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  constructor() {
    super();
    this.title = '';
    this.inline = false;
    this.flex = false;
    this.letter = false;
    this.menu = false;
    this.text = false;
  }
  render() {
    return html`
      <a
        title="${this.title || nothing}"
        href="${ifDefined(this.href)}"
        aria-current="${ifDefined(this.current)}"
        @click="${this.linkClick}"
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
  linkClick(event: Event) {
    event.preventDefault();
    window.history.pushState({ path: this.href }, '', this.href);
    if (this.href) this.navigation.value?.navigate(this.href);
    else window.scrollTo(0, 0);
  }
}
