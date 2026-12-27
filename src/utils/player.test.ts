import { describe, expect, it, vi } from 'vitest';

vi.mock('idb-keyval', () => ({ get: vi.fn(), set: vi.fn() }));
const mdb = vi.hoisted(() => ({
  artists: {} as Record<string, any>,
  artistsList(): any[] {
    return Object.values(this.artists);
  },
  getTrackByArtistAndName(artist: string, name: string): any {
    return this.artists[artist.toUpperCase()]?.albums[0].tracks.find(
      (track: any) => track.title === name,
    );
  },
  matchTrack({ artist, title }: { artist: string; title: string }): any {
    return this.getTrackByArtistAndName(
      artist,
      title.replace(' (Remastered)', ''),
    );
  },
  getArtistByName(name: string) {
    return this.artists[name.toUpperCase()];
  },
}));
vi.mock('../components/musicdb', () => ({ default: Promise.resolve(mdb) }));
const lastfm = vi.hoisted(() => ({
  getTopArtists: vi.fn(async () => ({ topartists: { artist: [] } })),
  getSimilairArtists: vi.fn<(name: string) => Promise<any>>(async () => ({
    similarartists: { artist: [] },
  })),
  getArtistTopTracks: vi.fn<(name: string, limit?: number) => Promise<any>>(
    async () => ({}),
  ),
  getLovedTracks: vi.fn(),
  getTopTracks: vi.fn(),
}));
vi.mock('./lastfm', () => lastfm);
const listenbrainz = vi.hoisted(() => ({ getWeeklyJams: vi.fn() }));
vi.mock('./listenbrainz', () => listenbrainz);
const settings = vi.hoisted(() => ({
  getSettingByName: vi.fn(async (): Promise<string> => 'token'),
}));
vi.mock('./settings', () => settings);

import { set } from 'idb-keyval';
import { playerService } from '../services/player-service';
import {
  getNewPlaylistForLovedTracks,
  getNewPlaylistForRadio,
  getNewPlaylistForRadioPref,
  getNewPlaylistForWeeklyJams,
  getNextPlaylist,
  getTopTracksForUser,
  playAlbum,
  rotationForPosition,
  sortAlbumTracks,
  withTracks,
  type PlaylistType,
} from './player';

const MINUTE = 60 * 1000;
const addArtist = (name: string, minutes: number[]) => {
  const artist: any = { name, albums: [] };
  const album = {
    artist,
    tracks: minutes.map((length, index) => ({
      id: `${name}-${index}`,
      duration: length * MINUTE,
      album: undefined as unknown,
    })),
  };
  album.tracks.forEach(track => (track.album = album));
  artist.albums.push(album);
  mdb.artists[name.toUpperCase()] = artist;
  return artist;
};
const artistOf = (track: any) => track.album.artist.name as string;

describe('radio by preference', () => {
  it('starts with high, then high every 3rd song, medium every 5th', () => {
    const slots = Array.from({ length: 15 }, (_, i) =>
      rotationForPosition(i + 1),
    );
    expect(slots).toEqual([
      'high',
      'low',
      'low',
      'high',
      'low',
      'medium',
      'high',
      'low',
      'low',
      'high',
      'medium',
      'low',
      'high',
      'low',
      'low',
    ]);
  });

  it('takes high from the top 10, medium from 11–25, and limits lengths', async () => {
    mdb.artists = {};
    const top = Array.from({ length: 30 }, (_, i) => `top${i + 1}`);
    top.forEach(name => addArtist(name, [5, 5, 5, 8, 8, 8]));
    addArtist('filler', [5, 5, 5, 5, 5, 5, 5, 5, 8]);
    lastfm.getTopArtists.mockResolvedValueOnce({
      topartists: { artist: top.map(name => ({ name })) },
    } as any);

    const { tracks } = await getNewPlaylistForRadioPref({
      max: 15,
      username: 'listener',
    });

    expect(lastfm.getTopArtists).toHaveBeenLastCalledWith(
      'listener',
      '3month',
      undefined,
    );
    expect(tracks).toHaveLength(15);
    tracks.forEach((track, index) => {
      const rank = top.indexOf(artistOf(track)) + 1;
      const rotation = rotationForPosition(index + 1);
      if (rotation === 'high') expect(rank).toBeGreaterThanOrEqual(1);
      if (rotation === 'high') expect(rank).toBeLessThanOrEqual(10);
      if (rotation === 'medium') expect(rank).toBeGreaterThanOrEqual(11);
      if (rotation === 'medium') expect(rank).toBeLessThanOrEqual(25);
      if (rotation === 'low') expect(rank === 0 || rank > 25).toBe(true);
      expect(track.duration).toBeLessThanOrEqual(
        (rotation === 'high' ? 15 : 6) * MINUTE,
      );
    });
  });

  it('only picks tracks that are popular with all last.fm listeners', async () => {
    mdb.artists = {};
    const named = (name: string, titles: string[]) => {
      const artist = addArtist(
        name,
        titles.map(() => 3),
      );
      artist.albums[0].tracks.forEach(
        (track: any, index: number) => (track.title = titles[index]),
      );
    };
    named('star', ['hit', 'deep cut', 'b-side']);
    named('obscure', ['unknown']);
    named('filler', ['anthem', 'album track']);
    lastfm.getTopArtists.mockResolvedValueOnce({
      topartists: { artist: [{ name: 'star' }] },
    } as any);
    const popular: Record<string, string[]> = {
      star: ['hit'],
      obscure: [],
      filler: ['anthem'],
    };
    lastfm.getArtistTopTracks.mockImplementation(async name => ({
      toptracks: { track: popular[name].map(title => ({ name: title })) },
    }));

    const { tracks } = await getNewPlaylistForRadioPref({
      max: 5,
      username: 'listener',
    });

    expect(tracks.map(track => track.title)).toEqual(['hit', 'anthem']);
    lastfm.getArtistTopTracks.mockImplementation(async () => ({}));
  });

  it('falls back to a lower rotation when a slot has nothing to play', async () => {
    mdb.artists = {};
    addArtist('filler', Array(10).fill(4));
    lastfm.getTopArtists.mockResolvedValueOnce({
      topartists: { artist: [] },
    } as any);

    const { tracks } = await getNewPlaylistForRadioPref({
      max: 6,
      username: 'listener',
    });

    expect(tracks.map(artistOf)).toEqual(Array(6).fill('filler'));
  });
});

