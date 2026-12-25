import { isLocalTrack } from '../musicdb/local';
import { localArtUrl } from '../../utils/drop/art';
import { css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import boxedList from '../../styles/boxed-list';
import dialog from '../../styles/dialog';
import { navigationContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { AppDialog, DIALOG_ID, dialogHeader } from '../dialog/app-dialog';
import type { Track } from '../musicdb';
import { formatClock } from '../../utils/time';
import { formatFileType } from '../../utils/file-type';
import { artistName } from '../../utils/album-info';

export { OpenTrackInfoEvent } from './track-info-event';

export const channelsText = (channels: number) => {
  if (channels === 1) return 'Mono';
  if (channels === 2) return 'Stereo';
  if (channels > 2) return `${channels} channels`;
  return '';
};

/**
 * A track's properties, as an AdwDialog: the album art, then groups of
 * property rows. It closes on Escape, its close button or a click outside
 * it, and gives the focus back to the track it was opened from.
 */
@customElement('track-info-modal')
export class TrackInfoModal extends AppDialog {
  @state()
  track: Track | null = null;

  static styles = [
    boxedList,
    dialog,
    css`
      :host {
        display: contents;
      }
      /* as wide as the window allows: the content follows the dialog's
         width, from one column to the art beside the groups, and the
         Track and Audio groups side by side */
      dialog {
        --dialog-width: 56rem;
      }
      .dialog-content {
        container-type: inline-size;
      }
      .content {
        /* a group's heading and the gap under it: the art beside the
           groups starts level with their first row */
        --heading-height: calc(0.9375rem * 1.3);
        --heading-gap: 0.75rem;
        display: grid;
        gap: 1.5rem;
        align-items: start;
        padding: 0 1rem 1.5rem;
      }
      @container (min-width: 36rem) {
        .content {
          grid-template-columns: auto 1fr;
          grid-template-areas:
            'art track'
            'art audio'
            'art file';
        }
        .art {
          grid-area: art;
          position: sticky;
          top: 0;
          margin-block-start: calc(var(--heading-height) + var(--heading-gap));
        }
        .track {
          grid-area: track;
        }
        .audio {
          grid-area: audio;
        }
        .file {
          grid-area: file;
        }
      }
      @container (min-width: 52rem) {
        .content {
          grid-template-columns: auto 1fr 1fr;
          grid-template-areas:
            'art track audio'
            'art file file';
        }
      }
      .art {
        justify-self: center;
        display: block;
        width: min(12.5rem, 60vw);
        aspect-ratio: 1 / 1;
        overflow: hidden;
        border-radius: var(--radius-large);
        box-shadow: var(--card-shadow);
      }
      section {
        display: grid;
        gap: var(--heading-gap);
      }
      h3 {
        margin: 0;
        padding-inline: 0.125rem;
        font-size: 0.9375rem;
        line-height: 1.3;
        font-weight: var(--strong-weight);
      }
      dd {
        margin: 0;
      }
      .location .row-subtitle {
        font-size: 0.875rem;
        user-select: text;
      }
    `,
  ];

  private readonly navigation = new ServiceConsumer(this, navigationContext);

  async open(track: Track) {
    this.track = track;
    await this.showModal();
    this.navigation.value?.setScrollLocked(true);
  }
  private _onClose() {
    this.navigation.value?.setScrollLocked(false);
  }
  private _property(title: string, value: unknown) {
    if (value === undefined || value === null || value === '') return nothing;
    return html`<div class="row property">
      <dt class="row-title">${title}</dt>
      <dd class="row-subtitle">${value}</dd>
    </div>`;
  }
  private _group(id: string, title: string, rows: unknown) {
    return html`<section class=${id} aria-labelledby="group-${id}">
      <h3 id="group-${id}">${title}</h3>
      <dl class="boxed-list">${rows}</dl>
    </section>`;
  }
  private _renderTrack(track: Track) {
    const { album } = track;
    const artist = album.artist;
    return html`
      <album-art
        class="art"
        artist=${artistName(artist)}
        album=${album.name}
        mbid=${album.mbid}
        album-key=${album.key}
        .src=${localArtUrl(track)}
        dimension="200"
        static
        visible="true"
      ></album-art>
      ${this._group(
        'track',
        'Track',
        html`${this._property('Title', track.title)}
        ${this._property('Artist', track.credit)}
        ${this._property('Album', album.name)}
        ${this._property('Album artist', album.credit)}
        ${this._property('Disc • track', `${track.disc} • ${track.number}`)}
        ${this._property('Length', formatClock(track.duration ?? 0))}
        ${this._property('Year', album.year)}`,
      )}
      ${this._group(
        'audio',
        'Audio',
        html`${this._property('File type', formatFileType(track.type))}
        ${
          track.samplerate
            ? html`${this._property('Sample rate', `${track.samplerate / 1000} kHz`)}
              ${this._property('Bit rate', `${Math.round(track.bitrate / 1024)} kbps`)}
              ${this._property(
                'Bit depth',
                track.bits_per_sample ? `${track.bits_per_sample} bit` : '',
              )}
              ${this._property('Channels', channelsText(track.channels))}`
            : nothing
        }
        ${this._property('Track gain', `${track.trackGain} dB`)}
        ${this._property('Album gain', `${album.albumGain} dB`)}`,
      )}
      ${this._group(
        'file',
        'File',
        html`<div class="row location">
          <div class="row-text">
            <dt class="row-title">
              ${isLocalTrack(track) ? 'Dropped file' : 'Location'}
            </dt>
            <dd class="row-subtitle">
              ${isLocalTrack(track) ? track.local.path : track.source?.url}
            </dd>
          </div>
        </div>`,
      )}
    `;
  }
  render() {
    return html`<dialog
      id=${DIALOG_ID}
      aria-labelledby="track-info-title"
      closedby="any"
      @close=${this._onClose}
    >
      ${dialogHeader(
        html`<h2 class="dialog-title" id="track-info-title">Properties</h2>`,
      )}
      <div class="dialog-content">
        <div class="content">
          ${this.track ? this._renderTrack(this.track) : nothing}
        </div>
      </div>
    </dialog>`;
  }
}
