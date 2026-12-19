import { css, html, LitElement, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import dropped from '../../styles/dropped';
import {
  albumMates,
  betterCopy,
  compareCopies,
} from '../../utils/drop/compare';
import { currentDroppedPlaylist } from '../../utils/drop/current';
import type { Track } from '../musicdb';
import { isLocalTrack, type LocalTrack } from '../musicdb/local';
import { uploadService } from '../../services/upload-service';

/**
 * The label of a dropped track in a list: _Not in collection_, or, for a
 * track the collection has, _Dropped file · in collection_. That one opens
 * the two copies side by side, with the choice of which to keep.
 */
@customElement('dropped-label')
export class DroppedLabel extends LitElement {
  @property({ attribute: false })
  track: Track | null = null;
  /** In a listbox, which moves the focus itself: not a tab stop. */
  @property({ type: Boolean, attribute: 'in-listbox' })
  inListbox = false;
  @state()
  private wholeAlbum = false;

  static styles = [
    buttons,
    dropped,
    css`
      :host {
        display: inline-flex;
        vertical-align: middle;
      }
      .dropped-label {
        anchor-name: --dropped-label;
      }
      [popover] {
        position: fixed;
        position-anchor: --dropped-label;
        position-area: block-end span-inline-end;
        position-try-fallbacks:
          flip-inline,
          flip-block,
          flip-block flip-inline;
        inset: auto;
        box-sizing: border-box;
        width: min(22rem, calc(100vw - 1rem));
        margin: 6px 0 0;
        padding: 0.75rem;
        border: 0;
        border-radius: var(--radius-medium);
        background: var(--background3);
        color: var(--text-color);
        box-shadow: var(--dialog-shadow);
        font-size: 0.875rem;
        white-space: normal;
        transition: var(--colour-transition);
      }
      h3 {
        margin: 0 0 0.25rem;
        font-size: 0.9375rem;
      }
      p {
        margin: 0 0 0.75rem;
        opacity: var(--dim-opacity);
      }
      table {
        width: 100%;
        margin-bottom: 0.75rem;
        border-collapse: collapse;
        font-variant-numeric: tabular-nums;
      }
      th,
      td {
        padding: 0.25rem 0.375rem;
        text-align: start;
      }
      thead th {
        opacity: var(--dim-opacity);
        font-weight: 400;
      }
      tbody th {
        font-weight: 400;
        opacity: var(--dim-opacity);
      }
      tbody tr + tr {
        border-top: 1px solid var(--border-colour);
      }
      .better {
        font-weight: 700;
      }
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      label {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.5rem;
      }
    `,
  ];

  private stopWatching?: () => void;

  connectedCallback() {
    super.connectedCallback();
    // _Replace in collection_ shows once the server says this account may upload
    this.stopWatching = uploadService.on('capabilities', () =>
      this.requestUpdate(),
    );
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopWatching?.();
  }

  private async _replace(mates: LocalTrack[]) {
    const track = this.track;
    if (!isLocalTrack(track)) return;
    this.renderRoot.querySelector<HTMLElement>('[popover]')?.hidePopover();
    const { showReplaceDialog } = await import('./upload-dialog');
    await showReplaceDialog(this.wholeAlbum ? mates : [track]);
  }

  /** The label's clicks and keys stay in it: they do not play the row. */
  private _contain(event: Event) {
    event.stopPropagation();
  }

  private async _choose(choice: 'collection' | 'dropped') {
    const track = this.track;
    if (!isLocalTrack(track)) return;
    this.renderRoot.querySelector<HTMLElement>('[popover]')?.hidePopover();
    // the playlist code loads only when it is needed, not with every row
    const { keepDroppedFiles, useCollectionFile } =
      await import('../../utils/drop/choice');
    if (choice === 'collection') {
      await useCollectionFile(track, this.wholeAlbum);
    } else {
      await keepDroppedFiles();
    }
  }

  render() {
    const track = this.track;
    if (!isLocalTrack(track)) return nothing;
    const match = track.local.match;
    // uploaded: the two copies are the same now
    if (match && track.local.uploaded) return nothing;
    if (!match) {
      return html`<span class="tag dropped-label">Not in collection</span>`;
    }
    if (currentDroppedPlaylist()?.dropped?.keep) {
      return html`<span class="tag dropped-label"
        >Dropped file · in collection</span
      >`;
    }
    const rows = compareCopies(track.local.audio, match);
    const better = betterCopy(rows);
    const mates = albumMates(currentDroppedPlaylist()?.tracks ?? [], track);
    return html`<button
        type="button"
        class="tag dropped-label"
        popovertarget="choice"
        aria-haspopup="dialog"
        tabindex=${this.inListbox ? -1 : nothing}
        @click=${this._contain}
        @keydown=${this._contain}
      >
        Dropped file · in collection
      </button>
      <div
        id="choice"
        popover
        role="dialog"
        aria-labelledby="choice-title"
        @click=${this._contain}
        @keydown=${this._contain}
      >
        <h3 id="choice-title">Dropped file or collection file</h3>
        <p>
          ${
            better === 'dropped'
              ? 'The dropped file is the better copy.'
              : better === 'collection'
                ? "The collection's copy is the better one."
                : 'This track is in your collection. The dropped file plays.'
          }
        </p>
        <table>
          <thead>
            <tr>
              <td></td>
              <th scope="col">Dropped file</th>
              <th scope="col">Collection</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(
              row =>
                html`<tr>
                  <th scope="row">${row.label}</th>
                  <td class=${row.better === 'dropped' ? 'better' : ''}>
                    ${row.dropped}${
                      row.better === 'dropped'
                        ? html`<span class="sr-only"> (better)</span>`
                        : nothing
                    }
                  </td>
                  <td class=${row.better === 'collection' ? 'better' : ''}>
                    ${row.collection}${
                      row.better === 'collection'
                        ? html`<span class="sr-only"> (better)</span>`
                        : nothing
                    }
                  </td>
                </tr>`,
            )}
          </tbody>
        </table>
        ${
          mates.length > 1
            ? html`<label>
                <input
                  type="checkbox"
                  .checked=${this.wholeAlbum}
                  @change=${(event: Event) =>
                    (this.wholeAlbum = (
                      event.target as HTMLInputElement
                    ).checked)}
                />
                For every track of this album in the collection
              </label>`
            : nothing
        }
        <div class="actions">
          ${
            uploadService.canUpload && !track.segment && !match.segment
              ? html`<button
                  type="button"
                  class="btn btn-secondary"
                  @click=${() => this._replace(mates)}
                >
                  Replace in collection
                </button>`
              : nothing
          }
          <button
            type="button"
            class="btn btn-secondary"
            @click=${() => this._choose('dropped')}
          >
            Keep dropped file
          </button>
          <button
            type="button"
            class="btn btn-primary"
            @click=${() => this._choose('collection')}
          >
            Use collection file
          </button>
        </div>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'dropped-label': DroppedLabel;
  }
}
