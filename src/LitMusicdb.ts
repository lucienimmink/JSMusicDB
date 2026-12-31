import { connectPluginArt } from './components/album-art/plugin-art';
import './services/catch-errors';
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import { provide } from '@lit/context';
import './components/album-art/album-art';
import './components/app-link/app-link';
import './components/toast/app-toast';
import './components/tooltip/app-tooltip';
import './components/header/header';
import './components/search/search-bar';
import './components/letter-nav/letter-nav';
import './components/loading-indicator/loading-indicator';
import './components/view-switcher/view-switcher';
import musicdb, {
  CollectionError,
  COLLECTION_FILE,
  loadCollection,
  prepareSearch,
  updateAndRefresh,
} from './components/musicdb';
import { html as staticHtml, literal } from 'lit/static-html.js';
import router from './routes';
import litMusicdb from './styles/lit-musicdb';
import statusPage from './styles/status-page';
import { getSK } from './utils/lastfm-session';
import { isListenBrainzSetUp } from './utils/listenbrainz-session';
import { currentRoute, toRoute } from './utils/base-path';
import { launchQueue } from './utils/launch-queue';
import { DropZone } from './utils/drop/drop-zone';
import { cdIcon } from './components/icons/cd';
import { disconnectIcon } from './components/icons/disconnect';
import './components/alerts/connection-banner';
import { getJwt } from './utils/node-mp3stream';
import {
  CLOSE_LOGIN_PREVIEW,
  initLoginPreview,
  type LoginPreview,
} from './utils/login-preview';
import { layerTakesBack } from './utils/open-layers';
import { startViewTransition } from './utils/view-transitions';
import { readEditions } from './utils/editions';
import { runsAsApp } from './utils/device';
import { followSystemFeel } from './utils/system-feel';
import { getSettingByName } from './utils/settings';
import {
  BROWSE_FITS,
  browsePathFor,
  isBrowse,
  redirectFor,
  topLevelView,
  viewFor,
  type ViewId,
} from './utils/views';
import { preloadWhenIdle, whenIdle } from './utils/idle-preload';
import { AlbumArtEvent } from './components/album/album-art-event';
import {
  clearAccentArt,
  followAccentArt,
  syncThemeColor,
} from './utils/colour';
import { startRipples } from './utils/ripple';
import { OpenTrackInfoEvent } from './components/track/track-info-event';
import type { TrackInfoModal } from './components/track/track-info';
import {
  followContext,
  libraryContext,
  navigationContext,
  playerContext,
  pluginContext,
  sessionContext,
  settingsContext,
  targetsContext,
  receiverContext,
  updateContext,
} from './services/contexts';
import type { FollowService } from './services/follow-service';
import { loadReceiver } from './services/load-receiver';
import { LibraryService, libraryService } from './services/library-service';
import {
  type DialogName,
  dialogForRoute,
  NavigationService,
  navigationService,
} from './services/navigation-service';
import { PlayerService, playerService } from './services/player-service';
import { TargetsService, targetsService } from './services/targets-service';
import type { ReceiverService } from './services/receiver-service';
import type { PluginService } from './services/plugin-service';
import {
  type Account,
  SessionService,
  sessionService,
} from './services/session-service';
import {
  SettingsService,
  settingsService,
  type SettingChange,
} from './services/settings-service';
import { UpdateService, updateService } from './services/update-service';
import { telemetry } from './services/telemetry';
import { telemetryTransport } from './api/node-mp3stream/telemetry-transport';
import type { Routes } from '@lit-labs/router';
import type { NowPlaying } from './components/now-playing/now-playing';
import type { LetterNav } from './components/playlists/playlists';
import { panelRoom } from './components/plugins/panel-room';
import { skinService } from './services/skin-service';
import { ToastEvent } from './components/toast/toast-event';

const systemDarkMode = window.matchMedia('(prefers-color-scheme: dark)');

const isSearch = (route = '') => route.startsWith('/search/');

/** How long the app may keep looking for updates waiting, at most, in ms. */
const PWA_UPDATES_AFTER = 5000;

