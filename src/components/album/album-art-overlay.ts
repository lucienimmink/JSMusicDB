import { LitElement, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { styleMap } from 'lit/directives/style-map.js';
import albumArtOverlay from '../../styles/album-art-overlay';
import buttons from '../../styles/buttons';
import frostedGlass from '../../styles/frosted-glass';
import motion from '../../styles/motion';
import progress from '../../styles/progress-bar';
import responsive from '../../styles/responsive';
import seekbar from '../../styles/seekbar';
import smallMuted from '../../styles/small-muted';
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
import { slideInClass, type SlideDirection } from '../../utils/animations';
import { getSettingByName } from '../../utils/settings';
import { formatClock } from '../../utils/time';
import { startViewTransition } from '../../utils/view-transitions';
import { pauseIcon } from '../icons/pause';
import { playIcon } from '../icons/play';
import { timesIcon } from '../icons/times';
import '../album-art/album-art';
import { renderSeekBar } from '../player/seek-bar';

/**
 * An album's art, large, in a modal dialog: with "Show what's playing in the
 * album art" on, the playing track sits below it with play/pause, the time
 * and a seek bar. Open it with `open()`, for instance from a thumbnail of the
 * same album; while it is open the host has an `open` attribute, so the
 * thumbnail can give up its view transition name to the large art.
 */
@customElement('album-art-overlay')
export class AlbumArtOverlay extends LitElement {
  @property()
  artist = '';
  @property()
  album = '';
  @property()
  mbid = '';
  @property({ attribute: 'album-key' })
  albumKey = '';
  /** Whether the dialog is open; reflected for the thumbnail's CSS. */
  @property({ type: Boolean, reflect: true, attribute: 'open' })
  isOpen = false;
  @query('dialog')
  private dialog?: HTMLDialogElement;
  @state()
  private showNowPlaying = false;
  @state()
  private track: PlayerTrackUpdate['track'] | null = null;
  @state()
  private titleKey = 0;
  private titleDirection: SlideDirection = 'up';
  private latestTrack: PlayerTrackUpdate['track'] | null = null;

  static styles = [
    buttons,
    progress,
    seekbar,
    frostedGlass,
    smallMuted,
    responsive,
    motion,
    albumArtOverlay,
  ];

  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      this.latestTrack = playback.currentTrack ?? null;
      playback.on('track-update', this._updatePlayer, { signal });
    },
  );
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', () => void this._readSettings(), { signal });
    },
  );

  connectedCallback() {
    super.connectedCallback();
    void this._readSettings();
  }

  private async _readSettings() {
    this.showNowPlaying = !!(await getSettingByName(
      'showNowPlayingInAlbumOverlay',
    ));
  }

  /*
   * The `open` attribute moves the album-art transition name from the
   * thumbnail to the large art, so it changes inside the transition's
   * update: the old snapshot still has the name on the art it zooms from,
   * the new one on the art it zooms to, and never on both at once.
   */
  open() {
    if (this.latestTrack) this.track = { ...this.latestTrack };
    startViewTransition(async () => {
      this.isOpen = true;
      this.dialog?.showModal();
      await this.updateComplete;
    });
    this.navigation.value?.setScrollLocked(true);
  }

  close() {
    if (this.dialog?.open) {
      startViewTransition(async () => {
        this.dialog?.close();
        this.isOpen = false;
        await this.updateComplete;
      });
    } else {
      this.isOpen = false;
    }
    this.navigation.value?.setScrollLocked(false);
  }

  private _cancel(event: Event) {
    event.preventDefault();
    this.close();
  }

  private get _dimension() {
    return window.innerHeight - 300;
  }

  private _updatePlayer = ({ track, type, direction }: PlayerTrackUpdate) => {
    this.latestTrack = track;
    if (!this.showNowPlaying || !this.dialog?.open) return;
    if (type === PLAY_PLAYER_START) {
      this.titleDirection = direction ?? 'up';
      this.titleKey++;
    }
    this.track = { ...track };
  };

  private _renderControls() {
    const action = this.track?.isPlaying ? 'pause' : 'play';
    return html`<div class="controls">
      <button
        class="btn"
        @click=${() => this.playback.value?.togglePlayPause()}
        aria-label="${action} track"
        title="${action} track"
      >
        ${this.track?.isPlaying ? pauseIcon : playIcon}
      </button>
    </div>`;
  }

  private _renderProgressBar() {
    return renderSeekBar({
      track: this.track,
      onSeek: seconds => this.playback.value?.setPosition(seconds),
    });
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

  private _renderNowPlaying() {
    if (!this.track) return nothing;
    return html`<div class="bar">
      <div class="now-playing frosted-glass">
        ${this._renderControls()}
        <div class="playing">
          <span class="small"
            >${this.track.isPlaying ? html`playing` : `paused`}</span
          >
          ${keyed(
            this.titleKey,
            html`<span
              class="title ${slideInClass(this.titleKey, this.titleDirection)}"
              >${this.track.title}</span
            >`,
          )}
        </div>
        ${this._renderTime()}
      </div>
      ${this._renderProgressBar()}
    </div>`;
  }

  render() {
    return html`<dialog
      @close=${this.close}
      @cancel=${this._cancel}
      class="album-art-modal"
      aria-label="Album art of ${this.album}"
    >
      <div
        class="wrapper"
        style=${styleMap({ maxWidth: `${this._dimension}px` })}
      >
        <album-art
          artist=${this.artist}
          album=${this.album}
          mbid=${this.mbid}
          album-key=${this.albumKey}
          dimension=${this._dimension}
          visible="true"
          no-lazy
          part="album-art"
          ?static=${true}
          @click=${this.close}
        ></album-art>
        <button
          class="btn btn-close"
          @click=${this.close}
          aria-label="Close"
          title="Close"
        >
          ${timesIcon}
        </button>
        ${this.showNowPlaying ? this._renderNowPlaying() : nothing}
      </div>
    </dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'album-art-overlay': AlbumArtOverlay;
  }
}
