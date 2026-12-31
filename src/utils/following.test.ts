import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PluginQueueProvider } from '../plugins/api.js';
import type { Playlist } from './player';

const settings = vi.hoisted(() => ({ continues: true, continuesWith: '' }));
const next = vi.hoisted(() => vi.fn());
vi.mock('./settings', () => ({
  getSettingByName: async (name: 'continues' | 'continuesWith') =>
    settings[name],
  getPlaylistSize: async () => 50,
}));
vi.mock('./player', () => ({ getNextPlaylist: next }));
vi.mock('../plugins/convert.js', () => ({
  toPluginTrack: ({ id }: { id: string }) => ({ id }),
}));
vi.mock('../components/musicdb', () => ({
  default: Promise.resolve({
    findTracksByIds: async (ids: string[]) =>
      ids.filter(id => id !== 'unknown').map(id => ({ id })),
  }),
}));

const { getFollowing, isFollowed } = await import('./following');

const playlist = (type: string, more: Partial<Playlist> = {}) =>
  ({ name: 'Now', type, tracks: [{ id: 'a' }], ...more }) as Playlist;
const plugins = (
  answer: PluginQueueProvider['next'],
  key = 'radio/similar',
) => ({
  queueProviders: () => [
    {
      item: {
        key,
        title: 'Similar',
        provider: { title: 'Similar', next: answer },
      },
    },
  ],
});
type Plugins = Parameters<typeof getFollowing>[1];
const as = (value: unknown) => value as Plugins;

beforeEach(() => {
  Object.assign(settings, { continues: true, continuesWith: '' });
  next.mockReset().mockResolvedValue({ name: 'More', tracks: [{ id: 'z' }] });
});

describe('what follows a playlist', () => {
  it('is more of the same without a chosen plugin', async () => {
    const own = vi.fn();
    expect(await getFollowing(playlist('album'), as(plugins(own)))).toEqual({
      name: 'More',
      tracks: [{ id: 'z' }],
    });
    expect(own).not.toHaveBeenCalled();
    expect(await isFollowed(playlist('playlist'), as(plugins(own)))).toBe(
      false,
    );
  });

  it('comes from the plugin the user chose, for other playlists too', async () => {
    settings.continuesWith = 'radio/similar';
    const own = vi.fn(async () => ({ tracks: ['b', 'unknown', 'c'] }));
    const with_ = as(plugins(own));
    expect(await isFollowed(playlist('playlist'), with_)).toBe(true);
    expect(await getFollowing(playlist('playlist'), with_)).toEqual({
      name: 'Similar',
      tracks: [{ id: 'b' }, { id: 'c' }],
      index: 0,
      type: 'playlist',
    });
    expect(own).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Now', tracks: [{ id: 'a' }], max: 50 }),
    );
  });

  it("keeps to the playlist's own provider", async () => {
    const with_ = as(plugins(async () => ({ tracks: ['b'] })));
    const radio = playlist('playlist', { provider: 'radio/similar' });
    expect(await isFollowed(radio, with_)).toBe(true);
    expect((await getFollowing(radio, with_)).provider).toBe('radio/similar');
  });

  it('is more of the same when the plugin fails or has nothing', async () => {
    settings.continuesWith = 'radio/similar';
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const with_ = as(plugins(async () => ({ tracks: ['unknown'] })));
    expect((await getFollowing(playlist('album'), with_)).name).toBe('More');
    await expect(getFollowing(playlist('playlist'), with_)).rejects.toThrow(
      'has no tracks',
    );
  });

  it('is nothing for dropped files, or when it is turned off', async () => {
    settings.continuesWith = 'radio/similar';
    const with_ = as(plugins(vi.fn()));
    expect(await isFollowed(playlist('dropped'), with_)).toBe(false);
    settings.continues = false;
    expect(await isFollowed(playlist('album'), with_)).toBe(false);
  });
});
