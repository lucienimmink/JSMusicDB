import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  cache: new Map<string, unknown>(),
  reply: (() => ({ status: 404 })) as (url: URL) => {
    status?: number;
    body?: unknown;
  },
  urls: [] as URL[],
  lastfmUser: undefined as string | undefined,
  token: '',
  preferred: 'lastfm',
  running: 0,
  most: 0,
}));

vi.mock('idb-keyval', () => ({
  get: async (key: string) => state.cache.get(key),
  set: async (key: string, value: unknown) => void state.cache.set(key, value),
}));
vi.mock('../lastfm', () => ({
  LASTFMAPIKEY: 'key',
  getLastFMUserName: async () => state.lastfmUser,
}));
vi.mock('../listenbrainz', () => ({
  getCachedListenBrainzUserName: async () => 'lb-user',
}));
vi.mock('../listenbrainz-session', () => ({
  getLinkedListenBrainzUser: async () => undefined,
}));
vi.mock('../settings', () => ({
  getSettingByName: async (name: string) =>
    name === 'listenbrainzToken'
      ? state.token
      : name === 'historySource'
        ? state.preferred
        : undefined,
}));
vi.mock('../fetch', () => ({
  sleep: async () => {},
  fetchWithTimeout: async (url: string) => {
    const parsed = new URL(url);
    state.urls.push(parsed);
    state.running++;
    state.most = Math.max(state.most, state.running);
    await new Promise(resolve => setTimeout(resolve, 1));
    state.running--;
    const { status = 200, body } = state.reply(parsed);
    return {
      status,
      ok: status >= 200 && status < 300,
      json: async () => body,
      text: async () => JSON.stringify(body),
    };
  },
}));

import { clockFromTimes, clockFromUTC, lastfmBuckets } from './buckets';
import {
  change,
  getHistorySources,
  HISTORY_TTL,
  isFresh,
  isPeriod,
  pickSource,
  readCached,
  writeCached,
} from './index';
import {
  fetchLastFMClock,
  fetchLastFMHistory,
  fetchLastFMTimeline,
} from './lastfm';
import {
  clearSharedAnswers,
  countListens,
  countPreviousListens,
  fetchListenBrainzClock,
  fetchListenBrainzHistory,
  fetchListenBrainzTimeline,
} from './listenbrainz';
import { limited, MAX_CALLS } from '../limit';

const method = (url: URL) => url.searchParams.get('method');
const stat = (url: URL) => url.pathname.split('/').pop();

beforeEach(() => {
  state.cache.clear();
  state.urls = [];
  state.reply = () => ({ status: 404 });
  state.lastfmUser = undefined;
  state.token = '';
  state.preferred = 'lastfm';
  state.most = 0;
  clearSharedAnswers();
});

describe('isPeriod', () => {
  it('knows the four periods', () => {
    expect(['week', 'month', 'year', 'all'].every(isPeriod)).toBe(true);
    expect(isPeriod('day')).toBe(false);
  });
});

describe('sources', () => {
  it('lists the linked accounts, Last.fm first', async () => {
    state.lastfmUser = 'me';
    state.token = 'token';
    expect(await getHistorySources()).toEqual([
      { kind: 'lastfm', user: 'me' },
      { kind: 'listenbrainz', user: 'lb-user' },
    ]);
  });

  it('leaves out a skipped Last.fm', async () => {
    state.lastfmUser = 'mdb-skipped';
    expect(await getHistorySources()).toEqual([]);
  });

  it('picks the chosen source when it is linked', () => {
    const lastfm = { kind: 'lastfm', user: 'me' } as const;
    const listenbrainz = { kind: 'listenbrainz', user: 'lb' } as const;
    expect(pickSource([lastfm, listenbrainz], 'listenbrainz')).toBe(
      listenbrainz,
    );
    expect(pickSource([lastfm], 'listenbrainz')).toBe(lastfm);
    expect(pickSource([], 'lastfm')).toBeUndefined();
  });
});

describe('change', () => {
  it('is the change in percent from the period before', () => {
    expect(change(112, 100)).toBe(12);
    expect(change(50, 100)).toBe(-50);
    expect(change(10, 0)).toBeUndefined();
    expect(change(undefined, 10)).toBeUndefined();
  });
});

describe('the limiter', () => {
  it('runs a few calls at a time', async () => {
    let running = 0;
    let most = 0;
    await Promise.all(
      Array.from({ length: 10 }, () =>
        limited(async () => {
          running++;
          most = Math.max(most, running);
          await new Promise(resolve => setTimeout(resolve, 1));
          running--;
        }),
      ),
    );
    expect(most).toBe(MAX_CALLS);
  });
});

