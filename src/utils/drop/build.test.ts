// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  hasCollectionAlbum,
  isLocalTrack,
  type LocalTrack,
} from '../../components/musicdb/local';
import {
  DropAlbums,
  mergeLayers,
  pickFolderArt,
  playlistName,
  sharedAlbum,
  sortTracks,
} from './build';
import { dropped } from './test-helpers';

describe('mergeLayers', () => {
  it('takes each detail from the first source that has it, and remembers that source', () => {
    const { tags, sources } = mergeLayers([
      ['cue', { title: 'From the cue sheet', album: '' }],
      ['tag', { title: 'From the tags', album: 'Album', year: 2001 }],
      ['path', { album: 'Folder', number: 3 }],
    ]);
    expect(tags).toMatchObject({
      title: 'From the cue sheet',
      album: 'Album',
      year: 2001,
      number: 3,
    });
    expect(sources).toEqual({
      title: 'cue',
      album: 'tag',
      year: 'tag',
      number: 'path',
    });
  });
});

describe('local tracks', () => {
  it('have the shape of a collection track, in a stand-in album without a letter', () => {
    const track = dropped('Album/03 - Bleak.flac', {
      title: 'Bleak',
      artist: 'Opeth',
      album: 'Blackwater Park',
      number: 3,
      duration: 642.5,
      samplerate: 44100,
      trackGain: -7,
    });
    expect(isLocalTrack(track)).toBe(true);
    expect(hasCollectionAlbum(track)).toBe(false);
    expect(track).toMatchObject({
      id: 'local:Album/03 - Bleak.flac',
      title: 'Bleak',
      trackArtist: 'Opeth',
      number: 3,
      disc: 1,
      duration: 642_500,
      trackGain: -7,
      samplerate: 44100,
      type: 'flac',
    });
    expect(track.album.name).toBe('Blackwater Park');
    expect(track.album.artist.name).toBe('Opeth');
    expect(track.album.discs).toEqual({ 'disc-1': [] });
  });

  it('share their album when they are of the same album and folder', () => {
    const albums = new DropAlbums();
    const one = dropped('A/1.mp3', { artist: 'X', album: 'Y' }, albums);
    const two = dropped('A/2.mp3', { artist: 'X', album: 'Y' }, albums);
    const elsewhere = dropped('B/1.mp3', { artist: 'X', album: 'Y' }, albums);
    expect(one.album).toBe(two.album);
    expect(elsewhere.album).not.toBe(one.album);
    expect(elsewhere.album.artist).toBe(one.album.artist);
    expect(sharedAlbum([one, two])).toBe(one.album);
    expect(sharedAlbum([one, elsewhere])).toBeUndefined();
  });

  it('play only their segment of a file', () => {
    const albums = new DropAlbums();
    const track = dropped('A/album.flac', { duration: 600 }, albums);
    expect(track.duration).toBe(600_000);
  });
});

describe('the order of a drop', () => {
  it('is by folder as dropped, then disc, track number and natural path', () => {
    const albums = new DropAlbums();
    const tracks = [
      dropped('B/01.mp3', { number: 1 }, albums),
      dropped('A/CD2/01.mp3', { disc: 2, number: 1 }, albums),
      dropped('A/CD1/10.mp3', { disc: 1, number: 10 }, albums),
      dropped('A/CD1/2.mp3', { disc: 1, number: 2 }, albums),
      dropped('A/CD1/untagged 3.mp3', {}, albums),
      dropped('A/CD1/untagged 10.mp3', {}, albums),
    ];
    expect(
      sortTracks(tracks, ['A', 'B']).map(t => (t as LocalTrack).local.path),
    ).toEqual([
      'A/CD1/untagged 3.mp3',
      'A/CD1/untagged 10.mp3',
      'A/CD1/2.mp3',
      'A/CD1/10.mp3',
      'A/CD2/01.mp3',
      'B/01.mp3',
    ]);
  });
});

describe('the name of a dropped playlist', () => {
  it('is the album when every track is of one album', () => {
    const albums = new DropAlbums();
    const tracks = [
      dropped('A/1.mp3', { artist: 'Opeth', album: 'Damnation' }, albums),
      dropped('A/2.mp3', { artist: 'Opeth', album: 'Damnation' }, albums),
    ];
    expect(playlistName(tracks, ['A'], 'A')).toBe('Opeth • Damnation');
  });

  it('is the folder dropped otherwise, and the title for one file', () => {
    const albums = new DropAlbums();
    const one = dropped('Mix/1.mp3', { title: 'One', album: 'X' }, albums);
    const two = dropped('Mix/2.mp3', { title: 'Two', album: 'Y' }, albums);
    expect(playlistName([one, two], ['Mix'], 'fallback')).toBe('Mix');
    expect(playlistName([one], [], 'fallback')).toBe('One');
    expect(playlistName([one, two], [], '2 files')).toBe('2 files');
  });
});

describe('art in the folder', () => {
  const image = (path: string, size = 1) => ({
    path,
    file: new File([new Uint8Array(size)], path),
  });

  it('is the image named cover, folder, front, album or albumart*, in that order', () => {
    expect(
      pickFolderArt([image('A/front.jpg'), image('A/Folder.png')])?.path,
    ).toBe('A/Folder.png');
    expect(
      pickFolderArt([image('A/AlbumArt_{x}_Large.jpg'), image('A/scan.jpg', 9)])
        ?.path,
    ).toBe('A/AlbumArt_{x}_Large.jpg');
    expect(
      pickFolderArt([image('A/front.jpg'), image('A/cover.jpg')])?.path,
    ).toBe('A/cover.jpg');
  });

  it('is otherwise the largest image', () => {
    expect(
      pickFolderArt([image('A/back.jpg', 5), image('A/booklet.jpg', 50)])?.path,
    ).toBe('A/booklet.jpg');
    expect(pickFolderArt([])).toBeUndefined();
  });
});
