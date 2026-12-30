import { beforeEach, describe, expect, it, vi } from 'vitest';

const BASE =
  'https://res.cloudinary.com/jsmusicdb-com/image/fetch/f_auto,q_auto';

const ayreon = { name: 'Ayreon', mbid: 'a1' };
vi.mock('../musicdb', () => ({
  default: Promise.resolve({
    sortedAlbums: ['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map(name => ({
      name,
      mbid: '',
      key: name,
      artist: ayreon,
    })),
    artistsList: () => [ayreon],
  }),
}));

const store = vi.hoisted(() => ({
  findAlbumArtUrl: vi.fn(),
  findArtistArtUrl: vi.fn(),
}));
vi.mock('./art-store', () => store);
const own = vi.hoisted(() => ({ findServerArt: vi.fn() }));
vi.mock('./server-art', () => own);

const { prepareArt } = await import('./prepare-art');
const { forgetWaits } = await import('./art-requests');

describe('preparing all art', () => {
  const fetched = vi.fn();
  beforeEach(() => {
    forgetWaits();
    vi.stubGlobal('fetch', fetched);
    fetched.mockReset().mockImplementation(async () => new Response());
    store.findAlbumArtUrl
      .mockReset()
      .mockImplementation(async ({ album }) =>
        album === 'Two' ? '' : `https://art.example/${album}.jpg`,
      );
    store.findArtistArtUrl
      .mockReset()
      .mockResolvedValue('https://art.example/ayreon.jpg');
  });

  it('has Cloudinary make it at the size of the grids', async () => {
    const progress = vi.fn();
    expect(await prepareArt(new AbortController().signal, progress)).toEqual({
      found: 6,
      failed: 0,
      total: 7,
      ended: undefined,
    });
    const urls = fetched.mock.calls.map(([url]) => url);
    expect(urls).toHaveLength(6);
    expect(urls).toContain(
      `${BASE},w_400,h_400,c_lfill/https://art.example/One.jpg`,
    );
    expect(urls).toContain(
      `${BASE},w_400,h_400,c_thumb,g_faces/https://art.example/ayreon.jpg`,
    );
    expect(fetched.mock.calls[0][1].method).toBe('HEAD');
    expect(progress.mock.lastCall![0]).toMatchObject({ done: 7, total: 7 });
  });

  it('leaves art that the server has ready to the server', async () => {
    own.findServerArt.mockImplementation(async name => name === 'Ayreon-One');
    const { found } = await prepareArt(new AbortController().signal, () => {});
    own.findServerArt.mockReset();
    expect(found).toBe(6);
    const urls = fetched.mock.calls.map(([url]) => url);
    expect(urls).toHaveLength(5);
    expect(urls.join()).not.toContain('One.jpg');
  });

  it('goes on after art that fails', async () => {
    store.findAlbumArtUrl.mockRejectedValue(new Error('no server'));
    const outcome = await prepareArt(new AbortController().signal, () => {});
    expect(outcome).toMatchObject({ found: 1, total: 7, ended: undefined });
  });

  it('ends when Cloudinary asks to wait', async () => {
    fetched.mockImplementation(async () => new Response(null, { status: 420 }));
    const outcome = await prepareArt(new AbortController().signal, () => {});
    expect(outcome.ended).toBe('busy');
    expect(fetched.mock.calls.length).toBeLessThan(6);
  });

  it('asks again later for art that Cloudinary could not get', async () => {
    vi.useFakeTimers();
    try {
      const asked = new Map<string, number>();
      fetched.mockImplementation(async (url: string) => {
        const times = (asked.get(url) ?? 0) + 1;
        asked.set(url, times);
        // one that is slow once, one that never comes, one too large
        if (url.includes('One') && times === 1)
          return new Response(null, { status: 400 });
        if (url.includes('Three')) return new Response(null, { status: 400 });
        if (url.includes('Four'))
          return new Response(null, {
            status: 400,
            headers: { 'X-Cld-Error': 'File size too large' },
          });
        return new Response();
      });
      const progress = vi.fn();
      const running = prepareArt(new AbortController().signal, progress);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(progress.mock.lastCall![0].done).toBe(5);
      await vi.advanceTimersByTimeAsync(11 * 60_000);
      expect(await running).toMatchObject({ found: 4, failed: 1, total: 7 });
      const times = Object.fromEntries(
        [...asked].map(([url, n]) => [url.split('/').at(-1), n]),
      );
      expect(times).toMatchObject({
        'One.jpg': 2,
        'Three.jpg': 3,
        'Four.jpg': 1,
        'Five.jpg': 1,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops when asked', async () => {
    const stop = new AbortController();
    const running = prepareArt(stop.signal, ({ done }) => {
      if (done === 1) stop.abort();
    });
    await expect(running).rejects.toThrow();
    expect(store.findArtistArtUrl).not.toHaveBeenCalled();
  });
});
