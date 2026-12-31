import { beforeEach, expect, it, vi } from 'vitest';
import type { PluginArtSource } from '../../plugins/api.js';

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  del: async (key: string) => void db.delete(key),
}));

const query = { artist: 'Band', album: 'Record' };
const service = (sources: PluginArtSource[], loading = false) => {
  const listeners: (() => void)[] = [];
  const state = { loading };
  return {
    state,
    sources,
    listed: true,
    list: () => [{ plugin: { manifest: { id: 'art' } } }],
    toLoad: () => state.loading,
    artSources: () =>
      sources.map(source => ({ item: { title: source.title, source } })),
    on: (_type: string, listener: () => void) => listeners.push(listener),
    change: () => listeners.forEach(listener => listener()),
  };
};

beforeEach(() => {
  db.clear();
  vi.resetModules();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
const load = () => import('./plugin-art');
type Service = Parameters<
  Awaited<ReturnType<typeof load>>['connectPluginArt']
>[0];

it('takes the first plugin that has art, past those that fail', async () => {
  const { connectPluginArt, findPluginArt } = await load();
  const find = vi.fn(async () => 'https://art.example/1.jpg');
  connectPluginArt(
    service([
      { title: 'Broken', find: () => Promise.reject(new Error('no')) },
      { title: 'Unsafe', find: () => 'http://art.example/1.jpg' },
      { title: 'Good', find },
    ]) as unknown as Service,
  );
  expect(await findPluginArt(query)).toBe('https://art.example/1.jpg');
  expect(find).toHaveBeenCalledWith(expect.objectContaining(query));
  // the one that did not load is not given again
  expect(
    await findPluginArt(query, { avoid: 'https://art.example/1.jpg' }),
  ).toBe('');
});

it('marks art that shows from its own address, and fills in its size', async () => {
  const { connectPluginArt, findPluginArt } = await load();
  const { cloudinaryImageUrl } = await import('./provider/cloudinary');
  const { isDirectUrl } = await import('./direct-art');
  connectPluginArt(
    service([
      {
        title: 'Own',
        find: () => ({ url: 'https://art.example/{size}/1.jpg', direct: true }),
      },
    ]) as unknown as Service,
  );
  const kept = await findPluginArt(query);
  expect(kept).toBe('direct:https://art.example/{size}/1.jpg');
  const shown = cloudinaryImageUrl(kept, 'https://cloud.example', 300, true);
  expect(shown).toBe('https://art.example/400/1.jpg');
  expect(isDirectUrl(shown)).toBe(true);
});

it('waits for the plugins only when one gave art before', async () => {
  const { findPluginArt } = await load();
  expect(await findPluginArt(query)).toBe('');

  vi.resetModules();
  db.set('has-art-source', true);
  const again = await load();
  const plugins = service([], true);
  again.connectPluginArt(plugins as unknown as Service);
  const found = again.findPluginArt(query);
  plugins.sources.push({ title: 'Own', find: () => 'https://art.example/2' });
  plugins.state.loading = false;
  plugins.change();
  expect(await found).toBe('https://art.example/2');

  // turned off: no waiting the next time
  plugins.sources.length = 0;
  plugins.change();
  await vi.waitFor(() => expect(db.has('has-art-source')).toBe(false));
});
