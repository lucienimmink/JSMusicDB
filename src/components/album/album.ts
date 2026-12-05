import { LitElement, PropertyValues, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import album from '../../styles/album';
import container from '../../styles/container';
import headers from '../../styles/headers';
import {
  libraryContext,
  playerContext,
  settingsContext,
} from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import type { SettingChange } from '../../services/settings-service';
import {
  getCurrentPlaylist,
  setCurrentPlaylist,
  setCurrentTime,
} from '../../utils/player';
import { getSettingByName } from '../../utils/settings';
import musicdb from '../musicdb';
import '../track/track';
import './album-details';
import type { AlbumDetails } from './album-details';
import type { Album, Track } from '../musicdb';

@customElement('tracks-in-album')
export class TracksInAlbum extends LitElement {
  @property()
  artist: string;
  @property()
  album: string;

  @state()
  albumDetails: any;
  @state()
  sortedDiscs: Array<any>;

  @query('album-details')
  private albumDetailsElement!: AlbumDetails | null;

  private trackIdToScroll: string | null = null;
  private albumRendered = false;
  private currentTrackId: string | null = null;
  private followTrack = false;

  static get styles() {
    return [container, headers, album];
  }
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.on('track-update', this._updatePlayer, { signal });
    },
  );
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._getTracks(), { signal });
    },
  );
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', this._toggleSetting, { signal });
    },
  );
  constructor() {
    super();
    this.artist = '';
    this.album = '';
    this.albumDetails = {};
    this.sortedDiscs = [];
  }
  protected willUpdate(_changedProperties: PropertyValues<this>): void {
    if (_changedProperties.has('album')) {
      this._getTracks();
    }
  }
  connectedCallback() {
    super.connectedCallback();
    this.currentTrackId = this.playback.value?.currentTrack?.id ?? null;
    void getSettingByName('followTrack').then(followTrack => {
      this.followTrack = !!followTrack;
      if (this.followTrack) this._scrollToCurrentTrack();
    });
  }
  private _updatePlayer = ({ track }: PlayerTrackUpdate) => {
    if (!track?.id) return;
    const isNewTrack = track.id !== this.currentTrackId;
    this.currentTrackId = track.id;
    // Measuring layout on every playback tick is costly; follow the track
    // when playback moves to another one.
    if (this.followTrack && isNewTrack && (track.isPlaying || track.isPaused)) {
      this._scrollToCurrentTrack();
    }
  };
  private _toggleSetting = ({ setting, value }: SettingChange) => {
    if (setting !== 'followTrack') return;
    this.followTrack = value;
    if (this.followTrack) this._scrollToCurrentTrack();
  };
  private _scrollToCurrentTrack() {
    if (!this.currentTrackId) return;

    this._scrollTrackIntoView(this.currentTrackId, true);
  }
  private _scrollTrackIntoView(trackId: string, onlyIfOutside = false) {
    requestAnimationFrame(() => {
      const track = this.shadowRoot?.querySelector<HTMLElement>(
        `[data-id="${CSS.escape(trackId)}"]`,
      );
      if (!track?.isConnected) return;

      const { top, bottom } = track.getBoundingClientRect();
      if (onlyIfOutside && top >= 0 && bottom <= window.innerHeight) return;

      track.scrollIntoView({ block: 'center' });
    });
  }
  async _getTracks(artist: any = this.artist, album = this.album) {
    const trackId = new URLSearchParams(window.location.search).get('id');
    this.trackIdToScroll = null;
    this.sortedDiscs = [];
    if (artist instanceof Object) {
      artist = this.artist;
    }
    const mdb = await musicdb;
    this.albumDetails = mdb.albums[`${artist}|${album}`];
    const namedDiscs = Object.keys(this.albumDetails?.discs || {});
    let discnrs: any[] = [];
    namedDiscs.forEach(name => {
      const discnr = name.substring(5);
      discnrs.push({
        discnr,
        name,
      });
    });
    discnrs = discnrs.sort((a, b) => {
      if (a.discnr < b.discnr) {
        return -1;
      }
      return 1;
    });
    this.sortedDiscs = discnrs.map(disc => this.albumDetails.discs[disc.name]);
    this.trackIdToScroll = trackId;
    this.albumRendered = true;
  }
  protected updated() {
    if (this.albumRendered) {
      // The new album may not need a scrollbar: bring the jumbotron back to
      // its default size before deciding whether a track must be scrolled to.
      this.albumRendered = false;
      this.albumDetailsElement?.resetScrollAnimations();
    }
    if (this.trackIdToScroll) {
      const trackId = this.trackIdToScroll;
      this.trackIdToScroll = null;
      this._scrollTrackIntoView(trackId);
    }
    if (this.followTrack) this._scrollToCurrentTrack();
  }
  async _setPlaylist(_event: Event, track?: Track) {
    let startIndex = 0;
    if (track?.id) {
      const trackIndex = this.albumDetails.tracks.findIndex(
        (albumTrack: Track) => albumTrack.id === track.id,
      );
      if (trackIndex !== -1) startIndex = trackIndex;
    }
    // sort before
    this._sort(this.albumDetails);
    await setCurrentPlaylist({
      name: `${
        this.albumDetails.artist.albumArtist || this.albumDetails.artist.name
      } • ${this.albumDetails.name}`,
      tracks: this.albumDetails.tracks,
      index: startIndex,
      type: 'album',
      album: this.albumDetails,
    });
    await setCurrentTime(0);
    this.playback.value?.startCurrentPlaylist();
  }
  async _appendPlaylist(e: Event) {
    e.preventDefault();
    const currentPlaylist = await getCurrentPlaylist();
    await setCurrentPlaylist({
      ...currentPlaylist,
      name: 'Queued albums',
      tracks: [...(currentPlaylist?.tracks ?? []), ...this.albumDetails.tracks],
      index: currentPlaylist?.index || 0,
      type: 'playlist',
      album: undefined,
    });
  }
  private _sort(album: Album) {
    album.tracks.sort((a: Track, b: Track): number => {
      if (a.disc < b.disc) {
        return -1;
      }
      if (a.disc === b.disc) {
        if (a.number < b.number) {
          return -1;
        } else {
          return 1;
        }
      }
      return 1;
    });
  }
  private _renderTrack(track: Track) {
    return html`<track-in-list
      @click=${(e: Event) => {
        this._setPlaylist(e, track);
      }}
      .track=${track}
      class="${track.isPaused || track.isPlaying ? 'active' : ''}"
      type="album"
      context="album"
      data-id="${track.id}"
    ></track-in-list>`;
  }
  private _renderDisc(disc: any) {
    return html`
      <div class="album-details">
        ${
          this.sortedDiscs.length > 1
            ? html` <div class="header">Disc ${disc[0].disc}</div>`
            : nothing
        }
        ${disc.map((track: Track) => this._renderTrack(track))}
      </div>
    `;
  }
  render() {
    return html` <album-details
        exportparts="album-art"
        artist="${this.artist}"
        album="${this.album}"
        @play=${(e: Event) => this._setPlaylist(e)}
        @queue=${(e: Event) => this._appendPlaylist(e)}
      ></album-details>
      <div class="container">
        ${this.sortedDiscs.map((disc: any) => this._renderDisc(disc))}
      </div>`;
  }
}
