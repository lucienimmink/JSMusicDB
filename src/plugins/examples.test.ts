// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginManifest } from '../api/node-mp3stream/index.js';
import type { PluginModule } from './api.js';
import starter from '../../examples/plugins/starter/plugin.json';
import webhookScrobbler from '../../examples/plugins/webhook-scrobbler/plugin.json';

const MANIFESTS: Record<string, unknown> = {
  starter,
  'webhook-scrobbler': webhookScrobbler,
};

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

const { PluginService } = await import('../services/plugin-service');
const { playerService } = await import('../services/player-service');

const SERVER = 'https://music.example';

/** Loads an example from examples/plugins through the real host. */
const load = async (folder: string) => {
  const manifest = MANIFESTS[folder] as PluginManifest;
  const service = new PluginService({
    api: {
      server: async () => SERVER,
      list: async () => ({
        canManage: false,
        plugins: [
          {
            manifest,
            enabled: true,
            installedAt: '2026-12-14T10:00:00.000Z',
            baseUrl: `/plugins/${manifest.id}/${manifest.version}/`,
          },
        ],
      }),
      install: vi.fn(),
      setEnabled: vi.fn(),
      remove: vi.fn(),
    },
    whenIdle: work => work(),
    importModule: async () =>
      (await import(
        `../../examples/plugins/${folder}/index.js`
      )) as PluginModule,
  });
  await service.refresh();
  await service.activateAll();
  return { service, entry: service.entry(manifest.id)! };
};

const track = {
  id: 't1',
  title: 'Song',
  trackArtist: 'Band',
  number: 1,
  disc: 1,
  duration: 200_000,
  type: 'mp3',
  isPlaying: true,
  source: { url: 'Band/Album/01.mp3' },
  artist: { name: 'Band', escapedName: 'Band', letter: { escapedLetter: 'B' } },
  album: {
    name: 'Album',
    escapedName: 'Album',
    artist: {
      name: 'Band',
      escapedName: 'Band',
      letter: { escapedLetter: 'B' },
    },
  },
};

afterEach(() => {
  db.clear();
  vi.unstubAllGlobals();
});

describe('example plugins', () => {
  it('starter adds a page, a home panel and a Now playing button', async () => {
    const { service, entry } = await load('starter');
    expect(entry.status).toBe('active');

    const page = await service.page('starter', '/');
    expect(page).toMatchObject({ page: { element: 'starter-page' } });
    expect(customElements.get('starter-page')).toBeDefined();

    const [panel] = service.homePanels();
    const container = document.createElement('div');
    await panel.item.render(container, new AbortController().signal);

    const [action] = service.nowPlayingActions();
    const { toPluginTrack } = await import('./host');
    await action.item.action.run(toPluginTrack(track as never));
    expect(db.get('starter\u0000remembered')).toEqual([
      expect.objectContaining({ id: 't1', title: 'Song' }),
    ]);
  });

  it('webhook scrobbler posts a scrobble to its URL', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    const { service, entry } = await load('webhook-scrobbler');
    expect(entry.status).toBe('active');

    // nothing is sent until there is a URL
    playerService.publishScrobble(track as never, false, 1765700000);
    expect(fetch).not.toHaveBeenCalled();

    await service.setSetting(
      'webhook-scrobbler',
      'url',
      'https://hooks.example/scrobble',
    );
    playerService.publishScrobble(track as never, true, 1765700000);

    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://hooks.example/scrobble');
    expect(JSON.parse(init.body as string)).toMatchObject({
      event: 'scrobble',
      loved: true,
      listenedAt: 1765700000,
      track: { id: 't1', title: 'Song', artist: 'Band' },
    });
  });
});
