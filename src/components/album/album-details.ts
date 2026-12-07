import { Task } from '@lit/task';
import { LitElement, html, nothing } from 'lit';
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
import frostedGlass from '../../styles/frosted-glass';
import responsive from '../../styles/responsive';
import smallMuted from '../../styles/small-muted';
import motion from '../../styles/motion';
import {
  navigationContext,
  playerContext,
  settingsContext,
} from '../../services/contexts';
import {
  PLAY_PLAYER_START,
  type PlayerTrackUpdate,
} from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { getSettingByName } from '../../utils/settings';
import { startViewTransition } from '../../utils/view-transitions';
import { AlbumArtEvent } from './album-art-event';
import type { AlbumArt } from '../album-art/album-art';
import { hqIcon } from '../icons/hq';
import musicdb from '../musicdb';
import '../track/track';
import { seekFraction, setSeekHover } from '../../utils/seekbar';
import { keyed } from 'lit/directives/keyed.js';
import { styleMap } from 'lit/directives/style-map.js';
import { slideInClass, type SlideDirection } from '../../utils/animations';
import { playIcon } from '../icons/play';
import { pauseIcon } from '../icons/pause';
import { timesIcon } from '../icons/times';
import type { Track } from '../musicdb';
import { formatClock, formatDuration } from '../../utils/time';

const DUMMY_ALBUM = {
  dummy: true,
  artist: { name: 'Dummy' },
  name: 'Dummy',
  year: 2000,
  tracks: [],
  type: 'dummy',
};

@customElement('album-details')
export class AlbumDetails extends LitElement {
  @query('dialog')
  private dialog!: HTMLDialogElement | null;
  @property()
  artist: string;
  @property()
  album: string;

  private readonly details = new Task(this, {
    task: async ([artist, album]) =>
      (await musicdb).albums[`${artist}|${album}`] ?? null,
    args: () => [this.artist, this.album],
  });
  get albumDetails(): any {
    return this.details.value === undefined ? DUMMY_ALBUM : this.details.value;
  }
  @state()
  replayGainApplied: boolean;
  @state()
  showNowPlayingInAlbumOverlay: boolean;
  @state()
  track: any;
  @state()
  private heroArt: string | null = null;
  @state()
  private titleKey = 0;
  private titleDirection: SlideDirection = 'up';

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
      frostedGlass,
      albumDetails,
      smallMuted,
      responsive,
      motion,
    ];
  }

  constructor() {
    super();
    this.artist = '';
    this.album = '';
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

  resetScrollAnimations() {
    for (const animation of this.shadowRoot?.getAnimations() ?? []) {
      animation.cancel();
      animation.play();
    }
  }
  calculateLength(tracks: Track[]) {
    let duration = 0;
    if (tracks) {
      tracks.forEach(track => {
        duration += track.duration;
      });
      return formatDuration(duration);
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
    this.heroArt = isDefault ? null : e.detail.art;
    this.dispatchEvent(new AlbumArtEvent(isDefault ? null : e.detail.art));
  }
  private _cancelModal(e: Event) {
    e.preventDefault();
    this._closeModal();
  }
  _getModalDimension() {
    return Math.min(window.innerHeight, window.innerHeight) - 300;
  }

  private latestTrack: PlayerTrackUpdate['track'] | null = null;
  _updatePlayer = ({ track, type, direction }: PlayerTrackUpdate) => {
    this.latestTrack = track;
    if (!this.showNowPlayingInAlbumOverlay || !this._isModalOpen()) return;
    if (type === PLAY_PLAYER_START) {
      this.titleDirection = direction ?? 'up';
      this.titleKey++;
    }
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
        >${formatClock(this.track?.position ?? 0, this.track?.duration)}</span
      >
      <span class="total small lg-up-inline"
        >&nbsp;/&nbsp;${formatClock(this.track?.duration ?? 0)}</span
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
      ? html`<div class="now-playing frosted-glass">
            ${this._renderControls()}
            <div class="playing">
              <span class="small"
                >${this.track?.isPlaying ? html`playing` : `paused`}</span
              >
              ${keyed(
                this.titleKey,
                html`<span
                  class="title ${slideInClass(
                    this.titleKey,
                    this.titleDirection,
                  )}"
                  >${this.track?.title}</span
                >`,
              )}
            </div>
            ${this._renderTime()}
          </div>
          ${this._renderProgressBar()}`
      : nothing;
  }

  private _renderButtons() {
    return html`<h4>
      <button
        class="btn btn-primary"
        data-testid="play-album"
        @click=${this._playAlbum}
      >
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
        ${
          this.heroArt
            ? html`<div
                class="backdrop"
                aria-hidden="true"
                style=${styleMap({
                  backgroundImage: `url("${this.heroArt.replaceAll('"', '%22')}")`,
                })}
              ></div>`
            : nothing
        }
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
            data-testid="album-art"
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
