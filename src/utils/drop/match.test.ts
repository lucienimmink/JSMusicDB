// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  hasCollectionAlbum,
  playsDroppedCopy,
} from '../../components/musicdb/local';
import { DropAlbums } from './build';
import { findInCollection, matchTracks, queryOf } from './match';
import { collection, dropped } from './test-helpers';

const mdb = collection([
  {
    artist: 'Opeth',
    name: 'Blackwater Park',
    mbid: 'bwp-2001',
    tracks: [
      { title: 'The Leper Affinity', number: 1, seconds: 623 },
      { title: 'Bleak', number: 2, seconds: 556 },
      { title: 'Harvest', number: 3, seconds: 361 },
    ],
  },
  {
    artist: 'Opeth',
    name: 'Blackwater Park',
    mbid: 'bwp-legacy',
    tracks: [{ title: 'Bleak', number: 2, seconds: 600 }],
  },
  {
    artist: 'The Gathering',
    name: 'Mandylion',
    tracks: [{ title: 'Strange Machines', number: 2, seconds: 356 }],
  },
]);

describe('finding a dropped track in the collection', () => {
  it('finds it on its album by its place, within two seconds of its length', () => {
    const track = dropped('A/02.flac', {
      title: 'Bleak (remaster)',
      artist: 'Opeth',
      album: 'Blackwater Park',
      number: 2,
      duration: 557.9,
    });
    expect(findInCollection(mdb, queryOf(track))?.id).toBe(
      'Blackwater Park-1-2',
    );
  });

  it('turns down a match whose length differs more', () => {
    const track = dropped('A/02.flac', {
      title: 'Bleak',
      artist: 'Opeth',
      album: 'Blackwater Park',
      number: 2,
      duration: 560,
    });
    expect(findInCollection(mdb, queryOf(track))).toBeUndefined();
  });

  it('prefers the album with the same MusicBrainz release', () => {
    const track = dropped('A/02.flac', {
      title: 'Bleak',
      artist: 'Opeth',
      album: 'blackwater park',
      number: 2,
      duration: 600,
      releaseMbid: 'bwp-legacy',
    });
    expect(findInCollection(mdb, queryOf(track))?.id).toBe(
      'Blackwater Park-1-2',
    );
    expect(findInCollection(mdb, queryOf(track))?.album.mbid).toBe(
      'bwp-legacy',
    );
  });

  it('finds it by artist and title, an artist without case or "The"', () => {
    const track = dropped('single.mp3', {
      title: 'strange machines',
      artist: 'GATHERING',
      duration: 355,
    });
    expect(findInCollection(mdb, queryOf(track))?.title).toBe(
      'Strange Machines',
    );
  });
});

describe('matching a drop', () => {
  it("gives matched tracks the collection's details, and keeps the dropped audio", () => {
    const track = dropped('A/03.flac', {
      title: 'harvest',
      artist: 'Opeth',
      album: 'Blackwater Park',
      number: 3,
      duration: 361,
      samplerate: 96000,
    });
    expect(matchTracks(mdb, [track])).toEqual([track]);
    expect(track.id).toBe('Blackwater Park-1-3');
    expect(track.title).toBe('Harvest');
    expect(track.samplerate).toBe(96000);
    expect(track.local.key).toBe('A/03.flac');
    expect(track.local.sources.title).toBe('collection');
    expect(hasCollectionAlbum(track)).toBe(true);
    expect(playsDroppedCopy(track)).toBe(true);
  });

  it('uses the album most of a folder matched for the rest of the folder', () => {
    const albums = new DropAlbums();
    const tracks = [
      dropped(
        'A/01.flac',
        {
          title: 'The Leper Affinity',
          artist: 'Opeth',
          album: 'Blackwater Park',
          number: 1,
          duration: 623,
        },
        albums,
      ),
      dropped(
        'A/02.flac',
        {
          title: 'Bleak',
          artist: 'Opeth',
          album: 'Blackwater Park',
          number: 2,
          duration: 556,
        },
        albums,
      ),
      // a typo in its album: only the folder's hint finds it
      dropped(
        'A/03.flac',
        {
          title: 'Harvest',
          artist: 'Opeth',
          album: 'Blackwater Prk',
          number: 3,
          duration: 362,
        },
        albums,
      ),
    ];
    expect(matchTracks(mdb, tracks)).toHaveLength(3);
    expect(tracks[2].album.name).toBe('Blackwater Park');
  });

  it('never matches a hidden track', () => {
    const track = dropped('A/album.flac', {
      title: 'Bleak',
      artist: 'Opeth',
      album: 'Blackwater Park',
      number: 2,
      duration: 556,
    });
    track.local.hidden = true;
    expect(matchTracks(mdb, [track])).toEqual([]);
  });
});
