import { get, set } from 'idb-keyval';
import { LASTFMAPIKEY } from '../lastfm';
import { clockFromTimes, lastfmBuckets, lastfmSpan } from './buckets';
import { limitedFetch } from '../limit';
import {
  RANKING_SIZE,
  type History,
  type HistoryPeriod,
  type ListeningClock,
  type RankedItem,
  type Timeline,
} from './model';

type LastFMResponse = Record<string, unknown> & {
  error?: number;
  message?: string;
};

interface LastFMItem {
  name?: string;
  playcount?: string;
  mbid?: string;
  artist?: { name?: string; '#text'?: string };
  album?: { '#text'?: string; mbid?: string };
  date?: { uts?: string };
  '@attr'?: { nowplaying?: string };
}

const lastfm = async (
  method: string,
  params: Record<string, string>,
): Promise<LastFMResponse> => {
  const query = new URLSearchParams({
    ...params,
    method,
    api_key: LASTFMAPIKEY,
    format: 'json',
  });
  const response = await limitedFetch(
    `https://ws.audioscrobbler.com/2.0/?${query}`,
  );
  const body = (await response.json()) as LastFMResponse;
  if (!response.ok || body.error) {
    throw new Error(
      `Last.fm ${method} failed: ${body.message ?? response.status}`,
    );
  }
  return body;
};

const toNumber = (value: unknown) => {
  const number = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(number)
    ? number
    : undefined;
};

/** The list and its numbers from an answer, such as topartists.artist. */
const lastfmList = (body: LastFMResponse, key: string, item: string) => {
  const wrapper = body[key] as
    | (Record<string, unknown> & {
        '@attr'?: { total?: string; totalPages?: string };
      })
    | undefined;
  const list = wrapper?.[item];
  return {
    items: (Array.isArray(list) ? list : list ? [list] : []) as LastFMItem[],
    total: toNumber(wrapper?.['@attr']?.total),
    pages: toNumber(wrapper?.['@attr']?.totalPages) ?? 1,
  };
};

export const fromLastFMItem = (
  item: LastFMItem,
  withArtist = false,
): RankedItem => ({
  name: item.name ?? '',
  ...(withArtist && {
    artist: item.artist?.name ?? item.artist?.['#text'] ?? '',
  }),
  plays: toNumber(item.playcount) ?? 0,
  ...(item.mbid && { mbid: item.mbid }),
});

/** The playing track has no date and is not a scrobble yet. */
const scrobbled = (item: LastFMItem) => !item['@attr']?.nowplaying;

const recent = (user: string, params: Record<string, string>) =>
  lastfm('user.getrecenttracks', { user, ...params });

/** The number of scrobbles from `from` up to `to`. */
const countScrobbles = async (user: string, from?: number, to?: number) => {
  const body = await recent(user, {
    limit: '1',
    ...(from !== undefined && { from: String(from) }),
    ...(to !== undefined && { to: String(to) }),
  });
  return lastfmList(body, 'recenttracks', 'track').total ?? 0;
};

/** As countScrobbles; a range that is over is kept for good. */
const countKey = (user: string, from: number, to: number) =>
  `history:count:lastfm:${user}:${from}:${to}`;
const countScrobblesCached = async (
  user: string,
  from: number,
  to: number,
  now: number,
) => {
  const ended = to * 1000 < now;
  if (ended) {
    const cached = await get<number>(countKey(user, from, to)).catch(
      () => undefined,
    );
    if (typeof cached === 'number') return cached;
  }
  const count = await countScrobbles(user, from, to);
  if (ended) await set(countKey(user, from, to), count).catch(() => {});
  return count;
};

export const fetchLastFMHistory = async (
  user: string,
  period: HistoryPeriod,
  now = Date.now(),
): Promise<History> => {
  const params = {
    user,
    period: { week: '7day', month: '1month', year: '12month', all: 'overall' }[
      period
    ],
    limit: String(RANKING_SIZE),
  };
  const span = lastfmSpan(period);
  const to = Math.floor(now / 1000);
  const from = span === undefined ? undefined : to - span;
  const [artists, albums, tracks, scrobbles, previousScrobbles] =
    await Promise.all([
      lastfm('user.gettopartists', params),
      lastfm('user.gettopalbums', params),
      lastfm('user.gettoptracks', params),
      countScrobbles(user, from),
      span === undefined || from === undefined
        ? undefined
        : countScrobbles(user, from - span, from),
    ]);
  const topArtists = lastfmList(artists, 'topartists', 'artist');
  const topAlbums = lastfmList(albums, 'topalbums', 'album');
  const topTracks = lastfmList(tracks, 'toptracks', 'track');
  return {
    from,
    to,
    scrobbles,
    ...(previousScrobbles !== undefined && { previousScrobbles }),
    artistCount: topArtists.total,
    trackCount: topTracks.total,
    artists: topArtists.items.map(item => fromLastFMItem(item)),
    albums: topAlbums.items.map(item => fromLastFMItem(item, true)),
    tracks: topTracks.items.map(item => fromLastFMItem(item, true)),
  };
};

const registered = async (user: string) => {
  const body = await lastfm('user.getinfo', { user });
  const info = body.user as
    { registered?: { unixtime?: string; '#text'?: number } } | undefined;
  return toNumber(info?.registered?.unixtime ?? info?.registered?.['#text']);
};

/** A count per bar: Last.fm has no call for that, so one call per bar. */
export const fetchLastFMTimeline = async (
  user: string,
  period: HistoryPeriod,
  now = Date.now(),
): Promise<Timeline> => {
  const since = period === 'all' ? await registered(user) : undefined;
  const ranges = lastfmBuckets(period, new Date(now), since);
  const counts = await Promise.all(
    ranges.map(({ from, to }) => countScrobblesCached(user, from, to, now)),
  );
  return {
    unit: period === 'year' ? 'month' : period === 'all' ? 'year' : 'day',
    buckets: ranges.map((range, i) => ({ ...range, count: counts[i] })),
  };
};

/** The most pages of 200 the clock reads: the last 2000 scrobbles. */
export const CLOCK_PAGES = 10;

export const fetchLastFMClock = async (
  user: string,
  period: HistoryPeriod,
  now = Date.now(),
): Promise<ListeningClock> => {
  const span = lastfmSpan(period);
  if (period === 'year' || period === 'all' || span === undefined) {
    return { counts: [], unsupported: true };
  }
  const to = Math.floor(now / 1000);
  const params = { limit: '200', from: String(to - span), to: String(to) };
  const first = lastfmList(await recent(user, params), 'recenttracks', 'track');
  const pages = Math.min(first.pages, CLOCK_PAGES);
  const rest = await Promise.all(
    Array.from({ length: pages - 1 }, (_, i) =>
      recent(user, { ...params, page: String(i + 2) }).then(
        body => lastfmList(body, 'recenttracks', 'track').items,
      ),
    ),
  );
  const times = [first.items, ...rest]
    .flat()
    .filter(scrobbled)
    .map(item => toNumber(item.date?.uts))
    .filter((time): time is number => time !== undefined);
  return {
    counts: clockFromTimes(times),
    partial: first.pages > CLOCK_PAGES,
    empty: times.length === 0,
  };
};
