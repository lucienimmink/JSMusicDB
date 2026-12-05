import timespan from '@addasoft/timespan';
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import {
  customElement,
  eventOptions,
  property,
  query,
  state,
} from 'lit/decorators.js';
import albumDetails from '../../styles/album-details';
import buttons from '../../styles/buttons';
import progress from '../../styles/progress-bar';
import seekbar from '../../styles/seekbar';
import container from '../../styles/container';
import responsive from '../../styles/responsive';
import smallMuted from '../../styles/small-muted';
import {
  navigationContext,
  playerContext,
  settingsContext,
} from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { getSettingByName } from '../../utils/settings';
import { startViewTransition } from '../../utils/view-transitions';
import { AlbumArtEvent } from './album-art-event';
import type { AlbumArt } from '../album-art/album-art';
import { hqIcon } from '../icons/hq';
import musicdb from '../musicdb';
import '../track/track';
import { LOCALE } from '../../utils/date';
import { seekFraction, setSeekHover } from '../../utils/seekbar';
import { styleMap } from 'lit/directives/style-map.js';
import { playIcon } from '../icons/play';
import { pauseIcon } from '../icons/pause';
import { timesIcon } from '../icons/times';
import type { Track } from '../musicdb';

@customElement('album-details')
export class AlbumDetails extends LitElement {
  @query('dialog')
  private dialog!: HTMLDialogElement | null;
  @property()
  artist: string;
  @property()
  album: string;

  @state()
  albumDetails: any;
  @state()
  replayGainApplied: boolean;
  @state()
  showNowPlayingInAlbumOverlay: boolean;
  @state()
  track: any;

