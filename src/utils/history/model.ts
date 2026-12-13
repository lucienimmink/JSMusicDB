/**
 * Listening history: what was played over a period, read from the scrobbles
 * Last.fm or ListenBrainz keep. The app keeps none of its own.
 */
export type HistoryPeriod = 'week' | 'month' | 'year' | 'all';

export const PERIODS: readonly { id: HistoryPeriod; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
  { id: 'all', label: 'All time' },
];

export const DEFAULT_PERIOD: HistoryPeriod = 'week';

export const isPeriod = (value: unknown): value is HistoryPeriod =>
  PERIODS.some(({ id }) => id === value);

/** "+12% on last month": the period before each period. */
export const PREVIOUS_PERIOD: Record<HistoryPeriod, string | undefined> = {
  week: 'last week',
  month: 'last month',
  year: 'last year',
  all: undefined,
};

export const HISTORY_ROUTE = '/history';
export const historyPath = (period: HistoryPeriod) =>
  `${HISTORY_ROUTE}/${period}`;

export type SourceKind = 'lastfm' | 'listenbrainz';

export const SOURCE_NAME: Record<SourceKind, string> = {
  lastfm: 'Last.fm',
  listenbrainz: 'ListenBrainz',
};

export const isSourceKind = (value: unknown): value is SourceKind =>
  value === 'lastfm' || value === 'listenbrainz';

export interface HistorySource {
  kind: SourceKind;
  user: string;
}

/** An artist, album or track in a ranking, and how often it was played. */
export interface RankedItem {
  name: string;
  /** The artist, for an album or track. */
  artist?: string;
  /** The album of a track, where the service knows it. */
  album?: string;
  plays: number;
  /** A MusicBrainz id, which helps <album-art> find the art. */
  mbid?: string;
}

export interface History {
  /** The period, in Unix seconds, where the service says it. */
  from?: number;
  to?: number;
  scrobbles?: number;
  /** Scrobbles in the period before, as long as this one. */
  previousScrobbles?: number;
  artistCount?: number;
  trackCount?: number;
  artists: RankedItem[];
  albums: RankedItem[];
  tracks: RankedItem[];
  /** ListenBrainz has worked out no statistics for this period yet. */
  empty?: boolean;
}

/** What a bar of the timeline stands for. */
export type BucketUnit = 'day' | 'month' | 'year';

/** One bar of the timeline: the scrobbles from `from` up to `to`. */
export interface TimelineBucket {
  /** Unix seconds. */
  from: number;
  to: number;
  count: number;
}

export interface Timeline {
  unit: BucketUnit;
  /** The buckets are UTC days or months (ListenBrainz), not local ones. */
  utc?: boolean;
  buckets: TimelineBucket[];
}

/** Scrobbles per weekday (0 is Monday) and hour (0 to 23), local time. */
export interface ListeningClock {
  counts: number[][];
  /** Last.fm: only the most recent scrobbles were counted. */
  partial?: boolean;
  /** Last.fm: only for a week or a month, to keep the calls few. */
  unsupported?: boolean;
  empty?: boolean;
}

/** How many of each the rankings show at most. */
export const RANKING_SIZE = 50;

/** Every period includes today, so an answer is good for an hour. */
export const HISTORY_TTL = 60 * 60 * 1000;

export const DAY = 24 * 60 * 60;

export const emptyClock = () =>
  Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
