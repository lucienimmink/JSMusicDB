import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  lastfmUser: undefined as string | undefined,
  token: '',
  lastfmResponse: undefined as unknown,
  listens: [] as unknown[],
  cache: new Map<string, unknown>(),
  requestedLimit: '',
}));

vi.mock('idb-keyval', () => ({
  get: async (key: string) => state.cache.get(key),
  set: async (key: string, value: unknown) => void state.cache.set(key, value),
}));
vi.mock('./lastfm', () => ({
  getLastFMUserName: async () => state.lastfmUser,
  getRecentlyListened: async (_user: string, limit: string) => {
    state.requestedLimit = limit;
    return state.lastfmResponse;
  },
}));
vi.mock('./listenbrainz', () => ({
  getRecentListens: async () => state.listens,
}));
vi.mock('./settings', () => ({
  getSettingByName: async (name: string) =>
    name === 'listenbrainzToken' ? state.token : undefined,
}));

import {
  fetchRecentTracks,
  fromLastFM,
  fromListenBrainz,
  getRecentSource,
  mergeRecentTracks,
  PENDING_TTL,
  readCachedTracks,
  RECENTLYPLAYED,
  writeCachedTracks,
  type RecentTrack,
} from './recently-played';

const listen = (
  title: string,
  listenedAt: number,
  extra: Partial<RecentTrack> = {},
): RecentTrack => ({
  artist: 'Sirenia',
  title,
  album: 'Riddles',
  loved: false,
  listenedAt,
  ...extra,
});

beforeEach(() => {
  state.lastfmUser = undefined;
  state.token = '';
  state.cache.clear();
});

describe('getRecentSource', () => {
  it('prefers Last.fm', async () => {
    state.lastfmUser = 'arielext';
    state.token = 'lb';
    await expect(getRecentSource()).resolves.toEqual({
      kind: 'lastfm',
      user: 'arielext',
    });
  });

  it('falls back to ListenBrainz when Last.fm is skipped', async () => {
    state.lastfmUser = 'mdb-skipped';
    state.token = 'lb';
    await expect(getRecentSource()).resolves.toEqual({
      kind: 'listenbrainz',
      token: 'lb',
    });
  });

  it('has no source without either', async () => {
    state.lastfmUser = 'mdb-skipped';
    await expect(getRecentSource()).resolves.toBeUndefined();
  });
});

describe('converting listens', () => {
  it('reads a Last.fm track', () => {
    expect(
      fromLastFM({
        artist: { name: 'Sirenia' },
        name: 'Addiction No. 1',
        album: { '#text': 'Riddles', mbid: 'release-1' },
        loved: '1',
        date: { uts: '1700000000' },
      }),
    ).toEqual({
      artist: 'Sirenia',
      title: 'Addiction No. 1',
      album: 'Riddles',
      mbid: 'release-1',
      loved: true,
      listenedAt: 1700000000,
    });
  });

  it('passes the release id from ListenBrainz, never an image URL', () => {
    const track = fromListenBrainz({
      listened_at: 1700000000,
      track_metadata: {
        artist_name: 'Sirenia',
        track_name: 'Addiction No. 1',
        release_name: 'Riddles',
        mbid_mapping: { release_mbid: 'release-2', caa_release_mbid: 'caa-2' },
      },
    });
    expect(track).toEqual({
      artist: 'Sirenia',
      title: 'Addiction No. 1',
      album: 'Riddles',
      mbid: 'release-2',
      loved: false,
      listenedAt: 1700000000,
    });
  });

  it('leaves the release id out when ListenBrainz has none', () => {
    expect(
      fromListenBrainz({
        listened_at: 1,
        track_metadata: { artist_name: 'A', track_name: 'T' },
      }).mbid,
    ).toBeUndefined();
  });
});

describe('fetchRecentTracks', () => {
  it('leaves out the track Last.fm marks as playing now', async () => {
    state.lastfmResponse = {
      recenttracks: {
        track: [
          { name: 'Now', '@attr': { nowplaying: 'true' } },
          { name: 'One', date: { uts: '2' } },
          { name: 'Two', date: { uts: '1' } },
        ],
      },
    };
    const tracks = await fetchRecentTracks({ kind: 'lastfm', user: 'u' }, 2);
    expect(tracks.map(t => t.title)).toEqual(['One', 'Two']);
    expect(state.requestedLimit).toBe('3');
  });

  it('throws when Last.fm answers with an error', async () => {
    state.lastfmResponse = { error: 29, message: 'Rate limit exceeded' };
    await expect(
      fetchRecentTracks({ kind: 'lastfm', user: 'u' }, 4),
    ).rejects.toThrow('Rate limit exceeded');
  });

  it('reads ListenBrainz listens', async () => {
    state.listens = [
      {
        listened_at: 5,
        track_metadata: { artist_name: 'A', track_name: 'T' },
      },
    ];
    const tracks = await fetchRecentTracks(
      { kind: 'listenbrainz', token: 't' },
      4,
    );
    expect(tracks).toMatchObject([{ artist: 'A', title: 'T', album: '' }]);
  });
});

describe('cache', () => {
  const lastfm = { kind: 'lastfm', user: 'u' } as const;

  it('returns the list stored for the same source', async () => {
    await writeCachedTracks(lastfm, [listen('One', 1)]);
    await expect(readCachedTracks(lastfm)).resolves.toMatchObject([
      { title: 'One' },
    ]);
  });

  it('ignores a list from another source', async () => {
    await writeCachedTracks(lastfm, [listen('One', 1)]);
    await expect(
      readCachedTracks({ kind: 'listenbrainz', token: 't' }),
    ).resolves.toBeUndefined();
  });

  it('ignores the raw Last.fm list older versions stored', async () => {
    state.cache.set(RECENTLYPLAYED, [{ name: 'Old' }]);
    await expect(readCachedTracks(lastfm)).resolves.toBeUndefined();
  });

  it('never stores the ListenBrainz token', async () => {
    await writeCachedTracks({ kind: 'listenbrainz', token: 'secret' }, []);
    expect(JSON.stringify(state.cache.get(RECENTLYPLAYED))).not.toContain(
      'secret',
    );
  });
});

describe('mergeRecentTracks', () => {
  const now = 10_000;

  it('shows a scrobbled listen before the server has it', () => {
    const { tracks, pending } = mergeRecentTracks(
      [listen('Older', now - 300)],
      [listen('Just now', now - 5)],
      4,
      now,
    );
    expect(tracks.map(t => t.title)).toEqual(['Just now', 'Older']);
    expect(pending).toHaveLength(1);
  });

  it('drops the local copy once the server has the listen', () => {
    const { tracks, pending } = mergeRecentTracks(
      [
        listen('Just now', now - 2, { loved: true }),
        listen('Older', now - 300),
      ],
      [listen('just NOW', now - 5)],
      4,
      now,
    );
    expect(tracks.map(t => t.title)).toEqual(['Just now', 'Older']);
    expect(tracks[0].loved).toBe(true);
    expect(pending).toEqual([]);
  });

  it('gives up on a local listen the server never shows', () => {
    const { tracks, pending } = mergeRecentTracks(
      [],
      [listen('Lost', now - PENDING_TTL)],
      4,
      now,
    );
    expect(tracks).toEqual([]);
    expect(pending).toEqual([]);
  });

  it('keeps the list to the limit', () => {
    const server = [1, 2, 3, 4].map(i => listen(`S${i}`, now - i * 300));
    const { tracks } = mergeRecentTracks(server, [listen('New', now)], 3, now);
    expect(tracks.map(t => t.title)).toEqual(['New', 'S1', 'S2']);
  });
});
