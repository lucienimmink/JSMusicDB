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
import { checkIcon } from '../icons/check';
import { chevronRightIcon } from '../icons/chevron-right';
import { confirmAction } from '../dialog/alert-dialog';
import { isLocalTrack, type LocalTrack } from '../musicdb/local';
import { ToastEvent } from '../toast/toast-event';
import { announceSubpage } from './subpage-event';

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
 * where a file would go. Only for accounts that may upload. Library shows
 * a row for it; the patterns are on a sub-page (SubpageEvent).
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
  /** The sub-page with the patterns is open. */
  @state()
  private editing = false;
  /** The sub-page last announced to the dialog. */
  private announced: string | undefined;
  /** Back from the sub-page: its row gets the focus again. */
  private focusRow = false;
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
      /* AdwEntryRow's apply button: shows once the pattern changed */
      .entry-row:has(.apply) input[type] {
        padding-inline-end: 3.5rem;
      }
      .apply {
        position: absolute;
        inset-inline-end: 0.5rem;
        top: 50%;
        translate: 0 -50%;
        width: 2.25rem;
        height: 2.25rem;
        padding: 0.5rem;
        border-radius: 50%;
        svg {
          width: 100%;
          height: 100%;
        }
      }
      .use-defaults {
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

  private open() {
    this.editing = true;
  }

  private back() {
    this.editing = false;
    this.focusRow = true;
  }

  protected updated() {
    const open = this.editing && uploadService.canUpload && !!this.draft;
    this.announced = announceSubpage(
      this,
      open
        ? {
            title: 'Naming scheme',
            depth: 1,
            back: () => this.back(),
            close: () => (this.editing = false),
          }
        : null,
      this.announced,
    );
    if (this.focusRow) {
      this.focusRow = false;
      this.renderRoot.querySelector<HTMLElement>('.naming-row')?.focus();
    }
  }

  /** In Library: a row that opens the sub-page. */
  private renderRow() {
    return html`<section
      class="preferences-group"
      aria-labelledby="uploads-title"
    >
      <header class="group-header">
        <h3 class="group-title" id="uploads-title">Uploads</h3>
      </header>
      <div class="boxed-list">
        <button type="button" class="row naming-row" @click=${this.open}>
          <span class="row-text">
            <span class="row-title">Naming scheme</span>
            <span class="row-subtitle">
              Where uploaded files are saved in your collection
            </span>
          </span>
          <span class="row-suffix">${chevronRightIcon}</span>
        </button>
      </div>
    </section>`;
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

  /** The pattern differs from the one the server has. */
  private changed(pattern: Pattern) {
    const { draft, saved } = this;
    return !!draft && !!saved && draft[pattern] !== saved[pattern];
  }

  private get isDefault() {
    const { saved, defaults } = this;
    return (
      !!saved &&
      !!defaults &&
      saved.tracks === defaults.tracks &&
      saved.singleFile === defaults.singleFile &&
      saved.saveOnlineArt === defaults.saveOnlineArt
    );
  }

  private edit(change: Partial<NamingScheme>) {
    if (!this.draft) return;
    this.draft = { ...this.draft, ...change };
    this.serverProblems = [];
  }

  /**
   * Saves a change right away, as preferences do; a pattern only once it is
   * applied. Other patterns being edited keep their text.
   */
  private async save(change: Partial<NamingScheme>, toast: string) {
    const server = await getServer();
    if (!server || !this.saved || this.saving) return;
    this.saving = true;
    try {
      const { defaults, ...current } = await setNamingScheme(server, {
        ...this.saved,
        ...change,
      });
      const editing = this.editingOtherThan(change);
      this.saved = current;
      this.defaults = defaults;
      this.draft = { ...current, ...editing };
      this.serverProblems = [];
      this.dispatchEvent(new ToastEvent(toast));
    } catch (error) {
      // a switch that could not be saved goes back
      if ('saveOnlineArt' in change && this.draft && this.saved) {
        this.draft = { ...this.draft, saveOnlineArt: this.saved.saveOnlineArt };
      }
      this.serverProblems = uploadProblems(error);
      if (!this.serverProblems.length) {
        this.dispatchEvent(new ToastEvent('Unable to save the naming scheme'));
      }
    } finally {
      this.saving = false;
    }
  }

  /** The patterns changed but not applied, other than those in change. */
  private editingOtherThan(change: Partial<NamingScheme>) {
    const editing: Partial<NamingScheme> = {};
    for (const pattern of ['tracks', 'singleFile'] as const) {
      if (!(pattern in change) && this.changed(pattern)) {
        editing[pattern] = this.draft?.[pattern];
      }
    }
    return editing;
  }

  private apply(pattern: Pattern) {
    if (!this.changed(pattern) || this.problems(pattern).length) return;
    void this.save({ [pattern]: this.draft?.[pattern] }, 'Naming scheme saved');
  }

  private async useDefaults() {
    const { defaults } = this;
    if (!defaults) return;
    const reset = await confirmAction({
      heading: 'Use the default naming scheme?',
      body: 'Both patterns and the album art setting go back to their defaults.',
      action: 'Use defaults',
    });
    if (!reset) return;
    this.draft = { ...defaults };
    await this.save({ ...defaults }, 'Naming scheme reset to its defaults');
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
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === 'Enter') this.apply(pattern);
          }}
        />
        <label for=${pattern}>${title}</label>
        ${
          this.changed(pattern)
            ? html`<button
                type="button"
                class="btn btn-primary apply"
                aria-label="Apply ${title}"
                title="Apply"
                ?disabled=${this.problems(pattern).length > 0 || this.saving}
                @click=${() => this.apply(pattern)}
              >
                ${checkIcon}
              </button>`
            : nothing
        }
      </div>
      ${this.renderPreview(pattern)}`;
  }

  render() {
    const { draft, defaults } = this;
    if (!uploadService.canUpload || !draft) return nothing;
    if (!this.editing) return this.renderRow();
    return html`<section class="preferences-group" aria-label="Naming scheme">
      <header class="group-header">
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
            ?disabled=${this.saving}
            @change=${(event: Event) => {
              const { checked } = event.target as HTMLInputElement;
              this.edit({ saveOnlineArt: checked });
              void this.save(
                { saveOnlineArt: checked },
                checked
                  ? 'Album art found online is saved'
                  : 'Album art found online is not saved',
              );
            }}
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
      <button
        type="button"
        class="btn btn-secondary use-defaults"
        ?disabled=${!defaults || this.isDefault || this.saving}
        @click=${this.useDefaults}
      >
        Use defaults
      </button>
    </section>`;
  }
}
