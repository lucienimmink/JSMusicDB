import { html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { libraryContext } from '../../services/contexts';
import type { ScanStatus } from '../../services/library-service';
import { ServiceConsumer } from '../../services/service-consumer';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import settings from '../../styles/settings';
import { LOCALE } from '../../utils/date';
import {
  getJwt,
  getRescan,
  getServer,
  lookUpMusicBrainzIds,
} from '../../utils/node-mp3stream';
import { getLastParsed } from '../../utils/settings';
import { formatDuration } from '../../utils/time';
import musicdb, { lastScanned } from '../musicdb';
import { announceSubpage } from './subpage-event';
import { actionRow, group, subpageRow } from './rows';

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
  /** When the server scanned the music files. */
  scanned: Date | undefined;
  /** When this device loaded the collection. */
  parsed: Date | undefined;
}

/**
 * Preferences › Library › Collection: its statistics, as a row with the
 * size of the collection that opens all of them on a sub-page; Rescan,
 * which lets the server scan all music files again; and a lookup of the
 * MusicBrainz IDs artists and albums miss. Rescan is in the main menu too.
 */
@customElement('collection-preferences')
export class CollectionPreferences extends LitElement {
  @state()
  private statistics: Statistics | undefined;
  /** What the server's scanner does; undefined when it does nothing. */
  @state()
  private scanStatus: ScanStatus | undefined;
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
      this.scanStatus = library.scanStatus;
      library.on('refresh', () => void this.load(), { signal });
      library.on('scan-progress', ({ status }) => (this.scanStatus = status), {
        signal,
      });
      library.on('scan-finished', () => (this.scanStatus = undefined), {
        signal,
      });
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
      scanned: lastScanned(),
      parsed: await getLastParsed(),
    };
  }

  private async rescan() {
    const [jwt, server] = await Promise.all([getJwt(), getServer()]);
    if (!jwt || !server) return;
    try {
      await getRescan(server, jwt);
      this.scanStatus = 'scanning';
    } catch (error) {
      console.error('Unable to rescan the collection:', error);
    }
  }

  private async lookUp() {
    const server = await getServer();
    if (!server) return;
    try {
      await lookUpMusicBrainzIds(server);
      this.scanStatus ??= 'looking-up';
    } catch (error) {
      console.error('Unable to look up MusicBrainz IDs:', error);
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

  /** The size of the collection and when it was scanned, in a line;
   *  when it was loaded instead, for a collection that does not say. */
  private get summary() {
    const statistics = this.statistics;
    if (!statistics) return '…';
    const size = `${NUMBER.format(statistics.albums)} albums • ${NUMBER.format(statistics.tracks)} tracks`;
    if (statistics.scanned) {
      return `${size} • scanned ${SHORT_DATE.format(statistics.scanned)}`;
    }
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
          'Last scanned',
          statistics &&
            (statistics.scanned
              ? LONG_DATE.format(statistics.scanned)
              : 'Unknown'),
        )}
        ${this.property(
          'Last loaded on this device',
          statistics &&
            (statistics.parsed ? LONG_DATE.format(statistics.parsed) : 'Never'),
        )}
      </dl>
    </section>`;
  }

  render() {
    if (this.open) return this.renderStatistics();
    return group(
      'collection',
      'Collection',
      html`<div class="boxed-list">
        ${subpageRow(
          'Statistics',
          this.summary,
          () => (this.open = true),
          'statistics-row',
        )}
        ${actionRow(
          'Rescan',
          'Let the server scan all music files again',
          html`<button
            type="button"
            class="btn btn-secondary"
            ?disabled=${!!this.scanStatus}
            @click=${this.rescan}
          >
            ${this.scanStatus === 'scanning' ? 'Rescanning…' : 'Rescan'}
          </button>`,
        )}
        ${actionRow(
          'Look up MusicBrainz IDs',
          'Find missing MusicBrainz IDs for artists and albums',
          html`<button
            type="button"
            class="btn btn-secondary lookup"
            ?disabled=${!!this.scanStatus}
            @click=${this.lookUp}
          >
            ${this.scanStatus === 'looking-up' ? 'Looking up…' : 'Look up'}
          </button>`,
        )}
      </div>`,
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'collection-preferences': CollectionPreferences;
  }
}
