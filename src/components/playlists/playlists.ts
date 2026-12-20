import '@lit-labs/virtualizer';
import { LitElement, PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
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
  navigationContext,
  playerContext,
  pluginContext,
  sessionContext,
  settingsContext,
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
import './../track/track.js';
import forms from '../../styles/forms';
import '../plugins/plugin-playlist-source';
import type { PlaylistSourceItem } from '../plugins/plugin-playlist-source';
import { renderPlaylists } from './playlists-view';
import type { Artist, Letter, Track } from '../musicdb';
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
  /** Cancels the playlist being made, while there is one. */
  private generation?: AbortController;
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
  protected readonly settings = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on(
        'change',
        ({ setting }) => {
          if (setting === 'playlistSize') void this._loadPlaylistSize();
          if (setting === 'listenbrainzToken')
            void this._loadListenBrainzToken();
        },
        { signal },
      );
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
    undershoot,
    splitView,
  ];
  protected async willUpdate(
    _changedProperties: PropertyValues<this>,
  ): Promise<void> {
    if (_changedProperties.has('playlist')) {
      this._markCurrentTrack(this.playback.value?.currentTrack);
    }
    if (_changedProperties.has('playlistId')) {
      await this._getPlaylists();
      if (this.playlistId === 'radio') {
        this.artists = [];
        this._populateArtists();
      }
      this._doSwitchPlaylist(decodeURIComponent(this.playlistId));
    }
  }
  _getPlaylists = async () => {
    await musicdb;
    const playlist = await getCurrentPlaylist();
    if (playlist) {
      this.current = playlist;
    }
    await this._loadLastFMUserName();
  };
  private async _loadLastFMUserName() {
    const username = await getLastFMUserName();
    this.lastFMUserName =
      username && username !== 'mdb-skipped' ? username : '';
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
      const letters = mdb.sortedLetters;
      letters.forEach((letter: Letter) => {
        letter
          .sortAndReturnArtistsBy('sortName', 'asc')
          .forEach((artist: Artist) => {
            this.artists.push(artist);
          });
      });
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
  connectedCallback() {
    super.connectedCallback();
    this._getPlaylists();
    void this._loadPlaylistSize();
    void this._loadListenBrainzToken();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this._cancelGeneration();
  }
  private async _loadPlaylistSize() {
    this.max = await getPlaylistSize();
  }
  private async _loadListenBrainzToken() {
    this.hasListenBrainzToken = !!(await getSettingByName('listenbrainzToken'));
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
      current: this.current,
      lastFMUserName: this.lastFMUserName,
      hasListenBrainzToken: this.hasListenBrainzToken,
      max: this.max,
      playlistId: this.playlistId,
      currentPlaylistId: this.currentPlaylistId,
      playing: this.playing,
      playlist: this.playlist,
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
