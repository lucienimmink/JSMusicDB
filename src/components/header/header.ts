import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import header from '../../styles/header';
import responsive from '../../styles/responsive';
import { libraryContext, navigationContext } from '../../services/contexts';
import type { NowPlayingTitle } from '../../services/navigation-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { getJwt, getServer, setupStream } from '../../utils/node-mp3stream';
import { barsIcon } from '../icons/bars';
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

@customElement('main-header')
export class Header extends LitElement {
  @property()
  artist: string;
  @property()
  album: string;
  @property()
  route: string;

  @state()
  art: Artist | null;
  @state()
  alb: Album | null;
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

  static get styles() {
    return [responsive, header];
  }
  constructor() {
    super();
    this.artist = '';
    this.album = '';
    this.route = '';
    this.art = null;
    this.alb = null;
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

  protected willUpdate(changed: PropertyValues<this>) {
    if (changed.has('artist') || changed.has('album')) {
      void this._loadDetails(this.artist, this.album);
    }
  }
  private async _loadDetails(artist: string, album: string) {
    // Attributes rendered from an undefined value arrive as "undefined".
    const isSet = (value: string) => !!value && value !== 'undefined';
    let mdb;
    try {
      mdb = await musicdb;
    } catch {
      return;
    }
    if (artist !== this.artist || album !== this.album) return;
    this.art = isSet(artist) ? mdb.artists[artist] : null;
    this.alb = isSet(album) ? mdb.albums[`${artist}|${album}`] : null;
  }
  /** The search term while the search results are shown, otherwise undefined. */
  private get searchQuery(): string | undefined {
    const raw = /^\/search\/([^/?#]+)/.exec(this.route)?.[1];
    if (!raw) return undefined;
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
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
  render() {
    return html`<h1
      class="${this.customWindowsControl ? 'customWindowControls' : ''} ${
        this.route === '/playing' ? 'playing' : ''
      }"
    >
      <button
        @click=${this._toggleMenu}
        title="open menu"
        aria-label="open menu"
      >
        ${barsIcon}
      </button>
      <div>
        ${
          this.alb
            ? html`
                <span class="md-up">
                  <app-link
                    inline
                    href="/letter/${
                      this.alb.artist.letter.escapedLetter
                    }/artist/${this.alb.artist.escapedName}"
                    >${
                      this.alb.artist.albumArtist || this.alb.artist.name
                    }</app-link
                  >
                  <span>• </span></span
                ><span class="album">${this.alb.name}</span>
              `
            : nothing
        }
        ${
          this.art && !this.alb
            ? html`${this.art.albumArtist || this.art.name}`
            : nothing
        }
        ${
          !this.alb && !this.art
            ? html`JSMusicDB${
                this.searchQuery
                  ? html`<span> • </span>Searched for "${this.searchQuery}"`
                  : nothing
              }`
            : nothing
        }
      </div>
      ${this._renderReloading()}
    </h1>`;
  }
}
