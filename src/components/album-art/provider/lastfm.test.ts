import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchArt } from './album/lastfm';

const SMALL = 'https://lastfm.test/i/u/300x300/abc.jpg';
const ORIGINAL = 'https://lastfm.test/i/u/abc.jpg';

vi.mock('./metainfo', () => ({
  getMetaInfo: async () => ({ album: { image: [{ '#text': SMALL }] } }),
}));

describe('album art from Last.fm', () => {
  const album = { artist: 'Opeth', album: 'Blackwater Park' };
  afterEach(() => vi.unstubAllGlobals());

  it('takes the original when there is one', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    expect(await fetchArt(album)).toBe(ORIGINAL);
    expect(fetch).toHaveBeenCalledWith(
      ORIGINAL,
      expect.objectContaining({ method: 'HEAD' }),
    );
  });

  it('keeps the 300 pixels when there is no original, or no answer', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
    expect(await fetchArt(album)).toBe(SMALL);
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline');
    });
    expect(await fetchArt(album)).toBe(SMALL);
  });
});