describe('Last.fm', () => {
  const now = Date.UTC(2026, 11, 13, 12);
  const to = now / 1000;
  const week = 7 * 24 * 60 * 60;

  beforeEach(() => {
    state.reply = url => {
      switch (method(url)) {
        case 'user.gettopartists':
          return {
            body: {
              topartists: {
                artist: [{ name: 'Sirenia', playcount: '12', mbid: 'a1' }],
                '@attr': { total: '34' },
              },
            },
          };
        case 'user.gettopalbums':
          return {
            body: {
              topalbums: {
                album: [
                  {
                    name: 'Riddles',
                    playcount: '7',
                    artist: { name: 'Sirenia' },
                  },
                ],
              },
            },
          };
        case 'user.gettoptracks':
          return {
            body: {
              toptracks: {
                track: [
                  {
                    name: 'Addiction',
                    playcount: '1',
                    artist: { name: 'Sirenia' },
                  },
                ],
                '@attr': { total: '80' },
              },
            },
          };
        case 'user.getrecenttracks': {
          // 120 in the period, 100 in the one before
          const total =
            url.searchParams.get('to') === String(to - week) ? '100' : '120';
          return {
            body: { recenttracks: { track: [], '@attr': { total } } },
          };
        }
        default:
          return { status: 404, body: { error: 1, message: 'Unknown' } };
      }
    };
  });

  it('turns the answers into one history, with the week before', async () => {
    expect(await fetchLastFMHistory('me', 'week', now)).toEqual({
      from: to - week,
      to,
      scrobbles: 120,
      previousScrobbles: 100,
      artistCount: 34,
      trackCount: 80,
      artists: [{ name: 'Sirenia', plays: 12, mbid: 'a1' }],
      albums: [{ name: 'Riddles', artist: 'Sirenia', plays: 7 }],
      tracks: [{ name: 'Addiction', artist: 'Sirenia', plays: 1 }],
    });
  });

  it('has nothing to compare with for all time', async () => {
    const history = await fetchLastFMHistory('me', 'all', now);
    expect(history.from).toBeUndefined();
    expect(history.previousScrobbles).toBeUndefined();
  });

  it('fails when Last.fm answers with an error', async () => {
    const reply = state.reply;
    state.reply = url =>
      method(url) === 'user.gettopalbums'
        ? { body: { error: 6, message: 'User not found' } }
        : reply(url);
    await expect(fetchLastFMHistory('me', 'week', now)).rejects.toThrow(
      'User not found',
    );
  });

  it('counts a bar per day, and keeps the days that are over', async () => {
    const timeline = await fetchLastFMTimeline('me', 'week', now);
    expect(timeline.unit).toBe('day');
    expect(timeline.buckets).toHaveLength(7);
    expect(timeline.buckets.every(bucket => bucket.count === 120)).toBe(true);
    state.urls = [];
    await fetchLastFMTimeline('me', 'week', now);
    // only today is asked again
    expect(state.urls).toHaveLength(1);
  });

  it('has no clock for a year', async () => {
    expect(await fetchLastFMClock('me', 'year', now)).toEqual({
      counts: [],
      unsupported: true,
    });
    expect(state.urls).toHaveLength(0);
  });

  it('counts the clock from the scrobbles of a week', async () => {
    const monday9 = new Date(2026, 11, 7, 9, 30).getTime() / 1000;
    state.reply = () => ({
      body: {
        recenttracks: {
          track: [
            { name: 'Playing', '@attr': { nowplaying: 'true' } },
            { name: 'A', date: { uts: String(monday9) } },
            { name: 'B', date: { uts: String(monday9 + 60) } },
          ],
          '@attr': { totalPages: '1' },
        },
      },
    });
    const clock = await fetchLastFMClock('me', 'week', now);
    expect(clock.counts[0][9]).toBe(2);
    expect(clock.counts.flat().reduce((a, b) => a + b)).toBe(2);
    expect(clock.partial).toBe(false);
  });
});

