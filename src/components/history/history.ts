import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  libraryContext,
  sessionContext,
  settingsContext,
} from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import headers from '../../styles/headers';
import history from '../../styles/history';
import pageTitle from '../../styles/page-title';
import responsive from '../../styles/responsive';
import smallMuted from '../../styles/small-muted';
import statusPage from '../../styles/status-page';
import { LOCALE } from '../../utils/date';
import {
  change,
  DEFAULT_PERIOD,
  getHistorySources,
  historyPath,
  isPeriod,
  PERIODS,
  pickSource,
  PREVIOUS_PERIOD,
  SOURCE_NAME,
  type History,
  type HistoryPeriod,
  type HistorySource,
  type RankedItem,
  type SourceKind,
  type Timeline,
  type TimelineBucket,
} from '../../utils/history';
import { clearSharedAnswers } from '../../utils/history/listenbrainz';
import { getSettings } from '../../utils/settings';
import musicdb, { type Album, type Artist, type MusicDB } from '../musicdb';
import { HistoryResource } from './history-resource';

import '../album-art/album-art';
import '../loading-indicator/loading-indicator';

const NUMBER = new Intl.NumberFormat(LOCALE);
const PERCENT = new Intl.NumberFormat(LOCALE, {
  style: 'percent',
  signDisplay: 'exceptZero',
});
const DATE = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium' });
/** Labels of a timeline's bars, short under the bar and long for its name. */
const BAR_LABELS = {
  week: [
    { weekday: 'short' },
    { weekday: 'long', day: 'numeric', month: 'long' },
  ],
  month: [
    { day: 'numeric' },
    { weekday: 'long', day: 'numeric', month: 'long' },
  ],
  year: [{ month: 'short' }, { month: 'long', year: 'numeric' }],
  all: [{ year: 'numeric' }, { year: 'numeric' }],
} satisfies Record<HistoryPeriod, Intl.DateTimeFormatOptions[]>;

const WEEKDAYS = Array.from({ length: 7 }, (_, day) => {
  // 1 January 2024 was a Monday
  const date = new Date(2024, 0, 1 + day);
  return {
    short: date.toLocaleDateString(LOCALE, { weekday: 'short' }),
    long: date.toLocaleDateString(LOCALE, { weekday: 'long' }),
  };
});
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

type Ranking = 'artists' | 'albums' | 'tracks';

const RANKINGS: { id: Ranking; title: string }[] = [
  { id: 'artists', title: 'Top artists' },
  { id: 'albums', title: 'Top albums' },
  { id: 'tracks', title: 'Top tracks' },
];

const artistPath = (artist: Artist) =>
  `/letter/${artist.letter.escapedLetter}/artist/${artist.escapedName}`;
const albumPath = (album: Album) =>
  `${artistPath(album.artist)}/album/${album.escapedName}`;

const plural = (count: number, one: string, many: string) =>
  `${NUMBER.format(count)} ${count === 1 ? one : many}`;

/**
 * Listening history: what was played last week, month, year or ever, from
 * the scrobbles Last.fm or ListenBrainz keep. The period is in the address
 * (/history/month); without one, the period from the settings. Each view
 * shows its cached answer at once and fetches a newer one when it is more
 * than an hour old.
 */
@customElement('history-nav')
export class HistoryNav extends LitElement {
  /** The period from the address; anything else is the one from settings. */
  @property()
  period = '';

  @state()
  private sources: HistorySource[] | undefined;
  @state()
  private preferred: SourceKind | undefined;
  @state()
  private defaultPeriod: HistoryPeriod = DEFAULT_PERIOD;
  @state()
  private onlyOwned = false;
  @state()
  private mdb: MusicDB | undefined;

  private readonly overview = new HistoryResource(this, 'overview');
  private readonly timeline = new HistoryResource(this, 'timeline');
  private readonly clock = new HistoryResource(this, 'clock');
  /** What the views were last loaded for. */
  private loadedFor = '';

  static styles = [
    responsive,
    container,
    headers,
    smallMuted,
    pageTitle,
    buttons,
    statusPage,
    history,
  ];

