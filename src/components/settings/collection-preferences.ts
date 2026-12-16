import { html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import settings from '../../styles/settings';
import { LOCALE } from '../../utils/date';
import { getJwt, getRescan, getServer } from '../../utils/node-mp3stream';
import { getLastParsed } from '../../utils/settings';
import { formatDuration } from '../../utils/time';
import { chevronRightIcon } from '../icons/chevron-right';
import musicdb from '../musicdb';
import { announceSubpage } from './subpage-event';

const NUMBER = new Intl.NumberFormat(LOCALE);
const SHORT_DATE = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'medium',
  timeStyle: 'short',
});
const LONG_DATE = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'full',
  timeStyle: 'medium',
});

interface Statistics {
  artists: number;
  albums: number;
  tracks: number;
  playingTime: number;
  parsingTime: number;
  parsed: Date | undefined;
}

/**
 * Preferences › Library › Collection: its statistics, as a row with the
 * size of the collection that opens all of them on a sub-page, and Rescan,
 * which lets the server scan all music files again. Refreshing the
 * collection is in the main menu.
 */
@customElement('collection-preferences')
export class CollectionPreferences extends LitElement {
  @state()
  private statistics: Statistics | undefined;
  @state()
  private rescanning = false;
  /** The statistics sub-page is open. */
  @state()
  private open = false;
  private announced: string | undefined;
  private focusRow = false;

  static styles = [buttons, boxedList, settings];

  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.load(), { signal });
      library.on('scan-progress', () => (this.rescanning = true), { signal });
      library.on('scan-finished', () => (this.rescanning = false), { signal });
    },
  );

  connectedCallback() {
    super.connectedCallback();
    void this.load();
  }

  private async load() {
    const { totals } = await musicdb;
    this.statistics = {
      artists: totals.artists,
      albums: totals.albums,
      tracks: totals.tracks,
      playingTime: totals.playingTime,
      parsingTime: totals.parsingTime,
      parsed: await getLastParsed(),
    };
  }

  private async rescan() {
    const [jwt, server] = await Promise.all([getJwt(), getServer()]);
    if (!jwt || !server) return;
    try {
      await getRescan(server, jwt);
      this.rescanning = true;
    } catch (error) {
      console.error('Unable to rescan the collection:', error);
    }
  }

  protected updated() {
    this.announced = announceSubpage(
      this,
      this.open
        ? {
            title: 'Statistics',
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
      this.renderRoot.querySelector<HTMLElement>('.statistics-row')?.focus();
    }
  }

  /** The size of the collection and when it was loaded, in a line. */
  private get summary() {
    const statistics = this.statistics;
    if (!statistics) return '…';
    const size = `${NUMBER.format(statistics.albums)} albums • ${NUMBER.format(statistics.tracks)} tracks`;
    return statistics.parsed
      ? `${size} • updated ${SHORT_DATE.format(statistics.parsed)}`
      : size;
  }

  private property(title: string, value: string | undefined) {
    return html`<div class="row property">
      <dt class="row-title">${title}</dt>
      <dd class="row-subtitle">${value ?? '…'}</dd>
    </div>`;
  }

  private renderStatistics() {
    const statistics = this.statistics;
    return html`<section class="preferences-group" aria-label="Statistics">
      <dl class="boxed-list">
        ${this.property('Artists', statistics && NUMBER.format(statistics.artists))}
        ${this.property('Albums', statistics && NUMBER.format(statistics.albums))}
        ${this.property('Tracks', statistics && NUMBER.format(statistics.tracks))}
        ${this.property(
          'Total playing time',
          statistics && formatDuration(statistics.playingTime),
        )}
        ${this.property(
          'Time needed to parse',
          statistics?.parsingTime
            ? `${NUMBER.format(statistics.parsingTime)} ms`
            : undefined,
        )}
        ${this.property(
          'Last updated',
          statistics &&
            (statistics.parsed ? LONG_DATE.format(statistics.parsed) : 'Never'),
        )}
      </dl>
    </section>`;
  }

  render() {
    if (this.open) return this.renderStatistics();
    return html`<section
      class="preferences-group"
      aria-labelledby="collection-title"
    >
      <header class="group-header">
        <h3 class="group-title" id="collection-title">Collection</h3>
      </header>
      <div class="boxed-list">
        <button
          type="button"
          class="row statistics-row"
          @click=${() => (this.open = true)}
        >
          <span class="row-text">
            <span class="row-title">Statistics</span>
            <span class="row-subtitle">${this.summary}</span>
          </span>
          <span class="row-suffix">${chevronRightIcon}</span>
        </button>
        <div class="row">
          <span class="row-text">
            <span class="row-title">Rescan</span>
            <span class="row-subtitle">
              Let the server scan all music files again
            </span>
          </span>
          <span class="row-suffix">
            <button
              type="button"
              class="btn btn-secondary"
              ?disabled=${this.rescanning}
              @click=${this.rescan}
            >
              ${this.rescanning ? 'Rescanning…' : 'Rescan'}
            </button>
          </span>
        </div>
      </div>
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'collection-preferences': CollectionPreferences;
  }
}