describe('ListenBrainz', () => {
  const activity = [
    { from_ts: 0, to_ts: 99, listen_count: 50 },
    { from_ts: 100, to_ts: 149, listen_count: 4 },
    { from_ts: 150, to_ts: 199, listen_count: 5 },
  ];

  beforeEach(() => {
    state.reply = url => {
      switch (stat(url)) {
        case 'artists':
          return {
            body: {
              payload: {
                from_ts: 100,
                to_ts: 200,
                total_artist_count: 3,
                artists: [{ artist_name: 'Sirenia', listen_count: 9 }],
              },
            },
          };
        case 'releases':
          return {
            body: {
              payload: {
                releases: [
                  {
                    artist_name: 'Sirenia',
                    release_name: 'Riddles',
                    release_mbid: 'r1',
                    listen_count: 5,
                  },
                ],
              },
            },
          };
        case 'recordings':
          return {
            body: {
              payload: {
                total_recording_count: 8,
                recordings: [
                  {
                    artist_name: 'Sirenia',
                    track_name: 'Addiction',
                    release_name: 'Riddles',
                    listen_count: 2,
                  },
                ],
              },
            },
          };
        case 'listening-activity':
          return { body: { payload: { listening_activity: activity } } };
        default:
          return { status: 404 };
      }
    };
  });

  it('turns the statistics into one history', async () => {
    expect(await fetchListenBrainzHistory('lb-user', 'month')).toEqual({
      from: 100,
      to: 200,
      scrobbles: 9,
      previousScrobbles: 50,
      artistCount: 3,
      trackCount: 8,
      artists: [{ name: 'Sirenia', plays: 9 }],
      albums: [{ name: 'Riddles', artist: 'Sirenia', plays: 5, mbid: 'r1' }],
      tracks: [
        { name: 'Addiction', artist: 'Sirenia', album: 'Riddles', plays: 2 },
      ],
    });
  });

  it('asks for listening activity once for the overview and timeline', async () => {
    await fetchListenBrainzHistory('lb-user', 'week');
    const timeline = await fetchListenBrainzTimeline('lb-user', 'week');
    expect(
      state.urls.filter(url => stat(url) === 'listening-activity'),
    ).toHaveLength(1);
    expect(timeline).toEqual({
      unit: 'day',
      utc: true,
      buckets: [
        { from: 100, to: 149, count: 4 },
        { from: 150, to: 199, count: 5 },
      ],
    });
  });

  it('says so when no statistics were worked out yet', async () => {
    state.reply = () => ({ status: 204 });
    expect((await fetchListenBrainzHistory('lb-user', 'week')).empty).toBe(
      true,
    );
    expect((await fetchListenBrainzClock('lb-user', 'week')).empty).toBe(true);
  });

  it('moves the daily activity into local time', async () => {
    state.reply = () => ({
      body: {
        payload: {
          daily_activity: {
            Monday: [{ hour: 23, listen_count: 3 }],
            Sunday: [{ hour: 23, listen_count: 1 }],
          },
        },
      },
    });
    // UTC+1: Monday 23:00 UTC is Tuesday 0:00, Sunday's goes to Monday
    const clock = await fetchListenBrainzClock('lb-user', 'week', -60);
    expect(clock.counts[1][0]).toBe(3);
    expect(clock.counts[0][0]).toBe(1);
  });
});

describe('counting listens', () => {
  const activity = [
    { from_ts: 0, to_ts: 9, listen_count: 1 },
    { from_ts: 10, to_ts: 19, listen_count: 2 },
    { from_ts: 20, to_ts: 29, listen_count: 4 },
  ];
  it('counts the listens inside the period', () => {
    expect(countListens(activity, 10, 20)).toBe(2);
    expect(countListens(activity)).toBe(7);
  });
  it('counts the period before, when the answer has it', () => {
    expect(countPreviousListens(activity, 20, 30)).toBe(2);
    expect(countPreviousListens(activity, 0, 10)).toBeUndefined();
  });
});

describe('buckets', () => {
  it('has a day per bar for a month, the last one up to now', () => {
    const now = new Date(2026, 11, 13, 15);
    const buckets = lastfmBuckets('month', now);
    expect(buckets).toHaveLength(30);
    expect(buckets[29]).toEqual({
      from: new Date(2026, 11, 13).getTime() / 1000,
      to: now.getTime() / 1000,
    });
  });
  it('has a month per bar for a year', () => {
    const buckets = lastfmBuckets('year', new Date(2026, 11, 13));
    expect(buckets).toHaveLength(12);
    expect(buckets[0].from).toBe(new Date(2026, 0, 1).getTime() / 1000);
  });
  it('has a year per bar since the account was made', () => {
    const registered = new Date(2019, 5, 1).getTime() / 1000;
    expect(
      lastfmBuckets('all', new Date(2026, 11, 13), registered),
    ).toHaveLength(8);
  });
  it('counts times per weekday and hour', () => {
    const counts = clockFromTimes([
      new Date(2026, 11, 13, 22).getTime() / 1000,
    ]);
    // 13 December 2026 is a Sunday
    expect(counts[6][22]).toBe(1);
  });
  it('wraps the clock around the week', () => {
    const counts = clockFromUTC({ Monday: [{ hour: 0, listen_count: 2 }] }, 60);
    // UTC-1: Monday 0:00 UTC is Sunday 23:00
    expect(counts[6][23]).toBe(2);
  });
});

describe('the cache', () => {
  const source = { kind: 'lastfm', user: 'me' } as const;
  const history = { artists: [], albums: [], tracks: [] };

  it('keeps each view per source and period', async () => {
    await writeCached('overview', source, 'week', history, 1000);
    expect(await readCached('overview', source, 'week')).toEqual({
      fetchedAt: 1000,
      value: history,
    });
    expect(await readCached('overview', source, 'month')).toBeUndefined();
    expect(await readCached('timeline', source, 'week')).toBeUndefined();
  });

  it('is fresh for an hour', () => {
    const cached = { fetchedAt: 0, value: history };
    expect(isFresh(cached, HISTORY_TTL - 1)).toBe(true);
    expect(isFresh(cached, HISTORY_TTL)).toBe(false);
  });
});
