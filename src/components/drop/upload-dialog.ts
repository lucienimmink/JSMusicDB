import { css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  apiErrorCode,
  type UploadCommitFile,
  type UploadFieldSource,
} from '../../api/node-mp3stream';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import dialog from '../../styles/dialog';
import { compareCopies } from '../../utils/drop/compare';
import {
  leftBehind,
  planReplacement,
  planUpload,
  type UploadItem,
  type UploadPlan,
} from '../../utils/drop/upload';
import { UploadJob } from '../../utils/drop/upload-job';
import { refreshUploadCapabilities } from '../../utils/drop/upload-capabilities';
import { uploadService } from '../../services/upload-service';
import type { Track } from '../musicdb';
import type { LocalTrack } from '../musicdb/local';
import { AppDialog, DIALOG_ID, dialogHeader } from '../dialog/app-dialog';

const FIELD_NAMES: Record<string, string> = {
  title: 'Title',
  artist: 'Artist',
  albumArtist: 'Album artist',
  album: 'Album',
  year: 'Year',
  genre: 'Genre',
  disc: 'Disc',
  totalDiscs: 'Discs',
  track: 'Track number',
  totalTracks: 'Tracks',
  releaseMbid: 'MusicBrainz release',
  artistMbid: 'MusicBrainz artist',
  recordingMbid: 'MusicBrainz recording',
  trackGain: 'Track gain',
  albumGain: 'Album gain',
};

const SOURCE_NAMES: Record<UploadFieldSource, string> = {
  tag: 'from the tags',
  cue: 'from the cue sheet',
  path: 'from the folder names',
  collection: 'from your collection',
  musicbrainz: 'from MusicBrainz',
  lastfm: 'from Last.fm',
};

