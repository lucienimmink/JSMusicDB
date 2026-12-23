import { describe, expect, it, vi } from 'vitest';

// browse-model sorts with utils/player, which loads the collection: from a
// store that is empty here, so it waits for a sign-in
vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  createStore: () => ({}),
}));
import type { BrowseArtist } from '../../utils/browse-index';
import { formatDuration } from '../../utils/time';
import {
  albumFacts,
  isDisc,
  nextColumn,
  previousColumn,
  withDiscs,
  withLetters,
} from './browse-model';

const artist = (name: string) =>
  ({ name, key: name, letter: name[0], albums: [] }) as unknown as BrowseArtist;

const album = (details: object): any => {
  const result: any = {
    name: 'Album',
    year: 1976,
    type: 'flac',
    albumGain: -6.5,
    discs: { 'disc-1': [] },
    tracks: [],
    ...details,
  };
  return result;
};
const track = (disc: number, number: number) =>
  ({ id: `${disc}-${number}`, disc, number }) as any;

describe('browse model', () => {
  it('puts a heading with its count before each letter', () => {
    const items = withLetters([artist('ABBA'), artist('Alan'), artist('Bach')]);
    expect(items.map(item => ('header' in item ? item : item.name))).toEqual([
      { header: 'A', count: 2 },
      'ABBA',
      'Alan',
      { header: 'B', count: 1 },
      'Bach',
    ]);
  });

  it('puts a heading before each disc, only for more than one disc', () => {
    const one = album({ tracks: [track(1, 2), track(1, 1)] });
    expect(withDiscs(one).some(isDisc)).toBe(false);
    const two = album({
      discs: { 'disc-1': [], 'disc-2': [] },
      tracks: [track(2, 1), track(1, 1)],
    });
    expect(
      withDiscs(two).map(item => (isDisc(item) ? 'disc' : item.id)),
    ).toEqual(['disc', '1-1', 'disc', '2-1']);
    expect(withDiscs(undefined)).toEqual([]);
  });

  it('sums up an album, leaving out what it does not know', () => {
    expect(
      albumFacts(
        album({ tracks: [track(1, 1), track(1, 2)], duration: 150000 }),
      ),
    ).toEqual([
      '1976',
      '2 tracks',
      formatDuration(150000),
      'FLAC',
      'Gain -6.5 dB',
    ]);
    expect(
      albumFacts(
        album({
          year: undefined,
          type: '',
          albumGain: undefined,
          discs: { a: [], b: [] },
          tracks: [track(1, 1)],
          duration: 60000,
        }),
      ),
    ).toEqual(['1 track', '2 discs', formatDuration(60000)]);
  });

  it('knows the columns on either side', () => {
    expect(nextColumn('artists')).toBe('albums');
    expect(nextColumn('tracks')).toBeUndefined();
    expect(previousColumn('albums')).toBe('artists');
    expect(previousColumn('artists')).toBeUndefined();
  });
});
