import { LitElement, html, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import { provide } from '@lit/context';
import './components/album-art/album-art';
import './components/alerts/release-alert';
import './components/app-link/app-link';
import './components/header/header';
import './components/last-fm/login';
import './components/letter-nav/letter-nav';
import './components/loading-indicator/loading-indicator';
import './components/loading-indicator/progress-bar';
import './components/loading-indicator/progress-spinner';
import './components/mp3stream/login';
import './components/side-nav/side-nav';
import './components/track/track-info';
import musicdb, { refresh, updateAndRefresh } from './components/musicdb';
import './components/player/player';
import router from './routes';
import litMusicdb from './styles/lit-musicdb';
import { dark, light } from './styles/themes';
import { animateCSS, animationCSS } from './utils/animations';
import { getSK } from './utils/lastfm';
import { launchQueue } from './utils/launch-queue';
import { getJwt } from './utils/node-mp3stream';
import { setDocumentStyles } from './utils/document-styles';
import { startViewTransition } from './utils/view-transitions';
import { getSettingByName } from './utils/settings';
import { AlbumArtEvent } from './components/album/album-art-event';
import {
  addCustomCss,
  getDominantColorByURL,
  removeCustomCss,
} from './utils/colour';
import {
  OpenTrackInfoEvent,
  type TrackInfoModal,
} from './components/track/track-info';
import {
  libraryContext,
  navigationContext,
  playerContext,
  sessionContext,
  settingsContext,
} from './services/contexts';
import { LibraryService, libraryService } from './services/library-service';
import {
  NavigationService,
  navigationService,
} from './services/navigation-service';
import { PlayerService, playerService } from './services/player-service';
import { SessionService, sessionService } from './services/session-service';
import {
  SettingsService,
  settingsService,
  type SettingChange,
} from './services/settings-service';
import type { Routes } from '@lit-labs/router';

const systemDarkMode = window.matchMedia('(prefers-color-scheme: dark)');

@customElement('lit-musicdb')
export class LitMusicdb extends LitElement {
  @query('track-info-modal')
  private trackInfoModal!: TrackInfoModal | null;
  @query('.loading-wrapper')
  private loadingWrapper!: HTMLElement | null;
  @query('#outlet')
  private outlet!: HTMLElement | null;
  @provide({ context: playerContext })
  player: PlayerService = playerService;
  @provide({ context: settingsContext })
  settings: SettingsService = settingsService;
  @provide({ context: navigationContext })
  navigation: NavigationService = navigationService;
  @provide({ context: libraryContext })
  library: LibraryService = libraryService;
  @provide({ context: sessionContext })
  session: SessionService = sessionService;

  @state()
  showPlayer: boolean;
  @state()
  loading: boolean;
  @state()
  hasData: boolean;
  @state()
  hasSK: boolean;
  @state()
  hasToken: boolean;

  @state()
  route: string;

  @state()
  letter: string;
  @state()
  artist: string;
  @state()
  album: string;

  appRouter: Routes;

  private listeners: AbortController | undefined;

  static get styles() {
    return [animationCSS, litMusicdb];
  }

  constructor() {
    super();
    this.route = '';
    this.showPlayer = false;
    this.loading = true;
    this.hasData = false;
    this.hasSK = true;
    this.hasToken = true;

    this.letter = '';
    this.artist = '';
    this.album = '';

    this.appRouter = router(this);
  }
  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('popstate', this._handlePopState);
    this.addEventListener(OpenTrackInfoEvent.eventName, this._openTrackInfo);
    this.addEventListener(AlbumArtEvent.eventName, this._setAlbumArt);
    this._listenToServices();
    this._init();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('popstate', this._handlePopState);
    this.removeEventListener(OpenTrackInfoEvent.eventName, this._openTrackInfo);
    this.removeEventListener(AlbumArtEvent.eventName, this._setAlbumArt);
    this.listeners?.abort();
    this.listeners = undefined;
  }
  private _listenToServices() {
    this.listeners?.abort();
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    this.player.on(
      'active-change',
      ({ active }) => {
        this.showPlayer = active;
        void this._updateAccent();
      },
      {
        signal,
      },
    );
    this.library.on('scan-finished', () => void this._doRefresh(), {
      signal,
    });
    this.settings.on('change', change => this._doToggleSetting(change), {
      signal,
    });
    // the system theme follows the OS, with the same crossfade as a switch
    systemDarkMode.addEventListener(
      'change',
      async () => {
        if ((await getSettingByName('theme')) === 'system') {
          void this._getTheme(true);
        }
      },
      { signal },
    );
    this.session.on('server-reset', () => this._resetServer(), { signal });
    this.session.on('lastfm-reset', () => this._resetLastFM(), { signal });
    this.navigation.on('navigate', ({ path }) => void this._changeUrl(path), {
      signal,
    });
  }
  /** Hero art of the album page being shown; null on other pages. */
  private albumArt: string | null = null;
  private _setAlbumArt = (event: AlbumArtEvent) => {
    this.albumArt = event.art;
    void this._updateAccent();
  };
  /**
   * While a player is active it sets the accent from the playing track.
   * Otherwise the album page's art sets it (with the dynamic accent colour
   * setting on), and every other page uses the default accent.
   */
  private async _updateAccent() {
    if (this.showPlayer) return;
    const art = this.albumArt;
    if (!art || !(await getSettingByName('dynamicTheme'))) {
      removeCustomCss();
      return;
    }
    getDominantColorByURL(art, rgba => {
      // the page or player may have changed while the colour was computed
      if (this.showPlayer || this.albumArt !== art) return;
      addCustomCss({ rgba });
    });
  }
  private _openTrackInfo = (event: OpenTrackInfoEvent) => {
    this.trackInfoModal?.open(event.track);
  };
  private _handlePopState = (event: PopStateEvent) => {
    this._changeUrl(event.state?.path);
  };
  private _initServiceWorkerRefresh() {
    if ('serviceWorker' in window.navigator) {
      window.navigator.serviceWorker.addEventListener(
        'message',
        async (e: MessageEvent) => {
          const { meta, payload } = e.data;
          if (
            meta === 'workbox-broadcast-update' &&
            payload?.updatedURL?.includes('node-music.json')
          ) {
            await updateAndRefresh();
            this.library.refreshed();
          }
        },
      );
    }
  }
  private async initMusicDB() {
    try {
      await musicdb;
      this.hasData = true;
    } catch (error) {
      console.error(error);
      this.hasData = true;
      this.loading = false;
    }
  }
  private async _initSettingsAndThemes() {
    const start = await getSettingByName('playliststate');
    if (start) {
      this.player.startCurrentPlaylist();
    }
    await this._getTheme();
  }
  private async _initLastFM() {
    const sk = await getSK();
    this.hasSK = !!sk;
    if (!this.hasSK) {
      animateCSS(this.loadingWrapper, 'fadeOut').then(() => {
        this.loading = false;
      });
    }
  }
  private async _initToken() {
    const jwt = await getJwt();
    this.hasToken = !!jwt;
    if (!this.hasToken) {
      animateCSS(this.loadingWrapper, 'fadeOut').then(() => {
        this.loading = false;
      });
    }
  }
  private async _init() {
    this._initServiceWorkerRefresh();
    await this._initLastFM();
    await this._initToken();
    await this.initMusicDB();
    await this._initSettingsAndThemes();
    launchQueue();
    this._changeUrl(window.location.pathname);
    this.loading = false;
    await animateCSS(this.loadingWrapper, 'fadeOut');
  }
  protected _changeUrl(url = '/') {
    if (this.route === url) {
      // a link to the page already shown still scrolls back to the top
      window.scrollTo(0, 0);
      return;
    }
    this.route = url;
    // an album page reports its art once shown; until then the accent stays,
    // so going from album to album does not flash the default accent
    this.albumArt = null;
    if (!url.includes('/album/')) void this._updateAccent();
    this.letter = url.split('/letter/')?.[1]?.split('/')[0];
    this.artist = url.split('/artist/')?.[1]?.split('/')[0];
    this.album = url.split('/album/')?.[1]?.split('/')[0];
    const outlet = this.outlet;
    if (outlet) outlet.style.viewTransitionName = 'outlet';

    // scroll inside the transition, so the old view (with the clicked album
    // art where it was on screen) is captured before the jump to the top
    const navigate = async () => {
      window.scrollTo(0, 0);
      await this.appRouter.goto(url);
    };
    return startViewTransition(navigate);
  }
  async _doRefresh() {
    await refresh();
    this.requestUpdate();
  }
  _doToggleSetting(change: SettingChange) {
    if (change.source !== this) this._toggleSetting(change);
  }
  async _getTheme(animate = false) {
    const theme = await getSettingByName('theme');
    // the system theme is resolved here rather than by a media query in CSS,
    // so an OS switch can be crossfaded like any other theme switch
    const isDark =
      theme === 'dark' || (theme === 'system' && systemDarkMode.matches);
    const css = isDark ? dark : light;
    const apply = () =>
      setDocumentStyles('theme', css.styleSheet ?? css.cssText);
    // a switch crossfades the whole page (see view-transitions.css)
    if (animate) startViewTransition(apply, ['theme']);
    else apply();
  }
  _toggleSetting({ setting }: SettingChange) {
    if (setting === 'theme') {
      void this._getTheme(true);
    }
    // the accent is theme independent (the themes derive --primary from it)
    if (setting === 'dynamicTheme') {
      void this._updateAccent();
    }
  }
  _resetServer() {
    this.hasToken = false;
  }
  _resetLastFM() {
    this.hasSK = false;
  }
  render() {
    return html`
      <track-info-modal></track-info-modal>
      <main>
        ${
          this.hasToken && this.hasData
            ? html`
                <main-header
                  artist="${this.artist}"
                  album="${this.album}"
                  route="${this.route}"
                ></main-header>
                <letter-nav letter="${this.letter}"></letter-nav>
                <side-nav
                  route="${this.route}"
                  .hasVisiblePlayer=${this.showPlayer}
                ></side-nav>
                <div id="outlet" class="${this.showPlayer ? 'player' : ''}">
                  ${this.appRouter.outlet()}
                </div>
                ${
                  this.showPlayer
                    ? html` <lit-player route="${this.route}"></lit-player> `
                    : nothing
                }
                <side-nav route="${this.route}" ?full=${true}></side-nav>
              `
            : nothing
        }
        ${!this.hasSK ? html`<lastfm-login></lastfm-login>` : nothing}
        ${!this.hasToken ? html`<mp3stream-login></mp3stream-login>` : nothing}
        ${
          this.loading
            ? html`<div class="loading-wrapper">
                Loading...
                <loading-indicator></loading-indicator>
              </div>`
            : nothing
        }
      </main>
    `;
  }
}
