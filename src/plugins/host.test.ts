// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
vi.mock('../components/musicdb', () => ({ default: Promise.resolve({}) }));
vi.mock('../api/node-mp3stream/index.js', async importOriginal => ({
  ...(await importOriginal<object>()),
  getServer: async () => 'https://music.example',
  getJwt: async () => 'jwt',
  refreshAccessToken: async () => undefined,
}));

const { createHost, toPluginTrack } = await import('./host');
const { PluginService } = await import('../services/plugin-service');
const { playerService } = await import('../services/player-service');

const track = (id: string, extra: Partial<Track> = {}) =>
  ({
    id,
    title: `Track ${id}`,
    trackArtist: 'Guest',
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
      escapedName: 'Album',
      artist: {
        name: 'Artist',
        albumArtist: 'Artist',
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
      jsmusicdb: '^4.6',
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
      albumArtist: 'Artist',
      album: 'Album',
      year: 2001,
      number: 2,
      disc: 1,
      duration: 180,
      type: 'flac',
      file: 'Artist/Album/02.flac',
      mbid: 'mbid-1',
      path: '/letter/A/artist/Artist/album/Album?id=t1',
    });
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
