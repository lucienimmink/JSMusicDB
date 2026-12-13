import { get, set } from 'idb-keyval';
import { getLastFMUserName } from '../lastfm';
import { getCachedListenBrainzUserName } from '../listenbrainz';
import { getLinkedListenBrainzUser } from '../listenbrainz-session';
import { getSettingByName } from '../settings';
import {
  fetchLastFMClock,
  fetchLastFMHistory,
  fetchLastFMTimeline,
} from './lastfm';
import {
  fetchListenBrainzClock,
  fetchListenBrainzHistory,
  fetchListenBrainzTimeline,
} from './listenbrainz';
import {
  HISTORY_TTL,
  type History,
  type HistoryPeriod,
  type HistorySource,
  type ListeningClock,
  type SourceKind,
  type Timeline,
} from './model';

export * from './model';

/** The linked accounts history can be read from, Last.fm first. */
export const getHistorySources = async (): Promise<HistorySource[]> => {
  const sources: HistorySource[] = [];
  const lastfmUser = await getLastFMUserName();
  if (typeof lastfmUser === 'string' && lastfmUser !== 'mdb-skipped') {
    if (lastfmUser) sources.push({ kind: 'lastfm', user: lastfmUser });
  }
  const token = await getSettingByName('listenbrainzToken');
  if (token) {
    const user =
      (await getLinkedListenBrainzUser().catch(() => undefined)) ||
      (await getCachedListenBrainzUserName(token).catch(() => undefined));
    if (user) sources.push({ kind: 'listenbrainz', user });
  }
  return sources;
};

/** The source chosen in the settings when it is linked, else the first. */
export const pickSource = (
  sources: HistorySource[],
  preferred?: SourceKind,
): HistorySource | undefined =>
  sources.find(source => source.kind === preferred) ?? sources[0];

export const getHistorySource = async () =>
  pickSource(
    await getHistorySources(),
    await getSettingByName('historySource'),
  );

export const fetchHistory = (source: HistorySource, period: HistoryPeriod) =>
  source.kind === 'lastfm'
    ? fetchLastFMHistory(source.user, period)
    : fetchListenBrainzHistory(source.user, period);

export const fetchTimeline = (source: HistorySource, period: HistoryPeriod) =>
  source.kind === 'lastfm'
    ? fetchLastFMTimeline(source.user, period)
    : fetchListenBrainzTimeline(source.user, period);

export const fetchClock = (source: HistorySource, period: HistoryPeriod) =>
  source.kind === 'lastfm'
    ? fetchLastFMClock(source.user, period)
    : fetchListenBrainzClock(source.user, period);

/* ------------------------------------------------------------------ Cache */

/** The parts of the page, each cached and fetched on its own. */
export interface HistoryViews {
  overview: History;
  timeline: Timeline;
  clock: ListeningClock;
}
export type HistoryView = keyof HistoryViews;

export interface Cached<T> {
  fetchedAt: number;
  value: T;
}

export const historyCacheKey = (
  view: HistoryView,
  source: HistorySource,
  period: HistoryPeriod,
) => `history:${view}:${source.kind}:${source.user}:${period}`;

export const readCached = async <V extends HistoryView>(
  view: V,
  source: HistorySource,
  period: HistoryPeriod,
): Promise<Cached<HistoryViews[V]> | undefined> => {
  const cached = (await get(historyCacheKey(view, source, period))) as
    Cached<HistoryViews[V]> | undefined;
  return cached?.value && typeof cached.fetchedAt === 'number'
    ? cached
    : undefined;
};

export const writeCached = <V extends HistoryView>(
  view: V,
  source: HistorySource,
  period: HistoryPeriod,
  value: HistoryViews[V],
  now = Date.now(),
) => set(historyCacheKey(view, source, period), { fetchedAt: now, value });

export const isFresh = (cached: Cached<unknown>, now = Date.now()) =>
  now - cached.fetchedAt < HISTORY_TTL;

export const FETCHERS: {
  [V in HistoryView]: (
    source: HistorySource,
    period: HistoryPeriod,
  ) => Promise<HistoryViews[V]>;
} = {
  overview: fetchHistory,
  timeline: fetchTimeline,
  clock: fetchClock,
};

/** The cached overview while it is fresh, otherwise a new one. */
export const loadHistory = async (
  source: HistorySource,
  period: HistoryPeriod,
) => {
  const cached = await readCached('overview', source, period).catch(
    () => undefined,
  );
  if (cached && isFresh(cached)) return cached.value;
  try {
    const history = await fetchHistory(source, period);
    await writeCached('overview', source, period, history).catch(() => {});
    return history;
  } catch (error) {
    if (cached) return cached.value;
    throw error;
  }
};

/** "+12%", or undefined when there is nothing to compare with. */
export const change = (now?: number, before?: number) => {
  if (now === undefined || !before) return undefined;
  const percent = Math.round(((now - before) / before) * 100);
  return percent;
};
