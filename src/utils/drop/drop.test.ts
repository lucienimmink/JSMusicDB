// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../../components/musicdb';
import type { LocalTrack } from '../../components/musicdb/local';
import type { ToastEvent } from '../../components/toast/toast-event';
import type { PlayerService } from '../../services/player-service';
import type { DroppedFile } from './files';
import type { FileTags } from './tag-fields';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => void store.set(key, value),
}));

const { playDrop } = await import('./drop');
const { getCurrentPlaylist, setCurrentPlaylist } = await import('../player');
const { collection } = await import('./test-helpers');

const tagsOf = new WeakMap<Blob, FileTags>();
const file = (path: string, tags: FileTags = {}, text?: string) => {
  const made = new File(
    text === undefined ? [] : [text],
    path.split('/').at(-1)!,
  );
  tagsOf.set(made, tags);
  return { path, file: made } as DroppedFile;
};

const setup = () => {
  const toasts: ToastEvent[] = [];
  const player = {
    currentTrack: undefined as Track | undefined,
    loadCurrentPlaylist: vi.fn(),
    playlistLoaded: vi.fn(),
    trackDetailsChanged: vi.fn(),
    replaceTrack: vi.fn(),
  };
  const details = vi.fn();
  const show = vi.fn();
  const play = (
    files: DroppedFile[],
    folders: string[] = [],
    mdb?: ReturnType<typeof collection>,
    readTags = async (blob: Blob) => tagsOf.get(blob) ?? {},
  ) =>
    playDrop(
      { files, folders },
      {
        readTags,
        collection: async () => mdb,
        canPlay: () => true,
        player: player as unknown as PlayerService,
        toast: event => toasts.push(event),
        lookups: false,
        details,
        show,
      },
    );
  return { toasts, player, details, show, play };
};

const playing = async () => (await getCurrentPlaylist())!;
const titles = async () => (await playing()).tracks.map(track => track.title);

beforeEach(async () => {
  store.clear();
  await setCurrentPlaylist({
    name: 'Before',
    type: 'album',
    tracks: [],
    index: 0,
  });
});

describe('dropping files', () => {
  it('readies one file on its own, named by its title, on its playlist page', async () => {
    const { play, player, show, toasts } = setup();
    await play([file('song.mp3', { title: 'Song', artist: 'Me' })]);
    const playlist = await playing();
    expect(playlist).toMatchObject({ type: 'dropped', name: 'Song', index: 0 });
    expect(await titles()).toEqual(['Song']);
    // what played stops, and the drop waits for Play
    expect(player.loadCurrentPlaylist).toHaveBeenCalledOnce();
    expect(show).toHaveBeenCalledOnce();
    expect(toasts).toEqual([]);
  });

  it('plays a folder in track order, named by its album', async () => {
    const { play } = setup();
    const album = { artist: 'Opeth', album: 'Damnation' };
    await play(
      [
        file('Damnation/cover.jpg'),
        file('Damnation/b.flac', { ...album, title: 'Two', number: 2 }),
        file('Damnation/c.flac', { ...album, title: 'Ten', number: 10 }),
        file('Damnation/a.flac', { ...album, title: 'One', number: 1 }),
      ],
      ['Damnation'],
    );
    expect(await titles()).toEqual(['One', 'Two', 'Ten']);
    const playlist = await playing();
    expect(playlist.name).toBe('Opeth • Damnation');
    expect((playlist.tracks[0] as LocalTrack).local.art?.file).toBeDefined();
  });

  describe('when the last file is read first', () => {
    const album = [1, 2, 3].map(number =>
      file(`A/${number}.mp3`, { title: `Track ${number}`, number }),
    );
    /** Drops the album; `meanwhile` happens once only track 3 is there. */
    const drop = async (
      meanwhile?: (context: ReturnType<typeof setup>) => void,
    ) => {
      const context = setup();
      const rest = Promise.withResolvers<void>();
      context.player.loadCurrentPlaylist.mockImplementationOnce(() => {
        void playing().then(playlist => {
          context.player.currentTrack = playlist.tracks[0];
          meanwhile?.(context);
          rest.resolve();
        });
      });
      await context.play(album, ['A'], undefined, async blob => {
        if (blob !== album[2].file) await rest.promise;
        return tagsOf.get(blob) ?? {};
      });
      expect(await titles()).toEqual(['Track 1', 'Track 2', 'Track 3']);
      return context;
    };

    it('starts at the first track', async () => {
      const { player } = await drop();
      expect((await playing()).index).toBe(0);
      // once for the track read first, once for the real first one
      expect(player.loadCurrentPlaylist).toHaveBeenCalledTimes(2);
    });

    it('starts at the first track when the folder was dropped before', async () => {
      // the track that played then has the same path, and a position
      const { player } = await drop(({ player }) => {
        const before = player.currentTrack as LocalTrack;
        player.currentTrack = {
          ...before,
          local: { ...before.local },
          position: 5000,
        } as never;
      });
      expect((await playing()).index).toBe(0);
      expect(player.loadCurrentPlaylist).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['plays', { isPlaying: true }],
      ['was paused halfway', { isPlaying: false, position: 5000 }],
    ])('stays on the track that %s', async (_, state) => {
      const { player } = await drop(({ player }) => {
        Object.assign(player.currentTrack!, state);
      });
      expect((await playing()).index).toBe(2);
      expect(player.loadCurrentPlaylist).toHaveBeenCalledOnce();
    });
  });

  it('keeps what plays when nothing in the drop plays, and says so', async () => {
    const { play, player, toasts } = setup();
    await play([file('Scans/front.jpg'), file('Scans/notes.txt')], ['Scans']);
    expect((await playing()).name).toBe('Before');
    expect(player.loadCurrentPlaylist).not.toHaveBeenCalled();
    expect(toasts.map(toast => toast.title)).toEqual([
      'Nothing to play in “Scans”',
    ]);
  });

  it('says how many files the browser cannot play', async () => {
    const { play, toasts } = setup();
    await play(
      [file('A/1.mp3', { title: 'One' }), file('A/2.wav'), file('A/3.wma')],
      ['A'],
    );
    expect(await titles()).toEqual(['One']);
    expect(toasts.map(toast => toast.title)).toEqual([
      "2 files skipped: this browser can't play them.",
    ]);
  });
});

