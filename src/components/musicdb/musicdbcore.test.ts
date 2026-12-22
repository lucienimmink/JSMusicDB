import {
  musicdbcore,
  trackIdFromV1,
  UnsupportedFormatError,
  type SourceCollection,
  type SourceTrack,
} from '@addasoft/musicdbcore';
import { describe, expect, it } from 'vitest';

const track = (fields: Partial<SourceTrack> & { id: string }): SourceTrack => ({
  type: 'mp3',
  duration: 180_000,
  file: `${fields.id}.mp3`,
  ...fields,
});

const collection = (): SourceCollection => ({
  version: 2,
  artists: {
    beatles: { name: 'The Beatles' },
    aphex: { name: 'Aphex Twin' },
  },
  albums: {
    abbey: {
      title: 'Abbey Road',
      year: '1969-09-26',
      artists: ['beatles'],
      folder: 'beatles/abbey',
      tracks: [
        track({ id: 't1', number: 1, title: 'Come Together' }),
        track({ id: 't2', number: 2, title: 'Something' }),
      ],
    },
    help: {
      title: 'Help!',
      year: '1965',
      artists: ['beatles'],
      folder: 'beatles/help',
      tracks: [track({ id: 't3', number: 1, title: 'Help!' })],
    },
    untitled: {
      title: 'Untitled',
      artists: ['aphex'],
      folder: 'aphex',
      tracks: [track({ id: 't4', number: 1, title: 'Untitled 1' })],
    },
  },
});

const parse = () => {
  const core = new musicdbcore();
  core.parseSourceJson(collection(), true);
  return core;
};

describe('@addasoft/musicdbcore 4 (TypeScript source)', () => {
  it('links tracks, albums, artists and letters', () => {
    const core = parse();
    const found = core.getTrackById('t1');

    expect(found.album?.name).toBe('Abbey Road');
    expect(found.album?.artist?.name).toBe('The Beatles');
    expect(found.artist?.letter?.letter).toBe('B');
    expect(found.source?.url).toBe('beatles/abbey/t1.mp3');
    expect(core.totals).toMatchObject({ artists: 2, albums: 3, tracks: 4 });
    expect(core.totals.playingTime).toBe(4 * 180 * 1000);
  });

  it('sorts tracks by disc and number and albums by year', () => {
    const core = parse();
    const beatles = core.getArtistByName('The Beatles');

    expect(beatles?.albums.map(album => album.name)).toEqual([
      'Help!',
      'Abbey Road',
    ]);
    expect(core.albums['BEATLES|ABBEY%20ROAD'].tracks.map(t => t.id)).toEqual([
      't1',
      't2',
    ]);
    expect(core.albums['BEATLES|ABBEY%20ROAD'].discs['disc-1']).toHaveLength(2);
  });

  it('keeps the year as found, stripping month and day', () => {
    const core = parse();

    expect(core.albums['BEATLES|ABBEY%20ROAD'].year).toBe('1969');
    expect(core.albums['APHEX%20TWIN|UNTITLED'].year).toBeUndefined();
    expect(core.years['1969'].albums).toHaveLength(1);
  });

  it('returns undefined for unknown artists and searches typed models', async () => {
    const core = parse();

    expect(core.getArtistByName('Nobody')).toBeUndefined();
    expect((await core.searchTrack('come together')).map(t => t.id)).toContain(
      't1',
    );
    expect((await core.searchAlbum('abbey')).map(a => a.name)).toContain(
      'Abbey Road',
    );
  });

  it('groups artists under their first letter without its accent', () => {
    const names = ['Émilie Simon', 'Øystein Sevåg', 'Ærosmith'];
    const core = new musicdbcore();
    core.parseSourceJson(
      {
        version: 2,
        artists: Object.fromEntries(
          names.map((name, i) => [`a${i}`, { name }]),
        ),
        albums: Object.fromEntries(
          names.map((_, i) => [
            `b${i}`,
            {
              title: `Album ${i}`,
              artists: [`a${i}`],
              folder: `x/${i}`,
              tracks: [track({ id: `x${i}`, number: 1 })],
            },
          ]),
        ),
      },
      true,
    );

    expect(Object.keys(core.letters).sort()).toEqual(['A', 'E', 'O']);
  });

  it('continues with the next album and wraps to the next artist', () => {
    const core = parse();
    const help = core.albums['BEATLES|HELP!'];
    const abbey = core.albums['BEATLES|ABBEY%20ROAD'];

    expect(core.getNextAlbum(help).name).toBe('Abbey Road');
    expect(core.getNextAlbum(abbey).artist?.name).not.toBe('The Beatles');
  });

  it('lists a collab under each album artist, with credits for album and track', () => {
    const core = new musicdbcore();
    core.parseSourceJson(
      {
        version: 2,
        artists: {
          a: { name: 'Ayreon', mbid: 'ayreon-id' },
          g: { name: 'Guest' },
        },
        albums: {
          theory: {
            title: 'The Theory Of Everything',
            credit: 'Ayreon & Guest',
            artists: ['a', 'g'],
            mbid: '011624a1-ebc8-4bfb-94a2-8a7009779359',
            folder: 'Ayreon/Theory',
            tracks: [
              track({
                id: 'aaaaaaaaaaaaaaaa',
                number: 42,
                title: 'The Blackboard (Reprise)',
                file: 'SideD.flac',
                type: 'flac',
                start: 1267.24,
                end: 1341.813625,
                mbid: 'release-track-id',
              }),
              track({
                id: 'bbbbbbbbbbbbbbbb',
                number: 43,
                title: 'Solo',
                credit: 'Guest',
                artists: ['g'],
              }),
            ],
          },
        },
      },
      true,
    );
    const album = core.albumsByKey.theory;
    const [first, solo] = album.tracks;

    expect(album.credit).toBe('Ayreon & Guest');
    expect(album.artists.map(artist => artist.name)).toEqual([
      'Ayreon',
      'Guest',
    ]);
    expect(album.artist?.name).toBe('Ayreon');
    expect(core.artists.GUEST.albums).toContain(album);
    expect(first).toMatchObject({
      credit: 'Ayreon & Guest',
      mbid: 'release-track-id',
      segment: { start: 1267.24, end: 1341.813625 },
    });
    expect(first.source?.url).toBe('Ayreon/Theory/SideD.flac');
    expect(solo.credit).toBe('Guest');
    expect(solo.artists.map(artist => artist.name)).toEqual(['Guest']);
  });

  it('refuses a collection in format 1', () => {
    const core = new musicdbcore();
    expect(() =>
      core.parseSourceJson([] as unknown as SourceCollection, true),
    ).toThrow(UnsupportedFormatError);
  });

  it('converts a format 1 track id, and leaves a format 2 one', async () => {
    const converted = await trackIdFromV1(btoa('The Beatles|Abbey Road|1|1'));
    expect(converted).toMatch(/^[0-9a-f]{16}$/);
    expect(await trackIdFromV1('0123456789abcdef')).toBeUndefined();
  });
});