/** The sign-in steps, in the order the set-up shows them. */
const SETUP_STEPS = {
  mp3stream: {
    tag: literal`mp3stream-login`,
    load: () => import('./components/mp3stream/login'),
  },
  lastfm: {
    tag: literal`lastfm-login`,
    load: () => import('./components/last-fm/login'),
  },
  listenbrainz: {
    tag: literal`listenbrainz-login`,
    load: () => import('./components/listenbrainz/login'),
  },
} satisfies Record<LoginPreview, unknown>;

/** The dialogs of the main menu, loaded the first time one is asked for. */
const DIALOGS = {
  preferences: {
    tag: literal`preferences-dialog`,
    load: () => import('./components/settings/settings'),
  },
  about: {
    tag: literal`about-dialog`,
    load: () => import('./components/about/about-dialog'),
  },
  shortcuts: {
    tag: literal`shortcuts-dialog`,
    load: () => import('./components/shortcuts/shortcuts-dialog'),
  },
} satisfies Record<DialogName, unknown>;

interface AppDialog extends HTMLElement {
  show(page?: string): Promise<void>;
}

@customElement('lit-musicdb')
export class LitMusicdb extends LitElement {
  @query('#outlet')
  private outlet!: HTMLElement | null;
  /** Counts the outlet's view transitions, so only the last one unnames it. */
  private outletTransitions = 0;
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
  @provide({ context: updateContext })
  updates: UpdateService = updateService;
  @provide({ context: targetsContext })
  targets: TargetsService = targetsService;
  /** Undefined in a tab, or when it doesn't play with other devices: see _startReceiver(). */
  @provide({ context: receiverContext })
  receiver?: ReceiverService;
  /** Undefined until Play on is loaded: see _startPlayOn(). */
  @provide({ context: followContext })
  follow?: FollowService;
  /** Undefined until the app is usable: see _loadPlugins(). */
  @provide({ context: pluginContext })
  plugins?: PluginService;
  private pluginsLoading?: Promise<PluginService>;

  @state()
  showPlayer = false;
  /** The player shows what another device plays, in place of this one's own. */
  @state()
  private following = false;
  /** Another device plays something: offered while nothing plays here. */
  @state()
  private hasOffer = false;
  /** There was music of its own before it followed: that comes back after. */
  private hadMusic = false;
  /** With the column browser on, it is a view of its own on wide screens. */
  @state()
  browseColumns = false;
  /** The letter bar, a setting; never with the column browser. */
  @state()
  private letterBar = false;
  /** The view to mark in the view switcher. */
  @state()
  private view: ViewId | '' = '';
  /** The column browser's address, when a link to an artist or album led
   * there rather than its tab. */
  browseLink = '';
  /** The last page of each view, to go back to from its tab. */
  @state()
  private viewRoutes: Partial<Record<ViewId, string>> = {};
  /** An enabled plugin has a page: the Plugins view shows. */
  @state()
  private pluginPages = false;
  @state()
  loading = true;
  @state()
  hasData = false;
  /** Why the collection did not load, when the user has to act on it. */
  @state()
  collectionError: CollectionError | undefined;
  @state()
  hasSK = true;
  @state()
  hasToken = true;
  @state()
  hasListenBrainz = true;
  /** Dev server only: a sign-in screen shown without signing out. */
  @state()
  loginPreview: LoginPreview | null = null;
  @state()
  loginPreviewBanner = true;
  private stopLoginPreview: (() => void) | undefined;

  @state()
  route = '';
  /**
   * The route the outlet shows, which the routes check before they render.
   * It follows `route` inside the view transition, so the old page is still
   * drawn when the transition takes its picture of it.
   */
  outletRoute = '';

  @state()
  letter = '';
  @state()
  artist = '';
  @state()
  album = '';

  appRouter: Routes = router(this);

  /** The dialogs loaded so far; each stays in the page once loaded. */
  @state()
  private dialogs: DialogName[] = [];
  /** Files dropped on the window play, once the app is ready. */
  private readonly dropZone = new DropZone(
    this,
    () => this.hasToken && this.hasData && !this.setupStep,
  );

