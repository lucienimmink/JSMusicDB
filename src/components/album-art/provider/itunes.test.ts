import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchArt } from './album/itunes';

const answer = (...albums: [artist: string, album: string][]) => {
  const fetch = vi.fn(async (url: string) => {
    void url;
    return Response.json({
      results: albums.map(([artistName, collectionName], index) => ({
        artistName,
        collectionName,
        artworkUrl100: `https://itunes.test/${index}.jpg/100x100bb.jpg`,
      })),
    });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
const cover = (index: number) =>
  `https://itunes.test/${index}.jpg/1200x1200bb.jpg`;

describe('album art from iTunes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks for the album and takes its large cover', async () => {
    const fetch = answer(['Simon & Garfunkel', 'Bookends']);
    expect(
      await fetchArt({ artist: 'Simon and Garfunkel', album: 'Bookends' }),
    ).toBe(cover(0));
    const { searchParams } = new URL(fetch.mock.calls[0][0]);
    expect(searchParams.get('term')).toBe('Simon and Garfunkel Bookends');
    expect(searchParams.get('entity')).toBe('album');
  });

  it('prefers the name itself over an edition of it', async () => {
    answer(
      ['Opeth', 'Blackwater Park (20th Anniversary Edition)'],
      ['Opeth', 'Blackwater Park'],
    );
    const album = { artist: 'Opeth', album: 'Blackwater Park' };
    expect(await fetchArt(album)).toBe(cover(1));
    answer(['Opeth', 'Blackwater Park (20th Anniversary Edition)']);
    expect(await fetchArt(album)).toBe(cover(0));
  });

  it('ignores accents, punctuation and what kind of release it is', async () => {
    answer(['Björk', 'It’s Oh So Quiet - EP']);
    expect(await fetchArt({ artist: 'Bjork', album: "It's Oh So Quiet" })).toBe(
      cover(0),
    );
  });

  it('takes no other album or artist', async () => {
    answer(
      ['Pink Floyd', 'Wish You Were Here'],
      ['Pink Floyd', 'Animals (Live)'],
      ['Various Artists', 'Animals'],
    );
    await expect(
      fetchArt({ artist: 'Pink Floyd', album: 'Animals' }),
    ).rejects.toThrow('no art found');
  });
});
