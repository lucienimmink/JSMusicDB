// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginManifest } from '../api/node-mp3stream/index.js';
import type { PluginAlbum, PluginArtist, PluginHost } from './api.js';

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
const lastfm = vi.hoisted(() => ({
  key: true,
  read: vi.fn(async (): Promise<Record<string, unknown>> => ({})),
}));
vi.mock('../components/album-art/provider/metainfo', () => ({
  hasLastfmKey: () => lastfm.key,
  lastfmRead: lastfm.read,
}));

const { PluginService } = await import('../services/plugin-service');
const { pluginContext } = await import('../services/contexts');
await import('../components/plugins/plugin-page-actions');

const manifest: PluginManifest = {
  id: 'about',
  name: 'About',
  version: '1.0.0',
  description: 'Tells about artists and albums',
  jsmusicdb: '^4.7 || ^5.0',
  entry: 'index.js',
  contributes: {
    artistActions: [{ id: 'bio', title: 'Biography' }],
    albumActions: [{ id: 'story', title: 'About this album' }],
  },
};

const artist: PluginArtist = {
  name: 'Band',
  albums: 2,
  mbid: 'artist-mbid',
  path: '/letter/B/artist/Band',
};
const album: PluginAlbum = {
  name: 'Record',
  artist: 'Band',
  year: 2001,
  tracks: 10,
  path: '/letter/B/artist/Band/album/Record',
};

/** A running plugin through the real host, with `activate` as its module. */
const load = async (activate: (host: PluginHost) => void) => {
  let host: PluginHost | undefined;
  const service = new PluginService({
    api: {
      server: async () => 'https://music.example',
      list: async () => ({
        canManage: false,
        plugins: [
          {
            manifest,
            enabled: true,
            installedAt: '2026-12-14T10:00:00.000Z',
            baseUrl: '/plugins/about/1.0.0/',
          },
        ],
      }),
      install: vi.fn(),
      setEnabled: vi.fn(),
      remove: vi.fn(),
    },
    whenIdle: work => work(),
    importModule: async () => ({
      activate: h => {
        host = h;
        activate(h);
      },
    }),
  });
  await service.refresh();
  await service.activateAll();
  return { service, host: host! };
};

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

afterEach(() => {
  db.clear();
  document.body.replaceChildren();
  lastfm.key = true;
  lastfm.read.mockReset();
});

describe('artist and album actions', () => {
  it('only takes ids in the manifest', async () => {
    const { host } = await load(() => {});
    expect(() => host.artistActions.define('nope', { run() {} })).toThrow(
      'not in contributes.artistActions',
    );
    expect(() => host.albumActions.setHidden('bio', true)).toThrow(
      'not in contributes.albumActions',
    );
  });

  it('lists the actions per page, without the hidden ones', async () => {
    const story = vi.fn();
    const { service, host } = await load(h => {
      h.artistActions.define('bio', { run() {} });
      h.albumActions.define('story', { run: story });
    });
    expect(service.pageActions('artistActions').map(a => a.item.id)).toEqual([
      'bio',
    ]);
    expect(service.pageActions('albumActions').map(a => a.item.id)).toEqual([
      'story',
    ]);
    host.artistActions.setHidden('bio', true);
    expect(service.pageActions('artistActions')).toEqual([]);
    const [about] = service.pageActions('albumActions');
    await about.item.action.run(album);
    expect(story).toHaveBeenCalledWith(album);
  });

  it('shows a button only when the plugin has something for the subject', async () => {
    const run = vi.fn();
    const asked: string[] = [];
    const { service } = await load(h => {
      h.artistActions.define('bio', {
        available: ({ name }) => {
          asked.push(name);
          return name === 'Band';
        },
        run,
      });
    });
    const root = document.createElement('div');
    new ContextProvider(root, {
      context: pluginContext,
      initialValue: service,
    });
    document.body.append(root);
    const element = document.createElement('plugin-page-actions');
    element.point = 'artistActions';
    element.subject = artist;
    root.append(element);
    await settle();
    await element.updateComplete;

    const button = element.shadowRoot!.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Biography');
    expect(element.hasAttribute('has-actions')).toBe(true);
    button.click();
    await settle();
    expect(run).toHaveBeenCalledWith(artist);

    element.subject = { ...artist, name: 'Other' };
    await element.updateComplete;
    await settle();
    await element.updateComplete;
    expect(asked).toEqual(['Band', 'Other']);
    expect(element.shadowRoot!.querySelector('button')).toBeNull();
    expect(element.hasAttribute('has-actions')).toBe(false);
  });
});

