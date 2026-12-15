// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Track } from '../../components/musicdb';
import type { LocalTrack } from '../../components/musicdb/local';
import type { Playlist } from '../player';
import { DropAlbums } from './build';
import { holdsDroppedFiles, savedPlaylist } from './persist';
import { dropped } from './test-helpers';

const albums = new DropAlbums();
const withHandle = (path: string) => {
  const track = dropped(path, { title: path }, albums);
  track.local.handle = { kind: 'file', name: path } as FileSystemFileHandle;
  return track;
};

describe('saving a dropped playlist', () => {
  it('keeps handles, never files, and counts the tracks it cannot resume', () => {
    const art = { file: new Blob(), handle: {} as FileSystemFileHandle };
    const first = withHandle('1.mp3');
    const second = withHandle('2.mp3');
    first.local.art = second.local.art = art;
    const collectionTrack = { id: 'c', title: 'Collection' } as Track;
    const playlist: Playlist = {
      name: 'Drop',
      type: 'dropped',
      tracks: [
        dropped('no-handle.mp3', {}, albums),
        first,
        collectionTrack,
        dropped('no-handle-2.mp3', {}, albums),
        second,
      ],
      index: 4,
      shuffledIndices: [4, 3, 2, 1, 0],
    };
    const saved = savedPlaylist(playlist);
    expect(saved.tracks.map(track => track.title)).toEqual([
      '1.mp3',
      'Collection',
      '2.mp3',
    ]);
    expect(saved.index).toBe(2);
    expect(saved.shuffledIndices).toBeUndefined();
    expect(saved.dropped?.unresumable).toBe(2);
    const [savedFirst, , savedSecond] = saved.tracks as LocalTrack[];
    expect(savedFirst.local.file).toBeUndefined();
    expect(savedFirst.local.art).toEqual({
      handle: art.handle,
      embedded: undefined,
    });
    expect(savedFirst.local.art).toBe(savedSecond.local.art);
    // the playlist that plays keeps its files
    expect(first.local.file).toBeDefined();
    expect(holdsDroppedFiles(playlist)).toBe(true);
    expect(holdsDroppedFiles({ ...playlist, tracks: [collectionTrack] })).toBe(
      false,
    );
  });
});
