import { describe, expect, it, vi } from 'vitest';

vi.mock('idb-keyval', () => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('../components/musicdb', () => ({ default: Promise.resolve({}) }));

import { set } from 'idb-keyval';
import { playerService } from '../services/player-service';
import { playAlbum, sortAlbumTracks, withTracks } from './player';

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
