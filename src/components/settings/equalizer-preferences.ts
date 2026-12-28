import { html, LitElement, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { settingsContext, targetsContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import equalizer from '../../styles/equalizer';
import forms from '../../styles/forms';
import settings from '../../styles/settings';
import { EqImportError, formatApo, parseApo } from '../../utils/eq/apo';
import {
  activePreset,
  BAND_TYPES,
  DEFAULT_EQ_SETTINGS,
  EQ_LIMITS,
  FLAT_PRESET_ID,
  newBand,
  presetId,
  sanitizeBalance,
  sanitizeBand,
  sanitizeEqSettings,
  sanitizePreamp,
  sortBands,
  uniqueName,
  usesGain,
  type Band,
  type BandType,
  type EqPreset,
  type EqSettings,
} from '../../utils/eq/model';
import { autoPreamp } from '../../utils/eq/response';
import { takesEqualizer } from '../../utils/eq/target-sound';
import type { PlaybackTarget } from '../../api/node-mp3stream/playback';
import { getSettings } from '../../utils/settings';
import { confirmAction } from '../dialog/alert-dialog';
import { redoIcon } from '../icons/redo';
import { trashIcon } from '../icons/trash';
import { ToastEvent } from '../toast/toast-event';
import {
  eqGraph,
  formatFrequency,
  GRAPH_RATE,
  graphLabels,
  graphRange,
} from './eq-graph';
import './eq-preset-menu';
import type { PresetActionEvent } from './eq-preset-menu';
import { announceSubpage } from './subpage-event';
import { entryRow } from '../entry-row/entry-row';
import { group, numberRow, subpageRow, switchRow } from './rows';

const TYPE_LABELS: Record<BandType, string> = {
  peak: 'Peak',
  'low-shelf': 'Low shelf',
  'high-shelf': 'High shelf',
  'low-pass': 'Low-pass',
  'high-pass': 'High-pass',
  'band-pass': 'Band-pass',
  notch: 'Notch',
  'all-pass': 'All-pass',
};

/** Changes wait this long before they are stored, in ms. */
const SAVE_DELAY = 300;
/** A balance this close to the centre snaps to it, in percent. */
const SNAP = 4;
/** The gain slider's range; the number field takes the whole range. */
const SLIDER_GAIN = 24;

const DB = new Intl.NumberFormat('en', {
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});
const formatDb = (db: number) => `${DB.format(db).replace('-', '−')} dB`;

/** A frequency rounded as people write it: tenths below 100 Hz. */
const roundFrequency = (frequency: number) =>
  frequency < 100 ? Math.round(frequency * 10) / 10 : Math.round(frequency);

/** The balance in words: "Centre", "30% left". */
const balanceText = (percent: number) =>
  percent === 0
    ? 'Centre'
    : `${Math.abs(percent)}% ${percent < 0 ? 'left' : 'right'}`;

/**
 * Preferences › Playback › Sound: the equalizer and the balance. The
 * equalizer's row opens its page (SubpageEvent): its presets, a graph of
 * the curve, and its bands as cards, as in Easy Effects. Changes are heard
 * at once (SettingsService.notifyChange) and stored once they stop.
 */
@customElement('equalizer-preferences')
export class EqualizerPreferences extends LitElement {
  @state()
  private eq: EqSettings = DEFAULT_EQ_SETTINGS;
  @state()
  private balance = 0;
  /** The page with the bands is open. */
  @state()
  private open = false;
  /** The band whose curve the graph shows, by place. */
  @state()
  private selected: number | undefined;
  /** What the last import left out or changed. */
  @state()
  private notes: string[] = [];
  private announced: string | undefined;
  private focusRow = false;
  /** After an update: the element to give the focus to. */
  private focusAfter: string | undefined;
  private saving?: ReturnType<typeof setTimeout>;

  static styles = [buttons, forms, boxedList, settings, equalizer];

  /** The device on the network the music plays on. */
  @state()
  private playingOn: PlaybackTarget | undefined;
  /** The devices that play with these settings too, by id. */
  @state()
  private soundTargets: string[] = [];
  protected readonly targets = new ServiceConsumer(
    this,
    targetsContext,
    (targets, signal) => {
      const update = () => {
        this.playingOn = targets.selected;
        // its page has nothing to change while the music plays there
        if (this.playingOn && !takesEqualizer(this.playingOn))
          this.open = false;
      };
      targets.on('selected-change', update, { signal });
      targets.on('targets-change', update, { signal });
      update();
    },
  );

  private readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (service, signal) => {
      service.on(
        'change',
        ({ setting, value, source }) => {
          // a plugin, or another window's preferences
          if (source === this) return;
          if (setting === 'eq') this.eq = sanitizeEqSettings(value);
          if (setting === 'balance') this.balance = sanitizeBalance(value);
          if (setting === 'soundTargets')
            this.soundTargets = (value as string[] | undefined) ?? [];
        },
        { signal },
      );
    },
  );

  connectedCallback() {
    super.connectedCallback();
    void getSettings().then(({ eq, balance, soundTargets }) => {
      this.soundTargets = soundTargets;
      this.eq = sanitizeEqSettings(eq);
      this.balance = sanitizeBalance(balance);
    });
  }

  disconnectedCallback() {
    this.flush();
    super.disconnectedCallback();
  }

  // --- storing ---------------------------------------------------------------

  /** Plays a change at once, and stores it once changes stop. */
  private change(eq: EqSettings, delay = SAVE_DELAY) {
    this.eq = eq;
    this.settingsService.value?.notifyChange({
      setting: 'eq',
      value: eq,
      source: this,
    });
    clearTimeout(this.saving);
    this.saving = setTimeout(() => this.flush(), delay);
  }

  private flush() {
    if (this.saving === undefined) return;
    clearTimeout(this.saving);
    this.saving = undefined;
    void this.settingsService.value?.set('eq', this.eq, this);
  }

  private get preset() {
    return activePreset(this.eq);
  }

  /**
   * Changes the active preset. Flat stays flat: changing it makes a new
   * preset, "Custom", from it.
   */
  private editPreset(edit: (preset: EqPreset) => EqPreset, delay?: number) {
    const current = this.preset;
    if (current.id === FLAT_PRESET_ID) {
      const custom = edit({
        ...current,
        id: presetId(),
        name: uniqueName('Custom', this.eq.presets),
      });
      this.change(
        {
          ...this.eq,
          activePresetId: custom.id,
          presets: [...this.eq.presets, custom],
        },
        0,
      );
      return;
    }
    const edited = edit(current);
    this.change(
      {
        ...this.eq,
        presets: this.eq.presets.map(preset =>
          preset.id === current.id ? edited : preset,
        ),
      },
      delay,
    );
  }

  private editBand(index: number, change: Partial<Band>, delay?: number) {
    this.editPreset(preset => {
      const bands = [...preset.bands];
      const band = sanitizeBand({ ...bands[index], ...change });
      if (band) bands[index] = band;
      return { ...preset, bands };
    }, delay);
  }

  // --- the main page -------------------------------------------------------

  private setBalance(event: Event, store: boolean) {
    const input = event.target as HTMLInputElement;
    let percent = Math.round(input.valueAsNumber);
    if (Math.abs(percent) <= SNAP) percent = 0;
    if (String(percent) !== input.value) input.value = String(percent);
    this.balance = percent / 100;
    const service = this.settingsService.value;
    if (store) void service?.set('balance', this.balance, this);
    else
      service?.notifyChange({
        setting: 'balance',
        value: this.balance,
        source: this,
      });
  }

  private resetBalance() {
    this.balance = 0;
    void this.settingsService.value?.set('balance', 0, this);
    this.renderRoot.querySelector<HTMLInputElement>('#balance')?.focus();
  }

  private renderBalance() {
    const percent = Math.round(this.balance * 100);
    return html`<div class="row balance-row">
      <span class="row-text">
        <label class="row-title" for="balance">Balance</label>
        <span class="row-subtitle">${balanceText(percent)}</span>
      </span>
      <span class="balance-control">
        <span class="balance-side" aria-hidden="true">L</span>
        <input
          id="balance"
          type="range"
          min="-100"
          max="100"
          step="1"
          list="balance-centre"
          aria-valuetext=${balanceText(percent)}
          .value=${String(percent)}
          @input=${(event: Event) => this.setBalance(event, false)}
          @change=${(event: Event) => this.setBalance(event, true)}
        />
        <datalist id="balance-centre"><option value="0"></option></datalist>
        <span class="balance-side" aria-hidden="true">R</span>
      </span>
      <button
        type="button"
        class="btn btn-secondary icon-button reset-balance"
        aria-label="Centre the balance"
        title="Centre"
        ?hidden=${percent === 0}
        @click=${this.resetBalance}
      >
        ${redoIcon}
      </button>
    </div>`;
  }

  private renderMain() {
    const { enabled } = this.eq;
    return group(
      'sound',
      'Sound',
      html`<div class="boxed-list">
        ${subpageRow(
          'Equalizer',
          enabled ? this.preset.name : 'Off',
          () => (this.open = true),
          'equalizer-row',
        )}
        ${this.renderBalance()}
        ${this.playingOn ? this.renderUseOn(this.playingOn) : nothing}
      </div>`,
    );
  }

  /** The device the music plays on can have this sound: off until asked. */
  private renderUseOn({ id, name }: PlaybackTarget) {
    return switchRow({
      name: 'use-on-device',
      title: `Use on ${name}`,
      subtitle: 'Play with this equalizer and balance there too',
      checked: this.soundTargets.includes(id),
      onChange: event => {
        const others = this.soundTargets.filter(other => other !== id);
        this.soundTargets = (event.target as HTMLInputElement).checked
          ? [...others, id]
          : others;
        void this.settingsService.value?.set(
          'soundTargets',
          this.soundTargets,
          this,
        );
      },
    });
  }

  // --- the equalizer page ---------------------------------------------------

  protected updated() {
    this.announced = announceSubpage(
      this,
      this.open
        ? {
            title: 'Equalizer',
            depth: 1,
            back: () => {
              this.open = false;
              this.focusRow = true;
            },
            close: () => (this.open = false),
          }
        : null,
      this.announced,
    );
    if (this.focusRow) {
      this.focusRow = false;
      this.renderRoot.querySelector<HTMLElement>('.equalizer-row')?.focus();
    }
    if (this.focusAfter) {
      this.renderRoot.querySelector<HTMLElement>(this.focusAfter)?.focus();
      this.focusAfter = undefined;
    }
  }

  private choosePreset(event: Event) {
    const { value } = event.target as HTMLSelectElement;
    this.notes = [];
    this.selected = undefined;
    this.change({ ...this.eq, activePresetId: value }, 0);
  }

  private rename(event: Event) {
    const input = event.target as HTMLInputElement;
    const name = input.value.trim();
    const current = this.preset;
    if (!name || name === current.name) {
      input.value = current.name;
      return;
    }
    const others = this.eq.presets.filter(({ id }) => id !== current.id);
    this.editPreset(
      preset => ({ ...preset, name: uniqueName(name, others) }),
      0,
    );
  }

  private onPresetAction(event: PresetActionEvent) {
    switch (event.action) {
      case 'duplicate':
        return this.duplicate();
      case 'import':
        return this.renderRoot
          .querySelector<HTMLInputElement>('.import-file')
          ?.click();
      case 'paste':
        return void this.paste();
      case 'export':
        return this.export();
      case 'delete':
        return void this.delete();
    }
  }

  private duplicate() {
    const current = this.preset;
    const copy: EqPreset = {
      ...structuredClone(current),
      id: presetId(),
      name: uniqueName(current.name, this.eq.presets),
    };
    delete copy.owner;
    this.change(
      {
        ...this.eq,
        activePresetId: copy.id,
        presets: [...this.eq.presets, copy],
      },
      0,
    );
    this.toast(`Duplicated as “${copy.name}”`);
  }

  private async delete() {
    const current = this.preset;
    if (current.id === FLAT_PRESET_ID) return;
    const confirmed = await confirmAction({
      heading: `Delete “${current.name}”?`,
      body: 'Its bands are lost. The equalizer goes back to Flat.',
      action: 'Delete',
    });
    if (!confirmed) return;
    this.notes = [];
    this.change(
      {
        ...this.eq,
        activePresetId: FLAT_PRESET_ID,
        presets: this.eq.presets.filter(({ id }) => id !== current.id),
      },
      0,
    );
  }

  private async importFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) this.import(await file.text(), file.name);
  }

  private async paste() {
    try {
      this.import(await navigator.clipboard.readText(), undefined);
    } catch {
      this.toast('Unable to read the clipboard');
    }
  }

  private onDrop(event: DragEvent) {
    const file = event.dataTransfer?.files[0];
    if (!file) return;
    event.preventDefault();
    event.stopPropagation();
    void file.text().then(text => this.import(text, file.name));
  }

  private onDragOver(event: DragEvent) {
    if (event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  /** Makes a preset from APO text, and plays it. */
  private import(text: string, filename: string | undefined) {
    let parsed;
    try {
      parsed = parseApo(text, filename);
    } catch (error) {
      this.notes = [];
      this.toast(
        error instanceof EqImportError
          ? `${error.message}: is it an Equalizer APO or AutoEQ file?`
          : 'Unable to import the equalizer',
      );
      return;
    }
    const preset: EqPreset = {
      id: presetId(),
      name: uniqueName(parsed.name, this.eq.presets),
      autoPreamp: parsed.preamp === undefined,
      preamp: parsed.preamp ?? 0,
      bands: sortBands(parsed.bands),
      source: 'Equalizer APO',
    };
    this.notes = parsed.notes;
    this.selected = undefined;
    this.change(
      {
        ...this.eq,
        enabled: true,
        activePresetId: preset.id,
        presets: [...this.eq.presets, preset],
      },
      0,
    );
    this.toast(`Imported “${preset.name}”`);
  }

  private export() {
    const preset = this.preset;
    const preamp = preset.autoPreamp
      ? autoPreamp(preset.bands, GRAPH_RATE)
      : preset.preamp;
    const blob = new Blob([formatApo(preamp, preset.bands)], {
      type: 'text/plain',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${preset.name.replace(/[\\/:*?"<>|]+/g, ' ')} ParametricEQ.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private toast(message: string) {
    this.dispatchEvent(new ToastEvent(message));
  }

  private addBand() {
    const bands = this.preset.bands;
    if (bands.length >= EQ_LIMITS.maxBands) return;
    const band = newBand(bands);
    const sorted = sortBands([...bands, band]);
    const index = sorted.indexOf(band);
    this.editPreset(preset => ({ ...preset, bands: sorted }), 0);
    this.selected = index;
    this.focusAfter = `.band:nth-child(${index + 1}) .frequency`;
  }

  private removeBand(index: number) {
    const remaining = this.preset.bands.length - 1;
    this.editPreset(
      preset => ({
        ...preset,
        bands: preset.bands.filter((_, i) => i !== index),
      }),
      0,
    );
    this.selected = undefined;
    this.focusAfter = remaining
      ? `.band:nth-child(${Math.min(index, remaining - 1) + 1}) .remove`
      : '.add-band';
  }

  /** A new frequency: the bands are put in order, and the focus follows. */
  private setFrequency(index: number, event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.checkValidity() || input.value === '') {
      input.value = String(this.preset.bands[index].frequency);
      return;
    }
    const band = sanitizeBand({
      ...this.preset.bands[index],
      frequency: roundFrequency(input.valueAsNumber),
    })!;
    const bands = [...this.preset.bands];
    bands[index] = band;
    const sorted = sortBands(bands);
    const moved = sorted.indexOf(band);
    this.editPreset(preset => ({ ...preset, bands: sorted }));
    if (moved !== index) {
      this.selected = moved;
      this.focusAfter = `.band:nth-child(${moved + 1}) .frequency`;
    }
  }

  /** Arrow keys step the frequency on a log scale: Shift steps finer. */
  private frequencyKeys(index: number, event: KeyboardEvent) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const steps = event.shiftKey ? 24 : 6;
    const factor = Math.pow(2, (event.key === 'ArrowUp' ? 1 : -1) / steps);
    const frequency = roundFrequency(
      this.preset.bands[index].frequency * factor,
    );
    (event.target as HTMLInputElement).value = String(frequency);
    this.editBand(index, { frequency });
  }

  private setNumber(index: number, key: 'gain' | 'q', event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.value === '' || !Number.isFinite(input.valueAsNumber)) {
      input.value = String(this.preset.bands[index][key]);
      return;
    }
    this.editBand(index, { [key]: input.valueAsNumber });
  }

  private async resetGains() {
    const confirmed = await confirmAction({
      heading: 'Reset to flat?',
      body: 'Every band’s gain goes back to 0 dB. The bands stay.',
      action: 'Reset',
    });
    if (!confirmed) return;
    this.editPreset(
      preset => ({
        ...preset,
        bands: preset.bands.map(band => ({ ...band, gain: 0 })),
      }),
      0,
    );
  }

  private renderPresetGroup() {
    const preset = this.preset;
    const { enabled, presets } = this.eq;
    const flat = preset.id === FLAT_PRESET_ID;
    const origin = preset.owner
      ? `Made by the plugin ${preset.owner}`
      : preset.source
        ? `Imported from ${preset.source}`
        : undefined;
    return html`<section class="preferences-group" aria-label="Preset">
      <div class="boxed-list">
        ${switchRow({
          name: 'eq-enabled',
          title: 'Equalizer',
          subtitle: enabled ? formatPreamp(preset) : 'Off',
          checked: enabled,
          onChange: event =>
            this.change(
              {
                ...this.eq,
                enabled: (event.target as HTMLInputElement).checked,
              },
              0,
            ),
        })}
        <div class="row preset-row">
          <label class="row-text" for="preset">
            <span class="row-title">Preset</span>
            ${origin ? html`<span class="row-subtitle">${origin}</span>` : nothing}
          </label>
          <select id="preset" @change=${this.choosePreset}>
            ${presets.map(
              ({ id, name }) =>
                html`<option value=${id} ?selected=${id === preset.id}>
                  ${name}
                </option>`,
            )}
          </select>
          <eq-preset-menu
            ?deletable=${!flat}
            @preset-action=${this.onPresetAction}
          ></eq-preset-menu>
          <input
            class="import-file"
            type="file"
            accept=".txt,text/plain"
            hidden
            @change=${this.importFile}
          />
        </div>
        ${
          flat
            ? nothing
            : entryRow({
                id: 'preset-name',
                label: 'Name',
                maxLength: 100,
                required: true,
                value: preset.name,
                onChange: this.rename,
              })
        }
      </div>
      ${
        this.notes.length
          ? html`<div class="import-notes" role="status">
              <p>The import changed this:</p>
              <ul>
                ${this.notes.map(note => html`<li>${note}</li>`)}
              </ul>
            </div>`
          : nothing
      }
    </section>`;
  }

  private renderBand(band: Band, index: number) {
    const number = index + 1;
    const gain = usesGain(band.type);
    const label = `Band ${number}, ${TYPE_LABELS[band.type].toLowerCase()}, ${formatFrequency(band.frequency)}`;
    const id = (name: string) => `band-${index}-${name}`;
    return html`<li
      class="band ${band.enabled ? '' : 'off'}"
      role="group"
      aria-label=${label}
      @focusin=${() => (this.selected = index)}
    >
      <div class="band-header">
        <span class="band-number" aria-hidden="true">${number}</span>
        <input
          type="checkbox"
          role="switch"
          aria-label="Band ${number} on"
          .checked=${band.enabled}
          @change=${(event: Event) =>
            this.editBand(
              index,
              { enabled: (event.target as HTMLInputElement).checked },
              0,
            )}
        />
      </div>
      <label class="field type" for=${id('type')}>Type</label>
      <select
        id=${id('type')}
        class="type-select"
        @change=${(event: Event) =>
          this.editBand(
            index,
            { type: (event.target as HTMLSelectElement).value as BandType },
            0,
          )}
      >
        ${BAND_TYPES.map(
          type =>
            html`<option value=${type} ?selected=${type === band.type}>
              ${TYPE_LABELS[type]}
            </option>`,
        )}
      </select>
      <label class="field" for=${id('frequency')}>Frequency, Hz</label>
      <input
        id=${id('frequency')}
        class="frequency"
        type="number"
        inputmode="decimal"
        min=${EQ_LIMITS.minFrequency}
        max=${EQ_LIMITS.maxFrequency}
        step="any"
        required
        .value=${String(band.frequency)}
        @change=${(event: Event) => this.setFrequency(index, event)}
        @keydown=${(event: KeyboardEvent) => this.frequencyKeys(index, event)}
      />
      <div class="gain ${gain ? '' : 'unused'}">
        <input
          class="gain-slider"
          type="range"
          min=${-SLIDER_GAIN}
          max=${SLIDER_GAIN}
          step="0.1"
          aria-label="Gain, dB"
          aria-valuetext=${formatDb(band.gain)}
          ?disabled=${!gain}
          .value=${String(band.gain)}
          @input=${(event: Event) => this.setNumber(index, 'gain', event)}
        />
        <label class="field" for=${id('gain')}>Gain, dB</label>
        <input
          id=${id('gain')}
          class="gain-number"
          type="number"
          inputmode="decimal"
          min=${-EQ_LIMITS.maxGain}
          max=${EQ_LIMITS.maxGain}
          step="0.1"
          required
          ?disabled=${!gain}
          .value=${String(band.gain)}
          @change=${(event: Event) => this.setNumber(index, 'gain', event)}
        />
      </div>
      <label class="field" for=${id('q')}>Q</label>
      <input
        id=${id('q')}
        class="q"
        type="number"
        inputmode="decimal"
        min=${EQ_LIMITS.minQ}
        max=${EQ_LIMITS.maxQ}
        step="0.01"
        required
        .value=${String(Number(band.q.toFixed(4)))}
        @change=${(event: Event) => this.setNumber(index, 'q', event)}
      />
      <button
        type="button"
        class="btn btn-destructive icon-button remove"
        aria-label="Remove band ${number}"
        title="Remove band"
        ?hidden=${this.preset.bands.length <= 1}
        @click=${() => this.removeBand(index)}
      >
        ${trashIcon}
      </button>
    </li>`;
  }

  private renderBands() {
    const preset = this.preset;
    const { bands } = preset;
    const selected =
      this.selected === undefined ? undefined : bands[this.selected];
    return html`<section
      class="preferences-group"
      aria-labelledby="bands-title"
    >
      <header class="group-header">
        <h3 class="group-title" id="bands-title">Bands</h3>
        <p class="group-description">
          Drop an Equalizer APO or AutoEQ file here to import it.
        </p>
      </header>
      <figure class="graph">
        ${eqGraph(bands, selected)}
        <span class="graph-range" aria-hidden="true"
          >±${graphRange(bands, selected)} dB</span
        >
        <div class="graph-labels" aria-hidden="true">${graphLabels()}</div>
        <figcaption class="sr-only">
          The curve of the bands, from 20 Hz to 20 kHz.
        </figcaption>
      </figure>
      <div class="bands-frame">
        ${
          bands.length
            ? html`<ol class="bands">
                ${repeat(
                  bands,
                  (_, index) => index,
                  (band, index) => this.renderBand(band, index),
                )}
              </ol>`
            : html`<p class="no-bands">No bands: the sound passes as it is.</p>`
        }
      </div>
      <div class="band-actions">
        <button
          type="button"
          class="btn btn-secondary add-band"
          ?disabled=${bands.length >= EQ_LIMITS.maxBands}
          @click=${this.addBand}
        >
          Add band
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          ?disabled=${!bands.some(band => band.gain !== 0)}
          @click=${this.resetGains}
        >
          Reset to flat
        </button>
      </div>
    </section>`;
  }

  private renderPreamp() {
    const preset = this.preset;
    const auto = autoPreamp(preset.bands, GRAPH_RATE);
    return group(
      'preamp',
      'Preamp',
      html`<div class="boxed-list">
        ${switchRow({
          name: 'auto-preamp',
          title: 'Automatic',
          subtitle: `Lowers the level by the curve’s highest point: ${formatDb(auto)}`,
          checked: preset.autoPreamp,
          onChange: event => {
            const { checked } = event.target as HTMLInputElement;
            this.editPreset(
              current => ({
                ...current,
                autoPreamp: checked,
                preamp: checked ? current.preamp : auto,
              }),
              0,
            );
          },
        })}
        ${
          preset.autoPreamp
            ? nothing
            : numberRow({
                name: 'preamp',
                title: 'Preamp',
                subtitle: 'In dB, from −30 to 0',
                value: preset.preamp,
                min: EQ_LIMITS.minPreamp,
                max: 0,
                step: 0.1,
                onChange: event => {
                  const input = event.target as HTMLInputElement;
                  if (!input.checkValidity() || input.value === '') return;
                  this.editPreset(
                    current => ({
                      ...current,
                      preamp: sanitizePreamp(input.valueAsNumber),
                    }),
                    0,
                  );
                },
              })
        }
      </div>`,
      'Makes room for the bands’ boosts, so the sound does not clip.',
    );
  }

  private renderEqualizer() {
    return html`<div
      class="equalizer-page"
      @dragover=${this.onDragOver}
      @drop=${this.onDrop}
    >
      ${this.renderPresetGroup()} ${this.renderBands()} ${this.renderPreamp()}
    </div>`;
  }

  /**
   * The music plays on a device on the network: it gets the music as it
   * is. The settings stay, for when it plays on this device again.
   */
  private renderElsewhere({ name, output }: PlaybackTarget) {
    return group(
      'sound',
      'Sound',
      nothing,
      output?.mode === 'exclusive' && output.canSwitch
        ? `Music plays on ${name}, which gets every bit as it is. To use the equalizer and the balance there, turn off its switch under Play on: it then shares its DAC with other programs.`
        : `Music plays on ${name}: the equalizer and the balance work on this device only.`,
    );
  }

  render() {
    if (this.playingOn && !takesEqualizer(this.playingOn))
      return this.renderElsewhere(this.playingOn);
    return this.open ? this.renderEqualizer() : this.renderMain();
  }
}

/** The preset's preamp in a few words, for the switch's subtitle. */
const formatPreamp = (preset: EqPreset) => {
  const db = preset.autoPreamp
    ? autoPreamp(preset.bands, GRAPH_RATE)
    : preset.preamp;
  return `${preset.name}, preamp ${formatDb(db)}`;
};

declare global {
  interface HTMLElementTagNameMap {
    'equalizer-preferences': EqualizerPreferences;
  }
}
