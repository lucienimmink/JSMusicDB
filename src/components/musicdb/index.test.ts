import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const server = 'https://music.example';
const version = vi.fn(async () => '7.0.0');
let signedIn = false;

vi.mock('../../utils/node-mp3stream', () => ({
  // no server while the module loads: it waits for loadCollection()
  getServer: async () => (signedIn ? server : undefined),
  getVersion: () => version(),
  isAtLeast: (a: string, b: string) =>
    a.localeCompare(b, undefined, { numeric: true }) >= 0,
  MINIMALSTREAMVERSION: '7.0.0',
}));
vi.mock('../../api/node-mp3stream/auth', () => ({
  getJwt: async () => 'access-token',
  getRefreshToken: async () => undefined,
  resetServer: async () => {},
}));
vi.mock('../../utils/settings', () => ({ setLastParsed: async () => {} }));
vi.mock('../../utils/loading-progress', () => ({
  showLoadingProgress: () => {},
}));

const format2 = {
  version: 2,
  artists: { a: { name: 'Opeth' } },
  albums: {
    b: {
      title: 'Blackwater Park',
      artists: ['a'],
      folder: 'Opeth/Blackwater Park',
      tracks: [{ id: '0123456789abcdef', title: 'Bleak', file: '02.flac' }],
    },
  },
};

const serve = (response: () => Response) => {
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void [input, init];
    return response();
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

const load = async () => {
  vi.resetModules();
  signedIn = false;
  const module = await import('./index');
  signedIn = true;
  return module;
};

beforeEach(() => version.mockImplementation(async () => '7.0.0'));
afterEach(() => vi.unstubAllGlobals());

describe('loading the collection', () => {
  it('loads node-music.v2.json in format 2', async () => {
    const fetch = serve(() => Response.json(format2));
    const { loadCollection, default: musicdb } = await load();

    await loadCollection();
    const mdb = await musicdb;
    expect(fetch.mock.calls[0]![0]).toBe(`${server}/data/node-music.v2.json`);
    expect(fetch.mock.calls[0]![1]?.headers).toEqual({
      Authorization: 'Bearer access-token',
    });
    expect(mdb.getTrackById('0123456789abcdef')?.title).toBe('Bleak');
    expect(mdb.getTrackById('0123456789abcdef')?.source?.url).toBe(
      'Opeth/Blackwater Park/02.flac',
    );
  });

  it('keeps when the scan wrote the collection', async () => {
    const generated = Date.UTC(2026, 11, 22, 13, 30);
    serve(() => Response.json({ ...format2, generated }));
    const { loadCollection, lastScanned } = await load();

    expect(lastScanned()).toBeUndefined();
    await loadCollection();
    expect(lastScanned()).toEqual(new Date(generated));
  });

  it('asks for a newer server when an old one has no such file', async () => {
    serve(() => new Response('Not found', { status: 404 }));
    version.mockImplementation(async () => '6.4.0');
    const { loadCollection, SERVER_TOO_OLD } = await load();

    await expect(loadCollection()).rejects.toMatchObject({
      code: 'server-too-old',
      message: SERVER_TOO_OLD,
    });
    expect(SERVER_TOO_OLD).toContain('update it to 7.0.0 or later');
  });

  it('says the file is missing when the server is new enough', async () => {
    serve(() => new Response('Not found', { status: 404 }));
    const { loadCollection } = await load();

    await expect(loadCollection()).rejects.toMatchObject({
      code: 'not-found',
      message: 'music data file not found',
    });
  });

  it('does not take a refusal for the collection of an old server', async () => {
    serve(() =>
      Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 }),
    );
    const { loadCollection, updateAndRefresh } = await load();

    await expect(loadCollection()).rejects.toMatchObject({ code: 'not-found' });
    await expect(updateAndRefresh()).resolves.toBeUndefined();
  });

  it('asks for a newer server for a collection in format 1', async () => {
    serve(() => Response.json([{ id: 'x', artist: 'Opeth' }]));
    const { loadCollection } = await load();

    await expect(loadCollection()).rejects.toMatchObject({
      code: 'server-too-old',
    });
  });

  it('makes what a search looks in ahead', async () => {
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => callback());
    serve(() => Response.json(format2));
    const { loadCollection, prepareSearch, default: musicdb } = await load();
    await loadCollection();
    const mdb = await musicdb;
    const titles = vi.spyOn(mdb, 'searchTrack');

    await prepareSearch();
    expect(titles).toHaveBeenCalledWith('');
    expect(mdb.searchTrack('bleak').map(({ title }) => title)).toEqual([
      'Bleak',
    ]);
  });

  it('finds the collection a first scan wrote, after none at startup', async () => {
    let scanned = false;
    serve(() =>
      scanned
        ? Response.json(format2)
        : new Response('Not found', { status: 404 }),
    );
    vi.resetModules();
    signedIn = true;
    const module = await import('./index');

    await expect(module.default).rejects.toMatchObject({ code: 'not-found' });
    scanned = true;
    await module.updateAndRefresh();
    const mdb = await module.default;
    expect(mdb.getTrackById('0123456789abcdef')?.title).toBe('Bleak');
  });
});
