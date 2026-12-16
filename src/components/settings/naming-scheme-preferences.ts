import { css, html, LitElement, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  getNamingScheme,
  setNamingScheme,
  uploadProblems,
  type NamingScheme,
} from '../../api/node-mp3stream';
import { uploadService } from '../../services/upload-service';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import settings from '../../styles/settings';
import { currentDroppedPlaylist } from '../../utils/drop/current';
import { preview, SAMPLE } from '../../utils/drop/naming';
import { metadataOf } from '../../utils/drop/upload';
import { refreshUploadCapabilities } from '../../utils/drop/upload-capabilities';
import { getServer } from '../../utils/node-mp3stream';
import { isLocalTrack, type LocalTrack } from '../musicdb/local';
import { ToastEvent } from '../toast/toast-event';

type Pattern = 'tracks' | 'singleFile';

/** A dropped track to show the patterns with, or the sample. */
const example = () => {
  const tracks = (currentDroppedPlaylist()?.tracks ?? []).filter(
    (track): track is LocalTrack => isLocalTrack(track) && !track.local.hidden,
  );
  const track = tracks.find(track => !track.local.match) ?? tracks[0];
  return track
    ? { metadata: metadataOf(track, tracks), relativePath: track.local.path }
    : SAMPLE;
};

/**
 * Preferences › Library › Naming scheme: where the server saves uploaded
 * files, as foobar2000 title formatting patterns, with a live preview of
 * where a file would go. Only for accounts that may upload.
 */
@customElement('naming-scheme-preferences')
export class NamingSchemePreferences extends LitElement {
  @state()
  private saved: NamingScheme | undefined;
  @state()
  private defaults: NamingScheme | undefined;
  @state()
  private draft: NamingScheme | undefined;
  @state()
  private saving = false;
  @state()
  private serverProblems: string[] = [];
  private stopWatching?: () => void;

