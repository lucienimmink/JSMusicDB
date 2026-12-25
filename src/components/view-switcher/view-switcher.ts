import { toAddress } from '../../utils/base-path';
import { html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import viewSwitcher from '../../styles/view-switcher';
import { VIEWS, type ViewId } from '../../utils/views';
import { albumsIcon } from '../icons/albums';
import { artistsIcon } from '../icons/artists';
import { browseIcon } from '../icons/browse';
import { homeIcon } from '../icons/home';
import { playlistsIcon } from '../icons/playlists';
import { pluginIcon } from '../icons/plugin';

const ICONS: Record<ViewId, unknown> = {
  home: homeIcon,
  browse: browseIcon,
  artists: artistsIcon,
  albums: albumsIcon,
  playlists: playlistsIcon,
  plugins: pluginIcon,
};

/**
 * AdwViewSwitcher, the app's views as tabs. In the header bar (the default)
 * each tab has its icon and label side by side; with `bar`, it is
 * AdwViewSwitcherBar at the bottom of a phone's screen, icon above label.
 * A tab goes back to where its view was left, as `routes` remembers it.
 * With `columns` (Browse with columns on), wide screens show Browse in
 * place of Artists and Albums; narrower ones, where the column browser does
 * not fit, keep those two. With `plugins`, while an enabled plugin has a
 * page, it has a Plugins tab too.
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
  /** Whether to show the Plugins view: an enabled plugin has a page. */
  @property({ type: Boolean })
  plugins = false;
  /** The last page of each view, to go back to. */
  @property({ attribute: false })
  routes: Partial<Record<ViewId, string>> = {};

  static styles = [viewSwitcher];

  render() {
    return html`<nav aria-label="Views">
      <ul>
        ${VIEWS.filter(({ id }) => id !== 'plugins' || this.plugins).map(
          ({ id, title, href }) => {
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
                href=${toAddress(path)}
                aria-current=${current ? (this.top ? 'page' : 'true') : nothing}
              >
                <span class="icon" aria-hidden="true">${ICONS[id]}</span>
                <span class="label">${title}</span>
              </a>
            </li>`;
          },
        )}
      </ul>
    </nav>`;
  }
}
