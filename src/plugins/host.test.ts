// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerPlugin } from '../api/node-mp3stream/index.js';
import type { Track } from '../components/musicdb';

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  del: async (key: string) => void db.delete(key),
  delMany: async (keys: string[]) => keys.forEach(key => db.delete(key)),
  keys: async () => [...db.keys()],
}));
const library = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock('../components/musicdb', () => ({ default: Promise.resolve(library) }));
const lastfmRead = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock('../components/album-art/provider/metainfo', () => ({
  hasLastfmKey: () => true,
  lastfmRead,
}));
vi.mock('../api/node-mp3stream/index.js', async importOriginal => ({
  ...(await importOriginal<object>()),
  getServer: async () => 'https://music.example',
  getJwt: async () => 'jwt',
  refreshAccessToken: async () => undefined,
}));

const { createHost, toPluginTrack } = await import('./host');
const { PluginService } = await import('../services/plugin-service');
const { playerService } = await import('../services/player-service');
const { targetsService } = await import('../services/targets-service');

const track = (id: string, extra: Partial<Track> = {}) =>
  ({
    id,
    title: `Track ${id}`,
    credit: 'Guest',
    artists: [{ name: 'Guest' }],
    mbid: 'track-mbid-1',
    number: 2,
    disc: 1,
    duration: 180_000,
    type: 'flac',
    position: 0,
    source: { url: 'Artist/Album/02.flac' },
    artist: {
      name: 'Artist',
      escapedName: 'Artist',
      letter: { escapedLetter: 'A' },
    },
    album: {
      name: 'Album',
      year: '2001',
      mbid: 'mbid-1',
      credit: 'Artist',
      escapedName: 'Album',
      artist: {
        name: 'Artist',
        escapedName: 'Artist',
        letter: { escapedLetter: 'A' },
      },
    },
    ...extra,
  }) as unknown as Track;

const entry = {
  plugin: {
    manifest: {
      id: 'demo',
      name: 'Demo',
      version: '1.0.0',
      description: 'A demo',
      jsmusicdb: '^4.6 || ^5.0',
      entry: 'index.js',
      contributes: {
        pages: [{ path: '/', title: 'Demo' }],
        homePanels: [{ id: 'panel', title: 'Panel' }],
        settings: [{ type: 'boolean', key: 'on', title: 'On', default: true }],
      },
    },
    enabled: true,
    installedAt: '2026-12-14T10:00:00.000Z',
    baseUrl: '/plugins/demo/1.0.0/',
  } satisfies ServerPlugin,
  base: 'https://music.example/plugins/demo/1.0.0/',
  status: 'loading' as const,
};

const service = () =>
  new PluginService({
    api: {
      server: async () => undefined,
      list: async () => null,
      install: vi.fn(),
      setEnabled: vi.fn(),
      remove: vi.fn(),
    },
  });

beforeEach(() => db.clear());

describe('toPluginTrack', () => {
  it('copies a track into a plain object', () => {
    expect(toPluginTrack(track('t1'))).toEqual({
      id: 't1',
      title: 'Track t1',
      artist: 'Guest',
      artists: ['Guest'],
      albumArtist: 'Artist',
      album: 'Album',
      year: 2001,
      number: 2,
      disc: 1,
      duration: 180,
      type: 'flac',
      file: 'Artist/Album/02.flac',
      mbid: 'mbid-1',
      trackMbid: 'track-mbid-1',
      path: '/letter/A/artist/Artist/album/Album?id=t1',
    });
  });
});

/** A host of the demo plugin, with these permissions. */
const demoHost = (permissions: string[] = [], plugins = service()) =>
  createHost(
    plugins,
    {
      ...entry,
      plugin: {
        ...entry.plugin,
        manifest: { ...entry.plugin.manifest, permissions },
      },
    },
    new AbortController().signal,
  );

