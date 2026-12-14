import { afterEach, describe, expect, it, vi } from 'vitest';
import { Encryption } from './encryption';

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  del: async (key: string) => void db.delete(key),
}));

const { scrobbleBatch, takeLegacyScrobbles, LASTFMAPIKEY, LASTFMSECRET } =
  await import('./lastfm');

afterEach(() => {
  db.clear();
  vi.unstubAllGlobals();
});

describe('scrobbleBatch', () => {
  it('signs every parameter by name, as Last.fm asks', async () => {
    db.set('sk', 'session');
    db.set('lastfm-username', 'me');
    const fetch = vi.fn(async () =>
      Response.json({ scrobbles: { '@attr': { accepted: 2, ignored: 0 } } }),
    );
    vi.stubGlobal('fetch', fetch);

    await expect(
      scrobbleBatch([
        { artist: 'B', track: 'T', album: 'A', timestamp: 100, duration: 60 },
        { artist: 'C', track: 'U', timestamp: 200 },
      ]),
    ).resolves.toEqual({ accepted: 2, ignored: 0 });

    const body = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1]
      .body as URLSearchParams;
    const signed =
      `album[0]Aapi_key${LASTFMAPIKEY}artist[0]Bartist[1]Cduration[0]60` +
      `methodtrack.scrobblesksessiontimestamp[0]100timestamp[1]200` +
      `track[0]Ttrack[1]U${LASTFMSECRET}`;
    expect(body.get('api_sig')).toBe(new Encryption().hex_md5(signed));
    expect(body.get('format')).toBe('json');
  });

  it('rejects without a linked account, and on a Last.fm error', async () => {
    await expect(
      scrobbleBatch([{ artist: 'B', track: 'T', timestamp: 1 }]),
    ).rejects.toThrow('No Last.fm account linked');

    db.set('sk', 'session');
    db.set('lastfm-username', 'me');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ error: 9, message: 'Invalid session' }),
      ),
    );
    await expect(
      scrobbleBatch([{ artist: 'B', track: 'T', timestamp: 1 }]),
    ).rejects.toThrow('Invalid session');
  });
});

describe('takeLegacyScrobbles', () => {
  it('hands the old list over once', async () => {
    db.set('scrobble-cache', [
      { artist: 'B', album: 'A', track: 'T', timestamp: '1765620000' },
      { broken: true },
    ]);
    expect(await takeLegacyScrobbles()).toEqual([
      { artist: 'B', album: 'A', track: 'T', timestamp: 1765620000 },
    ]);
    expect(db.has('scrobble-cache')).toBe(false);
    expect(await takeLegacyScrobbles()).toEqual([]);
  });
});
