import { expect, it, vi } from 'vitest';
import type { PluginReleaseSource } from '../plugins/api.js';

vi.mock('../components/musicdb', () => ({
  default: Promise.resolve({
    getArtistByName: (name: string) =>
      name === 'Sirenia' ? { escapedName: 'sirenia' } : undefined,
  }),
}));
vi.mock('./settings', () => ({ getSettingByName: async () => '' }));
vi.mock('./node-mp3stream', () => ({ getJwt: vi.fn(), getServer: vi.fn() }));

const { loadReleases, watchReleaseSources } = await import('./releases');

const plugins = (...sources: PluginReleaseSource[]) => {
  const listeners: (() => void)[] = [];
  return {
    sources,
    releaseSources: () => sources.map(source => ({ item: { source } })),
    on: (_type: string, listener: () => void) => listeners.push(listener),
    change: () => listeners.forEach(listener => listener()),
  };
};
type Plugins = NonNullable<Parameters<typeof loadReleases>[0]>;

it('shows the releases of plugins by artists in the collection, once', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const read = vi.fn(async () => [
    { artist: 'Sirenia', album: 'New', link: 'https://example.com/1' },
    { artist: 'Sirenia', album: 'new', link: 'https://example.com/2' },
    { artist: 'Sirenia', album: 'Other', link: 'javascript:alert(1)' },
    { artist: 'Unknown', album: 'New' },
  ]);
  const broken = { title: 'Broken', read: () => Promise.reject(new Error()) };
  const all = plugins(broken, { title: 'Good', read }) as unknown as Plugins;
  const expected = [
    {
      artist: 'Sirenia',
      artistKey: 'sirenia',
      album: 'New',
      link: 'https://example.com/1',
      isHires: false,
    },
    expect.objectContaining({ album: 'Other', link: undefined }),
  ];
  expect(await loadReleases(all)).toEqual(expected);
  await loadReleases(all);
  expect(read).toHaveBeenCalledTimes(1);
});

it('tells only when the sources change', () => {
  const all = plugins();
  const update = vi.fn();
  watchReleaseSources(
    all as unknown as Plugins,
    new AbortController().signal,
    update,
  );
  all.change();
  expect(update).not.toHaveBeenCalled();
  all.sources.push({ title: 'New', read: () => [] });
  all.change();
  all.change();
  expect(update).toHaveBeenCalledTimes(1);
});