describe('reading accounts and outside sources', () => {
  afterEach(() => vi.restoreAllMocks());

  it('gives user names only with the permission', async () => {
    db.set('lastfm-username', 'someone');
    db.set('sk', 'key');
    const without = await demoHost();
    await expect(without.accounts.user('lastfm')).rejects.toThrow(
      'accounts:read',
    );
    const host = await demoHost(['accounts:read']);
    expect(await host.accounts.user('lastfm')).toBe('someone');
    expect(await host.accounts.user('listenbrainz')).toBeUndefined();
  });

  it('asks Last.fm again when told to', async () => {
    const host = await demoHost();
    await host.lastfm.get('user.getTopArtists', { user: 'someone' });
    await host.lastfm.get(
      'user.getTopArtists',
      { user: 'someone' },
      { fresh: true },
    );
    const params = ['user.getTopArtists', { user: 'someone' }];
    expect(lastfmRead.mock.calls).toEqual([
      [...params, { fresh: false, spread: true }],
      [...params, { fresh: true, spread: true }],
    ]);
  });

  it('reads public ListenBrainz statistics, without the token', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('{"payload":{}}'))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const host = await demoHost();

    expect(
      await host.listenbrainz.get('/stats/user/a%2Fb/artists', {
        range: 'week',
      }),
    ).toEqual({ payload: {} });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(
      'https://api.listenbrainz.org/1/stats/user/a%2Fb/artists?range=week',
    );
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    expect(
      await host.listenbrainz.get('/stats/user/new/artists'),
    ).toBeUndefined();
  });

  it('refuses any other ListenBrainz path', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const host = await demoHost();
    for (const path of [
      '/validate-token',
      '/stats/user/../../validate-token',
      '/stats/user/name/artists?range=week',
      '/stats/user/name',
      '.evil.example/1/stats/user/name/artists',
      '@evil.example/1/stats/user/name/artists',
    ]) {
      await expect(host.listenbrainz.get(path)).rejects.toThrow();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('finds many artists, albums and tracks at once', async () => {
    const song = track('t1');
    const { album } = song;
    const artist = album!.artist;
    Object.assign(library, {
      getArtistByName: (name: string) =>
        name === 'artist' ? artist : undefined,
      getAlbumByArtistAndName: (_: unknown, name: string) =>
        name === 'album' ? album : undefined,
      matchTrack: ({ title }: { title: string }) =>
        title === 'song' ? song : undefined,
    });
    const host = await demoHost();
    const found = await host.library.match([
      { artist: 'artist' },
      { artist: 'nobody' },
      { artist: 'artist', album: 'album' },
      { artist: 'artist', album: 'nope' },
      { artist: 'artist', track: 'song' },
      { artist: 'artist', track: 'nope' },
    ]);
    expect(found).toEqual([
      expect.objectContaining({
        name: 'Artist',
        path: '/letter/A/artist/Artist',
      }),
      undefined,
      expect.objectContaining({ name: 'Album', artist: 'Artist' }),
      undefined,
      expect.objectContaining({ id: 't1', title: 'Track t1' }),
      undefined,
    ]);
    expect(await host.library.album('artist', 'nope')).toBeUndefined();
  });

  it('finds a track by an id saved before format 2, with its new id', async () => {
    const { MusicDBCore, trackIdFromV1 } =
      await import('@addasoft/musicdbcore');
    const oldId = btoa('Opeth|Blackwater Park|1|2|Bleak');
    const newId = (await trackIdFromV1(oldId))!;
    const song = track(newId);
    Object.assign(library, {
      getTrackById: (id: string) => (id === newId ? song : undefined),
      findTrackById: MusicDBCore.prototype.findTrackById,
    });
    const host = await demoHost();

    expect(await host.library.track(oldId)).toMatchObject({ id: newId });
    expect(await host.library.track(newId)).toMatchObject({ id: newId });
    expect(await host.library.track('ffffffffffffffff')).toBeUndefined();
  });
});