  static styles = [
    buttons,
    boxedList,
    settings,
    css`
      .preview {
        display: grid;
        gap: 0.25rem;
        padding: 0.5rem 0.75rem 0.75rem;
        font-size: 0.875rem;
      }
      .preview .label {
        opacity: var(--dim-opacity);
      }
      .preview code {
        overflow-wrap: anywhere;
        font-family: ui-monospace, monospace;
      }
      .problems {
        margin: 0;
        padding-inline-start: 1.25rem;
        color: var(--error-color);
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-block-start: 0.75rem;
      }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this.stopWatching = uploadService.on('capabilities', () => this.load());
    if (uploadService.capabilities) void this.load();
    else void refreshUploadCapabilities();
  }

  disconnectedCallback() {
    this.stopWatching?.();
    this.stopWatching = undefined;
    super.disconnectedCallback();
  }

  private async load() {
    if (!uploadService.canUpload || this.saved) return;
    const server = await getServer();
    const scheme = server
      ? await getNamingScheme(server).catch(() => null)
      : null;
    if (!scheme) return;
    const { defaults, ...current } = scheme;
    this.saved = current;
    this.defaults = defaults;
    this.draft = { ...current };
  }

  private problems(pattern: Pattern) {
    const result = preview(this.draft?.[pattern] ?? '', example());
    return 'problems' in result ? result.problems : [];
  }

  private get changed() {
    const { draft, saved } = this;
    return (
      !!draft &&
      !!saved &&
      (draft.tracks !== saved.tracks ||
        draft.singleFile !== saved.singleFile ||
        draft.saveOnlineArt !== saved.saveOnlineArt)
    );
  }

  private get isDefault() {
    const { draft, defaults } = this;
    return (
      !!draft &&
      !!defaults &&
      draft.tracks === defaults.tracks &&
      draft.singleFile === defaults.singleFile &&
      draft.saveOnlineArt === defaults.saveOnlineArt
    );
  }

  private edit(change: Partial<NamingScheme>) {
    if (!this.draft) return;
    this.draft = { ...this.draft, ...change };
    this.serverProblems = [];
  }

  private async save() {
    const server = await getServer();
    if (!server || !this.draft) return;
    this.saving = true;
    try {
      const { defaults, ...current } = await setNamingScheme(
        server,
        this.draft,
      );
      this.saved = current;
      this.defaults = defaults;
      this.draft = { ...current };
      this.dispatchEvent(new ToastEvent('Naming scheme saved'));
    } catch (error) {
      this.serverProblems = uploadProblems(error);
      if (!this.serverProblems.length) {
        this.dispatchEvent(new ToastEvent('Unable to save the naming scheme'));
      }
    } finally {
      this.saving = false;
    }
  }

  private renderPreview(pattern: Pattern) {
    const file = example();
    const cue = pattern === 'singleFile';
    const result = preview(
      this.draft?.[pattern] ?? '',
      cue
        ? { ...file, metadata: { ...file.metadata, title: undefined } }
        : file,
      { keepName: cue },
    );
    if ('problems' in result) {
      return html`<div class="preview" id="${pattern}-preview">
        <ul class="problems">
          ${result.problems.map(problem => html`<li>${problem}</li>`)}
        </ul>
      </div>`;
    }
    return html`<div class="preview" id="${pattern}-preview">
      <span class="label">
        ${file === SAMPLE ? 'For example' : 'A dropped file'} is saved as
      </span>
      <code>${result.path}</code>
      ${
        cue
          ? html`<span class="label">
              Only the folder comes from the pattern: the files keep the names
              their cue sheet gives them.
            </span>`
          : nothing
      }
      ${
        result.missing.length
          ? html`<span class="label">
              Empty: ${result.missing.join(', ')}
            </span>`
          : nothing
      }
    </div>`;
  }

  private renderEntry(pattern: Pattern, title: string) {
    return html`<div class="entry-row">
        <input
          id=${pattern}
          name=${pattern}
          type="text"
          placeholder=" "
          spellcheck="false"
          autocomplete="off"
          aria-describedby="${pattern}-preview"
          aria-invalid=${this.problems(pattern).length ? 'true' : 'false'}
          .value=${this.draft?.[pattern] ?? ''}
          @input=${(event: Event) =>
            this.edit({
              [pattern]: (event.target as HTMLInputElement).value,
            })}
        />
        <label for=${pattern}>${title}</label>
      </div>
      ${this.renderPreview(pattern)}`;
  }

  render() {
    const { draft, defaults } = this;
    if (!uploadService.canUpload || !draft) return nothing;
    const invalid =
      this.problems('tracks').length > 0 ||
      this.problems('singleFile').length > 0;
    return html`<section
      class="preferences-group"
      aria-labelledby="naming-title"
    >
      <header class="group-header">
        <h3 class="group-title" id="naming-title">Naming scheme</h3>
        <p class="group-description">
          Where uploaded files are saved in your collection, as foobar2000 title
          formatting. A <code>/</code> makes a folder.
        </p>
      </header>
      <div class="boxed-list">
        ${this.renderEntry('tracks', 'Tracks')}
        ${this.renderEntry('singleFile', 'Album in one file with a cue sheet')}
        <label class="row">
          <span class="row-text">
            <span class="row-title">Save album art found online</span>
            <span class="row-subtitle">
              As cover.jpg, when an album's folder has no art
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            .checked=${draft.saveOnlineArt}
            @change=${(event: Event) =>
              this.edit({
                saveOnlineArt: (event.target as HTMLInputElement).checked,
              })}
          />
        </label>
      </div>
      ${
        this.serverProblems.length
          ? html`<ul class="problems" role="alert">
              ${this.serverProblems.map(problem => html`<li>${problem}</li>`)}
            </ul>`
          : nothing
      }
      <div class="actions">
        <button
          class="btn btn-secondary"
          ?disabled=${!defaults || this.isDefault}
          @click=${() => defaults && this.edit({ ...defaults })}
        >
          Use defaults
        </button>
        <button
          class="btn btn-primary"
          ?disabled=${!this.changed || invalid || this.saving}
          @click=${this.save}
        >
          ${this.saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </section>`;
  }
}
