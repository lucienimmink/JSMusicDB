// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginHost, PluginPlaylistSource } from '../../plugins/api.js';
import type { Playlist } from '../../utils/player';

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  del: async () => {},
  delMany: async () => {},
  keys: async () => [],
}));
/* a collection of two tracks; 'c' is the track of a format 1 id */
const ids = vi.hoisted(() => ({ c: '' }));
vi.mock('../musicdb', async () => {
  const { MusicDBCore } = await import('@addasoft/musicdbcore');
  const { findTrackById, findTracksByIds } = MusicDBCore.prototype;
  return {
    default: Promise.resolve({
      getTrackById: (id: string) =>
        ['a', 'b', ids.c].includes(id)
          ? { id, title: id.toUpperCase() }
          : undefined,
      findTrackById,
      findTracksByIds,
    }),
  };
});

const { PluginService } = await import('../../services/plugin-service');
await import('./plugin-playlist-source');

type Activate = (host: PluginHost) => void;

const plugin = (id: string) => ({
  manifest: {
    id,
    name: id,
    version: '1.0.0',
    description: '',
    jsmusicdb: '^4.7 || ^5.0',
    entry: 'index.js',
    contributes: {
      playlistSources: [{ id: 'paste', title: 'Paste a playlist' }],
    },
  },
  enabled: true,
  installedAt: '2026-12-14T10:00:00.000Z',
  baseUrl: `/plugins/${id}/1.0.0/`,
});

/** The plugin service over these plugins, through the real host. */
const start = async (plugins: Record<string, Activate>) => {
  const service = new PluginService({
    api: {
      server: async () => 'https://music.example',
      list: async () => ({
        canManage: true,
        plugins: Object.keys(plugins).map(plugin),
      }),
      install: vi.fn(),
      setEnabled: vi.fn(),
      remove: vi.fn(),
    },
    whenIdle: () => {},
    importModule: async url => ({
      activate: plugins[/plugins\/([^/]+)/.exec(url)![1]],
    }),
  });
  await service.refresh();
  await service.activateAll();
  return service;
};

/** The element, drawing the first source of `service`. */
const draw = async (service: Awaited<ReturnType<typeof start>>) => {
  const element = document.createElement('plugin-playlist-source');
  const shown: (Playlist | null)[] = [];
  element.onShow = playlist => shown.push(playlist);
  element.source = service.playlistSources()[0]?.item;
  document.body.append(element);
  await element.updateComplete;
  await new Promise(resolve => setTimeout(resolve));
  await element.updateComplete;
  return { element, shown, text: () => element.shadowRoot!.textContent };
};

describe('playlistSources', () => {
  it('shows play counts, and what follows is up to the plugin', async () => {
    let max = 0;
    const service = await start({
      charts: host =>
        host.playlistSources.define('paste', async (_, source) => {
          ({ max } = source);
          await source.show({
            name: 'Top',
            tracks: ['b', 'a'],
            plays: { b: 12, a: 3 },
            continueWith: 'top',
          });
        }),
    });
    const { shown } = await draw(service);
    await vi.waitFor(() => expect(shown).toHaveLength(1));
    expect(shown[0]).toMatchObject({
      type: 'playlist',
      playcounts: { b: 12, a: 3 },
      provider: 'charts/top',
    });
    expect(max).toBeGreaterThan(0);
  });

  afterEach(() => {
    document.body.replaceChildren();
    db.clear();
    vi.restoreAllMocks();
  });

  it('lists a source under its plugin and id, until it is hidden', async () => {
    let host: PluginHost | undefined;
    const service = await start({
      paster: h => {
        host = h;
        h.playlistSources.define('paste', () => {});
      },
    });
    expect(service.playlistSources().map(({ item }) => item)).toEqual([
      expect.objectContaining({
        key: 'paster.paste',
        title: 'Paste a playlist',
      }),
    ]);
    host!.playlistSources.setHidden('paste', true);
    expect(service.playlistSources()).toEqual([]);
    host!.playlistSources.setHidden('paste', false);
    expect(service.playlistSources()).toHaveLength(1);
  });

  it('only takes a source that is in the manifest', async () => {
    let error: unknown;
    await start({
      paster: host => {
        try {
          host.playlistSources.define('other', () => {});
        } catch (thrown) {
          error = thrown;
        }
      },
    });
    expect(String(error)).toContain('not in contributes.playlistSources');
  });

  it('draws the source, and shows the tracks it found as a playlist', async () => {
    let source: PluginPlaylistSource | undefined;
    const service = await start({
      paster: host =>
        host.playlistSources.define('paste', (container, given) => {
          source = given;
          container.append('Paste here');
        }),
    });
    const { shown, text } = await draw(service);
    expect(text()).toContain('Paste here');
    const found = await source!.show({
      name: 'Mine',
      tracks: ['b', 'nope', 'a'],
    });
    expect(found).toBe(2);
    expect(shown).toEqual([
      {
        name: 'Mine',
        type: 'playlist',
        tracks: [
          { id: 'b', title: 'B' },
          { id: 'a', title: 'A' },
        ],
      },
    ]);
  });

  it('stops the source when it goes, and shows nothing from it after', async () => {
    let source: PluginPlaylistSource | undefined;
    const service = await start({
      paster: host =>
        host.playlistSources.define('paste', (_container, given) => {
          source = given;
        }),
    });
    const { element, shown } = await draw(service);
    element.remove();
    expect(source!.signal.aborted).toBe(true);
    expect(await source!.show({ name: 'Late', tracks: ['a'] })).toBe(1);
    expect(shown).toEqual([]);
  });

  it('finds tracks by ids saved before format 2, in their order', async () => {
    const { trackIdFromV1 } = await import('@addasoft/musicdbcore');
    const oldId = btoa('Opeth|Blackwater Park|1|2|Bleak');
    ids.c = (await trackIdFromV1(oldId))!;
    let source: PluginPlaylistSource | undefined;
    const service = await start({
      paster: host =>
        host.playlistSources.define('paste', (_container, given) => {
          source = given;
        }),
    });
    const { shown } = await draw(service);
    expect(await source!.show({ name: 'Old', tracks: ['b', oldId, 'a'] })).toBe(
      3,
    );
    expect(shown[0]!.tracks.map(track => track.id)).toEqual(['b', ids.c, 'a']);
  });

  it('shows no playlist without a track in the collection', async () => {
    let source: PluginPlaylistSource | undefined;
    const service = await start({
      paster: host =>
        host.playlistSources.define('paste', (_container, given) => {
          source = given;
        }),
    });
    const { shown } = await draw(service);
    expect(await source!.show({ name: 'None', tracks: ['nope'] })).toBe(0);
    expect(shown).toEqual([null]);
  });

  it('says so when the plugin fails to draw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const service = await start({
      paster: host =>
        host.playlistSources.define('paste', () => {
          throw new Error('no');
        }),
    });
    const { text } = await draw(service);
    expect(text()?.trim()).toBe('Paste a playlist could not be shown.');
  });
});
