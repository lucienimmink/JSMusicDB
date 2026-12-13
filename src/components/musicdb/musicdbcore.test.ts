import { musicdbcore } from '@addasoft/musicdbcore';
import type { SourceJson } from '@addasoft/musicdbcore/models/SourceJson';
import { describe, expect, it } from 'vitest';

const row = (fields: SourceJson): SourceJson => ({
  type: 'mp3',
  disc: 1,
  seconds: 180,
  ...fields,
});

const collection: SourceJson[] = [
  row({
    id: 't2',
    artist: 'The Beatles',
    albumartist: 'The Beatles',
    album: 'Abbey Road',
    title: 'Something',
    year: '1969-09-26',
    number: 2,
    file: 'beatles/abbey/02.mp3',
  }),
  row({
    id: 't1',
    artist: 'The Beatles',
    albumartist: 'The Beatles',
    album: 'Abbey Road',
    title: 'Come Together',
    year: '1969-09-26',
    number: 1,
    file: 'beatles/abbey/01.mp3',
  }),
  row({
    id: 't3',
    artist: 'The Beatles',
    albumartist: 'The Beatles',
    album: 'Help!',
    title: 'Help!',
    year: '1965',
    number: 1,
  }),
  row({
    id: 't4',
    artist: 'Aphex Twin',
    album: 'Untitled',
    title: 'Untitled 1',
    year: 0,
    number: 1,
  }),
];

const parse = () => {
  const core = new musicdbcore();
  core.parseSourceJson(collection);
  return core;
};

describe('@addasoft/musicdbcore 2 (TypeScript source)', () => {
  it('links tracks, albums, artists and letters', () => {
    const core = parse();
    const track = core.getTrackById('t1');

    expect(track.album?.name).toBe('Abbey Road');
    expect(track.album?.artist?.name).toBe('The Beatles');
    expect(track.artist?.letter?.letter).toBe('B');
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
    expect(core.albums['APHEX%20TWIN|UNTITLED'].year).toBe(0);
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
    const core = new musicdbcore();
    core.parseSourceJson(
      ['Émilie Simon', 'Øystein Sevåg', 'Ærosmith'].map((artist, i) =>
        row({
          id: `x${i}`,
          artist,
          albumartist: artist,
          album: `Album ${i}`,
          title: `Track ${i}`,
          number: 1,
          file: `x/${i}.mp3`,
        }),
      ),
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
});