  protected readonly session = new ServiceConsumer(
    this,
    sessionContext,
    (session, signal) => {
      session.on(
        'account-change',
        ({ account }) => {
          if (account !== 'mp3stream') void this._loadSources();
        },
        { signal },
      );
    },
  );
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._loadCollection(), { signal });
    },
  );
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on(
        'change',
        ({ setting, value }) => {
          if (setting === 'historySource') this.preferred = value;
          if (setting === 'historyOnlyOwned') this.onlyOwned = value;
          if (setting === 'historyPeriod') this.defaultPeriod = value;
        },
        { signal },
      );
    },
  );

  private get _period(): HistoryPeriod {
    return isPeriod(this.period) ? this.period : this.defaultPeriod;
  }

  private get _source() {
    return this.sources ? pickSource(this.sources, this.preferred) : undefined;
  }

  connectedCallback() {
    super.connectedCallback();
    void this._loadCollection();
    void this._loadSources();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    // views are loaded again when the page comes back
    this.loadedFor = '';
  }

  protected willUpdate() {
    if (!this.sources) return;
    const source = this._source;
    const key = `${source?.kind}:${source?.user}:${this._period}`;
    if (key === this.loadedFor) return;
    this.loadedFor = key;
    this._loadViews();
  }

  private _loadViews(force = false) {
    const source = this._source;
    const period = this._period;
    if (force) clearSharedAnswers();
    void this.overview.load(source, period, force);
    void this.timeline.load(source, period, force);
    void this.clock.load(source, period, force);
  }

  private async _loadSources() {
    const [sources, settings] = await Promise.all([
      getHistorySources().catch(() => []),
      getSettings(),
    ]);
    this.preferred = settings.historySource;
    this.onlyOwned = settings.historyOnlyOwned;
    if (isPeriod(settings.historyPeriod)) {
      this.defaultPeriod = settings.historyPeriod;
    }
    this.sources = sources;
  }

  private async _loadCollection() {
    try {
      this.mdb = await musicdb;
    } catch {
      // without the collection, nothing links to it
    }
  }

  private _chooseSource(kind: SourceKind) {
    this.preferred = kind;
    void this.settingsService.value?.set('historySource', kind, this);
  }

  /** The item's page in the collection, or undefined when it is not there. */
  private _collectionPath(ranking: Ranking, item: RankedItem) {
    const mdb = this.mdb;
    if (!mdb) return undefined;
    if (ranking === 'artists') {
      const artist = mdb.getArtistByName(item.name);
      return artist ? artistPath(artist) : undefined;
    }
    const artist = item.artist ? mdb.getArtistByName(item.artist) : undefined;
    if (!artist) return undefined;
    if (ranking === 'albums') {
      const album = mdb.getAlbumByArtistAndName(artist, item.name);
      return album?.name ? albumPath(album) : undefined;
    }
    const track = mdb.getTrackByArtistAndName(item.artist ?? '', item.name);
    return track?.album?.name ? albumPath(track.album) : undefined;
  }

  /* ---------------------------------------------------------- Controls */

  private _renderPeriods() {
    const current = this._period;
    return html`<nav class="toggle-group" aria-label="Period">
      ${PERIODS.map(
        ({ id, label }) =>
          html`<a
            href=${historyPath(id)}
            aria-current=${id === current ? 'page' : nothing}
            >${label}</a
          >`,
      )}
    </nav>`;
  }

  /** Only when both accounts are linked: which one to read. */
  private _renderSources() {
    const sources = this.sources ?? [];
    if (sources.length < 2) return nothing;
    const current = this._source?.kind;
    return html`<div
      class="toggle-group small"
      role="group"
      aria-label="Source"
    >
      ${sources.map(
        ({ kind }) =>
          html`<button
            aria-pressed=${kind === current ? 'true' : 'false'}
            @click=${() => this._chooseSource(kind)}
          >
            ${SOURCE_NAME[kind]}
          </button>`,
      )}
    </div>`;
  }

  private _renderRange() {
    const source = this._source;
    if (!source) return nothing;
    const { from, to } = this.overview.value ?? {};
    const range =
      from !== undefined && to !== undefined
        ? DATE.formatRange(new Date(from * 1000), new Date(to * 1000))
        : undefined;
    const single = (this.sources?.length ?? 0) < 2;
    return html`<p class="range small muted">
      ${range ?? nothing}
      ${single ? html`${range ? ' · ' : ''}From ${SOURCE_NAME[source.kind]}` : nothing}
    </p>`;
  }

  /** The message for a view that could not be loaded, with Try again. */
  private _renderFailed(what: string) {
    return html`<div class="failed muted">
      <p>${what} could not be loaded.</p>
      <button class="btn btn-secondary" @click=${() => this._loadViews(true)}>
        Try again
      </button>
    </div>`;
  }

  private _renderOutdated(resource: { outdated: boolean }) {
    return resource.outdated
      ? html`<p class="note small muted" role="status">
          Could not update; this may be out of date.
        </p>`
      : nothing;
  }

  /* ---------------------------------------------------------- Overview */

  private _renderOverview(data: History) {
    const previous = PREVIOUS_PERIOD[this._period];
    const scrobbleChange = previous
      ? change(data.scrobbles, data.previousScrobbles)
      : undefined;
    const stats = [
      {
        label: 'Scrobbles',
        value: data.scrobbles,
        note:
          scrobbleChange !== undefined
            ? `${PERCENT.format(scrobbleChange / 100)} on ${previous}`
            : undefined,
        trend: Math.sign(scrobbleChange ?? 0),
      },
      { label: 'Artists', value: data.artistCount },
      { label: 'Tracks', value: data.trackCount },
    ].filter(({ value }) => value !== undefined);
    if (!stats.length) return nothing;
    return html`<dl class="overview">
      ${stats.map(
        ({ label, value, note, trend }) =>
          html`<div>
            <dt class="small muted">${label}</dt>
            <dd>
              ${NUMBER.format(value ?? 0)}
              ${
                note
                  ? html`<span
                      class="change small ${trend > 0 ? 'up' : trend < 0 ? 'down' : ''}"
                      >${note}</span
                    >`
                  : nothing
              }
            </dd>
          </div>`,
      )}
    </dl>`;
  }

  /** The top artist, album and track, with their art. */
  private _renderHighlights(data: History) {
    const tops = [
      { label: 'Top artist', ranking: 'artists', item: data.artists[0] },
      { label: 'Top album', ranking: 'albums', item: data.albums[0] },
      { label: 'Top track', ranking: 'tracks', item: data.tracks[0] },
    ] as const;
    const shown = tops.filter(({ item }) => item);
    if (!shown.length) return nothing;
    return html`<ul class="highlights">
      ${shown.map(({ label, ranking, item }) => {
        const path = this._collectionPath(ranking, item);
        const content = html`${this._renderArt(ranking, item, 96)}
          <span class="text">
            <span class="small muted">${label}</span>
            <span class="name">${item.name}</span>
            ${
              item.artist
                ? html`<span class="small muted">${item.artist}</span>`
                : nothing
            }
            <span class="small muted"
              >${plural(item.plays, 'play', 'plays')}</span
            >
          </span>`;
        return html`<li>
          ${
            path
              ? html`<a href=${path}>${content}</a>`
              : html`<span class="item">${content}</span>`
          }
        </li>`;
      })}
    </ul>`;
  }

  /* ---------------------------------------------------------- Timeline */

  private _barLabels(bucket: TimelineBucket, utc = false) {
    const [short, long] = BAR_LABELS[this._period];
    const options = utc ? { timeZone: 'UTC' } : {};
    const date = new Date(bucket.from * 1000);
    return {
      short: new Intl.DateTimeFormat(LOCALE, { ...short, ...options }).format(
        date,
      ),
      long: new Intl.DateTimeFormat(LOCALE, { ...long, ...options }).format(
        date,
      ),
    };
  }

  private _renderTimeline() {
    const { value, error } = this.timeline;
    let body;
    if (error && !value) body = this._renderFailed('The timeline');
    else if (!value) body = nothing;
    else if (!value.buckets.some(bucket => bucket.count)) {
      body = html`<p class="empty muted">No scrobbles in this period.</p>`;
    } else body = this._renderBars(value);
    return html`<section class="view" aria-labelledby="timeline-title">
      <h2 class="header" id="timeline-title">Timeline</h2>
      ${this._renderOutdated(this.timeline)} ${body}
    </section>`;
  }

  /* The count of a bar shows above it on hover; screen readers read the
     same in words. */
  private _renderBars(timeline: Timeline) {
    const most = Math.max(...timeline.buckets.map(bucket => bucket.count));
    const count = timeline.buckets.length;
    return html`<div class="card">
      <ol
        class="bars ${count > 14 ? 'dense' : ''}"
        style="--bars: ${count}"
        aria-label="Scrobbles per ${timeline.unit}"
      >
        ${timeline.buckets.map(bucket => {
          const labels = this._barLabels(bucket, timeline.utc);
          return html`<li style="--share: ${most ? bucket.count / most : 0}">
            <span class="bar"
              ><span class="count" aria-hidden="true"
                >${NUMBER.format(bucket.count)}</span
              ></span
            >
            <span class="label" aria-hidden="true">${labels.short}</span>
            <span class="sr-only"
              >${labels.long}:
              ${plural(bucket.count, 'scrobble', 'scrobbles')}</span
            >
          </li>`;
        })}
      </ol>
    </div>`;
  }

  /* ---------------------------------------------------- Listening clock */

  private _renderClock() {
    const { value, error } = this.clock;
    let body;
    if (error && !value) body = this._renderFailed('The listening clock');
    else if (!value) body = nothing;
    else if (value.unsupported) {
      body = html`<p class="empty muted">
        From Last.fm, the listening clock is for a week or a month.
      </p>`;
    } else if (value.empty) {
      body = html`<p class="empty muted">No scrobbles in this period.</p>`;
    } else body = this._renderClockTable(value.counts, value.partial);
    return html`<section class="view" aria-labelledby="clock-title">
      <h2 class="header" id="clock-title">Listening clock</h2>
      ${this._renderOutdated(this.clock)} ${body}
    </section>`;
  }

  /* A table, so screen readers read the same numbers; CSS colours each
     cell by its share of the busiest hour, and shows its weekday, hour and
     count above it on hover, as the timeline's bars do. */
  private _renderClockTable(counts: number[][], partial?: boolean) {
    const most = Math.max(...counts.flat());
    return html`<div class="card clock-card">
        <table class="clock">
          <caption class="sr-only">
            Scrobbles per weekday and hour
          </caption>
          <thead>
            <tr>
              <td></td>
              ${HOURS.map(
                hour =>
                  html`<th scope="col" class=${hour % 6 ? 'quiet' : ''}>
                    ${hour}
                  </th>`,
              )}
            </tr>
          </thead>
          <tbody>
            ${counts.map(
              (hours, day) =>
                html`<tr>
                  <th scope="row">
                    <abbr title=${WEEKDAYS[day].long}
                      >${WEEKDAYS[day].short}</abbr
                    >
                  </th>
                  ${hours.map(
                    (count, hour) =>
                      html`<td style="--share: ${most ? count / most : 0}">
                        <span class="sr-only">${count}</span>
                        <span class="tip" aria-hidden="true"
                          >${WEEKDAYS[day].short} ${hour}:00 ·
                          ${NUMBER.format(count)}</span
                        >
                      </td>`,
                  )}
                </tr>`,
            )}
          </tbody>
        </table>
      </div>
      ${
        partial
          ? html`<p class="note small muted">
              From your latest 2,000 scrobbles in this period.
            </p>`
          : nothing
      }`;
  }

  /* ---------------------------------------------------------- Rankings */

  private _renderArt(ranking: Ranking, item: RankedItem, dimension = 50) {
    const album = ranking === 'albums' ? item.name : item.album;
    return html`<album-art
      artist=${ranking === 'artists' ? item.name : (item.artist ?? '')}
      album=${album ?? ''}
      mbid=${ranking === 'artists' ? '' : (item.mbid ?? '')}
      dimension=${dimension}
      static
    ></album-art>`;
  }

  private _renderRow(
    ranking: Ranking,
    item: RankedItem,
    rank: number,
    most: number,
    path: string | undefined,
  ) {
    const content = html`<span class="rank" aria-hidden="true">${rank}</span>
      ${this._renderArt(ranking, item)}
      <span class="text">
        <span class="name">${item.name}</span>
        ${
          item.artist
            ? html`<span class="small muted">${item.artist}</span>`
            : nothing
        }
      </span>
      <span class="plays small muted"
        >${plural(item.plays, 'play', 'plays')}</span
      >`;
    return html`<li
      class=${path ? 'owned' : 'missing'}
      style="--share: ${most ? item.plays / most : 0}"
    >
      ${
        path
          ? html`<a href=${path}>${content}</a>`
          : html`<span class="item" title="Not in your collection"
              >${content}</span
            >`
      }
    </li>`;
  }

  private _renderRanking(ranking: Ranking, title: string, items: RankedItem[]) {
    const rows = items
      .map(item => ({ item, path: this._collectionPath(ranking, item) }))
      .filter(({ path }) => !this.onlyOwned || !this.mdb || path);
    const id = `ranking-${ranking}`;
    if (!rows.length) {
      return html`<section class="ranking" aria-labelledby=${id}>
        <h2 class="header" id=${id}>${title}</h2>
        <p class="empty muted">
          ${
            this.onlyOwned
              ? 'Nothing from your collection in this period.'
              : 'Nothing in this period.'
          }
        </p>
      </section>`;
    }
    const most = Math.max(...rows.map(({ item }) => item.plays));
    return html`<section class="ranking" aria-labelledby=${id}>
      <h2 class="header" id=${id}>${title}</h2>
      <ol class="boxed-list">
        ${rows.map(({ item, path }, index) =>
          this._renderRow(ranking, item, index + 1, most, path),
        )}
      </ol>
      ${
        rows.length > 10
          ? html`<label class="more btn btn-secondary">
              <input type="checkbox" />
              <span class="show">Show more</span>
              <span class="hide">Show less</span>
            </label>`
          : nothing
      }
    </section>`;
  }

  /* -------------------------------------------------------------- Page */

  /** One spinner for the page (AdwSpinner), until every view has an answer
   or has failed; an update in the background shows none. */
  private get _pending() {
    return [this.overview, this.timeline, this.clock].some(
      view => view.value === undefined && !view.error,
    );
  }

  /* As the playlists page: an AdwStatusPage with a spinner. */
  private _renderLoading() {
    return html`<div class="status-page">
      <div class="status-icon">
        <loading-indicator
          label="Loading listening history"
        ></loading-indicator>
      </div>
      <h3 class="status-title">Loading listening history</h3>
      <p class="status-description">Gathering your scrobbles</p>
    </div>`;
  }

  private _renderBody() {
    if (!this.sources) return this._renderLoading();
    if (!this.sources.length) {
      return html`<p class="empty muted">
        Link Last.fm or ListenBrainz in Preferences › Accounts to see what you
        listened to.
      </p>`;
    }
    if (this._pending) return this._renderLoading();
    const data = this.overview.value;
    if (this.overview.error && !data) {
      return this._renderFailed('Your listening history');
    }
    if (!data) return this._renderLoading();
    if (data.empty) {
      return html`<p class="empty muted">
        ListenBrainz has no statistics for this period yet. It works them out
        once a day.
      </p>`;
    }
    if (!data.artists.length && !data.tracks.length) {
      return html`<p class="empty muted">
        Nothing was scrobbled in this period.
      </p>`;
    }
    return html`${this._renderOutdated(this.overview)}
      <section class="view" aria-label="Overview">
        ${this._renderOverview(data)} ${this._renderHighlights(data)}
      </section>
      <div class="charts">${this._renderTimeline()} ${this._renderClock()}</div>
      <div class="rankings">
        ${RANKINGS.map(({ id, title }) =>
          this._renderRanking(id, title, data[id]),
        )}
      </div>`;
  }

  render() {
    return html`<div class="container history">
      <h2 class="page-title">Listening history</h2>
      <div class="controls">
        ${this._renderPeriods()} ${this._renderSources()}
      </div>
      ${this._renderRange()} ${this._renderBody()}
    </div>`;
  }
}
