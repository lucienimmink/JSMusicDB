import '@lit-labs/virtualizer';
import { LitElement, PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import boxedList from '../../styles/boxed-list';
import splitView from '../../styles/split-view';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import headers from '../../styles/headers';
import playlists from '../../styles/playlists';
import responsive from '../../styles/responsive';
import smallMuted from '../../styles/small-muted';
import trackList from '../../styles/track-list';
import {
  navigationContext,
  playerContext,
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
import { renderPlaylists } from './playlists-view';
import type { Artist, Letter, Track } from '../musicdb';
import type { Playlist } from '../../utils/player';

@customElement('playlists-nav')
export class LetterNav extends LitElement {
  @property()
  activeroute: string;
  @state()
  max: number;
  @property()
  current: Playlist | null;
  @property()
  lastFMUserName: string;
  @property()
  playlistId: string;
  @state()
  hasListenBrainzToken: boolean;
  @state()
  showStartArtistSelection: boolean;
  @state()
  playlist: Playlist | null;
  @state()
  artists: Artist[];
  @state()
  loading: boolean;
  @state()
  newPlaylistLength: number;
  currentPlaylistId: string;
  private syncedPlaylist: unknown = null;
  private syncedTrackState = '';
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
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

  static get styles() {
    return [
      headers,
      container,
      smallMuted,
      responsive,
      buttons,
      forms,
      boxedList,
      trackList,
      playlists,
      splitView,
    ];
  }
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
  private async _generatePlaylist(createPlaylist: () => Promise<Playlist>) {
    this.loading = true;
    this.playlist = null;
    this.showStartArtistSelection = false;
    try {
      this._updatePlaylist(await createPlaylist());
    } catch (error) {
      console.error('Unable to generate playlist:', error);
      this.loading = false;
    }
  }
  _getLovedTracks = () =>
    this._generatePlaylist(() =>
      getNewPlaylistForLovedTracks({ username: this.lastFMUserName }),
    );
  _generateRandom = () =>
    this._generatePlaylist(() => getNewPlaylistForRandom({ max: this.max }));
  _generateRadioByPreference = () =>
    this._generatePlaylist(() =>
      getNewPlaylistForRadioPref({
        max: this.max,
        username: this.lastFMUserName,
      }),
    );
  _getTopTracks = () =>
    this._generatePlaylist(() =>
      getTopTracksForUser({
        username: this.lastFMUserName,
        max: this.max,
      }),
    );
  _getWeeklyJams = () =>
    this._generatePlaylist(() => getNewPlaylistForWeeklyJams());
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
    return this._generatePlaylist(() =>
      getNewPlaylistForRadio({ max: this.max, artist }),
    );
  };
  _update({ track: current }: PlayerTrackUpdate) {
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
    window.history.pushState({ path }, '', path);
    this.navigation.value?.navigate(path);
  }
  _reloadPlaylist(id: string) {
    this._doSwitchPlaylist(id);
  }
  _doSwitchPlaylist(switchTo: string) {
    this.currentPlaylistId = switchTo;
    this.showStartArtistSelection = false;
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
    this.playlist = (await getCurrentPlaylist()) ?? null;
  }
  connectedCallback() {
    super.connectedCallback();
    this._getPlaylists();
    void this._loadPlaylistSize();
    void this._loadListenBrainzToken();
  }
  private async _loadPlaylistSize() {
    this.max = await getPlaylistSize();
  }
  private async _loadListenBrainzToken() {
    this.hasListenBrainzToken = !!(await getSettingByName('listenbrainzToken'));
  }
  constructor() {
    super();
    this.activeroute = '';
    this.current = null;
    this.lastFMUserName = '';
    this.playlist = null;
    this.showStartArtistSelection = false;
    this.artists = [];
    this.loading = false;
    this.max = PLAYLIST_SIZE.default;
    this.playlistId = '';
    this.hasListenBrainzToken = false;
    this.currentPlaylistId = '';
    this.newPlaylistLength = 0;
  }
  render() {
    return renderPlaylists({
      current: this.current,
      lastFMUserName: this.lastFMUserName,
      hasListenBrainzToken: this.hasListenBrainzToken,
      max: this.max,
      playlistId: this.playlistId,
      currentPlaylistId: this.currentPlaylistId,
      playlist: this.playlist,
      showStartArtistSelection: this.showStartArtistSelection,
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
