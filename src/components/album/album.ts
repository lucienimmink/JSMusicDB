import { LitElement, PropertyValueMap, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import album from '../../styles/album';
import container from '../../styles/container';
import headers from '../../styles/headers';
import { global as EventBus } from '../../utils/EventBus';
import { REFRESH } from '../../utils/musicdb';
import {
  UPDATE_PLAYER,
  getCurrentPlaylist,
  setCurrentPlaylist,
  setCurrentTime,
  startPlaylist,
} from '../../utils/player';
import { TOGGLE_SETTING, getSettingByName } from '../../utils/settings';
import musicdb from '../musicdb';
import '../track/track';
import './album-details';

@customElement('tracks-in-album')
export class Album extends LitElement {
  @property()
  artist: string;
  @property()
  album: string;

  @state()
  albumDetails: any;
  @state()
  sortedDiscs: Array<any>;

  private trackIdToScroll: string | null = null;
  private currentTrackId: string | null = null;
  private followTrack = false;

  static get styles() {
    return [container, headers, album];
  }
  constructor() {
    super();
    this.artist = '';
    this.album = '';
    this.albumDetails = {};
    this.sortedDiscs = [];
  }
  protected willUpdate(
    _changedProperties: PropertyValueMap<any> | Map<PropertyKey, unknown>,
  ): void {
    if (_changedProperties.has('album')) {
      this._getTracks();
    }
  }
  connectedCallback() {
    super.connectedCallback();
    EventBus.on(REFRESH, this._getTracks, this);
    EventBus.on(UPDATE_PLAYER, this._updatePlayer, this);
    EventBus.on(TOGGLE_SETTING, this._toggleSetting, this);
    this.currentTrackId =
      (window as Window & { _track?: { id?: string } })._track?.id ?? null;
    void getSettingByName('followTrack').then(followTrack => {
      this.followTrack = !!followTrack;
      if (this.followTrack) this._scrollToCurrentTrack();
    });
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    EventBus.off(REFRESH, this._getTracks, this);
    EventBus.off(UPDATE_PLAYER, this._updatePlayer, this);
    EventBus.off(TOGGLE_SETTING, this._toggleSetting, this);
  }
  private _updatePlayer = (
    _target: object,
    {
      current,
    }: { current?: { id?: string; isPlaying?: boolean; isPaused?: boolean } },
  ) => {
    if (!current?.id) return;
    this.currentTrackId = current.id;
    if (this.followTrack && (current.isPlaying || current.isPaused)) {
      this._scrollToCurrentTrack();
    }
  };
  private _toggleSetting = (
    _target: object,
    { setting, value }: { setting: string; value: boolean },
  ) => {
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
    const mdb: any = await musicdb;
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
  }
  protected updated() {
    if (this.trackIdToScroll) {
      const trackId = this.trackIdToScroll;
      this.trackIdToScroll = null;
      this._scrollTrackIntoView(trackId);
    }
    if (this.followTrack) this._scrollToCurrentTrack();
  }
  // @ts-ignore
  async _setPlaylist(e: Event, track = { id: undefined }) {
    let startIndex = 0;
    if (track?.id) {
      const trackIndex = this.albumDetails.tracks.findIndex(
        (albumTrack: any) => albumTrack.id === track.id,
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
    startPlaylist(this);
  }
  async _appendPlaylist(e: Event) {
    e.preventDefault();
    const currentPlaylist = (await getCurrentPlaylist()) || {};
    currentPlaylist.name = 'Queued albums';
    currentPlaylist.tracks = [
      ...currentPlaylist.tracks,
      ...this.albumDetails.tracks,
    ];
    currentPlaylist.index = currentPlaylist.index || 0;
    currentPlaylist.type = 'playlist';
    delete currentPlaylist.album;
    await setCurrentPlaylist(currentPlaylist);
  }
  private _sort(album: any) {
    album.tracks.sort((a: any, b: any): number => {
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
  private _renderTrack(track: any) {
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
        ${disc.map((track: any) => this._renderTrack(track))}
      </div>
    `;
  }
  render() {
    return html` <album-details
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