describe('artist radio', () => {
  const similarTo = (map: Record<string, string[]>) =>
    lastfm.getSimilairArtists.mockImplementation(async (name: string) => ({
      similarartists: {
        artist: (map[name] ?? []).map(similar => ({ name: similar })),
      },
    }));

  it('starts with the artist (up to 15 min), then similar artists (up to 6 min)', async () => {
    mdb.artists = {};
    addArtist('start', [20, 12]);
    addArtist('b', [8, 5]);
    addArtist('c', [5]);
    similarTo({ start: ['b'], b: ['c'], c: [] });

    const { tracks } = await getNewPlaylistForRadio({
      artist: 'START',
      max: 10,
    });

    expect(tracks.map(track => track.id)).toEqual(['start-1', 'b-1', 'c-0']);
  });

  it('ends when the similar artists only have tracks over 6 minutes', async () => {
    mdb.artists = {};
    addArtist('start', [5]);
    addArtist('b', [7, 14]);
    similarTo({ start: ['b'] });

    const { tracks } = await getNewPlaylistForRadio({
      artist: 'START',
      max: 10,
    });

    expect(tracks.map(artistOf)).toEqual(['start']);
  });

  it('ends when the current artist has no similar artist', async () => {
    mdb.artists = {};
    addArtist('start', [3, 3, 3]);
    addArtist('unowned', [3]);
    similarTo({ start: ['not in the collection'] });

    const { tracks } = await getNewPlaylistForRadio({
      artist: 'START',
      max: 10,
    });

    expect(tracks).toHaveLength(1);
  });

  it('prefers a similar artist that did not just play', async () => {
    mdb.artists = {};
    addArtist('start', [3, 3, 3, 3]);
    addArtist('b', [3, 3, 3, 3]);
    addArtist('c', [3, 3, 3, 3]);
    similarTo({ start: ['b'], b: ['start', 'c'], c: ['b'] });

    const { tracks } = await getNewPlaylistForRadio({
      artist: 'START',
      max: 3,
    });

    expect(tracks.map(artistOf)).toEqual(['start', 'b', 'c']);
  });

  it('only picks tracks that are popular with all last.fm listeners', async () => {
    mdb.artists = {};
    const named = (name: string, titles: string[]) => {
      const artist = addArtist(
        name,
        titles.map(() => 3),
      );
      artist.albums[0].tracks.forEach(
        (track: any, index: number) => (track.title = titles[index]),
      );
    };
    named('start', ['hit', 'deep cut']);
    named('b', ['b-side', 'single']);
    named('c', ['unknown']);
    similarTo({ start: ['b'], b: ['c', 'start'], c: ['b'] });
    const popular: Record<string, string[]> = {
      start: ['hit'],
      b: ['single'],
      c: [],
    };
    lastfm.getArtistTopTracks.mockImplementation(async name => ({
      toptracks: { track: popular[name].map(title => ({ name: title })) },
    }));

    const { tracks } = await getNewPlaylistForRadio({
      artist: 'START',
      max: 10,
    });

    expect(tracks.map(track => track.title)).toEqual(['hit', 'single']);
    lastfm.getArtistTopTracks.mockImplementation(async () => ({}));
  });

  it('asks last.fm by album artist, not by a track’s credit', async () => {
    mdb.artists = {};
    // filed under "Alter Bridge", with a track credited to
    // "Alter Bridge featuring The Parallax Orchestra"
    const artist = addArtist('alter bridge', [3, 3]);
    artist.albums[0].tracks.forEach((track: any, index: number) => {
      track.title = ['blackbird', 'other'][index];
      track.credit = 'Alter Bridge featuring The Parallax Orchestra';
    });
    similarTo({ 'alter bridge': [] });
    lastfm.getArtistTopTracks.mockImplementation(async name => ({
      toptracks: {
        track: name === 'alter bridge' ? [{ name: 'blackbird' }] : [],
      },
    }));

    const { tracks } = await getNewPlaylistForRadio({
      artist: 'ALTER BRIDGE',
      max: 10,
    });

    expect(lastfm.getArtistTopTracks).toHaveBeenCalledWith(
      'alter bridge',
      50,
      undefined,
    );
    expect(lastfm.getSimilairArtists).toHaveBeenCalledWith(
      'alter bridge',
      undefined,
    );
    expect(tracks.map(track => track.title)).toEqual(['blackbird']);
    lastfm.getArtistTopTracks.mockImplementation(async () => ({}));
  });

  it('starts with any track by the artist when none is popular', async () => {
    mdb.artists = {};
    addArtist('start', [20, 3]);
    lastfm.getArtistTopTracks.mockImplementation(async () => ({
      toptracks: { track: [] },
    }));

    const { tracks } = await getNewPlaylistForRadio({
      artist: 'START',
      max: 10,
    });

    expect(tracks.map(track => track.id)).toEqual(['start-1']);
    lastfm.getArtistTopTracks.mockImplementation(async () => ({}));
  });
});

