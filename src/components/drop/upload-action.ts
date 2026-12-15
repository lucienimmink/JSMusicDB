import { css, html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { uploadService } from '../../services/upload-service';
import buttons from '../../styles/buttons';
import { refreshUploadCapabilities } from '../../utils/drop/upload-capabilities';
import type { Playlist } from '../../utils/player';
import { cloudUploadIcon } from '../icons/cloudUpload';
import { isLocalTrack } from '../musicdb/local';

/** Dropped tracks the collection doesn't have, and that weren't uploaded. */
export const uploadable = (playlist: Playlist | null | undefined) =>
  playlist?.type === 'dropped'
    ? playlist.tracks.filter(
        track =>
          isLocalTrack(track) &&
          !track.local.match &&
          !track.local.uploaded &&
          !track.local.hidden,
      )
    : [];

/**
 * _Upload to collection_ for a dropped playlist: shown only to an account
 * that may upload, while some of its tracks are not in the collection.
 * `compact` shows a round icon button, for the player's controls.
 */
@customElement('upload-action')
export class UploadAction extends LitElement {
  @property({ attribute: false })
  playlist: Playlist | null | undefined;
  @property({ type: Boolean })
  compact = false;

  static styles = [
    buttons,
    css`
      :host {
        display: contents;
      }
    `,
  ];

  private stopWatching: (() => void)[] = [];

  connectedCallback() {
    super.connectedCallback();
    const update = () => this.requestUpdate();
    this.stopWatching = [
      uploadService.on('capabilities', update),
      uploadService.on('change', update),
    ];
    if (!uploadService.capabilities) refreshUploadCapabilities();
  }

  disconnectedCallback() {
    for (const stop of this.stopWatching) stop();
    this.stopWatching = [];
    super.disconnectedCallback();
  }

  private async _upload() {
    const { showUploadDialog } = await import('./upload-dialog');
    showUploadDialog(this.playlist?.tracks ?? []);
  }

  render() {
    if (!uploadService.canUpload || !uploadable(this.playlist).length)
      return nothing;
    return this.compact
      ? html`<button
          class="btn"
          aria-label="Upload to collection"
          title="Upload to collection"
          @click=${this._upload}
        >
          ${cloudUploadIcon}
        </button>`
      : html`<button class="btn btn-secondary" @click=${this._upload}>
          <span class="icon">${cloudUploadIcon}</span> Upload to collection
        </button>`;
  }
}