describe('dropping playlist files', () => {
  const CUE = [
    'PERFORMER "Opeth"',
    'TITLE "Blackwater Park"',
    'FILE "album.wav" WAVE',
    'TRACK 01 AUDIO',
    'TITLE "The Leper Affinity"',
    'INDEX 01 00:00:00',
    'TRACK 02 AUDIO',
    'TITLE "Bleak"',
    'INDEX 01 10:23:00',
  ].join('\n');

  it('plays the tracks of a cue sheet, which claims its file', async () => {
    const { play } = setup();
    await play(
      [
        file('A/album.flac', { duration: 1200, samplerate: 44100 }),
        file('A/album.cue', {}, CUE),
      ],
      ['A'],
    );
    const tracks = (await playing()).tracks as LocalTrack[];
    expect(tracks.map(track => [track.title, track.segment])).toEqual([
      ['The Leper Affinity', { start: 0, end: 623 }],
      ['Bleak', { start: 623, end: 1200 }],
    ]);
    expect(tracks[1].duration).toBe(577_000);
    expect(tracks[1].album.name).toBe('Blackwater Park');
  });

  it('plays a folder in the order of its only M3U, named by it', async () => {
    const { play } = setup();
    await play(
      [
        file('Mix/a.mp3', { title: 'A' }),
        file('Mix/b.mp3', { title: 'B' }),
        file('Mix/mix.m3u', {}, '#EXTM3U\n#PLAYLIST:My mix\nb.mp3\na.mp3\n'),
      ],
      ['Mix'],
    );
    expect(await titles()).toEqual(['B', 'A']);
    expect((await playing()).name).toBe('My mix');
  });

  it('says how many entries were found, with the missing ones in Details', async () => {
    const { play, toasts, details } = setup();
    await play([
      file('list.m3u', {}, 'a.mp3\nmissing.mp3\n'),
      file('a.mp3', { title: 'A' }),
    ]);
    expect(await titles()).toEqual(['A']);
    expect(toasts.map(toast => toast.title)).toEqual(['1 of 2 tracks found']);
    const action = toasts[0].actions.find(action => action.label === 'Details');
    action!.run();
    expect(details).toHaveBeenCalledWith(
      'Files not found',
      expect.any(String),
      ['missing.mp3'],
    );
  });
});

describe('dropping files of the collection', () => {
  it("gives them the collection's details", async () => {
    const { play, player } = setup();
    const mdb = collection([
      {
        artist: 'Opeth',
        name: 'Damnation',
        tracks: [{ title: 'Windowpane', number: 1, seconds: 464 }],
      },
    ]);
    await play(
      [
        file('1.flac', {
          title: 'windowpane',
          artist: 'Opeth',
          album: 'Damnation',
          number: 1,
          duration: 464,
        }),
      ],
      [],
      mdb,
    );
    await vi.waitFor(async () =>
      expect(await titles()).toEqual(['Windowpane']),
    );
    const track = (await playing()).tracks[0] as LocalTrack;
    expect(track.id).toBe('Damnation-1-1');
    expect(track.local.match).toBe(mdb.tracks['Damnation-1-1']);
    expect(player.trackDetailsChanged).toHaveBeenCalled();
  });
});
