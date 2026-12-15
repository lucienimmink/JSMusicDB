import { describe, expect, it } from 'vitest';
import type { DroppedFile } from '../files';
import { collection } from '../test-helpers';
import {
  CollectionPaths,
  normalisePath,
  resolveCueFile,
  resolveInCollection,
  resolveInDrop,
} from './resolve';

const files = (...paths: string[]): DroppedFile[] =>
  paths.map(path => ({ path, file: new File([], path) }));
const audio = (file: DroppedFile) => /\.(flac|mp3|wav)$/.test(file.path);

describe('finding the entries of a playlist file in the drop', () => {
  const drop = files(
    'Mix/list.m3u',
    'Mix/01.mp3',
    'Opeth/Blackwater Park/02 Bleak.flac',
    'Other/02 Bleak.flac',
  );

  it('finds relative paths from the playlist file, without case', () => {
    expect(normalisePath('a/./b/../c//d')).toBe('a/c/d');
    expect(resolveInDrop('01.MP3', false, 'Mix', drop)?.path).toBe(
      'Mix/01.mp3',
    );
    expect(
      resolveInDrop(
        '../Opeth/Blackwater Park/02 Bleak.flac',
        false,
        'Mix',
        drop,
      )?.path,
    ).toBe('Opeth/Blackwater Park/02 Bleak.flac');
    expect(resolveInDrop('missing.mp3', false, 'Mix', drop)).toBeUndefined();
  });

  it('finds absolute paths by the longest shared end of the path', () => {
    expect(
      resolveInDrop(
        'C:/Music/Opeth/Blackwater Park/02 Bleak.flac',
        true,
        'Mix',
        drop,
      )?.path,
    ).toBe('Opeth/Blackwater Park/02 Bleak.flac');
  });
});

describe('finding the entries of a playlist file in the collection', () => {
  const mdb = collection([
    {
      artist: 'Opeth',
      name: 'Blackwater Park',
      tracks: [{ title: 'Bleak', number: 2, seconds: 556 }],
    },
  ]);
  const paths = new CollectionPaths(mdb);

  it('finds a path that shares at least its file and folder', () => {
    const entry = (location: string) => ({ location, absolute: true });
    expect(
      resolveInCollection(mdb, paths, entry('D:/rips/Blackwater Park/2.mp3'))
        ?.title,
    ).toBe('Bleak');
    // the file name alone is not enough
    expect(
      resolveInCollection(mdb, paths, entry('D:/rips/2.mp3')),
    ).toBeUndefined();
  });

  it('else finds the artist and title of #EXTINF, within two seconds', () => {
    const entry = (duration: number) => ({
      location: 'gone.mp3',
      absolute: false,
      artist: 'Opeth',
      title: 'bleak',
      duration,
    });
    expect(resolveInCollection(mdb, paths, entry(557))?.title).toBe('Bleak');
    expect(resolveInCollection(mdb, paths, entry(600))).toBeUndefined();
  });
});

describe('finding the file of a cue sheet', () => {
  it('finds it by name, by another audio extension, or as the only audio file', () => {
    const drop = files('A/album.cue', 'A/Album.flac', 'A/cover.jpg');
    expect(resolveCueFile('Album.flac', 'A', drop, audio)?.path).toBe(
      'A/Album.flac',
    );
    expect(resolveCueFile('Album.wav', 'A', drop, audio)?.path).toBe(
      'A/Album.flac',
    );
    expect(resolveCueFile('Other name.wav', 'A', drop, audio)?.path).toBe(
      'A/Album.flac',
    );
    const two = files('A/one.flac', 'A/two.flac');
    expect(resolveCueFile('three.wav', 'A', two, audio)).toBeUndefined();
  });
});
