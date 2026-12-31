/// <reference types="node" />
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  del: async (key: string) => void db.delete(key),
}));

const lastfm = await import('./lastfm');
const { LASTFMAPIKEY: KEY, LASTFMSECRET: SECRET } = lastfm;

/** Last.fm's signature, worked out here without the app's own MD5. */
const md5 = (text: string) => createHash('md5').update(text).digest('hex');

const track = {
  title: 'Star of Sirrah',
  credit: 'Ayreon & Guest',
  album: { name: 'The Source', artist: { name: 'Ayreon' } },
} as never;

let fetch: ReturnType<typeof vi.fn>;
/** The form the n-th call sent, by name. */
const sent = (call = 0) => {
  const [url, init] = fetch.mock.calls[call] as [string, RequestInit];
  const body = init?.body as URLSearchParams | undefined;
  return { url, method: init?.method, form: Object.fromEntries(body ?? []) };
};

beforeEach(() => {
  db.set('sk', 'session');
  db.set('lastfm-username', 'me');
  fetch = vi.fn(async () => Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetch);
});
afterEach(() => {
  db.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('signed Last.fm calls', () => {
  it('scrobbles a play with the time it started, signed', async () => {
    const at = new Date('2026-12-23T10:15:30.750Z');
    await lastfm.scrobbleTrack(track, at);
    const timestamp = String(Math.floor(at.getTime() / 1000));
    expect(sent()).toEqual({
      url: 'https://ws.audioscrobbler.com/2.0/',
      method: 'post',
      form: {
        method: 'track.scrobble',
        api_key: KEY,
        api_sig: md5(
          `albumThe Sourceapi_key${KEY}artistAyreon & Guestmethodtrack.scrobble` +
            `sksessiontimestamp${timestamp}trackStar of Sirrah${SECRET}`,
        ),
        artist: 'Ayreon & Guest',
        album: 'The Source',
        track: 'Star of Sirrah',
        timestamp,
        sk: 'session',
      },
    });
  });

  it('announces what plays now, at this moment', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-23T10:15:30.250Z'));
    await lastfm.announceNowPlaying(track);
    const timestamp = String(
      Math.floor(new Date('2026-12-23T10:15:30Z').getTime() / 1000),
    );
    const { form } = sent();
    expect(form.method).toBe('track.updateNowPlaying');
    expect(form.timestamp).toBe(timestamp);
    expect(form.api_sig).toBe(
      md5(
        `albumThe Sourceapi_key${KEY}artistAyreon & Guestmethodtrack.updateNowPlaying` +
          `sksessiontimestamp${timestamp}trackStar of Sirrah${SECRET}`,
      ),
    );
  });

  it('loves and unloves a track under its album artist, without a time', async () => {
    await lastfm.toggleLoved(track, true);
    await lastfm.toggleLoved(track, false);
    for (const [call, method] of [
      [0, 'track.love'],
      [1, 'track.unlove'],
    ] as const) {
      expect(sent(call).form).toEqual({
        method,
        api_key: KEY,
        api_sig: md5(
          `albumThe Sourceapi_key${KEY}artistAyreonmethod${method}` +
            `sksessiontrackStar of Sirrah${SECRET}`,
        ),
        artist: 'Ayreon',
        album: 'The Source',
        track: 'Star of Sirrah',
        sk: 'session',
      });
    }
  });

  it('signs in with a signed name and password', async () => {
    await lastfm.authenticate({ username: 'me', password: 'secret' });
    const { url, form } = sent();
    expect(url).toBe(
      'https://ws.audioscrobbler.com/2.0/?method=auth.getMobileSession',
    );
    expect(form).toEqual({
      api_key: KEY,
      api_sig: md5(
        `api_key${KEY}methodauth.getMobileSessionpasswordsecretusernameme${SECRET}`,
      ),
      format: 'json',
      username: 'me',
      password: 'secret',
    });
  });

  it('sends nothing without an account, or for a skipped one', async () => {
    db.set('lastfm-username', 'mdb-skipped');
    await lastfm.scrobbleTrack(track);
    await lastfm.announceNowPlaying(track);
    db.set('sk', 'dummy');
    await lastfm.toggleLoved(track);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('Last.fm reads', () => {
  it('asks with the API key, as JSON', async () => {
    await lastfm.getRecentlyListened('me', '50');
    const url = new URL(sent().url);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      api_key: KEY,
      format: 'json',
      limit: '50',
      extended: 'true',
      method: 'user.getrecenttracks',
      user: 'me',
    });
  });

  it("resolves with the error when it can't read, rather than rejecting", async () => {
    fetch.mockRejectedValueOnce(new Error('offline'));
    const result = await lastfm.getRecentlyListened('me');
    expect(result).toBeInstanceOf(Error);
    expect(result.message).toBe('offline');
  });
});
