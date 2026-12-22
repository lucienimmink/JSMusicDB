// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginManifest } from '../api/node-mp3stream/index.js';
import type { PluginHost, PluginScrobble } from './api.js';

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
const linked = vi.hoisted(() => ({ lastfm: true, listenbrainz: false }));
vi.mock('../utils/accounts', () => ({
  linkedAccounts: async () => ({ ...linked }),
}));

const { PluginService } = await import('../services/plugin-service');
const { sessionService } = await import('../services/session-service');

const manifest = (id: string): PluginManifest => ({
  id,
  name: id,
  version: '1.0.0',
  description: 'Holds scrobbles back',
  jsmusicdb: '^4.7 || ^5.0',
  entry: 'index.js',
  contributes: {
    settings: [
      { type: 'boolean', key: 'lastfm', title: 'Last.fm', default: true },
    ],
    settingsPages: [{ id: 'saved', title: 'Saved scrobbles' }],
  },
});

/** Running plugins through the real host. */
const load = async (activate: Record<string, (host: PluginHost) => void>) => {
  const hosts: Record<string, PluginHost> = {};
  const service = new PluginService({
    api: {
      server: async () => 'https://music.example',
      list: async () => ({
        canManage: false,
        plugins: Object.keys(activate).map(id => ({
          manifest: manifest(id),
          enabled: true,
          installedAt: '2026-12-14T10:00:00.000Z',
          baseUrl: `/plugins/${id}/1.0.0/`,
        })),
      }),
      install: vi.fn(),
      setEnabled: vi.fn(),
      remove: vi.fn(),
    },
    whenIdle: work => work(),
    importModule: async url => {
      const id = /\/plugins\/([^/]+)\//.exec(url)![1];
      return {
        activate: host => {
          hosts[id] = host;
          activate[id](host);
        },
      };
    },
  });
  await service.refresh();
  await service.activateAll();
  return { service, hosts };
};

const scrobble: PluginScrobble = {
  track: {
    id: 't',
    title: 'Song',
    artist: 'Band',
    artists: ['Band'],
    albumArtist: 'Band',
    album: 'Album',
    number: 1,
    disc: 1,
    duration: 200,
    type: 'mp3',
    file: 'a.mp3',
    path: '/x',
  },
  scrobbledAt: 1765700000,
};

afterEach(() => {
  db.clear();
  linked.lastfm = true;
  linked.listenbrainz = false;
});

describe('host.scrobbling', () => {
  it('asks the plugin which linked services to hold back, and hands it over', async () => {
    const hold = vi.fn();
    const { service } = await load({
      manual: host =>
        host.scrobbling.holdBack({
          services: () => ['lastfm', 'listenbrainz'],
          hold,
        }),
    });
    expect(service.heldServices(scrobble, ['lastfm'])).toEqual(['lastfm']);
    await service.hold(scrobble, ['lastfm']);
    expect(hold).toHaveBeenCalledWith(scrobble, ['lastfm']);
  });

  it('holds nothing back once the plugin stops, or when it throws', async () => {
    const { service } = await load({
      manual: host =>
        host.scrobbling.holdBack({
          services: () => {
            throw new Error('broken');
          },
          hold: vi.fn(),
        }),
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(service.heldServices(scrobble, ['lastfm'])).toEqual([]);
    await service.deactivate('manual');
    await expect(service.hold(scrobble, ['lastfm'])).rejects.toThrow(
      'No plugin holds',
    );
  });

  it('lets only one plugin hold scrobbles back', async () => {
    const holder = { services: () => [], hold: vi.fn() };
    const failed: unknown[] = [];
    await load({
      first: host => host.scrobbling.holdBack(holder),
      second: host => {
        try {
          host.scrobbling.holdBack(holder);
        } catch (error) {
          failed.push(error);
        }
      },
    });
    expect(String(failed[0])).toContain('first holds scrobbles back');
  });
});

describe('host.accounts', () => {
  it('says which accounts are linked, and follows changes', async () => {
    const { hosts } = await load({ manual: () => {} });
    const host = hosts.manual;
    expect([host.accounts.lastfm, host.accounts.listenbrainz]).toEqual([
      true,
      false,
    ]);
    const seen: boolean[] = [];
    host.on('account-change', () => seen.push(host.accounts.listenbrainz));
    linked.listenbrainz = true;
    sessionService.changed('listenbrainz');
    await new Promise(resolve => setTimeout(resolve, 0));
    // the change is known before the plugin hears of it
    expect(seen).toEqual([true]);
  });
});

describe('host.settings.setHidden and host.settingsPages', () => {
  it('hides a settings row and lists the settings page with its subtitle', async () => {
    const { service, hosts } = await load({
      manual: host => {
        host.settings.setHidden('lastfm', true);
        host.settingsPages.define('saved', { element: 'manual-saved' });
        host.settingsPages.setSubtitle('saved', '3 for Last.fm');
      },
    });
    expect(service.settingHidden('manual', 'lastfm')).toBe(true);
    expect(service.settingsPages('manual')).toEqual([
      {
        id: 'saved',
        title: 'Saved scrobbles',
        subtitle: '3 for Last.fm',
        page: { element: 'manual-saved' },
      },
    ]);
    const host = hosts.manual;
    expect(() => host.settings.setHidden('nope', true)).toThrow(
      'not in contributes.settings',
    );
    expect(() =>
      host.settingsPages.define('saved', { element: 'other-page' }),
    ).toThrow('starts with "manual-"');
    expect(() => host.settingsPages.setSubtitle('nope', '')).toThrow(
      'not in contributes.settingsPages',
    );
  });
});

describe('host.lastfm.scrobble and host.listenbrainz.submit', () => {
  it('takes no more than one call can carry', async () => {
    const { hosts } = await load({ manual: () => {} });
    const many = (count: number) =>
      Array.from({ length: count }, () => ({
        artist: 'a',
        track: 't',
        timestamp: 1,
        listenedAt: 1,
      }));
    await expect(hosts.manual.lastfm.scrobble(many(51))).rejects.toThrow(
      'At most 50',
    );
    await expect(hosts.manual.listenbrainz.submit(many(1001))).rejects.toThrow(
      'At most 1000',
    );
  });
});