describe('most played tracks', () => {
  it('keeps the last.fm play count of each track', async () => {
    mdb.artists = {};
    const artist = addArtist('band', [3, 3]);
    const [first, second] = artist.albums[0].tracks;
    Object.assign(first, { artist, title: 'one' });
    Object.assign(second, { artist, title: 'two' });
    lastfm.getTopTracks.mockResolvedValueOnce({
      toptracks: {
        track: [
          { name: 'two', artist: { name: 'band' }, playcount: '12' },
          { name: 'one', artist: { name: 'band' }, playcount: '1' },
          { name: 'missing', artist: { name: 'band' }, playcount: '9' },
        ],
      },
    });

    const playlist = await getTopTracksForUser({ username: 'listener' });

    expect(playlist.tracks).toEqual([second, first]);
    expect(playlist.playcounts).toEqual({
      [second.id]: 12,
      [first.id]: 1,
    });
  });

  it('has a track once, with all its plays, when last.fm lists two names of it', async () => {
    mdb.artists = {};
    const artist = addArtist('band', [3]);
    const [song] = artist.albums[0].tracks;
    Object.assign(song, { artist, title: 'one' });
    lastfm.getTopTracks.mockResolvedValueOnce({
      toptracks: {
        track: [
          { name: 'one', artist: { name: 'band' }, playcount: '12' },
          {
            name: 'one (Remastered)',
            artist: { name: 'band' },
            playcount: '3',
          },
        ],
      },
    });

    const playlist = await getTopTracksForUser({ username: 'listener' });

    expect(playlist.tracks).toEqual([song]);
    expect(playlist.playcounts).toEqual({ [song.id]: 15 });
  });
});

describe('weekly jams', () => {
  it('keeps only the tracks that are in the collection', async () => {
    mdb.artists = {};
    const artist = addArtist('band', [3, 3]);
    const [first, second] = artist.albums[0].tracks;
    Object.assign(first, { artist, title: 'one' });
    Object.assign(second, { artist, title: 'two' });
    listenbrainz.getWeeklyJams.mockResolvedValueOnce({
      title: 'Weekly Jams for listener',
      tracks: [
        { title: 'two', creator: 'band' },
        { title: 'missing', creator: 'band' },
        { title: 'one', creator: 'unknown artist' },
        { title: 'one', creator: 'band' },
      ],
    });

    const playlist = await getNewPlaylistForWeeklyJams();

    expect(listenbrainz.getWeeklyJams).toHaveBeenLastCalledWith(
      'token',
      undefined,
    );
    expect(playlist).toMatchObject({
      name: 'Weekly Jams for listener',
      type: 'weekly-jams',
      tracks: [second, first],
    });
  });

  it('rejects without a ListenBrainz token', async () => {
    settings.getSettingByName.mockResolvedValueOnce('');

    await expect(getNewPlaylistForWeeklyJams()).rejects.toThrow(
      'ListenBrainz token',
    );
  });
});

