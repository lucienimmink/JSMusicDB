import { Task } from '@lit/task';
import { SettingWatch } from '../../services/setting-watch';
import { LitElement, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import albumDetails from '../../styles/album-details';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import responsive from '../../styles/responsive';
import smallMuted from '../../styles/small-muted';
import motion from '../../styles/motion';
import { CANT_QUEUE } from '../../utils/followed-music';
import { followContext, libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { AlbumArtEvent } from './album-art-event';
import './album-art-overlay';
import type { AlbumArtOverlay } from './album-art-overlay';
import type { AlbumArt } from '../album-art/album-art';
import { hqIcon } from '../icons/hq';
import { toPluginAlbum } from '../../plugins/convert';
import type { PluginAlbum } from '../../plugins/api.js';
import '../plugins/plugin-page-actions';
import '../replaygain/replaygain-action';
import musicdb from '../musicdb';
import '../track/track';
import { styleMap } from 'lit/directives/style-map.js';
import type { Album, Track } from '../musicdb';
import { formatDuration } from '../../utils/time';
import { formatFileType } from '../../utils/file-type';
import {
  albumArtistName,
  artistName,
  totalDuration,
} from '../../utils/album-info';

/** An album as the header shows it: a placeholder until the real one is known. */
type ShownAlbum = Omit<Partial<Album>, 'artist'> & {
  artist?: { name?: string };
  dummy?: boolean;
};

const DUMMY_ALBUM: ShownAlbum = {
  dummy: true,
  artist: { name: 'Dummy' },
  name: 'Dummy',
  year: '2000',
  tracks: [],
  type: 'dummy',
};

@customElement('album-details')
export class AlbumDetails extends LitElement {
  @query('album-art-overlay')
  private overlay?: AlbumArtOverlay;
  @property()
  artist = '';
  @property()
  album = '';

  private readonly details = new Task(this, {
    task: async ([artist, album]) =>
      (await musicdb).albums[`${artist}|${album}`] ?? null,
    args: () => [this.artist, this.album],
  });
  get albumDetails(): ShownAlbum {
    return this.details.value === undefined ? DUMMY_ALBUM : this.details.value;
  }
  @state()
  replayGainApplied = false;
  @state()
  private heroArt: string | null = null;

  static readonly SCROLLOFFSET = 160;

  /** The album as plugins' buttons get it, made once per album. */
  private subjectOf?: unknown;
  private subject?: PluginAlbum;
  private get pluginSubject() {
    const album = this.details.value;
    if (album !== this.subjectOf) {
      this.subjectOf = album;
      this.subject = album ? toPluginAlbum(album) : undefined;
    }
    return this.subject;
  }

  /** A reloaded collection has new albums: show the new one. */
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.details.run(), { signal });
    },
  );

  /** Following another device: its playlist can't be added to. */
  private readonly follow = new ServiceConsumer(
    this,
    followContext,
    (follow, signal) => {
      follow.on('followed-change', () => this.requestUpdate(), { signal });
      // it may have been updated meanwhile
      follow.on('playing-change', () => this.requestUpdate(), { signal });
      this.requestUpdate();
    },
  );

  protected readonly replayGainSetting = new SettingWatch(
    this,
    'replaygain',
    replayGain => (this.replayGainApplied = !!replayGain),
  );

  static styles = [
    container,
    buttons,
    albumDetails,
    smallMuted,
    responsive,
    motion,
  ];

  constructor() {
    super();
  }

  resetScrollAnimations() {
    for (const animation of this.shadowRoot?.getAnimations() ?? []) {
      animation.cancel();
      animation.play();
    }
  }
  calculateLength(tracks: Track[] = []) {
    return tracks ? formatDuration(totalDuration(tracks)) : 0;
  }
  _playAlbum(e: Event) {
    e.preventDefault();
    this.dispatchEvent(new Event('play'));
  }
  _queueAlbum(e: Event) {
    e.preventDefault();
    this.dispatchEvent(new Event('queue'));
  }
  _openModal() {
    this.overlay?.open();
  }
  private _heroArt(e: CustomEvent<{ art: string }>) {
    e.stopPropagation();
    const { isDefault } = e.currentTarget as AlbumArt;
    this.heroArt = isDefault ? null : e.detail.art;
    this.dispatchEvent(new AlbumArtEvent(isDefault ? null : e.detail.art));
  }
  private _renderButtons() {
    // a press on it still says why
    const follow = this.follow.value;
    const cantQueue =
      follow?.followed && !follow.canAppend ? CANT_QUEUE : undefined;
    return html`<div class="actions">
      <button
        class="btn btn-primary"
        data-testid="play-album"
        @click=${this._playAlbum}
      >
        Play <span>album</span>
      </button>
      <button
        class="btn btn-secondary"
        data-testid="queue-album"
        aria-disabled=${cantQueue ? 'true' : nothing}
        aria-description=${cantQueue ?? nothing}
        title=${cantQueue ?? nothing}
        @click=${this._queueAlbum}
      >
        Queue <span>album</span>
      </button>
      ${
        this.replayGainApplied
          ? html`<replaygain-action
              .album=${this.details.value}
              @replaygain=${() => this.requestUpdate()}
            ></replaygain-action>`
          : nothing
      }
      <plugin-page-actions
        point="albumActions"
        .subject=${this.pluginSubject}
      ></plugin-page-actions>
    </div>`;
  }
  private _renderDetails() {
    return html`<div class="details">
      <h2><span>${this.albumDetails?.name}</span></h2>
      <h3>
        ${albumArtistName(this.albumDetails)}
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
          • ${formatFileType(this.albumDetails?.type)}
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
            artist="${artistName(this.albumDetails?.artist)}"
            album="${this.albumDetails?.name}"
            mbid="${this.albumDetails?.mbid}"
            album-key="${this.albumDetails?.key ?? ''}"
            ?static=${true}
            dimension="190"
            part="album-art"
            data-testid="album-art"
            @art=${this._heroArt}
            @click=${this._openModal}
          ></album-art>
          <album-art-overlay
            exportparts="album-art"
            artist="${artistName(this.albumDetails?.artist)}"
            album="${this.albumDetails?.name}"
            mbid="${this.albumDetails?.mbid}"
            album-key="${this.albumDetails?.key ?? ''}"
          ></album-art-overlay>
          ${this._renderDetails()}
        </div>
      </div>
    `;
  }
}
