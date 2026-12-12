import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { navigationContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import mainMenu from '../../styles/main-menu';
import { ALBUMS_BY_YEAR } from '../../utils/views';
import { viewMoreIcon } from '../icons/view-more';
import { PopoverMenu } from './popover-menu';

const GROUPS = [
  { label: 'Group by name', path: '/albums' },
  { label: 'Group by year', path: ALBUMS_BY_YEAR },
] as const;

/**
 * The secondary menu of the Albums view (view-more-symbolic): how its albums
 * are grouped, by name or by year. Only this view has it.
 */
@customElement('albums-menu')
export class AlbumsMenu extends PopoverMenu {
  @property()
  route = '';

  private readonly navigation = new ServiceConsumer(this, navigationContext);

  static get styles() {
    return [mainMenu];
  }

  private _group(path: string) {
    this._close();
    if (path === this.route) return;
    history.replaceState({ path }, '', path);
    this.navigation.value?.navigate(path);
  }

  render() {
    return html`
      <button
        class="menu-button ${this.open ? 'open' : ''}"
        popovertarget="albums-menu"
        aria-haspopup="menu"
        @pointerdown=${() => (this.byPointer = true)}
        @keydown=${() => (this.byPointer = false)}
        aria-label="Albums menu"
        title="Albums menu"
      >
        ${viewMoreIcon}
      </button>
      <div
        id="albums-menu"
        popover
        role="menu"
        tabindex="-1"
        aria-label="Albums menu"
        @toggle=${this._onToggle}
        @keydown=${this._onKeydown}
      >
        ${GROUPS.map(
          ({ label, path }) =>
            html`<button
              role="menuitemradio"
              tabindex="-1"
              aria-checked=${path === this.route ? 'true' : 'false'}
              @click=${() => this._group(path)}
            >
              <span class="check" aria-hidden="true"></span>
              <span>${label}</span>
            </button>`,
        )}
      </div>
    `;
  }
}
