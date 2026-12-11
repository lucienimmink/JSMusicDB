import { LitElement, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import responsive from '../../styles/responsive';
import sideNav from '../../styles/side-nav';
import updateBadge from '../../styles/update-badge';
import {
  navigationContext,
  settingsContext,
  updateContext,
} from '../../services/contexts';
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
import { settingsIcon } from '../icons/settings.js';
import { timesIcon } from '../icons/times.js';
import { yearsIcon } from '../icons/years.js';
import './../app-link/app-link';
import forms from '../../styles/forms';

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
  hasFocus: boolean;
  @state()
  hasScrobbleCache: boolean;
  @state()
  private updateAvailable = false;
  /** The column browser has a menu entry only while its setting is on. */
  @state()
  private showBrowse = false;
  query: string;
  @state()
  private dragProgress: number | undefined;
  @query('.slide-menu')
  private panel?: HTMLElement;
  private panelWidth = 300;
  private dragFrom = 0;
  private readonly menuSwipe = new SwipeRecognizer({
    accept: ({ axis, dx }) => {
      if (!this.full || axis !== 'x') return false;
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

  protected readonly updates = new ServiceConsumer(
    this,
    updateContext,
    (updates, signal) => {
      this.updateAvailable = updates.available;
      updates.on(
        'available-change',
        ({ available }) => (this.updateAvailable = available),
        { signal },
      );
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
    return [responsive, forms, sideNav, updateBadge];
  }
  constructor() {
    super();
    this.route = '';
    this.full = false;
    this.open = false;
    this.hasFocus = false;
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
    this.removeEventListener('click', this._handleDocumentClick);
  }
  private _progress(dx: number) {
    return Math.min(1, Math.max(0, this.dragFrom + dx / this.panelWidth));
  }
  private _setOpen(open: boolean) {
    this.open = open;
    this.navigation.value?.setScrollLocked(open);
    if (open) {
      this.addEventListener('click', this._handleDocumentClick);
    } else {
      this.removeEventListener('click', this._handleDocumentClick);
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
  _handleDocumentClick = (e: Event) => {
    const target = e.target as HTMLElement;
    if (target && !this.hasFocus) {
      this.navigation.value?.setScrollLocked(false);
      this.open = false;
    }
  };
  _handleClick = (e: Event) => {
    e.preventDefault();
    this.navigation.value?.setScrollLocked(false);
    this.open = false;
  };
  _search = (e: Event) => {
    e.preventDefault();
    this.query = this.shadowRoot?.querySelector('input')?.value || '';
    const path = `/search/${this.query}`;
    window.history.pushState({ path }, '', path);
    this.navigation.value?.setScrollLocked(false);
    this.navigation.value?.navigate(path);
  };
  render() {
    const dragging = this.dragProgress !== undefined;
    const progress = styleMap(
      dragging ? { '--menu-progress': String(this.dragProgress) } : {},
    );
    return html`
      <div
        class="${this.full ? 'full' : ''} ${this.open ? 'open' : ''} ${
          dragging ? 'dragging' : ''
        }"
        style=${progress}
      ></div>
      <div
        class="${this.full ? 'slide-menu' : ''} ${
          this.open ? 'open' : ''
        } ${this.hasVisiblePlayer ? 'player' : ''} ${
          dragging ? 'dragging' : ''
        }"
        style=${progress}
      >
        <ul class=${this.showBrowse ? 'has-browse' : ''}>
          ${
            this.full
              ? html`
                  <li class="title">
                    <h1>
                      <div>JSMusicDB</div>
                      <button
                        title="Close menu"
                        aria-label="Close menu"
                        @click=${(e: Event) => {
                          this._handleClick(e);
                        }}
                      >
                        ${timesIcon}
                      </button>
                    </h1>
                  </li>
                  <li>
                    <form
                      @submit=${(e: Event) => {
                        this._search(e);
                      }}
                    >
                      <label for="search" class="sr-only">Search:</label>
                      <input
                        type="search"
                        placeholder="Search for"
                        id="search"
                        name="query"
                        @focus="${() => {
                          this.hasFocus = true;
                        }}"
                        @blur="${() => {
                          this.hasFocus = false;
                        }}"
                        .value=${this.query}
                      />
                    </form>
                  </li>
                `
              : nothing
          }
          <li class="${this.route === '/' ? 'active' : ''}">
            <app-link href="/" title="Home" menu flex
              >${homeIcon} <span>Home</span></app-link
            >
          </li>
          ${
            this.full
              ? html`
                  <li
                    class="md-down browsable ${this.route === '/letters' ? 'active' : ''}"
                  >
                    <app-link href="/letters" title="Letters" menu flex
                      >${lettersIcon} <span>Letters</span></app-link
                    >
                  </li>
                `
              : nothing
          }
          <li class="browsable ${this.route === '/artists' ? 'active' : ''}">
            <app-link href="/artists" title="Artists" menu flex
              >${artistsIcon} <span>Artists</span></app-link
            >
          </li>
          ${
            this.showBrowse
              ? html`<li
                  class="browse ${
                    this.route.startsWith('/browse') ? 'active' : ''
                  }"
                >
                  <app-link href="/browse" title="Browse" menu flex
                    >${browseIcon} <span>Browse</span></app-link
                  >
                </li>`
              : nothing
          }
          <li class="browsable ${this.route === '/albums' ? 'active' : ''}">
            <app-link href="/albums" title="Albums" menu flex
              >${albumsIcon} <span>Albums</span></app-link
            >
          </li>
          <li class="browsable ${this.route === '/years' ? 'active' : ''}">
            <app-link href="/years" title="Years" menu flex
              >${yearsIcon} <span>Years</span></app-link
            >
          </li>
          <li class="${this.route.includes('/playlists') ? 'active' : ''}">
            <app-link href="/playlists/current" title="Playlists" menu flex
              >${playlistsIcon} <span>Playlists</span></app-link
            >
          </li>
          <li class="${this.route === '/playing' ? 'active' : ''}">
            <app-link href="/playing" title="Now playing" menu flex
              >${nowPlayingIcon} <span>Now playing</span></app-link
            >
          </li>
          ${
            this.hasScrobbleCache
              ? html`
                  <li
                    class="${this.route === '/scrobble-cache' ? 'active' : ''}"
                  >
                    <app-link
                      href="/scrobble-cache"
                      title="Local scrobble cache"
                      menu
                      flex
                      >${scrobbleCacheIcon}
                      <span>Local scrobble cache</span></app-link
                    >
                  </li>
                `
              : nothing
          }
          <li
            class="${
              this.route === '/settings' || this.route.startsWith('/settings/')
                ? 'active'
                : ''
            }"
          >
            <app-link
              href="/settings"
              title="${
                this.updateAvailable
                  ? 'Settings (update available)'
                  : 'Settings'
              }"
              menu
              flex
              ><span class="icon"
                >${settingsIcon}${
                  this.updateAvailable
                    ? html`<i
                        class="update-badge"
                        role="img"
                        aria-label="update available"
                      ></i>`
                    : nothing
                }</span
              >
              <span>Settings</span></app-link
            >
          </li>
        </ul>
      </div>
    `;
  }
}