  static readonly SCROLLOFFSET = 160;

  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.on('track-update', this._updatePlayer, { signal });
    },
  );
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', () => this._doToggleSettings(), { signal });
    },
  );

  static get styles() {
    return [
      container,
      buttons,
      progress,
      seekbar,
      albumDetails,
      smallMuted,
      responsive,
    ];
  }

  constructor() {
    super();
    this.artist = '';
    this.album = '';
    this.albumDetails = {
      dummy: true,
      artist: { name: 'Dummy' },
      name: 'Dummy',
      year: 2000,
      tracks: [],
      type: 'dummy',
    };
    this.track = null;
    this.replayGainApplied = false;
    this.showNowPlayingInAlbumOverlay = false;
    void this._doToggleSettings();
  }

  async _doToggleSettings() {
    const [replaygain, showNowPlaying] = await Promise.all([
      getSettingByName('replaygain'),
      getSettingByName('showNowPlayingInAlbumOverlay'),
    ]);
    this.replayGainApplied = !!replaygain;
    this.showNowPlayingInAlbumOverlay = !!showNowPlaying;
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (changed.has('artist') || changed.has('album')) void this.getDetails();
  }
  /**
   * The jumbotron shrinks with a scroll-driven animation on the root scroller.
   * When the page stops being scrollable (a short album) that timeline goes
   * inactive and the animations keep their last progress, leaving the
   * jumbotron small. Restarting them resyncs them with the current scroll
   * position, so a page without a scrollbar shows the default size.
   */
  resetScrollAnimations() {
    for (const animation of this.shadowRoot?.getAnimations() ?? []) {
      animation.cancel();
      animation.play();
    }
  }
  async getDetails(artist = this.artist, album = this.album) {
    const mdb = await musicdb;
    this.albumDetails = mdb.albums[`${artist}|${album}`];
  }
  calculateLength(tracks: Track[]) {
    let duration = 0;
    if (tracks) {
      tracks.forEach(track => {
        duration += track.duration;
      });
      return timespan(duration, true, LOCALE);
    }
    return 0;
  }
  _playAlbum(e: Event) {
    e.preventDefault();
    this.dispatchEvent(new Event('play'));
  }
  _queueAlbum(e: Event) {
    e.preventDefault();
    this.dispatchEvent(new Event('queue'));
  }
  /*
   * Opening and closing run in a view transition. Both arts are exported as
   * the album-art part, which view-transitions.css names; while the overlay
   * is open the hero drops the name (see album-details styles), so the art
   * grows into the overlay and shrinks back into the hero. The overlay art
   * loads up front (no-lazy) so there is an image to grow into.
   */
  @eventOptions({ passive: true })
  _openModal() {
    if (this.latestTrack) this.track = { ...this.latestTrack };
    startViewTransition(() => this.dialog?.showModal());
    this.navigation.value?.setScrollLocked(true);
  }
  @eventOptions({ passive: true })
  _closeModal() {
    if (this.dialog?.open) startViewTransition(() => this.dialog?.close());
    this.navigation.value?.setScrollLocked(false);
  }
  private _heroArt(e: CustomEvent<{ art: string }>) {
    e.stopPropagation();
    const { isDefault } = e.currentTarget as AlbumArt;
    this.dispatchEvent(new AlbumArtEvent(isDefault ? null : e.detail.art));
  }
  /** Escape: close through the transition instead of instantly. */
  private _cancelModal(e: Event) {
    e.preventDefault();
    this._closeModal();
  }
  _getModalDimension() {
    return Math.min(window.innerHeight, window.innerHeight) - 300;
  }

  private latestTrack: PlayerTrackUpdate['track'] | null = null;
  _updatePlayer = ({ track }: PlayerTrackUpdate) => {
    this.latestTrack = track;
    // The progress is only rendered inside the open album art modal.
    if (!this.showNowPlayingInAlbumOverlay || !this._isModalOpen()) return;
    this.track = { ...track };
  };
  private _isModalOpen() {
    return !!this.dialog?.open;
  }

  _setPosition(e: MouseEvent) {
    if (!this.track) return;
    const perc = seekFraction(e, e.currentTarget as HTMLElement);
    this.playback.value?.setPosition((this.track.duration / 1000) * perc);
  }
  _setHoverPosition(e: PointerEvent) {
    if (this.track) setSeekHover(e, this.track.duration);
  }

  _togglePlayPause() {
    this.playback.value?.togglePlayPause();
  }

  private _renderControls() {
    return html`<div class="controls">
      <button
        class="btn"
        @click=${() => this._togglePlayPause()}
        aria-label="${this.track?.isPlaying ? 'pause' : 'play'} track"
        title="${this.track?.isPlaying ? 'pause' : 'play'} track"
      >
        ${this.track?.isPlaying ? pauseIcon : playIcon}
      </button>
    </div>`;
  }

  // Same seekbar as the player bar (styles/seekbar.ts).
  private _renderProgressBar() {
    return html`<div
      class="progress"
      @click=${(e: MouseEvent) => this._setPosition(e)}
      @pointermove=${(e: PointerEvent) => this._setHoverPosition(e)}
    >
      <div class="track">
        <div
          class="progress-bar progress-buffered-bar"
          style=${styleMap({
            '--progress-perc':
              ((this.track?.buffered?.end ?? 0) / this.track?.duration) * 100 +
              '%',
          })}
        ></div>
        <div
          class="progress-bar ${this.track?.isPlaying ? '' : 'paused'}"
          style=${styleMap({
            '--progress-perc':
              (this.track?.position / this.track?.duration) * 100 + '%',
          })}
        ></div>
      </div>
    </div>`;
  }

  private _renderTime() {
    return html`<div class="time">
      <span class="current small"
        >${timespan(this.track?.position, false, LOCALE)}</span
      >
      <span class="total small lg-up-inline"
        >&nbsp;/&nbsp;${timespan(this.track?.duration, false, LOCALE)}</span
      >
    </div>`;
  }

  private _renderCloseButton() {
    return html`<button
      class="btn btn-close"
      @click=${this._closeModal}
      aria-label="close album art modal"
      title="close album art modal"
    >
      ${timesIcon}
    </button>`;
  }

  private _renderNowPlaying() {
    return this.track
      ? html`<div class="now-playing">
            ${this._renderControls()}
            <div class="playing">
              <span class="small"
                >${this.track?.isPlaying ? html`playing` : `paused`}</span
              >
              <span class="title">${this.track?.title}</span>
            </div>
            ${this._renderTime()}
          </div>
          ${this._renderProgressBar()}`
      : nothing;
  }

  private _renderButtons() {
    return html`<h4>
      <button class="btn btn-primary" @click=${this._playAlbum}>
        Play <span>album</span>
      </button>
      <button class="btn btn-secondary" @click=${this._queueAlbum}>
        Queue <span>album</span>
      </button>
    </h4>`;
  }
  private _renderDetails() {
    return html`<div class="details">
      <h2><span>${this.albumDetails?.name}</span></h2>
      <h3>
        ${
          this.albumDetails?.artist?.albumArtist ||
          this.albumDetails?.artist?.name
        }
        ${
          this.albumDetails?.type === 'mp4' ||
          this.albumDetails?.type === 'flac'
            ? html`<span class="small muted">${hqIcon}</span>`
            : nothing
        }
      </h3>
      <h4>
        ${
          this.albumDetails?.year ? html`${this.albumDetails?.year} •` : nothing
        }
        ${this.albumDetails?.tracks?.length}
        track${this.albumDetails?.tracks?.length !== 1 ? 's' : ''} •
        ${this.calculateLength(this.albumDetails?.tracks)}
        <span class="small muted md-up-inline">
          • ${this.albumDetails?.type}
          ${
            this.replayGainApplied && this.albumDetails?.albumGain !== 0
              ? html` • Album gain: ${this.albumDetails?.albumGain} dB `
              : nothing
          }
        </span>
      </h4>
      ${this._renderButtons()}
    </div>`;
  }
  render() {
    return html`
      <div class="jumbotron">
        <div class="container ${this.albumDetails?.dummy ? 'dummy ' : ''}">
          <album-art
            artist="${
              this.albumDetails?.artist?.albumArtist ||
              this.albumDetails?.artist?.name
            }"
            album="${this.albumDetails?.name}"
            mbid="${this.albumDetails?.mbid}"
            ?static=${true}
            dimension="190"
            part="album-art"
            @art=${this._heroArt}
            @click=${this._openModal}
          ></album-art>
          <dialog
            @close=${this._closeModal}
            @cancel=${this._cancelModal}
            class="album-art-modal"
          >
            <div
              class="wrapper"
              style=${styleMap({ maxWidth: `${this._getModalDimension()}px` })}
            >
              <album-art
                artist="${
                  this.albumDetails?.artist?.albumArtist ||
                  this.albumDetails?.artist?.name
                }"
                album="${this.albumDetails?.name}"
                mbid="${this.albumDetails?.mbid}"
                dimension="${this._getModalDimension()}"
                visible="true"
                no-lazy
                part="album-art"
                ?static=${true}
                @click=${this._closeModal}
              ></album-art>
              ${this._renderCloseButton()}
              ${this.showNowPlayingInAlbumOverlay ? this._renderNowPlaying() : nothing}
            </div>
          </dialog>
          ${this._renderDetails()}
        </div>
      </div>
    `;
  }
}
