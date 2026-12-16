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

  it("reads scanner.py's older and newer rows in one collection", () => {
    // the newer format: artist lists, null for no value, and a cue segment
    const newer: SourceJson = {
      album: 'The Theory Of Everything',
      albumartist: 'Ayreon',
      albumartistmbids: [],
      albumartists: ['Ayreon'],
      albumgain: -2.35,
      albummbid: '011624a1-ebc8-4bfb-94a2-8a7009779359',
      artist: 'Ayreon',
      artistmbid: null,
      artistmbids: [],
      artists: ['Ayreon'],
      bitrate: 2910178,
      bits_per_sample: 24,
      channels: 2,
      disc: 1,
      duration: 74573.625,
      end: 1341.813625,
      id: 'newer',
      modified: 1797412239595.442,
      number: 42,
      path: '/Ayreon/Ayreon - The Theory Of Everything/Ayreon - The Theory Of Everything - SideD.flac',
      samplerate: 96000,
      start: 1267.24,
      title: 'The Blackboard (Reprise)',
      trackgain: null,
      type: 'flac',
      year: '2013',
    };
    const older: SourceJson = {
      album: 'Afterwords',
      albumartist: 'The Gathering',
      albumgain: -7.59,
      albummbid: '286cb9bf-e3f0-4a14-a180-7d86f7e51147',
      artist: 'The Gathering',
      artistmbid: '004e5eed-e267-46ea-b504-54526f1f377d',
      bitrate: 259200,
      bits_per_sample: 16,
      channels: 2,
      disc: null,
      duration: 302346.6666666667,
      id: 'older',
      modified: 1718628020378.4312,
      number: 1,
      path: '/The Gathering/The Gathering - Afterwords {2013-Album}/01 - S.I.B.A.L.D..mp3',
      samplerate: 44100,
      title: 'S.I.B.A.L.D.',
      trackgain: -7.32,
      type: 'mp3',
      year: '2013',
    };
    // a newer row with only the lists, and the artist's id only in them
    const listsOnly: SourceJson = {
      ...newer,
      id: 'lists',
      title: 'The Blackboard',
      number: 1,
      artist: null,
      albumartist: null,
      artists: ['Ayreon', 'Guest'],
      albumartistmbids: ['5f2a7b50-ayreon'],
    };
    const core = new musicdbcore();
    core.parseSourceJson([newer, older, listsOnly], true);

    expect(core.tracks.newer).toMatchObject({
      title: 'The Blackboard (Reprise)',
      trackArtist: 'Ayreon',
      disc: 1,
      number: 42,
      duration: 74573.625,
      trackGain: 0,
      segment: { start: 1267.24, end: 1341.813625 },
    });
    expect(core.tracks.newer.album?.mbid).toBe(
      '011624a1-ebc8-4bfb-94a2-8a7009779359',
    );
    expect(core.tracks.older).toMatchObject({
      title: 'S.I.B.A.L.D.',
      trackArtist: 'The Gathering',
      // no disc: the first
      disc: 1,
      trackGain: -7.32,
    });
    expect(core.tracks.older.segment).toBeUndefined();
    expect(core.tracks.older.artist?.mbid).toBe(
      '004e5eed-e267-46ea-b504-54526f1f377d',
    );
    expect(Object.keys(core.artists).sort()).toEqual(['AYREON', 'GATHERING']);

    // the lists stand in for the single fields
    expect(core.tracks.lists.trackArtist).toBe('Ayreon, Guest');
    expect(core.tracks.lists.artist).toBe(core.tracks.newer.artist);
    // a later row gives the artist the id the first one had not
    expect(core.tracks.newer.artist?.mbid).toBe('5f2a7b50-ayreon');
  });
});