describe('playlist generators', () => {
  it('continues a saved tracks-by-preference playlist as radio by preference', async () => {
    await expect(
      getNextPlaylist({
        name: 'old',
        tracks: [],
        type: 'random-pref' as PlaylistType,
        max: 0,
        username: 'listener',
      }),
    ).resolves.toMatchObject({ type: 'radio-pref' });
  });

  it('stops asking Last.fm once it is cancelled', async () => {
    mdb.artists = {};
    addArtist('start', [3, 3, 3, 3]);
    addArtist('b', [3, 3, 3, 3]);
    const controller = new AbortController();
    const signals: unknown[] = [];
    lastfm.getSimilairArtists.mockImplementation((async (
      _name: string,
      signal: AbortSignal,
    ) => {
      signals.push(signal);
      controller.abort();
      // as lastfm.ts does, a failed request resolves with its error
      return signal.reason;
    }) as any);
    lastfm.getArtistTopTracks.mockClear();

    await expect(
      getNewPlaylistForRadio({ artist: 'START', max: 10 }, controller.signal),
    ).rejects.toHaveProperty('name', 'AbortError');

    expect(signals).toEqual([controller.signal]);
    expect(lastfm.getArtistTopTracks).toHaveBeenCalledOnce();
  });

  it('rejects instead of never settling when Last.fm fails', async () => {
    lastfm.getLovedTracks.mockRejectedValueOnce(new Error('Last.fm is down'));

    await expect(
      getNewPlaylistForLovedTracks({ username: 'listener' }),
    ).rejects.toThrow('Last.fm is down');
  });
});

describe('playing an album', () => {
  const track = (id: string, disc: number, number: number): any => ({
    id,
    disc,
    number,
  });

  it('sorts tracks by disc, then by number', () => {
    const tracks = [
      track('2-1', 2, 1),
      track('1-2', 1, 2),
      track('1-1', 1, 1),
      track('2-10', 2, 10),
    ];
    expect(sortAlbumTracks(tracks).map(({ id }) => id)).toEqual([
      '1-1',
      '1-2',
      '2-1',
      '2-10',
    ]);
  });

  it('stores the album as playlist, from the chosen track, and starts it', async () => {
    const start = vi
      .spyOn(playerService, 'startCurrentPlaylist')
      .mockImplementation(() => {});
    const album: any = {
      name: 'Arrival',
      artist: { name: 'ABBA', albumArtist: '' },
      tracks: [track('b', 1, 2), track('a', 1, 1), track('c', 1, 3)],
    };
    vi.mocked(set).mockClear();

    await playAlbum(album, album.tracks[0]);

    const [[key, playlist], [timeKey, time]] = vi.mocked(set).mock.calls as [
      [string, any],
      [string, number],
    ];
    expect(key).toBe('current-playlist');
    expect(playlist).toMatchObject({
      name: 'ABBA • Arrival',
      type: 'album',
      index: 1,
    });
    expect(playlist.tracks.map(({ id }: any) => id)).toEqual(['a', 'b', 'c']);
    expect([timeKey, time]).toEqual(['current-time', 0]);
    expect(start).toHaveBeenCalledOnce();
  });

  it('starts from the first track when none is chosen', async () => {
    vi.spyOn(playerService, 'startCurrentPlaylist').mockImplementation(
      () => {},
    );
    vi.mocked(set).mockClear();
    await playAlbum({
      name: 'X',
      artist: { name: 'Y' },
      tracks: [track('a', 1, 1)],
    } as any);
    expect((vi.mocked(set).mock.calls[0][1] as any).index).toBe(0);
  });
});

describe('withTracks', () => {
  const named = (...ids: string[]) => ids.map(id => ({ id })) as never[];

  it('puts them at the end, and stays where it is', () => {
    const playlist = withTracks(
      { name: 'x', type: 'playlist', tracks: named('a', 'b'), index: 1 },
      named('c'),
    );
    expect(playlist.tracks.map(({ id }) => id)).toEqual(['a', 'b', 'c']);
    expect(playlist.index).toBe(1);
  });

  it('shuffled, plays each of them once, after the track that plays', () => {
    for (let turn = 0; turn < 50; turn++) {
      const { shuffledIndices } = withTracks(
        {
          name: 'x',
          type: 'playlist',
          tracks: named('a', 'b', 'c'),
          index: 1,
          shuffledIndices: [2, 0, 1],
        },
        named('d', 'e'),
      );
      expect(shuffledIndices!.slice(0, 2)).toEqual([2, 0]);
      expect([...shuffledIndices!].sort()).toEqual([0, 1, 2, 3, 4]);
    }
  });
});
