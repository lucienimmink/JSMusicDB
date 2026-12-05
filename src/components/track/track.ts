import { html, LitElement, nothing, PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import smallMuted from '../../styles/small-muted';
import trackNav from '../../styles/track-nav';
import { playerContext } from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { pauseIcon } from '../icons/pause';
import { playIcon } from '../icons/play';
import { infoIcon } from '../icons/info';
import buttons from '../../styles/buttons';
import { OpenTrackInfoEvent } from './track-info';
import type { Track } from '../musicdb';
import { formatClock } from '../../utils/time';
import { hasMoreDiscs } from './disc-view';

@customElement('track-in-list')
export class TrackInList extends LitElement {
  @property()
  track: Track | null;
  @property({ type: String })
  type: string;
  @property({ type: String })
  context: string;
  @property({ type: Boolean })
  showAlbum: boolean;
  @property({ type: Boolean, reflect: true })
  isActive: boolean;
  /** Show the disc before the track number of a multi-disc release. */
  @property({ type: Boolean })
  showDisc: boolean;
  /** Times played, shown after the title when set. */
  @property({ type: Number })
  playcount: number | undefined;

  static get styles() {
    return [smallMuted, trackNav, buttons];
  }
  constructor() {
    super();
    this.track = null;
    this.type = 'album';
    this.context = '';
    this.showAlbum = false;
    this.isActive = false;
    this.showDisc = true;
  }
  protected readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.on('track-update', this._updatePlayer, { signal });
    },
  );
  _updatePlayer = ({ track }: PlayerTrackUpdate) => {
    this._update(track);
  };
  _update(track: Track) {
    if (track?.id === this.track?.id) {
      this.track = { ...track };
      return;
    }
    // Rows for other tracks only need to render when they stop being the
    // active row; skipping the rest avoids re-rendering every row on every
    // playback tick.
    if (
      this.track &&
      (this.isActive || this.track.isPlaying || this.track.isPaused)
    ) {
      this.track.isPlaying = false;
      this.track.isPaused = false;
      this.isActive = false;
      this.requestUpdate();
    }
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.isActive = false;
  }
  protected updated(_changedProperties: PropertyValues): void {
    if (_changedProperties.has('track')) {
      this.isActive = !!(this.track?.isPlaying || this.track?.isPaused);
    }
  }

  private _renderTime() {
    return html`${formatClock(this.track?.duration ?? 0)} <br />
      ${
        this.track?.isPlaying || this.track?.isPaused
          ? html`
              <span class="small muted if-active"
                >${formatClock(this.track?.position ?? 0, this.track?.duration)}</span
              >
            `
          : nothing
      }
      ${
        this.type !== 'album' && !this.track?.isPlaying && !this.track?.isPaused
          ? html` <span class="small muted">${this.track?.type}</span> `
          : nothing
      }`;
  }
  // On an album page the discs have their own headers; elsewhere, unless
  // turned off, a track of a multi-disc release shows its disc before the
  // track number.
  private get _showsDisc() {
    return (
      this.showDisc && this.context !== 'album' && hasMoreDiscs(this.track)
    );
  }
  private _renderNumber() {
    return this._showsDisc
      ? html`<span class="disc">${this.track?.disc} &bull;</span>
          ${this.track?.number}`
      : html` ${this.track?.number} `;
  }
  private _showInfo(e: Event) {
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (this.track) this.dispatchEvent(new OpenTrackInfoEvent(this.track));
  }
  render() {
    return html`
      <div
        class="track ${this.isActive ? 'active' : ''} ${
          this.context === 'album' ? 'album-track' : ''
        }"
      >
        ${
          this.type === 'album'
            ? html`
                <span class="num ${this._showsDisc ? 'with-disc' : ''}">
                  ${
                    this.isActive
                      ? html`
                          ${
                            this.track?.isPlaying
                              ? html`${playIcon}`
                              : html`${pauseIcon}`
                          }
                        `
                      : this._renderNumber()
                  }
                </span>
              `
            : nothing
        }
        <span class="title">
          ${
            this.type !== 'album'
              ? html`
                  ${
                    this.isActive
                      ? html`
                          ${
                            this.track?.isPlaying
                              ? html`${playIcon}`
                              : html`${pauseIcon}`
                          }
                        `
                      : nothing
                  }
                `
              : nothing
          }
          ${this.track?.title}${
            this.playcount === undefined
              ? nothing
              : html` <span class="small muted"
                  >(${this.playcount} ${this.playcount === 1 ? 'time' : 'times'}
                  played)</span
                >`
          }
          <br />
          <span class="small muted"
            >${this.track?.trackArtist}${
              this.showAlbum ? html` • ${this.track?.album?.name}` : nothing
            }</span
          >
        </span>
        <span class="info" @click=${this._showInfo}>${infoIcon}</span>
        <span class="time"> ${this._renderTime()} </span>
      </div>
    `;
  }
}
