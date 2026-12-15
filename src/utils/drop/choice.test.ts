// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../../components/musicdb';
import type { LocalTrack } from '../../components/musicdb/local';
import type { PlayerService } from '../../services/player-service';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => void store.set(key, value),
}));

const { DropAlbums } = await import('./build');
const { matchTracks } = await import('./match');
const { keepDroppedFiles, useCollectionFile } = await import('./choice');
const { betterCopy, compareCopies } = await import('./compare');
const { getCurrentPlaylist, setCurrentPlaylist } = await import('../player');
const { collection, dropped } = await import('./test-helpers');

const mdb = collection([
  {
    artist: 'Opeth',
    name: 'Damnation',
    tracks: [
      { title: 'Windowpane', number: 1, seconds: 464 },
      { title: 'In My Time of Need', number: 2, seconds: 349 },
    ],
  },
]);

let tracks: LocalTrack[];
const player = {
  currentTrack: undefined as Track | undefined,
  replaceTrack: vi.fn(),
  playlistLoaded: vi.fn(),
  trackDetailsChanged: vi.fn(),
};

beforeEach(async () => {
  store.clear();
  vi.clearAllMocks();
  const albums = new DropAlbums();
  const tags = (title: string, number: number, seconds: number) => ({
    title,
    number,
    artist: 'Opeth',
    album: 'Damnation',
    duration: seconds,
    type: 'flac',
  });
  tracks = [
    dropped('A/1.flac', tags('Windowpane', 1, 464), albums),
    dropped('A/2.flac', tags('In My Time of Need', 2, 349), albums),
  ];
  matchTracks(mdb, tracks);
  player.currentTrack = tracks[0];
  await setCurrentPlaylist({ name: 'Drop', type: 'dropped', tracks, index: 0 });
});

describe('choosing the copy to play', () => {
  it("plays the collection's copy of the track that plays, from where it was", async () => {
    await useCollectionFile(
      tracks[0],
      false,
      player as unknown as PlayerService,
    );
    const playlist = (await getCurrentPlaylist())!;
    expect(playlist.tracks[0]).toBe(mdb.tracks['Damnation-1-1']);
    expect(playlist.tracks[1]).toBe(tracks[1]);
    expect(player.replaceTrack).toHaveBeenCalledWith(
      tracks[0],
      mdb.tracks['Damnation-1-1'],
    );
  });

  it('can do so for every track of the album', async () => {
    await useCollectionFile(
      tracks[1],
      true,
      player as unknown as PlayerService,
    );
    const playlist = (await getCurrentPlaylist())!;
    expect(playlist.tracks.map(track => track.id)).toEqual([
      'Damnation-1-1',
      'Damnation-1-2',
    ]);
    expect(playlist.album).toBe(mdb.tracks['Damnation-1-1'].album);
  });

  it('remembers keeping the dropped files', async () => {
    await keepDroppedFiles(player as unknown as PlayerService);
    expect((await getCurrentPlaylist())!.dropped?.keep).toBe(true);
    expect(player.trackDetailsChanged).toHaveBeenCalled();
  });

  it('compares the copies, lossless above a higher bit rate', () => {
    const rows = compareCopies(
      {
        ...tracks[0].local.audio,
        type: 'flac',
        bitrate: 900_000,
        bits_per_sample: 24,
        samplerate: 96000,
        channels: 2,
      },
      mdb.tracks['Damnation-1-1'],
    );
    expect(rows.find(row => row.label === 'Type')).toMatchObject({
      dropped: 'FLAC',
      collection: 'MP3',
      better: 'dropped',
    });
    expect(rows.find(row => row.label === 'Bit rate')).toMatchObject({
      dropped: '879 kbps',
      collection: '313 kbps',
    });
    expect(betterCopy(rows)).toBe('dropped');
  });
});
