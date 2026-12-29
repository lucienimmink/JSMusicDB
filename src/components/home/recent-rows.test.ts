import { describe, expect, it } from 'vitest';
import type { RecentTrack } from '../../utils/recently-played';
import { RecentRows, type RecentRow } from './recent-rows';

const listen = (title: string, listenedAt: number): RecentTrack => ({
  artist: 'Ayreon',
  title,
  album: '',
  loved: false,
  listenedAt,
});
const dummy = { ...listen('Title', 0), dummy: true };
const playing = (title: string) => ({
  track: { title },
  isListen: (track: RecentTrack) => track.title === title,
});
const titles = (rows: RecentRow<{ title: string }>[]) =>
  rows.map(
    ({ now, listen, leaving }) =>
      `${now ? '> ' : ''}${now?.title ?? listen?.title}${leaving ? ' (leaving)' : ''}`,
  );
const ids = (rows: RecentRow<unknown>[]) => rows.map(({ id }) => id);

const A = listen('A', 9000);
const B = listen('B', 8000);
const C = listen('C', 7000);

describe('RecentRows', () => {
  it('opens a row for what starts, and keeps the others', () => {
    const rows = new RecentRows<{ title: string }>();
    const before = ids(rows.update(undefined, [A, B], 0));
    const after = rows.update(playing('X'), [A, B], 0);
    expect(titles(after)).toEqual(['> X', 'A', 'B']);
    expect(ids(after).slice(1)).toEqual(before);
  });

  it('closes the row of what stops, in its place, and reopens it', () => {
    const rows = new RecentRows<{ title: string }>();
    const now = playing('X');
    const [{ id }] = rows.update(now, [A, B], 0);
    expect(titles(rows.update(undefined, [A, B], 10))).toEqual([
      '> X (leaving)',
      'A',
      'B',
    ]);
    const again = rows.update(now, [A, B], 100);
    expect(titles(again)).toEqual(['> X', 'A', 'B']);
    expect(again[0].id).toBe(id);
    rows.update(undefined, [A, B], 200);
    expect(titles(rows.update(undefined, [A, B], 5000))).toEqual(['A', 'B']);
  });

  it('keeps the row of what played once it is a listen, and back', () => {
    const rows = new RecentRows<{ title: string }>();
    const now = playing('X');
    const [{ id }] = rows.update(now, [A, B], 0);
    const X = listen('X', 9900);
    const stopped = rows.update(undefined, [X, A], 10);
    expect(titles(stopped)).toEqual(['X', 'A', 'B (leaving)']);
    expect(stopped[0].id).toBe(id);
    // another Track of the same song
    const again = rows.update(playing('X'), [A, B], 20);
    expect(titles(again)).toEqual(['> X', 'A', 'B']);
    expect(again[0].id).toBe(id);
  });

  it('pushes what played down when the next track starts', () => {
    const rows = new RecentRows<{ title: string }>();
    const [{ id }] = rows.update(playing('X'), [A, B], 0);
    const next = rows.update(playing('Y'), [listen('X', 9900), A], 10);
    expect(titles(next)).toEqual(['> Y', 'X', 'A', 'B (leaving)']);
    expect(next[1].id).toBe(id);
  });

  it('knows a listen again with the time of the server', () => {
    const rows = new RecentRows<{ title: string }>();
    const before = ids(rows.update(undefined, [A, B], 0));
    const after = rows.update(undefined, [{ ...A, listenedAt: 9030 }, B], 0);
    expect(ids(after)).toEqual(before);
  });

  it('fills the rows of the placeholders', () => {
    const rows = new RecentRows<{ title: string }>();
    const before = ids(rows.update(undefined, [dummy, dummy, dummy], 0));
    const after = rows.update(undefined, [A, B, C], 0);
    expect(titles(after)).toEqual(['A', 'B', 'C']);
    expect(ids(after)).toEqual(before);
  });

  it('never has an id twice', () => {
    const rows = new RecentRows<{ title: string }>();
    const twice = [listen('A', 9100), A, B];
    for (const [now, list] of [
      [undefined, twice],
      [playing('A'), [B, C]],
      [playing('B'), twice],
      [undefined, [C, ...twice]],
    ] as const) {
      const all = ids(rows.update(now, [...list], 0));
      expect(new Set(all).size).toBe(all.length);
    }
  });
});
