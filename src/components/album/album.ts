import { Task } from '@lit/task';
import { SettingWatch } from '../../services/setting-watch';
import { LitElement, html, nothing } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import album from '../../styles/album';
import container from '../../styles/container';
import headers from '../../styles/headers';
import trackList from '../../styles/track-list';
import { libraryContext, playerContext } from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { CANT_QUEUE, followedMusic } from '../../utils/followed-music';
import { ToastEvent } from '../toast/toast-event';
import {
  getCurrentPlaylist,
  playAlbum,
  setCurrentPlaylist,
} from '../../utils/player';
import musicdb from '../musicdb';
import '../track/track';
import './album-details';
import type { AlbumDetails } from './album-details';
import type { Album, Track } from '../musicdb';

@customElement('tracks-in-album')
export class TracksInAlbum extends LitElement {
  @property()
  artist = '';
  @property()
  album = '';

  private readonly tracks = new Task(this, {
    task: async ([artist, album]) => {
      const trackId = new URLSearchParams(location.search).get('id');
      this.trackIdToScroll = null;
      const albumDetails: Album | undefined = (await musicdb).albums[
        `${artist}|${album}`
      ];
      this.trackIdToScroll = trackId;
      this.albumRendered = true;
      return albumDetails;
    },
    args: () => [this.artist, this.album],
  });
  get albumDetails(): Album | undefined {
    return this.tracks.value;
  }
  get sortedDiscs(): Track[][] {
    return this.tracks.value?.sortedDiscs ?? [];
  }

  @query('album-details')
  private albumDetailsElement!: AlbumDetails | null;

  private trackIdToScroll: string | null = null;
  private albumRendered = false;
  private currentTrackId: string | null = null;
  private followTrack = false;

  static styles = [container, headers, trackList, album];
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
      library.on('refresh', () => void this.tracks.run(), { signal });
    },
  );
  protected readonly followSetting = new SettingWatch(
    this,
    'followTrack',
    followTrack => {
      this.followTrack = !!followTrack;
      if (this.followTrack) this._scrollToCurrentTrack();
    },
  );
  connectedCallback() {
    super.connectedCallback();
    this.currentTrackId = this.playback.value?.currentTrack?.id ?? null;
  }
  private _updatePlayer = ({ track }: PlayerTrackUpdate) => {
    if (!track?.id) return;
    const isNewTrack = track.id !== this.currentTrackId;
    this.currentTrackId = track.id;
    if (this.followTrack && isNewTrack && (track.isPlaying || track.isPaused)) {
      this._scrollToCurrentTrack();
    }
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
  protected updated() {
    if (this.albumRendered) {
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
    if (this.albumDetails) await playAlbum(this.albumDetails, track);
  }
  async _appendPlaylist(e: Event) {
    e.preventDefault();
    // the playlist is that device's: it can start another, but not add to it
    if (followedMusic()) {
      this.dispatchEvent(new ToastEvent(CANT_QUEUE));
      return;
    }
    const currentPlaylist = await getCurrentPlaylist();
    await setCurrentPlaylist({
      ...currentPlaylist,
      name: 'Queued albums',
      tracks: [
        ...(currentPlaylist?.tracks ?? []),
        ...(this.albumDetails?.tracks ?? []),
      ],
      index: currentPlaylist?.index || 0,
      type: 'playlist',
      album: undefined,
    });
  }
  private _renderTrack(track: Track, index: number) {
    return html`<track-in-list
      @click=${(e: Event) => {
        this._setPlaylist(e, track);
      }}
      .track=${track}
      class="${track.isPaused || track.isPlaying ? 'active' : ''}"
      type="album"
      context="album"
      data-id="${track.id}"
      ?striped=${index % 2 === 1}
    ></track-in-list>`;
  }
  private _renderDisc(disc: Track[]) {
    return html`
      <div class="album-details">
        ${
          this.sortedDiscs.length > 1
            ? html` <div class="header">Disc ${disc[0].disc}</div>`
            : nothing
        }
        <div class="track-list">
          ${disc.map((track, index) => this._renderTrack(track, index))}
        </div>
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
        ${this.sortedDiscs.map(disc => this._renderDisc(disc))}
      </div>`;
  }
}
