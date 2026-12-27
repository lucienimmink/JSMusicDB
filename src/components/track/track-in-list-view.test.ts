// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Track } from '../musicdb';
import { discsOf, numbersTracks } from './track-in-list-view';

const track = (key: string) => ({ album: { key } }) as unknown as Track;
const album = [track('a'), track('a')];
const mixed = [track('a'), track('b')];

describe('numbersTracks', () => {
  it('numbers an album, also one that comes from another device', () => {
    expect(numbersTracks({ type: 'album', tracks: album })).toBe(true);
    expect(numbersTracks({ type: 'remote', tracks: album })).toBe(true);
    expect(numbersTracks({ type: 'playlist', tracks: album })).toBe(true);
  });

  it('does not number a mix, one track or none', () => {
    expect(numbersTracks({ type: 'remote', tracks: mixed })).toBe(false);
    expect(numbersTracks({ type: 'random', tracks: [track('a')] })).toBe(false);
    expect(numbersTracks({ type: 'remote', tracks: [] })).toBe(false);
  });

  it('numbers dropped files only when they are an album', () => {
    expect(numbersTracks({ type: 'dropped', tracks: album })).toBe(false);
  });
});

describe('discsOf', () => {
  const onDisc = (disc: number, discs = { 1: [], 2: [] }) =>
    ({ disc, album: { key: 'a', discs } }) as unknown as Track;

  it('groups an album by disc', () => {
    const tracks = [onDisc(1), onDisc(1), onDisc(2)];
    const discs = discsOf({ type: 'remote', tracks });
    expect(discs?.map(([disc, { length }]) => [disc, length])).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });

  it('has none for one disc, discs that are mixed, or another playlist', () => {
    const one = { 1: [] } as never;
    const single = [onDisc(1, one), onDisc(1, one)];
    expect(discsOf({ type: 'album', tracks: single })).toBeUndefined();
    const shuffled = [onDisc(2), onDisc(1), onDisc(2)];
    expect(discsOf({ type: 'remote', tracks: shuffled })).toBeUndefined();
    expect(discsOf({ type: 'random', tracks: mixed })).toBeUndefined();
  });
});
