import { html, LitElement, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import type { LookupService } from '../../api/node-mp3stream';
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
  lookupServices,
  turnLookupService,
} from '../../utils/node-mp3stream';
import { getLastParsed } from '../../utils/settings';
import { formatDuration } from '../../utils/time';
import musicdb, { lastScanned } from '../musicdb';
import { ToastEvent } from '../toast/toast-event';
import { announceSubpage } from './subpage-event';
import { actionRow, group, subpageRow, switchRow } from './rows';

const NUMBER = new Intl.NumberFormat(LOCALE);
const SHORT_DATE = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'medium',
  timeStyle: 'short',
});
const LONG_DATE = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'full',
  timeStyle: 'medium',
});

/** The services as they show until the server says how each is set: greyed
 * out, so the page keeps its size once it does. */
const UNKNOWN_SERVICES: LookupService[] = (
  [
    ['listenbrainz', 'ListenBrainz'],
    ['musicbrainz', 'MusicBrainz'],
    ['lastfm', 'Last.fm'],
  ] as const
).map(([id, name]) => ({ id, name, available: false, enabled: false }));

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
 * MusicBrainz IDs artists and albums miss, with the web services that
 * lookup asks, each turned on or off for the server. Rescan is in the main
 * menu too.
 */
@customElement('collection-preferences')
export class CollectionPreferences extends LitElement {
  @state()
  private statistics: Statistics | undefined;
  /** What the server's scanner does; undefined when it does nothing. */
  @state()
  private scanStatus: ScanStatus | undefined;
  /** The web services the server's lookup asks; undefined until it answers,
   *  null when it cannot say. */
  @state()
  private services: LookupService[] | null | undefined;
  /** A web service whose switch is being saved. */
  @state()
  private turning: LookupService['id'] | undefined;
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
    void this.loadServices();
  }

  private async loadServices() {
    try {
      const server = await getServer();
      this.services = server ? await lookupServices(server) : null;
    } catch (error) {
      this.services = null;
      console.error('Unable to read the lookup services:', error);
    }
  }

  private async turn(service: LookupService, input: HTMLInputElement) {
    const enabled = input.checked;
    const server = await getServer();
    if (!server || this.turning) {
      input.checked = !enabled;
      return;
    }
    this.turning = service.id;
    try {
      this.services = await turnLookupService(server, service.id, enabled);
      this.dispatchEvent(
        new ToastEvent(
          enabled
            ? `${service.name} is asked for MusicBrainz IDs`
            : `${service.name} is not asked for MusicBrainz IDs`,
        ),
      );
    } catch (error) {
      console.error('Unable to save the lookup services:', error);
      // the switch goes back
      input.checked = !enabled;
      this.dispatchEvent(
        new ToastEvent(
          `Unable to turn ${service.name} ${enabled ? 'on' : 'off'}`,
        ),
      );
    } finally {
      this.turning = undefined;
    }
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

  private serviceSubtitle(service: LookupService) {
    if (!this.services) return '…';
    if (!service.available)
      return service.id === 'listenbrainz'
        ? 'Needs a ListenBrainz token on the server'
        : 'Needs a Last.fm API key on the server';
    return service.enabled ? 'Asked for missing IDs' : 'Not asked';
  }

  /** A switch for each web service the lookup asks, in its order. */
  private renderServices() {
    const services =
      this.services === undefined ? UNKNOWN_SERVICES : this.services;
    if (!services?.length) return nothing;
    return group(
      'lookup-services',
      'Web services',
      html`<div class="boxed-list">
        ${services.map(service =>
          switchRow({
            name: service.id,
            title: service.name,
            subtitle: this.serviceSubtitle(service),
            checked: service.enabled,
            disabled: !service.available || !!this.turning,
            onChange: (event: Event) =>
              void this.turn(service, event.target as HTMLInputElement),
          }),
        )}
      </div>`,
      'Where the server looks up the MusicBrainz IDs the MusicBrainz canonical data on its disk does not have. Turn off a service that is slow: it is asked again once it is on.',
    );
  }

  render() {
    if (this.open) return this.renderStatistics();
    return html`${this.renderCollection()}${this.renderServices()}`;
  }

  private renderCollection() {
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
