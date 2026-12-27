// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

vi.mock('@lit-labs/virtualizer', () => ({}));
vi.mock('idb-keyval', () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(),
  del: vi.fn(),
  createStore: () => ({}),
}));
vi.mock('../musicdb', () => ({
  default: Promise.resolve({ sortedLetters: [] }),
}));
// what the header of an album has in it draws itself elsewhere
vi.mock('../album-art/album-art', () => ({}));
vi.mock('../album/album-art-overlay', () => ({}));

import { LetterNav } from './playlists';

describe('a playlist that is an album', () => {
  const album = {
    key: 'A|B',
    name: 'B',
    artist: { name: 'A' },
    type: 'flac',
    tracks: [] as unknown[],
  };
  const tracks = [1, 1, 2].map((disc, at) => ({
    id: `t${at}`,
    disc,
    number: at + 1,
    duration: 1000,
    title: `T${at}`,
    album,
  }));
  album.tracks = tracks;

  const show = async (type: string, list: unknown[]) => {
    const mdb = (await (await import('../musicdb')).default) as any;
    mdb.tracks = Object.fromEntries(tracks.map(track => [track.id, track]));
    const nav = new LetterNav();
    document.body.append(nav);
    // the page first chooses the playlist of its address
    await nav.shown();
    nav.ready = true;
    nav.playlist = { name: 'x', type, tracks: list } as never;
    await nav.shown();
    return nav.shadowRoot!;
  };

  it('has the header of the album and a heading for each disc', async () => {
    for (const type of ['album', 'remote']) {
      const root = await show(type, tracks);
      expect(root.querySelector('header album-art')).toBeTruthy();
      expect(
        [...root.querySelectorAll('.disc-title')].map(e => e.textContent),
      ).toEqual(['Disc 1', 'Disc 2']);
    }
  });

  it('is not one with a track of another album', async () => {
    const other = { ...tracks[0], id: 'o', album: { ...album, key: 'A|C' } };
    const root = await show('remote', [...tracks, other]);
    expect(root.querySelector('album-art')).toBeNull();
  });
});
