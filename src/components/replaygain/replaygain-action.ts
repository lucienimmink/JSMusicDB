import { css, html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { uploadService } from '../../services/upload-service';
import buttons from '../../styles/buttons';
import { refreshUploadCapabilities } from '../../utils/drop/upload-capabilities';
import { canCalculateAlbum } from '../../utils/replaygain/eligible';
import type { Album } from '../musicdb';
import { calculateReplayGain } from './calculate';

/**
 * _Calculate ReplayGain_ for an album without an album gain: shown only to
 * an account that may upload, when the server can tag all its files. The
 * page shows it only while ReplayGain is on.
 */
@customElement('replaygain-action')
export class ReplayGainAction extends LitElement {
  @property({ attribute: false })
  album: Album | null | undefined;

  static styles = [
    buttons,
    css`
      :host {
        display: contents;
      }
    `,
  ];

  private stopWatching: (() => void)[] = [];

  constructor() {
    super();
    // applied: the album has its gain now, and the button goes
    this.addEventListener('replaygain', () => this.requestUpdate());
  }

  connectedCallback() {
    super.connectedCallback();
    const update = () => this.requestUpdate();
    this.stopWatching = [
      uploadService.on('capabilities', update),
      uploadService.on('change', update),
    ];
    if (!uploadService.capabilities) void refreshUploadCapabilities();
  }

  disconnectedCallback() {
    for (const stop of this.stopWatching) stop();
    this.stopWatching = [];
    super.disconnectedCallback();
  }

  private _calculate() {
    if (this.album) calculateReplayGain(this, { album: this.album });
  }

  render() {
    if (!canCalculateAlbum(this.album)) return nothing;
    const busy = !!uploadService.progress;
    return html`<button
      part="button"
      class="btn btn-secondary"
      ?disabled=${busy}
      title=${busy ? 'Wait for the running upload to finish' : nothing}
      @click=${this._calculate}
    >
      Calculate ReplayGain
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'replaygain-action': ReplayGainAction;
  }
}
