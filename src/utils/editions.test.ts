import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => structuredClone(stored.get(key)),
  set: async (key: string, value: unknown) =>
    void stored.set(key, structuredClone(value)),
}));

import { artName, editionOf, noteEditions } from './editions';

const ayreon = { key: 'ayreon' };
const albums = [
  { key: 'a', name: 'The Human Equation', year: '2004', artist: ayreon },
  { key: 'b', name: 'The human equation', year: '2025', artist: ayreon },
  { key: 'c', name: 'The Human Equation', year: '2010', artist: { key: 'x' } },
];

describe('editions', () => {
  beforeEach(() => {
    stored.clear();
    noteEditions(albums);
  });

  it('are the later albums of one name and artist', () => {
    expect(editionOf('a')).toBeUndefined();
    expect(editionOf('b')).toEqual({ year: '2025' });
    expect(editionOf('c')).toBeUndefined();
    expect(editionOf(undefined)).toBeUndefined();
  });

  it('have art of their own; the first keeps what is stored by name', () => {
    expect(artName('Ayreon')).toBe('Ayreon');
    expect(artName('Ayreon', 'X', 'a')).toBe('Ayreon-X');
    expect(artName('Ayreon', 'X', 'b')).toBe('Ayreon-X|b');
  });

  it('are known before the collection loads, and forgotten when gone', async () => {
    vi.resetModules();
    const next = await import('./editions');
    await next.readEditions();
    expect(next.editionOf('b')).toEqual({ year: '2025' });
    next.noteEditions(albums.slice(0, 1));
    expect(next.editionOf('b')).toBeUndefined();
    expect(stored.get('editions')).toEqual(new Map());
    // what is read late does not undo what the collection told
    stored.set('editions', new Map([['b', { year: '2025' }]]));
    await next.readEditions();
    expect(next.editionOf('b')).toBeUndefined();
  });
});
