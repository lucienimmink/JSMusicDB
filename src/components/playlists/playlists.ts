import '@lit-labs/virtualizer';
import { SettingWatch } from '../../services/setting-watch';
import { LitElement, PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import albumPlaylist from '../../styles/album-playlist';
import boxedList from '../../styles/boxed-list';
import splitView from '../../styles/split-view';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import headers from '../../styles/headers';
import playlists from '../../styles/playlists';
import statusPage from '../../styles/status-page';
import responsive from '../../styles/responsive';
import smallMuted from '../../styles/small-muted';
import trackList from '../../styles/track-list';
import undershoot from '../../styles/undershoot';
import {
  libraryContext,
  navigationContext,
  playerContext,
  pluginContext,
  sessionContext,
} from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { getLastFMUserName } from '../../utils/lastfm';
import {
  getPlaylistSize,
  getSettingByName,
  PLAYLIST_SIZE,
} from '../../utils/settings';
import {
  getCurrentPlaylist,
  getNewPlaylistForLovedTracks,
  getNewPlaylistForRadio,
  getNewPlaylistForRadioPref,
  getNewPlaylistForRandom,
  getNewPlaylistForWeeklyJams,
  getTopTracksForUser,
  setCurrentPlaylist,
} from '../../utils/player';
import musicdb from '../musicdb';
import '../loading-indicator/loading-indicator';
import '../progress-line/progress-line';
import './../track/track.js';
import forms from '../../styles/forms';
import '../plugins/plugin-playlist-source';
import type { PlaylistSourceItem } from '../plugins/plugin-playlist-source';
import { albumOf } from './album-playlist';
import { renderPlaylists } from './playlists-view';
import type { Album, Artist, Track } from '../musicdb';
import type { Playlist } from '../../utils/player';

@customElement('playlists-nav')
export class LetterNav extends LitElement {
  @property()
  activeroute = '';
  @state()
  max = PLAYLIST_SIZE.default;
  @property()
  current: Playlist | null = null;
  @property()
  lastFMUserName = '';
  @property()
  playlistId = '';
  @state()
  hasListenBrainzToken = false;
  @state()
  showStartArtistSelection = false;
  @state()
  playlist: Playlist | null = null;
  /** The library's album, when the playlist is one. */
  @state()
  album: Album | undefined;
  @state()
  private replayGain = false;
  @state()
  artists: Artist[] = [];
  @state()
  loading = false;
  @state()
  newPlaylistLength = 0;
  currentPlaylistId = '';
  @state()
  playing = false;
  /** The playlist sources of plugins, for the sidebar. */
  @state()
  sources: PlaylistSourceItem[] = [];
  /** The key of the plugin's playlist source the user chose. */
  @state()
  source = '';
  /** What the sidebar lists and which playlist is chosen are known. */
  @state()
  ready = false;
  /** The choice of the playlist of the page's address, while it is made. */
  private choosing?: Promise<void>;
  /** Cancels the playlist being made, while there is one. */
  private generation?: AbortController;
  /** The look-up of the playlist's album, while it is made. */
  private finding?: Promise<void>;
  private syncedPlaylist: unknown = null;
  private syncedTrackState = '';
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      this.playing = !!playback.currentTrack?.isPlaying;
      playback.on('track-update', update => this._update(update), { signal });
      playback.on('playlist-loading', () => this._loadPlaylist(), { signal });
      playback.on('playlist-loaded', () => void this._loadedPlaylist(), {
        signal,
      });
      playback.on('playlist-extended', () => void this._extendedPlaylist(), {
        signal,
      });
      playback.on(
        'playlist-length-change',
        ({ length }) => (this.newPlaylistLength = length),
        { signal },
      );
    },
  );
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  protected readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      const sync = () => {
        this.sources = plugins.playlistSources().map(({ item }) => item);
      };
      sync();
      plugins.on('change', sync, { signal });
    },
  );
  protected readonly session = new ServiceConsumer(
    this,
    sessionContext,
    (session, signal) => {
      session.on(
        'account-change',
        ({ account }) => {
          if (account === 'lastfm') void this._loadLastFMUserName();
        },
        { signal },
      );
    },
  );
  // clamped to what a playlist may hold
  protected readonly sizeSetting = new SettingWatch(
    this,
    'playlistSize',
    () => void this._loadPlaylistSize(),
  );
  protected readonly listenBrainzSetting = new SettingWatch(
    this,
    'listenbrainzToken',
    token => (this.hasListenBrainzToken = !!token),
  );

  protected readonly replayGainSetting = new SettingWatch(
    this,
    'replaygain',
    replayGain => (this.replayGain = !!replayGain),
  );
  /** A reloaded collection has new albums: the header shows the new one. */
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._findAlbum(), { signal });
    },
  );

  static styles = [
    headers,
    container,
    smallMuted,
    responsive,
    buttons,
    forms,
    boxedList,
    trackList,
    statusPage,
    playlists,
    albumPlaylist,
    undershoot,
    splitView,
  ];
  protected willUpdate(_changedProperties: PropertyValues<this>) {
    if (_changedProperties.has('playlist')) {
      this._markCurrentTrack(this.playback.value?.currentTrack);
      // the same album again keeps its header, and the art in it
      const [first] = this.playlist?.tracks ?? [];
      if (!this.album || first?.album?.key !== this.album.key)
        this.album = undefined;
      this.finding = this._findAlbum();
    }
    if (_changedProperties.has('playlistId')) {
      this.choosing = this._choose(this.playlistId);
    }
  }
  private async _findAlbum() {
    const { playlist } = this;
    const album = await albumOf(playlist);
    if (playlist === this.playlist) this.album = album;
  }
  /** Reads all the page needs first, and then shows it in one go. */
  private async _choose(id: string) {
    const [current, username, token, max] = await Promise.all([
      musicdb.then(() => getCurrentPlaylist()),
      getLastFMUserName(),
      getSettingByName('listenbrainzToken'),
      getPlaylistSize(),
    ]);
    // another one was chosen meanwhile
    if (id !== this.playlistId) return;
    if (current) this.current = current;
    this._setLastFMUserName(username);
    this.hasListenBrainzToken = !!token;
    this.max = max;
    if (id === 'radio') {
      this.artists = [];
      this._populateArtists();
    }
    this._doSwitchPlaylist(decodeURIComponent(id));
    this.ready = true;
  }
  /** Once the page shows the playlist of its address, or that it makes one:
   *  a page change waits for it, so it fades to the page as it stays. */
  async shown() {
    await this.updateComplete;
    await this.choosing;
    await this.updateComplete;
    await this.finding;
    await this.updateComplete;
  }
  private _setLastFMUserName(username: string | undefined) {
    this.lastFMUserName =
      username && username !== 'mdb-skipped' ? username : '';
  }
  private async _loadLastFMUserName() {
    this._setLastFMUserName(await getLastFMUserName());
  }
  setPlaylist = async (track: Track) => {
    const playlist = this.playlist;
    if (!playlist) return;
    const trackIndex = playlist.tracks.findIndex(
      (playlistTrack: Track) => playlistTrack.id === track.id,
    );
    playlist.index = trackIndex === -1 ? 0 : trackIndex;
    await setCurrentPlaylist(playlist);
    this.current = playlist;
    this.playback.value?.startCurrentPlaylist();
  };
  _setActivePlaylist = (name = 'current') => {
    this.showStartArtistSelection = false;

    if (name === 'current') {
      this.playlist = this.current;
    }
  };
  private _cancelGeneration() {
    if (!this.generation) return;
    this.generation.abort();
    this.generation = undefined;
    this.loading = false;
  }
  /** Makes a playlist and shows it; one still being made is cancelled. */
  private async _generatePlaylist(
    createPlaylist: (signal: AbortSignal) => Promise<Playlist>,
  ) {
    this._cancelGeneration();
    const generation = new AbortController();
    const { signal } = generation;
    this.generation = generation;
    this.loading = true;
    this.playlist = null;
    this.showStartArtistSelection = false;
    try {
      const playlist = await createPlaylist(signal);
      signal.throwIfAborted();
      this._updatePlaylist(playlist);
    } catch (error) {
      if (signal.aborted) return;
      console.error('Unable to generate playlist:', error);
      this.loading = false;
    } finally {
      if (this.generation === generation) this.generation = undefined;
    }
  }
  _getLovedTracks = () =>
    this._generatePlaylist(signal =>
      getNewPlaylistForLovedTracks({ username: this.lastFMUserName }, signal),
    );
  _generateRandom = () =>
    this._generatePlaylist(signal =>
      getNewPlaylistForRandom({ max: this.max }, signal),
    );
  _generateRadioByPreference = () =>
    this._generatePlaylist(signal =>
      getNewPlaylistForRadioPref(
        {
          max: this.max,
          username: this.lastFMUserName,
        },
        signal,
      ),
    );
  _getTopTracks = () =>
    this._generatePlaylist(signal =>
      getTopTracksForUser(
        {
          username: this.lastFMUserName,
          max: this.max,
        },
        signal,
      ),
    );
  _getWeeklyJams = () =>
    this._generatePlaylist(signal => getNewPlaylistForWeeklyJams(signal));
  _updatePlaylist = (playlist: Playlist) => {
    this.playlist = playlist;
    this.loading = false;
  };

  _startArtistRadio = () => {
    this.showStartArtistSelection = true;
    this.playlist = null;
  };

  _populateArtists = () => {
    musicdb.then(mdb => {
      this.artists.push(...mdb.sortedLetters.flatMap(({ artists }) => artists));
      this.requestUpdate();
    });
  };
  _generateArtistRadio = (e: Event) => {
    const artist = (e.currentTarget as HTMLSelectElement).value;
    return this._generatePlaylist(signal =>
      getNewPlaylistForRadio({ max: this.max, artist }, signal),
    );
  };
  _update({ track: current }: PlayerTrackUpdate) {
    this.playing = !!current?.isPlaying;
    const syncedState = `${current?.id}|${current?.isPlaying}|${current?.isPaused}`;
    if (
      this.playlist === this.syncedPlaylist &&
      syncedState === this.syncedTrackState
    ) {
      return;
    }
    if (this.playlist) {
      this._markCurrentTrack(current);
      this.requestUpdate();
    }
  }
  private _markCurrentTrack(current: Track | undefined) {
    const playlist = this.playlist;
    this.syncedPlaylist = playlist;
    this.syncedTrackState = `${current?.id}|${current?.isPlaying}|${current?.isPaused}`;
    if (!playlist) return;
    playlist.tracks = playlist.tracks.map((track: Track) => {
      const isCurrent = !!current && track.id === current.id;
      if (isCurrent) return { ...current };
      if (!track.isPlaying && !track.isPaused) return track;
      return { ...track, isPlaying: false, isPaused: false };
    });
  }
  _switchPlaylist(e: Event) {
    e.preventDefault();
    const switchTo = (e.target as HTMLSelectElement).value;
    const path = `/playlists/${switchTo}`;
    this.navigation.value?.navigate(path);
  }
  _reloadPlaylist(id: string) {
    this._doSwitchPlaylist(id);
  }
  _doSwitchPlaylist(switchTo: string) {
    this._cancelGeneration();
    this.currentPlaylistId = switchTo;
    this.showStartArtistSelection = false;
    this.source = '';
    // a plugin's: `{plugin}.{source}`
    if (switchTo.includes('.')) {
      this.source = switchTo;
      this.playlist = null;
      this.loading = false;
      return;
    }
    switch (switchTo) {
      case 'current':
        this._setActivePlaylist('current');
        break;
      case 'loved':
        this._getLovedTracks();
        break;
      case 'random':
        this._generateRandom();
        break;
      case 'pref-radio':
        this._generateRadioByPreference();
        break;
      case 'top':
        this._getTopTracks();
        break;
      case 'weekly-jams':
        this._getWeeklyJams();
        break;
      case 'radio':
        this.showStartArtistSelection = true;
        this._startArtistRadio();
        break;
      default:
        console.warn(`Unknown playlist: ${switchTo}`);
        this.showStartArtistSelection = false;
        this.playlist = null;
    }
  }
  _loadPlaylist() {
    this.loading = true;
    this.playlist = null;
  }
  /** Shows the tracks that were added, unless another playlist is chosen. */
  private async _extendedPlaylist() {
    const shows = this.playlist === this.current;
    this.current = (await getCurrentPlaylist()) ?? null;
    if (shows) this.playlist = this.current;
  }
  async _loadedPlaylist() {
    this.loading = false;
    const target = this.shadowRoot?.querySelector(
      '#playlist-selector',
    ) as HTMLSelectElement;
    if (target) {
      target.value = 'current';
    }
    const playlist = (await getCurrentPlaylist()) ?? null;
    // a dropped playlist is one object, which grows while its files are read
    if (playlist && playlist === this.playlist) {
      this._markCurrentTrack(this.playback.value?.currentTrack);
      this.requestUpdate();
    }
    this.playlist = playlist;
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this._cancelGeneration();
  }
  private async _loadPlaylistSize() {
    this.max = await getPlaylistSize();
  }
  /** Whether the chosen source's plugin may still show it. */
  private _sourcePending() {
    const plugins = this.plugins.value;
    if (!this.source || !plugins) return !!this.source;
    if (!plugins.listed) return true;
    const status = plugins.entry(this.source.split('.')[0])?.status;
    return status === 'idle' || status === 'loading';
  }
  render() {
    return renderPlaylists({
      ready: this.ready,
      current: this.current,
      lastFMUserName: this.lastFMUserName,
      hasListenBrainzToken: this.hasListenBrainzToken,
      max: this.max,
      playlistId: this.playlistId,
      currentPlaylistId: this.currentPlaylistId,
      playing: this.playing,
      playlist: this.playlist,
      album: this.album,
      onReplayGain: this.replayGain ? () => this.requestUpdate() : undefined,
      showStartArtistSelection: this.showStartArtistSelection,
      sources: this.sources,
      source: this.sources.find(({ key }) => key === this.source),
      choseSource: !!this.source,
      sourcePending: this._sourcePending(),
      onShowSourcePlaylist: playlist => {
        if (playlist) this._updatePlaylist(playlist);
        else this.playlist = null;
      },
      artists: this.artists,
      loading: this.loading,
      newPlaylistLength: this.newPlaylistLength,
      onSwitchPlaylist: event => this._switchPlaylist(event),
      onReloadPlaylist: id => this._reloadPlaylist(id),
      onSetPlaylist: track => this.setPlaylist(track),
      onGenerateArtistRadio: event => this._generateArtistRadio(event),
    });
  }
}
