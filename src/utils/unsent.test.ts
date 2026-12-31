import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../components/musicdb';

const db = vi.hoisted(() => new Map<string, any>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  del: async (key: string) => void db.delete(key),
  update: async (key: string, to: (old: unknown) => unknown) =>
    void db.set(key, to(db.get(key))),
}));
vi.mock('./settings', () => ({
  getSettingByName: async () => db.get('token'),
}));

const { flushUnsent, sendHeart, sendPlay } = await import('./unsent');

const track = {
  title: 'Arcana',
  credit: 'Epica',
  artist: { name: 'Epica' },
  album: { name: 'Aspiral', artist: { name: 'Epica' } },
} as unknown as Track;
const listen = { artist: 'Epica', title: 'Arcana', album: 'Aspiral' };
const at = new Date(Math.floor(Date.now() / 1000) * 1000 - 60_000);
const seconds = at.getTime() / 1000;

/** What each service answers: a response, or nothing when it is away. */
let lastfm: () => Response;
let listenbrainz: () => Response;
let calls: { url: string; body: string }[];
const away = () => {
  throw new TypeError('Failed to fetch');
};
const fine = () => Response.json({ scrobbles: {}, recording_mbid: 'mbid' });
const xml = (code: number) => () =>
  new Response(`<lfm status="failed"><error code="${code}">No</error></lfm>`, {
    status: 400,
  });
const waiting = () => db.get('unsent') ?? [];

beforeEach(() => {
  db.set('sk', 'session');
  db.set('lastfm-username', 'me');
  db.set('listenbrainz-username', 'me-too');
  db.set('token', 'token');
  calls = [];
  lastfm = listenbrainz = fine;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: String(init?.body ?? '') });
      return url.includes('audioscrobbler') ? lastfm() : listenbrainz();
    }),
  );
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(async () => {
  await flushUnsent();
  db.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a play that is not taken', () => {
  it('goes to ListenBrainz later, as an import with its own time', async () => {
    listenbrainz = away;
    await sendPlay('listenbrainz', track, listen, at, 'token');
    expect(waiting()).toHaveLength(1);

    listenbrainz = fine;
    calls = [];
    await flushUnsent();
    expect(calls).toHaveLength(1);
    const body = JSON.parse(calls[0].body);
    expect(body.listen_type).toBe('import');
    expect(body.payload[0].listened_at).toBe(seconds);
    expect(body.payload[0].track_metadata.track_name).toBe('Arcana');
    expect(waiting()).toEqual([]);
  });

  it('goes to Last.fm later, with its own time', async () => {
    lastfm = xml(11);
    await sendPlay('lastfm', track, listen, at, 'token');
    lastfm = fine;
    calls = [];
    await flushUnsent();
    const form = new URLSearchParams(calls[0].body);
    expect(form.get('timestamp[0]')).toBe(String(seconds));
    expect(form.get('artist[0]')).toBe('Epica');
    expect(waiting()).toEqual([]);
  });

  it('waits on while the service is away, without holding up the other', async () => {
    lastfm = listenbrainz = away;
    await sendPlay('lastfm', track, listen, at, 'token');
    await sendPlay('listenbrainz', track, listen, at, 'token');
    lastfm = fine;
    await flushUnsent();
    expect(waiting().map((entry: any) => entry.type)).toEqual([
      'listenbrainz-play',
    ]);
  });

  it('goes along once the next play is taken', async () => {
    lastfm = away;
    await sendPlay('lastfm', track, listen, at, 'token');
    lastfm = fine;
    await sendPlay('lastfm', track, listen, new Date(), 'token');
    await flushUnsent();
    expect(waiting()).toEqual([]);
  });

  it('is not kept when the service refuses it for good', async () => {
    lastfm = xml(6);
    await sendPlay('lastfm', track, listen, at, 'token');
    expect(waiting()).toEqual([]);
  });

  it('does not take the others along when it turns out to be a bad one', async () => {
    listenbrainz = away;
    const later = new Date(at.getTime() + 1000);
    await sendPlay('listenbrainz', track, listen, at, 'token');
    await sendPlay('listenbrainz', track, listen, later, 'token');
    calls = [];
    // the batch, then the first on its own: refused
    let answers = 0;
    listenbrainz = () =>
      ++answers <= 2 ? new Response('bad', { status: 400 }) : fine();
    await flushUnsent();
    expect(calls.map(({ body }) => JSON.parse(body).payload.length)).toEqual([
      2, 1, 1,
    ]);
    expect(waiting()).toEqual([]);
  });

  it('is dropped once it is too old for Last.fm', async () => {
    lastfm = away;
    const old = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
    await sendPlay('lastfm', track, listen, old, 'token');
    lastfm = fine;
    calls = [];
    await flushUnsent();
    expect(calls).toEqual([]);
    expect(waiting()).toEqual([]);
  });

  it('never goes to another account', async () => {
    lastfm = away;
    await sendPlay('lastfm', track, listen, at, 'token');
    lastfm = fine;
    calls = [];
    db.set('lastfm-username', 'someone-else');
    await flushUnsent();
    expect(calls).toEqual([]);
    db.set('lastfm-username', 'me');
    await flushUnsent();
    expect(calls).toHaveLength(1);
  });
});

describe('a heart that is not taken', () => {
  it('goes later, only as it was given last', async () => {
    lastfm = away;
    expect(await sendHeart(track, true, '')).toBe(true);
    expect(await sendHeart(track, false, '')).toBe(true);
    expect(waiting()).toHaveLength(1);
    lastfm = fine;
    calls = [];
    await flushUnsent();
    expect(calls.map(c => new URLSearchParams(c.body).get('method'))).toEqual([
      'track.unlove',
    ]);
    expect(waiting()).toEqual([]);
  });

  it('is forgotten when a newer one is taken', async () => {
    lastfm = away;
    await sendHeart(track, true, '');
    lastfm = fine;
    await sendHeart(track, false, '');
    expect(waiting()).toEqual([]);
  });

  it('says so when every service refuses it', async () => {
    lastfm = xml(6);
    expect(await sendHeart(track, true, '')).toBe(false);
    expect(await sendHeart(track, true, 'token')).toBe(true);
    expect(waiting()).toEqual([]);
  });

  it('waits for ListenBrainz alone when only that is away', async () => {
    listenbrainz = away;
    await sendHeart(track, true, 'token');
    expect(waiting()).toMatchObject([{ service: 'listenbrainz', loved: true }]);
    listenbrainz = fine;
    calls = [];
    await flushUnsent();
    expect(JSON.parse(calls.at(-1)!.body).score).toBe(1);
    expect(waiting()).toEqual([]);
  });
});
