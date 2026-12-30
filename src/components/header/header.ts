import { Task } from '@lit/task';
import { html, LitElement, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import header from '../../styles/header';
import responsive from '../../styles/responsive';
import {
  libraryContext,
  navigationContext,
  pluginContext,
  sessionContext,
  targetsContext,
  receiverContext,
} from '../../services/contexts';
import type { NowPlayingTitle } from '../../services/navigation-service';
import type { ScanStatus } from '../../services/library-service';
import { loadReceiver } from '../../services/load-receiver';
import type { ReceiverService } from '../../services/receiver-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { artService } from '../../services/art-service';
import { uploadService } from '../../services/upload-service';
import { UploadWatch } from '../../utils/drop/upload-watch';
import { getJwt, getServer, setupStream } from '../../utils/node-mp3stream';
import { topLevelView, type ViewId } from '../../utils/views';
import { chevronLeftIcon } from '../icons/chevron-left';
import { searchIcon } from '../icons/search';
import '../main-menu/albums-menu';
import '../main-menu/main-menu';
import '../view-switcher/view-switcher';
import { initScanPreview, type ScanPreview } from '../../utils/scan-preview';
import musicdb from '../musicdb';
import type {
  LookupProgress,
  NodeMp3StreamEventSource,
} from '../../api/node-mp3stream/events';
import { LOCALE } from '../../utils/date';
import './../app-link/app-link';
import type { Album, Artist } from '../musicdb';
import { albumArtistName, artistName } from '../../utils/album-info';

/**
 * <scan-progress> shows only while the server scans or an upload runs: it is
 * defined the first time it is needed. Lit sets its properties once it is.
 */
let scanProgressLoading: Promise<unknown> | undefined;
const loadScanProgress = () =>
  (scanProgressLoading ??= import('../scan-progress/scan-progress'));

type ProgressConnection = {
  server: string;
  jwt: string;
  generation: number;
};

/** Headings of the app's own pages, after the most specific route. */
const PAGE_TITLES: [RegExp, string][] = [
  [/^\/$/, 'Home'],
  [/^\/artists/, 'Artists'],
  [/^\/browse/, 'Browse'],
  [/^\/albums/, 'Albums'],
  [/^\/playlists/, 'Playlists'],
  [/^\/playing/, 'Now playing'],
  [/^\/plugins\/?$/, 'Plugins'],
];

const COUNT = new Intl.NumberFormat(LOCALE);

/** The scan popover's title while the server looks up MusicBrainz IDs. */
export const lookupHeading = (lookup: LookupProgress | undefined): string => {
  if (lookup?.step === 'indexing') return 'Indexing the MusicBrainz data…';
  if (lookup?.step === 'reading') return 'Reading the MusicBrainz data…';
  return 'Looking up MusicBrainz IDs…';
};

/** What the lookup does, for the scan popover: what it asks and what it
 * left out. The percentage is below the bar and the current name has its own
 * line, so this text doesn't rewrap as it counts up. */
export const lookupDetail = (lookup: LookupProgress | undefined): string => {
  const meanwhile = 'Your collection can be used meanwhile.';
  if (lookup?.step === 'indexing') {
    return `This happens once for each new dump, and makes the next lookups fast. ${meanwhile}`;
  }
  if (!lookup || lookup.step === 'reading') return meanwhile;
  const parts = [
    `${COUNT.format(lookup.done)} of ${COUNT.format(lookup.total)} artists and albums done, ${COUNT.format(lookup.found)} found.`,
  ];
  const left = lookup.unavailable ?? [];
  if (left.length) {
    parts.push(
      `${new Intl.ListFormat(LOCALE).format(left)} ${left.length === 1 ? 'is' : 'are'} skipped until the next lookup.`,
    );
  }
  parts.push(meanwhile);
  return parts.join(' ');
};

@customElement('main-header')
export class Header extends LitElement {
  @property()
  artist = '';
  @property()
  album = '';
  @property()
  route = '';
  /** The view to mark in the view switcher. */
  @property()
  view: ViewId | '' = '';
  /** The last page of each view, for the view switcher. */
  @property({ attribute: false })
  viewRoutes: Partial<Record<ViewId, string>> = {};
  /** Browse with columns is on: the switcher shows Browse. */
  @property({ type: Boolean })
  columns = false;
  /** An enabled plugin has a page: the switcher shows Plugins. */
  @property({ type: Boolean, attribute: 'plugin-pages' })
  pluginPages = false;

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
  isReloading = false;
  @state()
  progress = '';
  @state()
  titleData: NowPlayingTitle | undefined;
  /** The window controls overlay is on: the title bar shows no title. */
  private customWindowsControl =
    navigator?.windowControlsOverlay?.visible || false;
  @state()
  progressInt = 0;
  /** What the scanner does while `isReloading`. */
  @state()
  scanStatus: ScanStatus = 'scanning';
  /** What the MusicBrainz ID lookup does, when the server says. */
  @state()
  lookup: LookupProgress | undefined;
  @state()
  dynamicTitle = '';
  @state()
  private searchOpen = false;
  protected readonly uploads = new UploadWatch(this, {
    events: ['change'],
    ask: false,
  });
  private stopWatchingArt?: () => void;
  private progressStream: NodeMp3StreamEventSource | undefined;
  private progressGeneration = 0;
  private readonly navigation = new ServiceConsumer(
    this,
    navigationContext,
    (navigation, signal) => {
      navigation.on('title-change', title => this._doChangeTitle(title), {
        signal,
      });
      this.searchOpen = navigation.searchOpen;
      navigation.on('search-change', ({ open }) => (this.searchOpen = open), {
        signal,
      });
    },
  );
  private readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      // the connection banner's Retry, or the device back online
      library.on(
        'sse-retry',
        () => {
          if (library.sseConnected) return;
          this._stopProgressUpdates();
          void this._startProgressUpdates();
        },
        { signal },
      );
    },
  );
  private readonly targets = new ServiceConsumer(this, targetsContext);
  protected readonly receiver = new ServiceConsumer(
    this,
    receiverContext,
    receiver => {
      // turned on in Preferences: the stream is to carry this device's id
      if (!this.progressStream || this.streamReceiver === receiver) return;
      this._stopProgressUpdates();
      void this._startProgressUpdates();
    },
  );
  /** This device as a place to play on, as the open stream has it. */
  private streamReceiver: ReceiverService | undefined;
  /** A plugin page's title comes from its manifest, which may come later. */
  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      plugins.on('change', () => this.requestUpdate(), { signal });
    },
  );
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
  static styles = [responsive, header];
  private _back = () => this.navigation.value?.goBack(this.route);
  /** Dev server only: removes window.fakeScan, see scan-preview. */
  private stopScanPreview?: () => void;
  connectedCallback() {
    super.connectedCallback();
    this.stopWatchingArt = artService.on('change', () => this.requestUpdate());
    if (import.meta.env.DEV) {
      this.stopScanPreview = initScanPreview(this._showScanPreview);
    }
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
    this.stopWatchingArt?.();
    this.stopScanPreview?.();
    this.stopScanPreview = undefined;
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
    const receiver = await loadReceiver();
    const [
      stream,
      { parseLibraryScanProgressEvent, parsePluginsChangedEvent },
      { parsePlaybackEvent },
    ] = await Promise.all([
      // the app ties its stream to this device, for commands to it
      receiver
        ?.streamClientId()
        .then(clientId => setupStream(server, jwt, clientId)) ??
        setupStream(server, jwt),
      import('../../api/node-mp3stream/events'),
      import('../../api/node-mp3stream/playback'),
    ]);
    if (!this._isCurrentProgressConnection(generation)) {
      stream.close();
      return;
    }

    this.progressStream = stream;
    this.streamReceiver = receiver;
    stream.onmessage = (event: MessageEvent) => {
      try {
        const scanEvent = parseLibraryScanProgressEvent(event);
        if (scanEvent) {
          this._updateProgress(
            scanEvent.progress,
            scanEvent.status,
            scanEvent.lookup,
          );
        }
        // the event names the plugin; the list says what changed
        if (parsePluginsChangedEvent(event)) void this.plugins.value?.refresh();
        const playback = parsePlaybackEvent(event);
        if (playback?.type === 'command') void receiver?.handle(playback.data);
        else if (playback?.type === 'remote')
          void receiver?.handleRemote(playback.data);
        else if (playback) this.targets.value?.handle(playback);
      } catch (error) {
        console.error(`Unable to parse ${event.type} event:`, error);
      }
    };
    let opened = false;
    stream.onopen = () => {
      this.library.value?.setSseConnected(true);
      // events are not replayed: what changed while it was away
      if (opened) void this.plugins.value?.refresh();
      void this.targets.value?.refresh({ reconnected: opened });
      receiver?.streamOpened();
      opened = true;
    };
    stream.onerror = () => {
      this.library.value?.setSseConnected(false);
      receiver?.streamClosed();
    };
  }
  _updateProgress = (
    progress: string | number | undefined,
    status: string,
    lookup?: LookupProgress,
  ) => {
    this.lookup = status === 'looking-up' ? lookup : undefined;
    if (status !== 'ready' && status !== 'error') {
      this.isReloading = true;
      this.scanStatus = status === 'looking-up' ? 'looking-up' : 'scanning';
      this.progress = progress ? `${progress}%` : 'scan';
      this.progressInt =
        progress === undefined ? 0 : parseInt(String(progress));
      this._changeTitle();
      this.library.value?.scanProgress(this.scanStatus);
    } else if (this.isReloading === true) {
      this.library.value?.scanFinished();
      this.isReloading = false;
      this._changeTitle();
    }
  };
  /** Shows scan progress as _updateProgress does, but without telling the
   * library service, so nothing reloads. For fakeScan() on the dev server. */
  private _showScanPreview = (progress: ScanPreview) => {
    this.isReloading = progress !== false;
    this.progress = progress === undefined ? 'scan' : `${progress || 0}%`;
    this.progressInt = progress || 0;
    this._changeTitle();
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
    return this.plugins.value?.pageTitle(route) ?? 'JSMusicDB';
  }
  /* While the server scans the collection: a progress ring that opens the
     details, as GNOME Files shows a running operation. */
  private _renderReloading() {
    if (!this.isReloading) return nothing;
    void loadScanProgress();
    const known = this.progress.endsWith('%');
    if (this.scanStatus === 'looking-up') {
      return html`<scan-progress
        .heading=${lookupHeading(this.lookup)}
        .detail=${lookupDetail(this.lookup)}
        .current=${
          this.lookup?.step === 'searching'
            ? (this.lookup.current ?? '')
            : undefined
        }
        .source=${this.lookup?.source}
        .progress=${known ? this.progressInt : undefined}
      ></scan-progress>`;
    }
    return html`<scan-progress
      .progress=${known ? this.progressInt : undefined}
    ></scan-progress>`;
  }
  /* An upload that runs, also once its dialog closed. */
  private _renderUploading() {
    const upload = uploadService.progress;
    // once saved, the scan's own ring takes over
    if (!upload || this.isReloading) return nothing;
    void loadScanProgress();
    const percent = upload.total
      ? Math.min(100, Math.round((upload.done / upload.total) * 100))
      : undefined;
    return html`<scan-progress
      heading="Uploading to your collection"
      .detail=${upload.label}
      .progress=${percent}
    ></scan-progress>`;
  }
  /* All album art that is prepared, as Preferences can ask for; a scan or an
     upload goes before it. */
  private _renderPreparing() {
    const art = artService.progress;
    if (!art || this.isReloading || uploadService.progress) return nothing;
    void loadScanProgress();
    return html`<scan-progress
      heading="Preparing album art"
      detail="Art that is ready shows sooner. You can use the app meanwhile, but keep it open."
      .current=${art.current}
      .progress=${
        art.total ? Math.floor((art.done / art.total) * 100) : undefined
      }
    ></scan-progress>`;
  }
  /** An AdwWindowTitle: the page's title, and a subtitle below it. */
  private _renderTitle() {
    const alb = this.alb;
    const art = this.art;
    if (alb) {
      const artist = alb.artist;
      return html`<span class="title album">${alb.name}</span>
        <span class="subtitle artist"
          ><app-link
            inline
            text
            href="/letter/${artist.letter.escapedLetter}/artist/${
              artist.escapedName
            }"
            >${albumArtistName(alb)}</app-link
          ></span
        >`;
    }
    if (art) {
      return html`<span class="title">${artistName(art)}</span>`;
    }
    const query = this.searchQuery;
    if (query) {
      return html`<span class="title">Search</span>
        <span class="subtitle">“${query}”</span>`;
    }
    return html`<span class="title">${this.pageTitle}</span>`;
  }
  /* An AdwHeaderBar. On wide screens the view switcher is in the centre of
     every page, and a page pushed onto a view adds a back button at the
     start; its title is in the page. On phones, where the switcher is a bar
     at the bottom of the screen, the centre has the page's title. While
     the server scans the collection, its progress ring is at the start,
     after the back button, so the buttons at the end never move. The
     search button and the main menu are at the end of every page; the
     Albums view adds its own menu. */
  render() {
    const view = topLevelView(this.route);
    const top = view !== null;
    return html`<div class="headerbar">
      <div class="start">
        ${
          top
            ? nothing
            : html`<button
                class="back"
                @click=${this._back}
                title="Back"
                aria-label="Back"
                aria-keyshortcuts="Alt+ArrowLeft"
              >
                ${chevronLeftIcon}
              </button>`
        }
        ${this._renderUploading()} ${this._renderReloading()}
        ${this._renderPreparing()}
      </div>
      <div class="centre">
        <view-switcher
          view=${this.view}
          .top=${top}
          ?columns=${this.columns}
          ?plugins=${this.pluginPages}
          .routes=${this.viewRoutes}
        ></view-switcher>
        <h1 class="window-title">${this._renderTitle()}</h1>
      </div>
      <div class="end">
        ${
          view === 'albums'
            ? html`<albums-menu route=${this.route}></albums-menu>`
            : nothing
        }
        <button
          class="search-toggle ${this.searchOpen ? 'pressed' : ''}"
          @click=${() => this.navigation.value?.requestSearch()}
          aria-pressed=${this.searchOpen ? 'true' : 'false'}
          title="Search (Ctrl+F)"
          aria-label="Search"
          aria-keyshortcuts="Control+F"
        >
          ${searchIcon}
        </button>
        <main-menu></main-menu>
      </div>
    </div>`;
  }
}
