import packageJson from '../../../package.json';
import { clockFromUTC } from './buckets';
import { limitedFetch } from '../limit';
import {
  RANKING_SIZE,
  type History,
  type HistoryPeriod,
  type ListeningClock,
  type Timeline,
} from './model';

const API = 'https://api.listenbrainz.org/1';
const USER_AGENT = `JSMusicDB/${packageJson.version} ( https://github.com/lucienimmink/JSMusicDB )`;

const RANGE: Record<HistoryPeriod, string> = {
  week: 'week',
  month: 'month',
  year: 'year',
  all: 'all_time',
};

interface Activity {
  from_ts: number;
  to_ts: number;
  listen_count: number;
}

interface Stats {
  from_ts?: number;
  to_ts?: number;
  total_artist_count?: number;
  total_recording_count?: number;
  artists?: {
    artist_name: string;
    artist_mbid?: string;
    listen_count: number;
  }[];
  releases?: {
    artist_name: string;
    release_name: string;
    release_mbid?: string;
    listen_count: number;
  }[];
  recordings?: {
    artist_name: string;
    track_name: string;
    release_name?: string;
    release_mbid?: string;
    listen_count: number;
  }[];
  listening_activity?: Activity[];
  daily_activity?: Record<string, { hour: number; listen_count: number }[]>;
}

/** Answers kept for a minute, so the views of one page share them. */
const SHARED_FOR = 60_000;
const shared = new Map<string, { at: number; answer: Promise<unknown> }>();

const getJSON = <T>(url: string): Promise<T | undefined> => {
  const hit = shared.get(url);
  if (hit && Date.now() - hit.at < SHARED_FOR) {
    return hit.answer as Promise<T | undefined>;
  }
  const answer = (async () => {
    const response = await limitedFetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    });
    // statistics are worked out once a day: none yet for a new account
    if (response.status === 204) return undefined;
    if (!response.ok) {
      throw new Error(
        `ListenBrainz request failed: ${response.status} ${await response.text()}`,
      );
    }
    return (await response.json()) as T;
  })();
  shared.set(url, { at: Date.now(), answer });
  answer.catch(() => shared.delete(url));
  return answer;
};

/** Forgets the shared answers, for Try again and in tests. */
export const clearSharedAnswers = () => shared.clear();

const stats = async (
  user: string,
  stat: string,
  period: HistoryPeriod,
  count = true,
) => {
  const query = new URLSearchParams({ range: RANGE[period] });
  if (count) query.set('count', String(RANKING_SIZE));
  const body = await getJSON<{ payload?: Stats }>(
    `${API}/stats/user/${encodeURIComponent(user)}/${stat}?${query}`,
  );
  return body?.payload;
};

const sum = (activity: Activity[]) =>
  activity.reduce((total, entry) => total + entry.listen_count, 0);

/** The listens of the activity that start from `from` up to `to`. */
export const countListens = (
  activity: Activity[] = [],
  from?: number,
  to?: number,
) =>
  sum(
    activity.filter(
      entry =>
        (from === undefined || entry.from_ts >= from) &&
        (to === undefined || entry.from_ts < to),
    ),
  );

/**
 * Listening activity covers the period before too. Its listens are those
 * from as long before the period as the period lasts; none when the answer
 * has nothing from before.
 */
export const countPreviousListens = (
  activity: Activity[] = [],
  from?: number,
  to?: number,
) => {
  if (from === undefined || to === undefined) return undefined;
  const before = activity.filter(
    entry => entry.from_ts < from && entry.from_ts >= from - (to - from),
  );
  return before.length ? sum(before) : undefined;
};

export const fetchListenBrainzHistory = async (
  user: string,
  period: HistoryPeriod,
): Promise<History> => {
  const [artists, releases, recordings, activity] = await Promise.all([
    stats(user, 'artists', period),
    stats(user, 'releases', period),
    stats(user, 'recordings', period),
    stats(user, 'listening-activity', period, false),
  ]);
  if (!artists && !releases && !recordings) {
    return { artists: [], albums: [], tracks: [], empty: true };
  }
  const from = artists?.from_ts ?? releases?.from_ts ?? recordings?.from_ts;
  const to = artists?.to_ts ?? releases?.to_ts ?? recordings?.to_ts;
  const listens = activity?.listening_activity;
  const previousScrobbles =
    period === 'all' ? undefined : countPreviousListens(listens, from, to);
  return {
    from,
    to,
    scrobbles: listens ? countListens(listens, from, to) : undefined,
    ...(previousScrobbles !== undefined && { previousScrobbles }),
    artistCount: artists?.total_artist_count,
    trackCount: recordings?.total_recording_count,
    artists: (artists?.artists ?? []).map(artist => ({
      name: artist.artist_name,
      plays: artist.listen_count,
      ...(artist.artist_mbid && { mbid: artist.artist_mbid }),
    })),
    albums: (releases?.releases ?? []).map(release => ({
      name: release.release_name,
      artist: release.artist_name,
      plays: release.listen_count,
      ...(release.release_mbid && { mbid: release.release_mbid }),
    })),
    tracks: (recordings?.recordings ?? []).map(recording => ({
      name: recording.track_name,
      artist: recording.artist_name,
      ...(recording.release_name && { album: recording.release_name }),
      plays: recording.listen_count,
      ...(recording.release_mbid && { mbid: recording.release_mbid }),
    })),
  };
};

/** The bars ListenBrainz gives, in UTC: only those of the period itself. */
export const fetchListenBrainzTimeline = async (
  user: string,
  period: HistoryPeriod,
): Promise<Timeline> => {
  const [activity, range] = await Promise.all([
    stats(user, 'listening-activity', period, false),
    stats(user, 'artists', period),
  ]);
  const from = range?.from_ts ?? activity?.from_ts;
  const to = range?.to_ts ?? activity?.to_ts;
  const buckets = (activity?.listening_activity ?? [])
    .filter(
      entry =>
        (from === undefined || entry.from_ts >= from) &&
        (to === undefined || entry.from_ts < to),
    )
    .map(({ from_ts, to_ts, listen_count }) => ({
      from: from_ts,
      to: to_ts,
      count: listen_count,
    }));
  return {
    unit: period === 'year' ? 'month' : period === 'all' ? 'year' : 'day',
    utc: true,
    buckets,
  };
};

export const fetchListenBrainzClock = async (
  user: string,
  period: HistoryPeriod,
  offsetMinutes = new Date().getTimezoneOffset(),
): Promise<ListeningClock> => {
  const daily = await stats(user, 'daily-activity', period, false);
  if (!daily?.daily_activity) return { counts: [], empty: true };
  const counts = clockFromUTC(daily.daily_activity, offsetMinutes);
  return { counts, empty: counts.flat().every(count => count === 0) };
};
