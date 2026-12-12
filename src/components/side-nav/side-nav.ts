import { LitElement, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import responsive from '../../styles/responsive';
import sideNav from '../../styles/side-nav';
import { navigationContext, settingsContext } from '../../services/contexts';
import type { MenuAction } from '../../services/navigation-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { getScrobbleCache, getSettingByName } from '../../utils/settings';
import { SwipeRecognizer } from '../../utils/swipe';
import { albumsIcon } from '../icons/albums.js';
import { artistsIcon } from '../icons/artists.js';
import { browseIcon } from '../icons/browse.js';
import { homeIcon } from '../icons/home.js';
import { lettersIcon } from '../icons/letters.js';
import { nowPlayingIcon } from '../icons/now-playing.js';
import { playlistsIcon } from '../icons/playlists.js';
import { scrobbleCacheIcon } from '../icons/scrobble-cache.js';
import { yearsIcon } from '../icons/years.js';
import './../app-link/app-link';
import '../main-menu/main-menu';
import forms from '../../styles/forms';

/** Wide enough for the sidebar to stay beside the page. */
const DOCKED = '(min-width: 1024px)';

/**
 * The app's sidebar, as libadwaita's AdwOverlaySplitView. On wide screens it
 * is docked beside the page (the default element). Otherwise, and on the
 * full-bleed now playing screen, the `full` element shows it as an overlay
 * that slides over the page: the header bar's sidebar button, an edge swipe
 * or a menu request opens it; a swipe back, a tap on the page or Escape
 * closes it. Its header bar holds the app's name and the main menu.
 */
@customElement('side-nav')
export class SideNav extends LitElement {
  @property()
  route: string;
  @property({ type: Boolean })
  full: boolean;
  @property({ type: Boolean })
  hasVisiblePlayer: boolean;
  @state()
  open: boolean;
  @state()
  hasScrobbleCache: boolean;
  /** The column browser has a menu entry only while its setting is on. */
  @state()
  private showBrowse = false;
  query: string;
  @state()
  private dragProgress: number | undefined;
  @query('.sidebar')
  private panel?: HTMLElement;
  private panelWidth = 300;
  private dragFrom = 0;
  private readonly menuSwipe = new SwipeRecognizer({
    accept: ({ axis, dx }) => {
      if (!this.full || this._docked || axis !== 'x') return false;
      if (!this.open && dx <= 0) return false;
      this.panelWidth = this.panel?.getBoundingClientRect().width || 300;
      this.dragFrom = this.open ? 1 : 0;
      return true;
    },
    move: ({ dx }) => {
      this.dragProgress = this._progress(dx);
    },
    end: ({ dx, vx }) => {
      const progress = this._progress(dx);
      const open = Math.abs(vx) >= 0.3 ? vx > 0 : progress >= 0.5;
      this.dragProgress = undefined;
      this._setOpen(open);
    },
    cancel: () => {
      this.dragProgress = undefined;
    },
  });
  private readonly navigation = new ServiceConsumer(
    this,
    navigationContext,
    (navigation, signal) => {
      navigation.on('menu-request', ({ action }) => this._handleEvent(action), {
        signal,
      });
    },
  );

  protected readonly settings = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      void getSettingByName('browseColumns').then(
        on => (this.showBrowse = !!on),
      );
      settings.on(
        'change',
        change => {
          if (change.setting === 'browseColumns')
            this.showBrowse = change.value;
        },
        { signal },
      );
    },
  );

  static get styles() {
    return [responsive, forms, sideNav];
  }
  constructor() {
    super();
    this.route = '';
    this.full = false;
    this.open = false;
    this.hasScrobbleCache = false;
    this.hasVisiblePlayer = false;
    this.query = '';
  }
  connectedCallback() {
    super.connectedCallback();
    for (const type of SwipeRecognizer.events) {
      window.addEventListener(type, this.menuSwipe);
    }
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    for (const type of SwipeRecognizer.events) {
      window.removeEventListener(type, this.menuSwipe);
    }
    window.removeEventListener('keydown', this._handleKeydown);
  }
  /** The docked sidebar is showing, so the overlay has nothing to add. */
  private get _docked() {
    return (
      this.route !== '/playing' &&
      typeof matchMedia === 'function' &&
      matchMedia(DOCKED).matches
    );
  }
  private _progress(dx: number) {
    return Math.min(1, Math.max(0, this.dragFrom + dx / this.panelWidth));
  }
  private _setOpen(open: boolean) {
    const opening = open && !this.open;
    this.open = open;
    this.navigation.value?.setScrollLocked(open);
    if (open) {
      window.addEventListener('keydown', this._handleKeydown);
    } else {
      window.removeEventListener('keydown', this._handleKeydown);
    }
    if (opening) {
      void this.updateComplete.then(() => this.panel?.focus());
    }
  }
  _getScrobbleCache = () => {
    getScrobbleCache().then((cachedTracks?: unknown[]) => {
      this.hasScrobbleCache = (cachedTracks?.length ?? 0) > 0;
    });
  };
  _handleEvent = (state: MenuAction) => {
    if (this.full) {
      this._setOpen(state === 'toggle' ? !this.open : state === 'open');
    }
  };
  /** Escape closes the overlay, unless it closes the main menu above it. */
  private _handleKeydown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const inPopover = e
      .composedPath()
      .some(el => el instanceof HTMLElement && el.matches(':popover-open'));
    if (!inPopover) this._setOpen(false);
  };
  /** Picking a destination closes the overlay. */
  private _handleListClick = (e: Event) => {
    if (!this.full) return;
    const link = e
      .composedPath()
      .some(el => el instanceof HTMLElement && el.localName === 'app-link');
    if (link) this._setOpen(false);
  };
  _search = (e: Event) => {
    e.preventDefault();
    this.query = this.shadowRoot?.querySelector('input')?.value || '';
    const path = `/search/${this.query}`;
    window.history.pushState({ path }, '', path);
    this._setOpen(false);
    this.navigation.value?.navigate(path);
  };
  private _item(
    href: string,
    label: string,
    icon: unknown,
    active: boolean,
    className = '',
  ) {
    return html`<li class="${className} ${active ? 'active' : ''}">
      <app-link
        href=${href}
        title=${label}
        current=${active ? 'page' : nothing}
        menu
        flex
        >${icon} <span>${label}</span></app-link
      >
    </li>`;
  }
  render() {
    const dragging = this.dragProgress !== undefined;
    const progress = styleMap(
      dragging ? { '--menu-progress': String(this.dragProgress) } : {},
    );
    const route = this.route;
    const state = `${this.open ? 'open' : ''} ${dragging ? 'dragging' : ''}`;
    return html`
      ${
        this.full
          ? html`<div
              class="scrim ${state}"
              style=${progress}
              @click=${() => this._setOpen(false)}
            ></div>`
          : nothing
      }
      <nav
        class="sidebar ${this.full ? 'overlay' : 'docked'} ${state} ${
          this.hasVisiblePlayer ? 'player' : ''
        }"
        style=${progress}
        aria-label="JSMusicDB"
        tabindex="-1"
        ?inert=${this.full && !this.open && !dragging}
      >
        <div class="sidebar-header">
          <span class="sidebar-title">JSMusicDB</span>
          <main-menu></main-menu>
        </div>
        <form role="search" @submit=${this._search}>
          <label for="search" class="sr-only">Search</label>
          <input
            type="search"
            placeholder="Search"
            id="search"
            name="query"
            .value=${this.query}
          />
        </form>
        <ul
          class=${this.showBrowse ? 'has-browse' : ''}
          @click=${this._handleListClick}
        >
          ${this._item('/', 'Home', homeIcon, route === '/')}
          ${
            this.full
              ? this._item(
                  '/letters',
                  'Letters',
                  lettersIcon,
                  route === '/letters',
                  'browsable',
                )
              : nothing
          }
          ${this._item(
            '/artists',
            'Artists',
            artistsIcon,
            route === '/artists',
            'browsable',
          )}
          ${
            this.showBrowse
              ? this._item(
                  '/browse',
                  'Browse',
                  browseIcon,
                  route.startsWith('/browse'),
                  'browse',
                )
              : nothing
          }
          ${this._item(
            '/albums',
            'Albums',
            albumsIcon,
            route === '/albums',
            'browsable',
          )}
          ${this._item(
            '/years',
            'Years',
            yearsIcon,
            route === '/years',
            'browsable',
          )}
          ${this._item(
            '/playlists/current',
            'Playlists',
            playlistsIcon,
            route.includes('/playlists'),
          )}
          ${this._item(
            '/playing',
            'Now playing',
            nowPlayingIcon,
            route === '/playing',
          )}
          ${
            this.hasScrobbleCache
              ? this._item(
                  '/scrobble-cache',
                  'Local scrobble cache',
                  scrobbleCacheIcon,
                  route === '/scrobble-cache',
                )
              : nothing
          }
        </ul>
      </nav>
    `;
  }
}
