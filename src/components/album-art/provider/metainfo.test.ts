import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMBID } from './metainfo';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MusicBrainz artist lookup retries', () => {
  it('retries a 503 response and returns the successful artist id', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 503,
          headers: { 'Retry-After': '0' },
        }),
      )
      .mockResolvedValueOnce(Response.json({ artists: [{ id: 'artist-id' }] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getMBID('Agua de annique')).resolves.toBe('artist-id');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toContain(
      'https://musicbrainz.org/ws/2/artist/',
    );
    expect(fetchMock.mock.calls[1][0]).toBe(fetchMock.mock.calls[0][0]);
  });

  it('stops after three 503 responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 503,
        headers: { 'Retry-After': '0' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(getMBID('Agua de annique')).rejects.toThrow(
      'failed with status 503 after 3 attempts',
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not retry responses other than 503', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ artists: [{ id: 'artist-id' }] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getMBID('Agua de annique')).resolves.toBe('artist-id');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('lastfmRead', () => {
  it('shares an answer, and asks again only for a fresh one', async () => {
    vi.stubEnv('VITE_LASTFM_APIKEY', 'key');
    vi.resetModules();
    const { lastfmRead } = await import('./metainfo');
    let answers = 0;
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({ answer: ++answers }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const ask = (options?: { fresh?: boolean; spread?: boolean }) =>
      lastfmRead('user.getTopArtists', { user: 'someone' }, options);

    expect(await ask()).toEqual({ answer: 1 });
    expect(await ask({ spread: true })).toEqual({ answer: 1 });
    expect(await ask({ fresh: true })).toEqual({ answer: 2 });
    // the fresh answer is not kept
    expect(await ask()).toEqual({ answer: 1 });

    expect(fetchMock.mock.calls.map(([, init]) => init?.cache)).toEqual([
      undefined,
      'no-store',
    ]);
    vi.unstubAllEnvs();
  });
});
