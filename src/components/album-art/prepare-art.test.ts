import { beforeEach, describe, expect, it, vi } from 'vitest';

const BASE =
  'https://res.cloudinary.com/jsmusicdb-com/image/fetch/f_auto,q_auto';

const kept = vi.hoisted(() => [] as unknown[]);
vi.mock('idb-keyval', () => ({ values: async () => kept }));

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
vi.mock('./art-store', () => ({ ...store, artStore: {} }));

const { prepareArt } = await import('./prepare-art');
const { forgetWaits } = await import('./art-requests');

describe('preparing all art', () => {
  const fetched = vi.fn();
  beforeEach(() => {
    kept.length = 0;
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

  it('has Cloudinary make it at the size the grids show most', async () => {
    kept.push(
      ...['a', 'b', 'c'].map(
        name => `${BASE},w_40,h_40,c_lfill/https://art.example/${name}.jpg`,
      ),
      `${BASE},w_300,h_300,c_lfill/https://art.example/x.jpg`,
      `${BASE},w_212,h_212,c_lfill/https://art.example/y.jpg`,
      `${BASE},w_212,h_212,c_lfill/https://art.example/z.jpg`,
      'data:image/png;base64,',
    );
    const progress = vi.fn();
    expect(await prepareArt(new AbortController().signal, progress)).toEqual({
      found: 6,
      total: 7,
      ended: undefined,
    });
    const urls = fetched.mock.calls.map(([url]) => url);
    expect(urls).toHaveLength(6);
    expect(urls).toContain(
      `${BASE},w_212,h_212,c_lfill/https://art.example/One.jpg`,
    );
    expect(urls).toContain(
      `${BASE},w_180,h_180,c_thumb,g_faces/https://art.example/ayreon.jpg`,
    );
    expect(fetched.mock.calls[0][1].method).toBe('HEAD');
    expect(progress.mock.lastCall![0]).toMatchObject({ done: 7, total: 7 });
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

  it('stops when asked', async () => {
    const stop = new AbortController();
    const running = prepareArt(stop.signal, ({ done }) => {
      if (done === 1) stop.abort();
    });
    await expect(running).rejects.toThrow();
    expect(store.findArtistArtUrl).not.toHaveBeenCalled();
  });
});
