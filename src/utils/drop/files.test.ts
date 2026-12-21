// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  classify,
  dropName,
  folderOf,
  naturalCompare,
  readFileList,
  readHandles,
} from './files';
import { carriesFiles, takeDrop } from './take-drop';

const file = (name: string, type = '', size = 1) =>
  new File([new Uint8Array(size)], name, { type });

const everything = () => true;

describe('classify', () => {
  it('sorts files into playable, playlist files, art and the rest', () => {
    expect(classify(file('01 - Song.flac'), everything)).toBe('playable');
    expect(classify(file('song.MP3'), everything)).toBe('playable');
    expect(classify(file('song.opus'), everything)).toBe('playable');
    expect(classify(file('album.cue'), everything)).toBe('playlist');
    expect(classify(file('album.m3u8'), everything)).toBe('playlist');
    expect(classify(file('cover.JPG'), everything)).toBe('art');
    expect(classify(file('folder.webp'), everything)).toBe('art');
    expect(classify(file('notes.txt'), everything)).toBe('other');
    expect(classify(file('rip.log', 'text/plain'), everything)).toBe('other');
  });

  it('counts audio this browser cannot play, and WAV, as unplayable', () => {
    expect(classify(file('song.ogg'), type => !type.includes('ogg'))).toBe(
      'unplayable',
    );
    expect(classify(file('rip.wav'), everything)).toBe('unplayable');
    expect(classify(file('rip.bin', 'audio/wav'), everything)).toBe(
      'unplayable',
    );
  });

  it('asks the browser by the file type, or else by the extension', () => {
    const asked: string[] = [];
    classify(file('a.m4a'), type => (asked.push(type), true));
    classify(file('b', 'audio/flac'), type => (asked.push(type), true));
    expect(asked).toEqual(['audio/mp4', 'audio/flac']);
  });
});

describe('paths and names', () => {
  it('orders names naturally', () => {
    const names = ['10 - Ten', '2 - Two', '1 - One'];
    expect(names.sort(naturalCompare)).toEqual([
      '1 - One',
      '2 - Two',
      '10 - Ten',
    ]);
  });

  it('finds the folder of a path', () => {
    expect(folderOf('Artist/Album/01.flac')).toBe('Artist/Album');
    expect(folderOf('01.flac')).toBe('');
  });

  it('names a drop by its folder, its one file, or its count', () => {
    expect(dropName({ folders: ['Album'], files: [] })).toBe('Album');
    expect(
      dropName({
        folders: [],
        files: [{ file: file('a.mp3'), path: 'a.mp3' }],
      }),
    ).toBe('a.mp3');
    expect(
      dropName({
        folders: [],
        files: [
          { file: file('a.mp3'), path: 'a.mp3' },
          { file: file('b.mp3'), path: 'b.mp3' },
        ],
      }),
    ).toBe('2 files');
  });
});

describe('reading what was dropped', () => {
  it('takes the paths a folder picker gives', () => {
    const picked = [file('01.flac'), file('cover.jpg')];
    Object.defineProperty(picked[0], 'webkitRelativePath', {
      value: 'Album/01.flac',
    });
    Object.defineProperty(picked[1], 'webkitRelativePath', {
      value: 'Album/cover.jpg',
    });
    const source = readFileList(picked);
    expect(source.folders).toEqual(['Album']);
    expect(source.files.map(({ path }) => path)).toEqual([
      'Album/01.flac',
      'Album/cover.jpg',
    ]);
  });

  it('reads folders of handles, with the folder dropped as their root', async () => {
    const song = file('01.flac');
    const fileHandle = {
      kind: 'file',
      name: '01.flac',
      getFile: async () => song,
    } as unknown as FileSystemFileHandle;
    const folder = {
      kind: 'directory',
      name: 'Album',
      async *values() {
        yield fileHandle;
      },
    } as unknown as FileSystemDirectoryHandle;
    const source = await readHandles([folder]);
    expect(source.folders).toEqual(['Album']);
    expect(source.files).toEqual([
      { file: song, path: 'Album/01.flac', handle: fileHandle, root: folder },
    ]);
  });

  it('reads folders of entries, batch by batch, where there are no handles', async () => {
    const songs = [file('01.flac'), file('02.flac')];
    const entry = (song: File) => ({
      isFile: true,
      isDirectory: false,
      name: song.name,
      file: (resolve: (file: File) => void) => resolve(song),
    });
    const batches = [[entry(songs[0])], [entry(songs[1])], []];
    const folder = {
      isFile: false,
      isDirectory: true,
      name: 'Album',
      createReader: () => ({
        readEntries: (resolve: (entries: unknown[]) => void) =>
          resolve(batches.shift() ?? []),
      }),
    };
    const transfer = {
      items: [{ kind: 'file', webkitGetAsEntry: () => folder }],
      files: [],
      types: ['Files'],
    } as unknown as DataTransfer;
    const source = await takeDrop(transfer);
    expect(source.folders).toEqual(['Album']);
    expect(source.files.map(({ path }) => path)).toEqual([
      'Album/01.flac',
      'Album/02.flac',
    ]);
  });

  it('only takes drags that carry files', () => {
    expect(carriesFiles({ types: ['Files'] } as unknown as DataTransfer)).toBe(
      true,
    );
    expect(
      carriesFiles({ types: ['text/uri-list'] } as unknown as DataTransfer),
    ).toBe(false);
    expect(carriesFiles(null)).toBe(false);
  });
});