describe('createHost', () => {
  it('only takes what the manifest lists', async () => {
    const controller = new AbortController();
    const host = await createHost(service(), entry, controller.signal);

    expect(() => host.pages.define('/', { element: 'other-page' })).toThrow(
      'starts with "demo-"',
    );
    expect(() => host.pages.define('/nope', { element: 'demo-page' })).toThrow(
      'not in contributes.pages',
    );
    expect(() => host.homePanels.define('nope', () => {})).toThrow(
      'not in contributes.homePanels',
    );
    await expect(host.settings.set('nope', 1)).rejects.toThrow(
      'not in contributes.settings',
    );
  });

  it('passes on a new track once, and stops when the plugin stops', async () => {
    const controller = new AbortController();
    const host = await createHost(service(), entry, controller.signal);
    const changes: string[] = [];
    const states: string[] = [];
    host.player.on('track-change', ({ track }) => changes.push(track.id));
    host.player.on('playback-state', ({ state }) => states.push(state));

    const playing = track('t1', { isPlaying: true } as Partial<Track>);
    playerService.publishTrackChange({ track: playing });
    playerService.publishTrackUpdate({ track: playing });
    playerService.publishTrackChange({
      track: track('t1', { isPaused: true } as Partial<Track>),
    });
    controller.abort();
    playerService.publishTrackChange({ track: track('t2') });

    expect(changes).toEqual(['t1']);
    expect(states).toEqual(['playing', 'paused']);
  });

  it('gives the time of the audio, and passes a seek on', async () => {
    const controller = new AbortController();
    const host = await createHost(service(), entry, controller.signal);
    const player = new AbortController();
    const seeks: number[] = [];
    host.player.on('seek', ({ position }) => seeks.push(position));
    playerService.publishTrackUpdate({
      track: track('t1', { position: 2000 }),
    });
    expect(host.player.currentTime()).toBe(2);

    let time: number | undefined = 2.7;
    playerService.attachController(
      { currentTime: () => time } as never,
      player.signal,
    );
    expect(host.player.currentTime()).toBe(2.7);
    // no audio yet: the last position there was
    time = undefined;
    playerService.publishSeek(40);
    expect(seeks).toEqual([40]);
    expect(host.player.currentTime()).toBe(40);

    player.abort();
    controller.abort();
    playerService.publishSeek(50);
    expect(seeks).toEqual([40]);
  });

  it('says which device the music plays on, and when that changes', async () => {
    const controller = new AbortController();
    const host = await createHost(service(), entry, controller.signal);
    const changes: unknown[] = [];
    host.player.on('target-change', ({ target }) => changes.push(target));
    expect(host.player.target).toBeUndefined();

    const tv = {
      id: 'cast:tv',
      type: 'cast' as const,
      name: 'Living room',
      model: 'Google TV Streamer',
      available: true,
      capabilities: {
        play: true,
        pause: true,
        stop: true,
        seek: true,
        volume: false,
        mute: false,
      },
    };
    targetsService.handle({ type: 'target-added', target: tv });
    await targetsService.select('cast:tv');
    const living = { id: 'cast:tv', name: 'Living room', type: 'cast' };
    expect(host.player.target).toEqual(living);

    await targetsService.select(undefined);
    expect(host.player.target).toBeUndefined();
    controller.abort();
    await targetsService.select('cast:tv');
    expect(changes).toEqual([living, undefined]);
    await targetsService.select(undefined);
  });

  it('keeps each plugin in its own storage', async () => {
    const signal = new AbortController().signal;
    const demo = await createHost(service(), entry, signal);
    const other = await createHost(
      service(),
      {
        ...entry,
        plugin: {
          ...entry.plugin,
          manifest: { ...entry.plugin.manifest, id: 'other' },
        },
      },
      signal,
    );
    await demo.storage.set('key', 1);
    await other.storage.set('key', 2);

    expect(await demo.storage.get('key')).toBe(1);
    expect(await demo.storage.keys()).toEqual(['key']);
    await demo.storage.clear();
    expect(await other.storage.get('key')).toBe(2);
  });

  it('sends server requests only to the signed-in server', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}'));
    const host = await createHost(
      service(),
      entry,
      new AbortController().signal,
    );

    await host.server.fetch('/api/plugins');
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://music.example/api/plugins');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer jwt');
    await expect(host.server.fetch('https://evil.example/')).rejects.toThrow();
    await expect(host.server.fetch('//evil.example/')).rejects.toThrow();
    fetch.mockRestore();
  });

  it('gives a manifest copy and asset URLs', async () => {
    const host = await createHost(
      service(),
      entry,
      new AbortController().signal,
    );
    host.plugin.name = 'Changed';
    expect(entry.plugin.manifest.name).toBe('Demo');
    expect(host.assetUrl('icon.svg')).toBe(
      'https://music.example/plugins/demo/1.0.0/icon.svg',
    );
  });
});