describe('host.dialog', () => {
  it('opens the app dialog with the plugin content, and closes it', async () => {
    const { host } = await load(() => {});
    const rendered = vi.fn((container: HTMLElement) => {
      container.textContent = 'Hello';
    });
    const dialog = host.dialog.open({
      title: 'Band',
      render: rendered,
      lang: 'en',
    });
    await settle();
    const element = document.querySelector('plugin-dialog')!;
    await element.updateComplete;
    await settle();
    expect(element.heading).toBe('Band');
    expect(element.content.textContent).toBe('Hello');
    expect(element.content.lang).toBe('en');

    dialog.close();
    expect(dialog.signal.aborted).toBe(true);
    expect(document.querySelector('plugin-dialog')).toBeNull();
  });

  it('closes when the plugin stops, and when another opens', async () => {
    const { service, host } = await load(() => {});
    const first = host.dialog.open({ title: 'One', render() {} });
    const second = host.dialog.open({ title: 'Two', render() {} });
    expect(first.signal.aborted).toBe(true);
    expect(document.querySelectorAll('plugin-dialog')).toHaveLength(1);

    await service.deactivate('about');
    expect(second.signal.aborted).toBe(true);
    expect(document.querySelector('plugin-dialog')).toBeNull();
  });
});

describe('host.lastfm', () => {
  it('reads with the app key and hands out a copy', async () => {
    const shared = { artist: { name: 'Band', bio: { summary: 'Hi' } } };
    lastfm.read.mockResolvedValue(shared);
    const { host } = await load(() => {});

    expect(host.lastfm.available).toBe(true);
    const answer = await host.lastfm.get('artist.getInfo', {
      artist: 'Band',
      api_key: 'stolen',
      sk: 'session',
    });
    expect(lastfm.read).toHaveBeenCalledWith(
      'artist.getInfo',
      { artist: 'Band' },
      { fresh: false, spread: true },
    );
    expect(answer).toEqual(shared);
    (answer.artist as { name: string }).name = 'Changed';
    expect(shared.artist.name).toBe('Band');
  });

  it('only reads', async () => {
    const { host } = await load(() => {});
    await expect(host.lastfm.get('track.scrobble')).rejects.toThrow(
      'only reads',
    );
    await expect(host.lastfm.get('track.love')).rejects.toThrow('only reads');
  });

  it('throws on a Last.fm error, and without a key', async () => {
    lastfm.read.mockResolvedValue({ error: 6, message: 'Artist not found' });
    const { host } = await load(() => {});
    await expect(host.lastfm.get('artist.getinfo')).rejects.toThrow(
      'Artist not found',
    );
    lastfm.key = false;
    expect(host.lastfm.available).toBe(false);
    await expect(host.lastfm.get('artist.getinfo')).rejects.toThrow(
      'no Last.fm key',
    );
  });
});

describe('host.language and host.sanitize', () => {
  it('gives the app language and cleans HTML', async () => {
    document.documentElement.lang = 'en-GB';
    const { host } = await load(() => {});
    expect(host.language).toBe('en');
    expect(host.sanitize('<p onclick="x()">Hi<script>x()</script></p>')).toBe(
      '<p>Hi</p>',
    );
  });
});

describe('sources and queue providers', () => {
  it('need their permission, and are listed with a key', async () => {
    const source = { title: 'Own art', find: () => undefined };
    const { host } = await load(() => {});
    expect(() => host.artSources.define('own', source)).toThrow(
      'art:provide is not in the permissions',
    );

    manifest.permissions = ['art:provide', 'releases:provide', 'queue:provide'];
    try {
      const provider = { title: 'Similar', next: () => ({ tracks: [] }) };
      const { service, host: allowed } = await load(h => {
        h.artSources.define('own', source);
        h.releaseSources.define('fresh', { title: 'Fresh', read: () => [] });
        h.queueProviders.define('similar', provider);
      });
      expect(service.artSources()[0].item).toEqual({
        key: 'about/own',
        title: 'Own art',
        source,
      });
      expect(service.releaseSources()[0].item.key).toBe('about/fresh');
      expect(service.queueProviders()[0].item.key).toBe('about/similar');
      expect(() => allowed.queueProviders.define('No', provider)).toThrow(
        'lowercase',
      );
      expect(() =>
        allowed.queueProviders.define('no', { title: 'No' } as never),
      ).toThrow('takes { title, next() }');
      await expect(
        allowed.player.playTracks(['a'], { continueWith: 'nope' }),
      ).rejects.toThrow('not one of its queueProviders');
      await service.deactivate('about');
      expect(service.artSources()).toEqual([]);
    } finally {
      delete manifest.permissions;
    }
  });
});