  private listeners: AbortController | undefined;

  static styles = [litMusicdb, statusPage];

  connectedCallback() {
    super.connectedCallback();
    void this._startReceiver();
    this._listen();
    void getSettingByName('browseColumns').then(
      on => (this.browseColumns = !!on),
    );
    void getSettingByName('letterBar').then(on => (this.letterBar = !!on));
    if (import.meta.env.DEV) {
      this.stopLoginPreview = initLoginPreview(
        () => this.loginPreview,
        (preview, showBanner) => {
          this.loginPreview = preview;
          this.loginPreviewBanner = showBanner;
        },
      );
      this.addEventListener(CLOSE_LOGIN_PREVIEW, this._closeLoginPreview, {
        signal: this.listeners?.signal,
      });
      // loadPlugin('http://localhost:5174/') loads a plugin from its own
      // dev server, without uploading it
      Object.assign(window, {
        loadPlugin: async (url: string) =>
          (await this._loadPlugins()).loadDev(url),
      });
    }
    this._init();
  }
  /** This device as a place to play on: the list leaves it out, and a tab leaves every app out. */
  private async _startReceiver() {
    if (!runsAsApp()) this.targets.setOwnWindow(undefined, false);
    const receiver = await loadReceiver();
    if (!receiver || this.receiver) return;
    receiver.watchSettings(this.settings);
    receiver.setShowPlayer(() => {
      this.follow?.stop();
      this.player.showForRemote();
    });
    receiver.on('controlled-change', ({ fromTargetId }) =>
      this.targets.setController(fromTargetId),
    );
    this.receiver = receiver;
    this.targets.setOwnWindow(await receiver.streamClientId(), true);
  }
  /** Play on, with its menus, and following other devices: only when it is turned on. */
  private async _startPlayOn(signal: AbortSignal) {
    if (!(await getSettingByName('playOn'))) return;
    const [{ followService }] = await Promise.all([
      import('./services/follow-service'),
      import('./components/player/play-on-menu'),
    ]);
    if (signal.aborted || this.followSignal === signal) return;
    this.followSignal = signal;
    this.follow = followService;
    followService.on(
      'followed-change',
      ({ target }) => this._followedChanged(!!target),
      { signal },
    );
    const update = () => (this.hasOffer = followService.offer !== undefined);
    followService.on('playing-change', update, { signal });
    update();
    followService.on(
      'ended',
      ({ name }) =>
        this.dispatchEvent(new ToastEvent(`${name} stopped playing`)),
      { signal },
    );
  }
  /** What the app listens to the follow service with. */
  private followSignal?: AbortSignal;
  /** Play on, or playing here, was turned on or off in Preferences. */
  private _playOnChanged({ setting, value }: SettingChange) {
    if (setting !== 'playOn' && setting !== 'playHere') return;
    void this._startReceiver();
    if (setting === 'playHere') return;
    // the music it follows plays on there
    if (!value) this.follow?.stop();
    else if (this.listeners) void this._startPlayOn(this.listeners.signal);
    void this.targets.setEnabled(!!value);
  }
  /** Another device is followed now, or none: this one's own music waits meanwhile, paused. */
  private _followedChanged(isFollowing: boolean) {
    const { player, receiver } = this;
    if (isFollowing) {
      if (this.following) return;
      this.hadMusic = player.active;
      // while its player is still there to do it
      if (player.currentTrack?.isPlaying) player.togglePlayPause();
      if (receiver?.controlledBy !== undefined) receiver.takeOver(false);
      this.following = true;
      player.resumeCurrentPlaylist();
    } else if (this.hadMusic) {
      this.following = false;
      player.resumePaused();
    } else player.stopped();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.listeners?.abort();
    this.listeners = undefined;
    this.stopLoginPreview?.();
    this.stopLoginPreview = undefined;
    if (import.meta.env.DEV) Reflect.deleteProperty(window, 'loadPlugin');
  }
  private _closeLoginPreview = () => {
    this.loginPreview = null;
  };
  /** Everything the app listens to, until it is disconnected. */
  private _listen() {
    this.listeners?.abort();
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    globalThis.navigation?.addEventListener('navigate', this._intercept, {
      signal,
    });
    window.addEventListener('keydown', this._handleKeydown, { signal });
    startRipples(signal);
    this.addEventListener(OpenTrackInfoEvent.eventName, this._openTrackInfo, {
      signal,
    });
    this.addEventListener(AlbumArtEvent.eventName, this._setAlbumArt, {
      signal,
    });
    this.player.on(
      'active-change',
      ({ active }) => {
        if (active) this.showPlayer = true;
        else this._hidePlayer();
        void this._updateAccent();
      },
      {
        signal,
      },
    );
    void this._startPlayOn(signal);
    followSystemFeel(signal);
    this.library.on('scan-finished', () => void this._doRefresh(), {
      signal,
    });
    // the scan wrote the collection; its MusicBrainz lookup runs on
    this.library.on('scan-written', () => void this._doRefresh(), {
      signal,
    });
    // another collection has to be prepared again; opened early, it isn't yet
    this.library.on('refresh', () => void prepareSearch(), { signal });
    this.navigation.on(
      'search-change',
      ({ open }) => open && void prepareSearch(),
      { signal },
    );
    this.settings.on('change', change => this._doToggleSetting(change), {
      signal,
    });
    this.settings.on('change', change => this._playOnChanged(change), {
      signal,
    });
    // the CSS follows the system's colour scheme; the window's colour,
    // from the meta tag, is set from it
    systemDarkMode.addEventListener('change', () => syncThemeColor(), {
      signal,
    });
    this.session.on(
      'account-change',
      ({ account }) => void this._accountChanged(account),
      { signal },
    );
    this.navigation.on(
      'dialog-request',
      ({ dialog, page }) => void this._openDialog(dialog, page),
      { signal },
    );
  }
  private async _openDialog(dialog: DialogName, page?: string) {
    await DIALOGS[dialog].load();
    if (!this.dialogs.includes(dialog)) {
      this.dialogs = [...this.dialogs, dialog];
      await this.updateComplete;
    }
    await this.shadowRoot
      ?.querySelector<AppDialog>(`${dialog}-dialog`)
      ?.show(page);
  }
  /** The app-wide shortcuts: Ctrl+, for Preferences, Ctrl+? for the list. */
  private _handleKeydown = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented) return;
    if (!this.hasToken || !this.hasData) return;
    const dialog = { ',': 'preferences', '?': 'shortcuts' }[e.key] as
      DialogName | undefined;
    if (!dialog) return;
    e.preventDefault();
    void this._openDialog(dialog);
  };
  private albumArt: string | null = null;
  private _setAlbumArt = (event: AlbumArtEvent) => {
    this.albumArt = event.art;
    void this._updateAccent();
  };
  private async _updateAccent() {
    if (!(await getSettingByName('dynamicTheme'))) {
      clearAccentArt();
      return;
    }
    // the playing track's art wins over it in followAccentArt
    followAccentArt(this.albumArt);
  }
  private _openTrackInfo = async ({ track }: OpenTrackInfoEvent) => {
    await import('./components/track/track-info');
    const modal =
      this.shadowRoot?.querySelector<TrackInfoModal>('track-info-modal');
    await modal?.updateComplete;
    modal?.open(track);
  };
  /**
   * Every navigation within the app, from a link, from the navigation
   * service, or Back and Forward, shows its page in place. Downloads,
   * reloads and other origins are left to the browser. The app scrolls and
   * moves the focus itself, as it did before the Navigation API.
   */
  private _intercept = (event: NavigateEvent) => {
    // Back closes what is open over the page first
    if (layerTakesBack(event)) return;
    if (
      !event.canIntercept ||
      event.hashChange ||
      event.downloadRequest !== null ||
      event.formData ||
      event.navigationType === 'reload'
    ) {
      return;
    }
    const url = new URL(event.destination.url);
    if (url.origin !== location.origin) return;
    const route = toRoute(url.pathname);
    if (route === undefined) {
      this._bringIntoApp(event, url);
      return;
    }
    event.intercept({
      scroll: 'manual',
      focusReset: 'manual',
      handler: async () => {
        await this._changeUrl(route);
      },
    });
  };
  /**
   * A link to a page of the app without the folder the app is in, such as
   * /albums in a plugin's own HTML, goes to that page. Any other address
   * outside the app, such as the website's, is the browser's.
   */
  private _bringIntoApp(event: NavigateEvent, { pathname, search }: URL) {
    if (pathname === '/' || !event.cancelable) return;
    const known = this.appRouter.routes.some(
      route => 'pattern' in route && !!route.pattern?.test({ pathname }),
    );
    if (!known) return;
    event.preventDefault();
    queueMicrotask(() => this.navigation.navigate(`${pathname}${search}`));
  }
  /** A server too old for format 2 says so in place of the library. */
  private collectionFailed(error: unknown) {
    if (error instanceof CollectionError && error.code === 'server-too-old') {
      this.collectionError = error;
    }
  }
  private _initServiceWorkerRefresh() {
    // the collection in format 1 was cached under another name
    void globalThis.caches?.delete('node-music').catch(() => undefined);
    if ('serviceWorker' in window.navigator) {
      window.navigator.serviceWorker.addEventListener(
        'message',
        async (e: MessageEvent) => {
          const { meta, payload } = e.data;
          if (
            meta === 'workbox-broadcast-update' &&
            payload?.updatedURL?.includes(COLLECTION_FILE)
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
      this.collectionFailed(error);
      this.hasData = true;
      this.loading = false;
    }
  }
  private async _resumePlaylist() {
    if (!(await getSettingByName('playliststate'))) return;
    const { getCurrentPlaylist } = await import('./utils/player');
    const playlist = await getCurrentPlaylist();
    // nothing to resume: no empty player. It does say so when dropped files are gone
    if (playlist?.tracks.length || playlist?.dropped?.unresumable)
      this.player.resumeCurrentPlaylist();
  }
  private async _initLastFM() {
    const sk = await getSK();
    this.hasSK = !!sk;
    if (!this.hasSK) this.loading = false;
  }
  private async _initListenBrainz() {
    this.hasListenBrainz = await isListenBrainzSetUp();
    if (!this.hasListenBrainz) this.loading = false;
  }
  private async _initToken() {
    const jwt = await getJwt();
    this.hasToken = !!jwt;
    if (!this.hasToken) this.loading = false;
  }
  private async _init() {
    this._initServiceWorkerRefresh();
    // updates are looked for once the app has started
    void whenIdle(PWA_UPDATES_AFTER)
      .then(() => import('./utils/pwa-update'))
      .then(({ initPwaUpdates }) => initPwaUpdates(this.player, this.updates));
    void telemetry.start(telemetryTransport);
    void this._getTheme();
    void this._getHeadings();
    void skinService.restore();
    // what versions up to 5.11.9 kept there; it is in IndexedDB now
    for (const key of ['look', 'jsmusicdb-editions', 'plugin-home-panels'])
      localStorage.removeItem(key);
    await Promise.all([
      readEditions(),
      panelRoom.read(),
      this._initLastFM(),
      this._initListenBrainz(),
      this._initToken(),
    ]);
    // without a server, the collection waits for the sign-in
    if (this.hasToken) {
      await this.initMusicDB();
      await this._resumePlaylist();
    }
    launchQueue();
    this._changeUrl(currentRoute());
    this.loading = false;
    // plugins load once the app is usable, never before it
    void this._loadPlugins().then(plugins => {
      if (this.hasToken) void plugins.refresh();
    });
    void preloadWhenIdle([
      ...this.appRouter.routes.map(
        ({ enter }) =>
          () =>
            enter?.({}),
      ),
      () => import('./components/player/player'),
      // with Play on turned off there is nothing to follow
      async () =>
        (await getSettingByName('playOn')) &&
        import('./components/player/follow-player'),
      () => import('./components/track/track-info'),
      DIALOGS.preferences.load,
    ]).then(prepareSearch);
  }
  /** The set-up step to show: node-mp3stream, then Last.fm, then ListenBrainz. */
  private get setupStep(): LoginPreview | null {
    if (this.loginPreview) return this.loginPreview;
    if (!this.hasToken) return 'mp3stream';
    if (!this.hasSK) return 'lastfm';
    if (!this.hasListenBrainz) return 'listenbrainz';
    return null;
  }
  /** Dev server only: the step is shown although it is already done. */
  private isPreview(step: LoginPreview) {
    const done = {
      mp3stream: this.hasToken,
      lastfm: this.hasSK,
      listenbrainz: this.hasListenBrainz,
    };
    return this.loginPreview === step && done[step];
  }
  private renderSetupStep() {
    const step = this.setupStep;
    if (!step) return nothing;
    const { tag } = SETUP_STEPS[step];
    return staticHtml`<${tag}
      ?preview=${this.isPreview(step)}
      ?hide-banner=${!this.loginPreviewBanner}
    ></${tag}>`;
  }
  protected willUpdate() {
    const step = this.setupStep;
    if (step) void SETUP_STEPS[step].load();
    if (this.showPlayer && !this.following)
      void import('./components/player/player');
    if (this.hasOffer && !this.showPlayer)
      void import('./components/player/follow-bar');
    if (this.following) void import('./components/player/follow-player');
  }
  protected updated(changed: PropertyValues<this>) {
    if (!changed.has('loading')) return;
    // in index.html, so that it shows before the app is there
    const loader = document.querySelector<HTMLElement>('.loader');
    if (loader) loader.hidden = !this.loading;
  }
  /**
   * Where an address leads instead, or null when it shows as it is. An old
   * preferences address opens its dialog over Home.
   */
  private _rewrite(url: string): string | null {
    const dialog = dialogForRoute(url);
    if (dialog) {
      void this._openDialog(dialog.dialog, dialog.page);
      return '/';
    }
    // pages that became part of a view
    const redirect = redirectFor(url);
    if (redirect) return redirect;
    // with the column browser on, where it fits, an artist or album opens
    // in it
    return this.browseColumns && matchMedia(BROWSE_FITS).matches
      ? browsePathFor(url)
      : null;
  }
  protected _changeUrl(url = '/') {
    const rewrite = this._rewrite(url);
    if (rewrite) {
      this.browseLink = isBrowse(rewrite) ? rewrite : '';
      // a navigation of its own, in place of this one
      this.navigation.navigate(rewrite, { replace: true });
      return;
    }
    if (url !== this.browseLink) this.browseLink = '';
    const own = topLevelView(url);
    if (own) this.viewRoutes = { ...this.viewRoutes, [own]: url };
    this.view = viewFor(url, this.view || undefined);
    if (this.route === url) {
      window.scrollTo(0, 0);
      return;
    }
    // a new selection in the column browser updates it in place
    // as does a refined search, while typing
    if (
      (isBrowse(this.route) && isBrowse(url)) ||
      (isSearch(this.route) && isSearch(url))
    ) {
      this.route = url;
      this.outletRoute = url;
      return this.appRouter.goto(url);
    }
    // to or from Now playing, the player's art grows into its art and back
    const type =
      url === '/playing' || this.route === '/playing' ? 'playing' : 'page';
    this.route = url;
    this.albumArt = null;
    if (!url.includes('/album/')) void this._updateAccent();
    this.letter = url.split('/letter/')?.[1]?.split('/')[0];
    this.artist = url.split('/artist/')?.[1]?.split('/')[0];
    this.album = url.split('/album/')?.[1]?.split('/')[0];
    // The page that leaves and the one that comes are parts of their own, to
    // fade each in its own place (view-transitions.css), and only for the
    // transition: a view-transition-name keeps backdrop-filter inside it from
    // seeing what lies behind, so frosted glass in a page (the column
    // browser's headers) would not blur.
    const outlet = this.outlet;
    outlet?.setAttribute('part', 'page-old');
    const transition = ++this.outletTransitions;

    // the player grows into that panel, or slides away without one
    const findPanel = () =>
      this.toggleAttribute(
        'small-art',
        !!this.shadowRoot?.querySelector<NowPlaying>('now-playing')?.hasPanel,
      );
    if (type === 'playing' && url !== '/playing') findPanel();

    const navigate = async () => {
      this.outletRoute = url;
      window.scrollTo(0, 0);
      await this.appRouter.goto(url);
      await this._pageShown(url);
      if (url === '/playing') findPanel();
      if (outlet && transition === this.outletTransitions) {
        outlet.setAttribute('part', 'page-new');
      }
    };
    return startViewTransition(navigate, [type], () => {
      // a newer navigation has named it for its own transition
      if (outlet && transition === this.outletTransitions) {
        outlet.removeAttribute('part');
      }
    });
  }
  /**
   * Waits, half a second at most, for what a page shows first, so the
   * transition's picture has it: Now playing's art, which the player's art
   * grows into, and the chosen playlist.
   */
  private async _pageShown(url: string) {
    const playing = url === '/playing';
    if (!playing && !url.startsWith('/playlists')) return;
    await this.updateComplete;
    const shown = playing
      ? this.shadowRoot?.querySelector<NowPlaying>('now-playing')?.artShown()
      : this.shadowRoot?.querySelector<LetterNav>('playlists-nav')?.shown();
    if (!shown) return;
    await Promise.race([
      shown,
      new Promise(resolve => setTimeout(resolve, 500)),
    ]);
  }
  /**
   * Takes the player away: it slides out at the bottom (view-transitions.css).
   * Under Now playing nobody sees it go.
   */
  private _hidePlayer() {
    if (!this.showPlayer) return;
    const hide = async () => {
      // it may play again by now
      this.showPlayer = this.player.active;
      this.following = !!this.follow?.followed;
      await this.updateComplete;
    };
    if (this.route === '/playing') void hide();
    else startViewTransition(hide, ['player-closes']);
  }
  /** After a scan: parse the new collection, not the cached one. */
  async _doRefresh() {
    await updateAndRefresh();
    this.library.refreshed();
    this.requestUpdate();
  }
  _doToggleSetting(change: SettingChange) {
    if (change.source !== this) this._toggleSetting(change);
  }
  /** The theme chosen, as the colour scheme base.css picks the colours by. */
  async _getTheme(animate = false) {
    const theme = await getSettingByName('theme');
    const apply = () => {
      document.documentElement.dataset.theme = theme;
      syncThemeColor();
    };
    if (animate) startViewTransition(apply, ['theme']);
    else apply();
  }
  /** Whether headings stay in sight, for base.css; the skin decides when empty. */
  private async _getHeadings() {
    document.documentElement.dataset.headings =
      await getSettingByName('headings');
  }
  _toggleSetting({ setting, value }: SettingChange) {
    if (setting === 'letterBar') {
      this.letterBar = !!value;
    }
    if (setting === 'browseColumns') {
      this.browseColumns = !!value;
    }
    if (setting === 'theme') {
      void this._getTheme(true);
    }
    if (setting === 'headings') {
      void this._getHeadings();
    }
    if (setting === 'skin' && this.plugins) {
      void skinService.sync(this.plugins, true);
    }
    if (setting === 'dynamicTheme') {
      void this._updateAccent();
    }
  }
  /**
   * The plugin service, which is not in the app's first download: it loads
   * once the app is usable, or when something needs it before then.
   */
  private _loadPlugins() {
    this.pluginsLoading ??= import('./services/plugin-service').then(
      ({ pluginService }) => {
        connectPluginArt(pluginService);
        const syncPluginPages = () =>
          (this.pluginPages = pluginService.pages().length > 0);
        syncPluginPages();
        pluginService.on('change', () => {
          syncPluginPages();
          void skinService.sync(pluginService);
        });
        this.plugins = pluginService;
        return pluginService;
      },
    );
    return this.pluginsLoading;
  }
  /** Follows a sign-in, skip, unlink or sign-out without reloading. */
  private async _accountChanged(account: Account) {
    switch (account) {
      case 'mp3stream':
        void telemetry.accountChanged();
        await this._initToken();
        if (this.hasToken) await this._loadCollection();
        // another server, or none: its own plugins
        void this._loadPlugins().then(plugins => plugins.refresh());
        break;
      case 'lastfm':
        await this._initLastFM();
        break;
      case 'listenbrainz':
        await this._initListenBrainz();
        break;
    }
  }
  /** Loads the collection of the server just signed in to. */
  private async _loadCollection() {
    this.loading = true;
    try {
      await loadCollection();
      this.collectionError = undefined;
      this.library.refreshed();
    } catch (error) {
      console.error(error);
      this.collectionFailed(error);
    } finally {
      this.hasData = true;
      this.loading = false;
    }
  }
  render() {
    const top = topLevelView(this.route) !== null;
    const letterBar =
      this.letterBar && !this.browseColumns && !isBrowse(this.route);
    return html`
      <track-info-modal></track-info-modal>
      ${this.dialogs.map(
        dialog => staticHtml`<${DIALOGS[dialog].tag}></${DIALOGS[dialog].tag}>`,
      )}
      <main
        class="${letterBar ? '' : 'no-letter-nav'} ${
          this.route === '/playing' ? 'playing' : ''
        }"
      >
        ${
          this.hasToken && this.hasData
            ? html`
                <main-header
                  part="main-header"
                  artist="${this.artist}"
                  album="${this.album}"
                  route="${this.route}"
                  view=${this.view}
                  ?columns=${this.browseColumns}
                  ?plugin-pages=${this.pluginPages}
                  .viewRoutes=${this.viewRoutes}
                ></main-header>
                <search-bar
                  part="search-bar"
                  route="${this.route}"
                ></search-bar>
                <connection-banner part="connection-banner"></connection-banner>
                ${
                  letterBar
                    ? html`<letter-nav
                        part="letter-nav"
                        letter="${this.letter}"
                      ></letter-nav>`
                    : nothing
                }
                <div
                  id="outlet"
                  class="${this.showPlayer ? 'player' : ''} ${
                    isBrowse(this.route) ? 'browse' : ''
                  }"
                >
                  ${
                    this.collectionError
                      ? html`<div class="status-page" role="alert">
                          <div class="status-icon">${disconnectIcon}</div>
                          <h3 class="status-title">Update your server</h3>
                          <p class="status-description">
                            ${this.collectionError.message}
                          </p>
                        </div>`
                      : this.appRouter.outlet()
                  }
                </div>
                ${
                  this.showPlayer && this.following
                    ? html`
                        <lit-follow-player
                          part="player"
                          exportparts="player-art, player-seek, player-seek-handle, player-title, player-artist, player-play, player-previous, player-next"
                        ></lit-follow-player>
                      `
                    : nothing
                }
                ${
                  this.showPlayer && !this.following
                    ? html`
                        <lit-player
                          part="player"
                          exportparts="player-art, player-seek, player-seek-handle, player-title, player-artist, player-play, player-previous, player-next"
                          route="${this.route}"
                        ></lit-player>
                      `
                    : nothing
                }
                ${
                  this.hasOffer && !this.showPlayer
                    ? html`<follow-bar part="player"></follow-bar>`
                    : nothing
                }
                <view-switcher
                  part="view-switcher"
                  bar
                  view=${this.view}
                  ?columns=${this.browseColumns}
                  .top=${top}
                  ?plugins=${this.pluginPages}
                  .routes=${this.viewRoutes}
                ></view-switcher>
              `
            : nothing
        }
        ${this.renderSetupStep()}
        <app-toast></app-toast>
        <app-tooltip></app-tooltip>
        ${
          this.dropZone.dragging
            ? html`<div class="drop-overlay" aria-hidden="true">
                <div class="drop-target">
                  ${cdIcon}
                  <p>Drop to play</p>
                </div>
              </div>`
            : nothing
        }
      </main>
    `;
  }
}