const size = (bytes: number) =>
  bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toFixed(1)} GB`
    : `${Math.max(0.1, bytes / 1024 ** 2).toFixed(1)} MB`;

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** What went wrong, in words, for the codes the server gives. */
const failure = (error: Error | undefined) => {
  switch (apiErrorCode(error)) {
    case 'UPLOAD_PATH_EXISTS':
      return 'A file exists at one of these paths already. Nothing was overwritten.';
    case 'UPLOAD_INSUFFICIENT_STORAGE':
      return 'Your server does not have the disk space for these files.';
    case 'UPLOAD_TOO_LARGE':
      return 'A file is larger than your server takes.';
    case 'UPLOAD_UNSUPPORTED_TYPE':
      return 'Your server does not take one of these files.';
    case 'UPLOAD_FORBIDDEN':
      return 'This account may not upload.';
    default:
      return error?.message ?? 'Something went wrong';
  }
};

/**
 * Uploads dropped files to the collection, or replaces collection files
 * with better dropped copies. It reads the files first, shows where each
 * goes and which tags it gets, and saves them once the user agrees. It may
 * be closed while it uploads: the header shows the progress.
 */
@customElement('upload-dialog')
export class UploadDialog extends AppDialog {
  @state()
  private job?: UploadJob;
  @state()
  private plan: UploadPlan = { items: [], blocked: [] };
  @state()
  private replacing: LocalTrack[] = [];
  /** Bumped when the job changes, to draw again. */
  @state()
  private tick = 0;

  static styles = [
    boxedList,
    buttons,
    dialog,
    css`
      :host {
        display: contents;
      }
      dialog {
        --dialog-width: 44rem;
      }
      /* as the preferences pages are inset */
      .dialog-content {
        padding: 0 0.75rem 1.5rem;
        @media (min-width: 576px) {
          padding-inline: 1.5rem;
        }
      }
      h3 {
        margin: 1.25rem 0 0.5rem;
        font-size: 1rem;
      }
      .description,
      .dim {
        opacity: var(--dim-opacity);
      }
      .description {
        margin: 0 0 0.75rem;
      }
      .row {
        display: grid;
        gap: 0.25rem;
        overflow-wrap: anywhere;
      }
      .name {
        font-weight: 700;
      }
      .path {
        font-family: var(--monospace-font, monospace);
        font-size: 0.875rem;
      }
      .tags,
      .warnings {
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: 0.875rem;
      }
      .warnings {
        color: var(--warning-color, var(--text-color));
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.875rem;
        th,
        td {
          padding: 0.125rem 0.5rem 0.125rem 0;
          text-align: start;
        }
        .better {
          font-weight: 700;
        }
      }
      progress {
        display: block;
        width: 100%;
        height: 6px;
        appearance: none;
        border: 0;
        border-radius: 999px;
        overflow: hidden;
        background: var(--progress-background);
        &::-webkit-progress-bar {
          background: var(--progress-background);
        }
        &::-webkit-progress-value {
          background: var(--primary);
        }
        &::-moz-progress-bar {
          background: var(--primary);
        }
      }
      .error {
        margin: 0.75rem 0 0;
        color: var(--error-color, var(--text-color));
      }
    `,
  ];

  /** Opens it for the tracks of a dropped playlist that are not in the collection. */
  async upload(tracks: Track[]) {
    await this.open(capabilities => planUpload(tracks, capabilities), []);
  }

  /** Opens it to replace collection files with these dropped files. */
  async replace(tracks: LocalTrack[]) {
    await this.open(
      capabilities => planReplacement(tracks, capabilities),
      tracks,
    );
  }

  private async open(
    planFor: (
      capabilities: NonNullable<typeof uploadService.capabilities>,
    ) => UploadPlan,
    replacing: LocalTrack[],
  ) {
    if (this.job && !['done', 'failed', 'cancelled'].includes(this.job.phase)) {
      // one upload at a time: show the one that runs
      await this.showModal();
      return;
    }
    await refreshUploadCapabilities();
    const capabilities = uploadService.capabilities;
    this.replacing = replacing;
    this.plan = capabilities?.canUpload
      ? planFor(capabilities)
      : { items: [], blocked: [] };
    this.job = this.plan.items.length
      ? new UploadJob(this.plan.items)
      : undefined;
    this.job?.addEventListener('change', () => this.tick++);
    await this.showModal();
    void this.job?.prepare();
  }

  private get heading() {
    return this.replacing.length
      ? 'Replace in collection'
      : 'Upload to collection';
  }

  private previewOf(fileId: string | undefined): UploadCommitFile | undefined {
    const commit = this.job?.result ?? this.job?.preview;
    return commit?.files.find(file => file.fileId === fileId);
  }

  private renderTags(file: UploadCommitFile | undefined) {
    if (!file?.tagsAdded.length) return nothing;
    return html`<ul class="tags">
      ${file.tagsAdded.map(
        change =>
          html`<li>
            ${FIELD_NAMES[change.field] ?? change.field}: ${change.value}
            <span class="dim"
              >${change.source ? SOURCE_NAMES[change.source] : ''}</span
            >
          </li>`,
      )}
    </ul>`;
  }

  private renderComparison(item: UploadItem) {
    const track = item.tracks[0];
    const match = track?.local.match;
    if (!match) return nothing;
    const rows = compareCopies(track.local.audio, match);
    return html`<table>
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
                ${row.dropped}
              </td>
              <td class=${row.better === 'collection' ? 'better' : ''}>
                ${row.collection}
              </td>
            </tr>`,
        )}
      </tbody>
    </table>`;
  }

  private renderFile(progress: UploadJob['files'][number]) {
    const { item } = progress;
    const preview = this.previewOf(progress.fileId);
    const sending = this.job?.phase === 'sending' && !progress.exists;
    return html`<li class="row">
      <span class="name">${nameOf(item.request.relativePath)}</span>
      ${
        preview
          ? html`<span class="path"
              ><span class="dim">Will be saved as</span> ${preview.path}</span
            >`
          : nothing
      }
      ${this.renderTags(preview)}
      ${this.replacing.length ? this.renderComparison(item) : nothing}
      ${
        preview?.warnings.length
          ? html`<ul class="warnings">
              ${preview.warnings.map(warning => html`<li>${warning}</li>`)}
            </ul>`
          : nothing
      }
      ${
        sending
          ? html`<progress
              max=${item.request.size || 1}
              value=${progress.sent}
              aria-label="${nameOf(item.request.relativePath)} uploaded"
            ></progress>`
          : nothing
      }
    </li>`;
  }

  private renderGroups() {
    const job = this.job;
    if (!job) return nothing;
    const sent = job.files.filter(file => !file.exists);
    const known = job.files.filter(file => file.exists);
    const albums = new Map<string, typeof sent>();
    for (const file of sent) {
      const album = file.item.album;
      const key = `${album.artist.albumArtist || album.artist.name} • ${album.name}`;
      albums.set(key, [...(albums.get(key) ?? []), file]);
    }
    return html`
      ${[...albums].map(
        ([name, files]) =>
          html`<h3>${name}</h3>
            <ul class="boxed-list">
              ${files.map(file => this.renderFile(file))}
            </ul>`,
      )}
      ${
        known.length
          ? html`<h3>Already on your server</h3>
              <p class="description">
                Your server has these files already, so they are not sent.
              </p>
              <ul class="boxed-list">
                ${known.map(
                  file =>
                    html`<li class="row">
                      ${nameOf(file.item.request.relativePath)}
                    </li>`,
                )}
              </ul>`
          : nothing
      }
    `;
  }

  private renderBlocked() {
    if (!this.plan.blocked.length) return nothing;
    return html`<h3>Can't be uploaded</h3>
      ${this.plan.blocked.map(
        blocked =>
          html`<p class="description">${blocked.reason}</p>
            <ul class="boxed-list">
              ${blocked.tracks.map(
                track => html`<li class="row">${track.title}</li>`,
              )}
            </ul>`,
      )}`;
  }

  private renderMixed() {
    if (!this.replacing.length) return nothing;
    const behind = leftBehind(this.replacing);
    if (!behind.length) return nothing;
    return html`<p class="warnings">
      ${behind.length === 1 ? '1 track' : `${behind.length} tracks`} of this
      album were not dropped and keep their old files, so the album will have
      files of different types.
    </p>`;
  }

  private renderStatus() {
    const job = this.job;
    if (!job) {
      return html`<p class="description">
        ${
          uploadService.canUpload
            ? 'There is nothing to upload: every track is in your collection.'
            : 'This account may not upload to your server.'
        }
      </p>`;
    }
    const total = html`<progress
      max=${job.total || 1}
      value=${job.done}
      aria-label=${this.heading}
    ></progress>`;
    switch (job.phase) {
      case 'reading':
        return html`<p class="description">
            Reading ${size(job.done)} of ${size(job.total)}…
          </p>
          ${total}`;
      case 'ready':
        return html`<p class="description">
          ${
            this.replacing.length
              ? 'The dropped files take the place of the files in your collection, with their details. The old files are kept on your server for 30 days.'
              : 'Your files are copied to your server and saved with these names. Tags they have stay as they are; the details below are added.'
          }
        </p>`;
      case 'sending':
        return html`<p class="description">
            Uploaded ${size(job.done)} of ${size(job.total)}. You can close this
            dialog: the upload goes on.
          </p>
          ${total}`;
      case 'saving':
        return html`<p class="description">Saving in your collection…</p>`;
      case 'scanning':
        return html`<p class="description">
          Saved. Your server is adding them to your collection.
        </p>`;
      case 'done':
        return html`<p class="description">Saved in your collection.</p>`;
      case 'failed':
        return html`<p class="error" role="alert">${failure(job.error)}</p>`;
      case 'cancelled':
        return html`<p class="description">The upload was cancelled.</p>`;
    }
  }

  private renderActions() {
    const job = this.job;
    const phase = job?.phase;
    const running = phase === 'reading' || phase === 'sending';
    return html`<footer class="dialog-footer">
      ${
        running || phase === 'ready'
          ? html`<button
              type="button"
              class="btn btn-secondary"
              @click=${() => void job?.cancel()}
            >
              Cancel upload
            </button>`
          : html`<button
              type="button"
              class="btn btn-secondary"
              commandfor=${DIALOG_ID}
              command="close"
            >
              Close
            </button>`
      }
      ${
        running || phase === 'ready'
          ? html`<button
              type="button"
              class="btn btn-primary"
              ?disabled=${phase !== 'ready'}
              @click=${() => void job?.save()}
            >
              ${this.replacing.length ? 'Replace' : 'Upload'}
            </button>`
          : nothing
      }
    </footer>`;
  }

  render() {
    void this.tick;
    return html`<dialog
      id=${DIALOG_ID}
      aria-labelledby="upload-title"
      closedby="any"
    >
      ${dialogHeader(
        html`<h2 class="dialog-title" id="upload-title">${this.heading}</h2>`,
      )}
      <div class="dialog-content">
        ${this.renderStatus()} ${this.renderMixed()} ${this.renderGroups()}
        ${this.renderBlocked()}
      </div>
      ${this.renderActions()}
    </dialog>`;
  }
}

const dialogElement = () => {
  let element = document.querySelector('upload-dialog');
  if (!element) {
    element = document.createElement('upload-dialog');
    document.body.append(element);
  }
  return element;
};

/** Uploads the tracks of a dropped playlist that are not in the collection. */
export const showUploadDialog = (tracks: Track[]) =>
  dialogElement().upload(tracks);

/** Replaces collection files with these dropped files. */
export const showReplaceDialog = (tracks: LocalTrack[]) =>
  dialogElement().replace(tracks);

declare global {
  interface HTMLElementTagNameMap {
    'upload-dialog': UploadDialog;
  }
}
