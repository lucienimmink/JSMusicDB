import { html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { navigationContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import viewSwitcher from '../../styles/view-switcher';
import { VIEWS, type ViewId } from '../../utils/views';
import { albumsIcon } from '../icons/albums';
import { artistsIcon } from '../icons/artists';
import { browseIcon } from '../icons/browse';
import { homeIcon } from '../icons/home';
import { playlistsIcon } from '../icons/playlists';

const ICONS: Record<ViewId, unknown> = {
  home: homeIcon,
  browse: browseIcon,
  artists: artistsIcon,
  albums: albumsIcon,
  playlists: playlistsIcon,
};

/**
 * AdwViewSwitcher, the app's views as tabs. In the header bar (the default)
 * each tab has its icon and label side by side; with `bar`, it is
 * AdwViewSwitcherBar at the bottom of a phone's screen, icon above label.
 * A tab goes back to where its view was left, as `routes` remembers it.
 * With `columns` (Browse with columns on), wide screens show Browse in
 * place of Artists and Albums; narrower ones, where the column browser does
 * not fit, keep those two.
 */
@customElement('view-switcher')
export class ViewSwitcher extends LitElement {
  /** The view to mark as current. */
  @property()
  view: ViewId | '' = '';
  /** Whether the page shown is the view itself, not a page pushed onto it. */
  @property({ type: Boolean })
  top = true;
  @property({ type: Boolean, reflect: true })
  bar = false;
  @property({ type: Boolean, reflect: true })
  columns = false;
  /** The last page of each view, to go back to. */
  @property({ attribute: false })
  routes: Partial<Record<ViewId, string>> = {};

  private readonly navigation = new ServiceConsumer(this, navigationContext);

  static get styles() {
    return [viewSwitcher];
  }

  private _go(e: MouseEvent, path: string) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (path !== location.pathname) history.pushState({ path }, '', path);
    this.navigation.value?.navigate(path);
  }

  render() {
    return html`<nav aria-label="Views">
      <ul>
        ${VIEWS.map(({ id, title, href }) => {
          const current = id === this.view;
          // back to the view's own page, as it was left
          const path = this.routes[id] ?? href;
          const kind =
            id === 'browse'
              ? 'browse'
              : id === 'artists' || id === 'albums'
                ? 'browsable'
                : '';
          return html`<li class=${kind}>
            <a
              href=${path}
              aria-current=${current ? (this.top ? 'page' : 'true') : nothing}
              @click=${(e: MouseEvent) => this._go(e, path)}
            >
              <span class="icon" aria-hidden="true">${ICONS[id]}</span>
              <span class="label">${title}</span>
            </a>
          </li>`;
        })}
      </ul>
    </nav>`;
  }
}
