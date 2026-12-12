import { Task } from '@lit/task';
import { html, LitElement, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import header from '../../styles/header';
import responsive from '../../styles/responsive';
import {
  libraryContext,
  navigationContext,
  sessionContext,
} from '../../services/contexts';
import type { NowPlayingTitle } from '../../services/navigation-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { getJwt, getServer, setupStream } from '../../utils/node-mp3stream';
import { sidebarIcon } from '../icons/sidebar';
import '../main-menu/main-menu';
import musicdb from '../musicdb';
import {
  NodeMp3StreamEventSource,
  parseLibraryScanProgressEvent,
} from '../../api/node-mp3stream/events';
import './../app-link/app-link';
import type { Album, Artist } from '../musicdb';

type ProgressConnection = {
  server: string;
  jwt: string;
  generation: number;
};

/** Headings of the app's own pages, after the most specific route. */
const PAGE_TITLES: [RegExp, string][] = [
  [/^\/$/, 'Home'],
  [/^\/letters/, 'Letters'],
  [/^\/artists/, 'Artists'],
  [/^\/albums/, 'Albums'],
  [/^\/years?(\/|$)/, 'Years'],
  [/^\/browse/, 'Browse'],
  [/^\/playlists/, 'Playlists'],
  [/^\/playing/, 'Now playing'],
  [/^\/scrobble-cache/, 'Local scrobble cache'],
  [/^\/settings/, 'Preferences'],
];

@customElement('main-header')
export class Header extends LitElement {
  @property()
  artist: string;
  @property()
  album: string;
  @property()
  route: string;

  private readonly details = new Task(this, {
    task: async ([artist, album]) => {
      const isSet = (value: string) => !!value && value !== 'undefined';
      const mdb = await musicdb;
      return {
        art: isSet(artist) ? mdb.artists[artist] : null,
        alb: isSet(album) ? mdb.albums[`${artist}|${album}`] : null,
      };
    },
    args: () => [this.artist, this.album],
  });
  private get art(): Artist | null {
    return this.details.value?.art ?? null;
  }
  private get alb(): Album | null {
    return this.details.value?.alb ?? null;
  }
  @state()
  isReloading: boolean;
  @state()
  progress: string;
  @state()
  titleData: NowPlayingTitle | undefined;
  @state()
  customWindowsControl: boolean;
  @state()
  progressInt: number;
  @state()
  dynamicTitle: string;
  private progressStream: NodeMp3StreamEventSource | undefined;
  private progressGeneration = 0;
  private readonly navigation = new ServiceConsumer(
    this,
    navigationContext,
    (navigation, signal) => {
      navigation.on('title-change', title => this._doChangeTitle(title), {
        signal,
      });
    },
  );
  private readonly library = new ServiceConsumer(this, libraryContext);
  protected readonly session = new ServiceConsumer(
    this,
    sessionContext,
    (session, signal) => {
      session.on(
        'account-change',
        ({ account }) => {
          if (account !== 'mp3stream') return;
          // connects to the server signed in to, or stops after a sign-out
          this._stopProgressUpdates();
          void this._startProgressUpdates();
        },
        { signal },
      );
    },
  );
  static get styles() {
    return [responsive, header];
  }
  constructor() {
    super();
    this.artist = '';
    this.album = '';
    this.route = '';
    this.isReloading = false;
    this.progress = '';
    this.progressInt = 0;
    this.dynamicTitle = '';
    this.customWindowsControl =
      navigator?.windowControlsOverlay?.visible || false;
  }
  _toggleMenu = (e: Event) => {
    e.preventDefault();
    this.navigation.value?.requestMenu();
  };
  connectedCallback() {
    super.connectedCallback();
    if (navigator.windowControlsOverlay) {
      navigator.windowControlsOverlay.addEventListener(
        'geometrychange',
        this._changeCustomWindowControls,
      );
    }
    void this._startProgressUpdates();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this._stopProgressUpdates();
    if (navigator.windowControlsOverlay) {
      navigator.windowControlsOverlay.removeEventListener(
        'geometrychange',
        this._changeCustomWindowControls,
      );
    }
  }
  _doChangeTitle(data: NowPlayingTitle) {
    this._changeTitle(data);
    this.setDocumentTitle();
  }
  _changeTitle = (data?: NowPlayingTitle) => {
    let dynamicTitle = '';
    if (this.isReloading) {
      dynamicTitle = this.progress;
    }
    if (data?.title) {
      this.titleData = data;
    }
    if (this.titleData?.title) {
      dynamicTitle = `${this.titleData.title} by ${this.titleData.artist}`;
    }
    this.dynamicTitle = dynamicTitle || 'JSMusicDB';
  };
  _changeCustomWindowControls = () => {
    this.customWindowsControl =
      navigator?.windowControlsOverlay?.visible || false;
    this.setDocumentTitle();
  };
  private async _startProgressUpdates() {
    const generation = ++this.progressGeneration;
    try {
      const jwt = await getJwt();
      if (!jwt || !this._isCurrentProgressConnection(generation)) return;

      const server = await getServer();
      if (!server || !this._isCurrentProgressConnection(generation)) return;

      const connection = { server, jwt, generation };
      await this._sse(connection);
    } catch (error) {
      console.error('Unable to start progress updates:', error);
    }
  }
  private _isCurrentProgressConnection(generation: number) {
    return this.isConnected && this.progressGeneration === generation;
  }
  private _stopProgressUpdates() {
    this.progressGeneration++;
    this.progressStream?.close();
    this.progressStream = undefined;
  }
  private async _sse({ server, jwt, generation }: ProgressConnection) {
    const stream = await setupStream(server, jwt);
    if (!this._isCurrentProgressConnection(generation)) {
      stream.close();
      return;
    }

    this.progressStream = stream;
    stream.onmessage = (event: MessageEvent) => {
      try {
        const scanEvent = parseLibraryScanProgressEvent(event);
        if (scanEvent) {
          this._updateProgress(scanEvent.progress, scanEvent.status);
        }
      } catch (error) {
        console.error('Unable to parse scan progress event:', error);
      }
    };
    stream.onopen = () => {
      this.library.value?.setSseConnected(true);
    };
    stream.onerror = () => {
      this.library.value?.setSseConnected(false);
    };
  }
  _updateProgress = (progress: string | number | undefined, status: string) => {
    if (status !== 'ready' && status !== 'error') {
      this.isReloading = true;
      this.progress = progress ? `${progress}%` : 'scan';
      this.progressInt =
        progress === undefined ? 0 : parseInt(String(progress));
      this._changeTitle();
      this.library.value?.scanProgress();
    } else if (this.isReloading === true) {
      this.library.value?.scanFinished();
      this.isReloading = false;
      this._changeTitle();
    }
  };
  private setDocumentTitle() {
    document.title = !this.customWindowsControl
      ? this.dynamicTitle
      : 'JSMusicDB';
  }

  private get searchQuery(): string | undefined {
    const raw = /^\/search\/([^/?#]+)/.exec(this.route)?.[1];
    if (!raw) return undefined;
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  /** The heading of a page without an artist or album of its own. */
  private get pageTitle(): string {
    const route = this.route;
    const letter = /^\/letter\/([^/?#]+)\/?$/.exec(route)?.[1];
    if (letter) {
      try {
        return decodeURIComponent(letter);
      } catch {
        return letter;
      }
    }
    for (const [pattern, title] of PAGE_TITLES) {
      if (pattern.test(route)) return title;
    }
    return 'JSMusicDB';
  }
  private _renderReloading() {
    return html`${
      this.isReloading
        ? html`${
            !this.customWindowsControl
              ? html`<progress-spinner>${this.progress}</progress-spinner>`
              : html`<progress-bar progress="${this.progressInt}"
                  >${this.progress}</progress-bar
                >`
          }`
        : nothing
    }`;
  }
  /** An AdwWindowTitle: the page's title, and a subtitle below it. */
  private _renderTitle() {
    const alb = this.alb;
    const art = this.art;
    if (alb) {
      const artist = alb.artist;
      return html`<span class="title album">${alb.name}</span>
        <span class="subtitle"
          ><app-link
            inline
            href="/letter/${artist.letter.escapedLetter}/artist/${
              artist.escapedName
            }"
            >${artist.albumArtist || artist.name}</app-link
          ></span
        >`;
    }
    if (art) {
      return html`<span class="title">${art.albumArtist || art.name}</span>`;
    }
    const query = this.searchQuery;
    if (query) {
      return html`<span class="title">Search</span>
        <span class="subtitle">“${query}”</span>`;
    }
    return html`<span class="title">${this.pageTitle}</span>`;
  }
  render() {
    return html`<h1
      class="${this.customWindowsControl ? 'customWindowControls' : ''} ${
        this.route === '/playing' ? 'playing' : ''
      }"
    >
      <div class="start">
        <button
          class="sidebar-toggle"
          @click=${this._toggleMenu}
          title="Show sidebar"
          aria-label="Show sidebar"
        >
          ${sidebarIcon}
        </button>
      </div>
      <div class="window-title">${this._renderTitle()}</div>
      <div class="end">
        ${this._renderReloading()}
        <main-menu class="collapsed-only"></main-menu>
      </div>
    </h1>`;
  }
}
