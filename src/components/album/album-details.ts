import timespan from '@addasoft/timespan';
import { LitElement, html, nothing } from 'lit';
import {
  customElement,
  property,
  state,
  eventOptions,
} from 'lit/decorators.js';
import albumDetails from '../../styles/album-details';
import buttons from '../../styles/buttons';
import progress from '../../styles/progress-bar';
import container from '../../styles/container';
import responsive from '../../styles/responsive';
import smallMuted from '../../styles/small-muted';
import { global as EventBus } from '../../utils/EventBus';
import { TOGGLE_SETTING, getSettingByName } from '../../utils/settings';
import {
  SET_POSITION,
  TOGGLE_PLAY_PAUSE_PLAYER,
  UPDATE_PLAYER,
} from '../../utils/player';
import { hqIcon } from '../icons/hq';
import musicdb from '../musicdb';
import '../track/track';
import { LOCALE } from '../../utils/date';
import { TOGGLE_OVERFLOW_HIDDEN } from '../side-nav/side-nav';
import { styleMap } from 'lit/directives/style-map.js';
import { playIcon } from '../icons/play';
import { pauseIcon } from '../icons/pause';
import { timesIcon } from '../icons/times';

@customElement('album-details')
export class AlbumDetails extends LitElement {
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

  static get styles() {
    return [container, buttons, albumDetails, progress, smallMuted, responsive];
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
    getSettingByName('replaygain').then(async (replaygain: any) => {
      this.replayGainApplied = replaygain;
    });
    getSettingByName('showNowPlayingInAlbumOverlay').then(
      async (showNowPlayingInAlbumOverlay: any) => {
        this.showNowPlayingInAlbumOverlay = showNowPlayingInAlbumOverlay;
      },
    );
  }

  connectedCallback() {
    super.connectedCallback();
    EventBus.on(TOGGLE_SETTING, this._doToggleSettings, this);
    EventBus.on(UPDATE_PLAYER, this._updatePlayer, this);
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    EventBus.off(TOGGLE_SETTING, this._doToggleSettings, this);
    EventBus.on(UPDATE_PLAYER, this._updatePlayer, this);
  }
  _doToggleSettings() {
    getSettingByName('replaygain').then(async (replaygain: any) => {
      this.replayGainApplied = replaygain;
    });
    getSettingByName('showNowPlayingInAlbumOverlay').then(
      async (showNowPlayingInAlbumOverlay: any) => {
        this.showNowPlayingInAlbumOverlay = showNowPlayingInAlbumOverlay;
      },
    );
  }

  async attributeChangedCallback(name: any, oldval: any, newval: any) {
    if (name === 'album') {
      await this.getDetails(this.artist, newval);
    }
    super.attributeChangedCallback(name, oldval, newval);
  }
  async getDetails(artist = this.artist, album = this.album) {
    const mdb: any = await musicdb;
    this.albumDetails = mdb.albums[`${artist}|${album}`];
  }
  calculateLength(tracks: Array<any>) {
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
  @eventOptions({ passive: true })
  _openModal() {
    this.shadowRoot?.querySelector('dialog')?.showModal();
    EventBus.emit(TOGGLE_OVERFLOW_HIDDEN, this, true);
  }
  @eventOptions({ passive: true })
  _closeModal() {
    // @ts-ignore
    this.shadowRoot?.querySelector('dialog')?.requestClose();
    EventBus.emit(TOGGLE_OVERFLOW_HIDDEN, this, false);
  }
  _getModalDimension() {
    return Math.min(window.innerHeight, window.innerHeight) - 300;
  }

  _updatePlayer = (_target: any, { current }: { current: any }) => {
    // this._update(current);
    this.track = { ...current };
    this.requestUpdate();
  };

  _setPosition(e: any) {
    const perc = e.offsetX / e.currentTarget.offsetWidth;
    const pos = (this.track.duration / 1000) * perc;
    EventBus.emit(SET_POSITION, this, pos);
  }

  _togglePlayPause() {
    EventBus.emit(TOGGLE_PLAY_PAUSE_PLAYER, this);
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
      @click=${(e: Event) => this._setPosition(e)}
    >
      <div
        class="progress-bar ${this.track?.isPlaying ? '' : 'paused'}"
        style=${styleMap({
          '--progress-perc':
            (this.track?.position / this.track?.duration) * 100 + '%',
        })}
      ></div>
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
      class="btn close"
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
            @click=${this._openModal}
          ></album-art>
          <dialog
            @close=${this._closeModal}
            @cancel=${this._closeModal}
            class="album-art-modal"
          >
            <div
              class="wrapper"
              style="max-width: ${this._getModalDimension()}px"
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
