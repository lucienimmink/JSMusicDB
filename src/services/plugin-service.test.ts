import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  PluginList,
  PluginManifest,
  ServerPlugin,
} from '../api/node-mp3stream/index.js';
import type { PluginHost, PluginModule } from '../plugins/api.js';

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => async () => {},
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
}));

const { PluginService, matchPage, parsePluginRoute, pluginRoute } =
  await import('./plugin-service');
const { pageAddress } = await import('./plugins/routes');
type Service = InstanceType<typeof PluginService>;

const SERVER = 'https://music.example';

const manifest = (
  id: string,
  extra: Partial<PluginManifest> = {},
): PluginManifest => ({
  id,
  name: id,
  version: '1.0.0',
  description: `The ${id} plugin`,
  jsmusicdb: '^4.6 || ^5.0',
  entry: 'index.js',
  ...extra,
});

const plugin = (
  id: string,
  extra: Partial<PluginManifest> = {},
  enabled = true,
): ServerPlugin => {
  const m = manifest(id, extra);
  return {
    manifest: m,
    enabled,
    installedAt: '2026-12-14T10:00:00.000Z',
    baseUrl: `/plugins/${id}/${m.version}/`,
  };
};

/** A service over a fake server list, modules and hosts. */
const setup = (plugins: ServerPlugin[] = []) => {
  let list: PluginList | null = { canManage: true, plugins };
  const modules = new Map<string, PluginModule>();
  const imported: string[] = [];
  const api = {
    server: vi.fn(async (): Promise<string | undefined> => SERVER),
    list: vi.fn(async (): Promise<PluginList | null> => list),
    install: vi.fn(),
    setEnabled: vi.fn(async () => ({})),
    remove: vi.fn(async () => {}),
  };
  const service: Service = new PluginService({
    api,
    whenIdle: work => work(),
    timeout: 50,
    importModule: async url => {
      imported.push(url);
      const id = /\/plugins\/([^/]+)\//.exec(url)?.[1] ?? '';
      const module = modules.get(id);
      if (!module) throw new Error(`no module at ${url}`);
      return module;
    },
    createHost: async (svc, entry, signal) =>
      ({
        signal,
        pages: {
          define: (path: string, page: unknown) => {
            svc
              .registry(entry.plugin.manifest.id, signal)
              ?.pages.set(path, page as never);
            svc.contributionsChanged();
          },
        },
        homePanels: {
          define: (id: string, render: unknown) => {
            svc
              .registry(entry.plugin.manifest.id, signal)
              ?.panels.set(id, { render: render as never });
            svc.contributionsChanged();
          },
        },
      }) as unknown as PluginHost,
  });
  return {
    service,
    api,
    modules,
    imported,
    setList: (next: PluginList | null) => (list = next),
  };
};

const settled = async (service: Service) => {
  await service.refresh();
  await service.activateAll();
};

beforeEach(() => db.clear());

describe('parsePluginRoute', () => {
  it('reads the plugin and page from a route', () => {
    expect(parsePluginRoute('/plugins/lyrics')).toEqual({
      id: 'lyrics',
      path: '/',
    });
    expect(parsePluginRoute('/plugins/lyrics/settings?x=1')).toEqual({
      id: 'lyrics',
      path: '/settings',
    });
    expect(parsePluginRoute('/letter/A')).toBeNull();
  });

  it('builds the route of a page', () => {
    expect(pluginRoute('lyrics', '/')).toBe('/plugins/lyrics');
    expect(pluginRoute('lyrics', '/big')).toBe('/plugins/lyrics/big');
  });
});

describe('matchPage', () => {
  const pages = [
    { path: '/{:period}?' },
    { path: '/saved' },
    { path: '/track/:id' },
  ];

  it('reads the params of a pattern', () => {
    expect(matchPage(pages, '/')).toEqual({ page: pages[0], params: {} });
    expect(matchPage(pages, '/month')).toEqual({
      page: pages[0],
      params: { period: 'month' },
    });
    expect(matchPage(pages, '/track/a%20b')?.params).toEqual({ id: 'a b' });
    expect(matchPage(pages, '/a/b')).toBeUndefined();
  });

  it('prefers the page with exactly the path, without params', () => {
    expect(matchPage(pages, '/saved')).toEqual({ page: pages[1] });
  });

  it('matches nothing with an invalid pattern', () => {
    expect(matchPage([{ path: '/{broken' }], '/broken')).toBeUndefined();
  });

  it('links to a page without its params', () => {
    expect(pageAddress('/')).toBe('/');
    expect(pageAddress('/saved')).toBe('/saved');
    expect(pageAddress('/{:period}?')).toBe('/');
    expect(pageAddress('/plays{/:year}?')).toBe('/plays');
    expect(pageAddress('/track/:id')).toBeUndefined();
  });
});

describe('PluginService', () => {
  it('lists the server plugins and loads those that may run', async () => {
    const { service, modules, imported } = setup([
      plugin('lyrics'),
      plugin('webhook', {}, false),
      plugin('future', { jsmusicdb: '^9' }),
    ]);
    const activate = vi.fn();
    modules.set('lyrics', { activate });

    await settled(service);

    expect(service.supported).toBe(true);
    expect(service.canManage).toBe(true);
    expect(service.entry('lyrics')?.status).toBe('active');
    expect(service.entry('webhook')?.status).toBe('off');
    expect(service.entry('future')?.status).toBe('incompatible');
    expect(activate).toHaveBeenCalledOnce();
    expect(imported).toEqual([`${SERVER}/plugins/lyrics/1.0.0/index.js`]);
  });

  it('treats a server without plugin support as having none', async () => {
    const { service, setList } = setup();
    setList(null);
    await settled(service);
    expect(service.supported).toBe(false);
    expect(service.list()).toEqual([]);
  });

  it('marks a plugin that throws as failed and keeps the others', async () => {
    const { service, modules } = setup([plugin('broken'), plugin('fine')]);
    modules.set('broken', {
      activate: () => {
        throw new Error('boom');
      },
    });
    modules.set('fine', { activate: vi.fn() });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await settled(service);

    expect(service.entry('broken')).toMatchObject({
      status: 'failed',
      error: 'boom',
    });
    expect(service.entry('fine')?.status).toBe('active');
  });

  it('gives up on an activate() that takes too long', async () => {
    const { service, modules } = setup([plugin('slow')]);
    modules.set('slow', { activate: () => new Promise(() => {}) });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await settled(service);

    expect(service.entry('slow')).toMatchObject({
      status: 'failed',
      error: 'activate() took too long',
    });
  });

  it('turns a plugin off on this device and on again', async () => {
    const { service, modules } = setup([plugin('lyrics')]);
    const deactivate = vi.fn();
    let signal: AbortSignal | undefined;
    modules.set('lyrics', {
      activate: host => void (signal = host.signal),
      deactivate,
    });
    await settled(service);

    await service.setOnThisDevice('lyrics', false);
    expect(service.entry('lyrics')?.status).toBe('device-off');
    expect(deactivate).toHaveBeenCalledOnce();
    expect(signal?.aborted).toBe(true);
    expect(db.get('device-off')).toEqual(['lyrics']);

    await service.setOnThisDevice('lyrics', true);
    expect(service.entry('lyrics')?.status).toBe('active');
  });

  it('loads the new version of an updated plugin', async () => {
    const { service, modules, imported, setList } = setup([plugin('lyrics')]);
    const deactivate = vi.fn();
    modules.set('lyrics', { activate: vi.fn(), deactivate });
    await settled(service);

    setList({
      canManage: true,
      plugins: [plugin('lyrics', { version: '1.1.0' })],
    });
    await settled(service);

    expect(deactivate).toHaveBeenCalledOnce();
    expect(service.entry('lyrics')?.status).toBe('active');
    expect(imported.at(-1)).toBe(`${SERVER}/plugins/lyrics/1.1.0/index.js`);
  });

  it('runs an updated plugin when the list is read again while it loads', async () => {
    const { service, modules, setList } = setup([plugin('lyrics')]);
    modules.set('lyrics', { activate: vi.fn() });
    await settled(service);

    // the upload and the server's plugins.changed event both read the list
    const loaded = Promise.withResolvers<void>();
    modules.set('lyrics', { activate: () => loaded.promise });
    setList({
      canManage: true,
      plugins: [plugin('lyrics', { version: '1.1.0' })],
    });
    await service.refresh();
    expect(service.entry('lyrics')?.status).toBe('loading');
    await service.refresh();
    loaded.resolve();
    await service.activateAll();

    expect(service.entry('lyrics')?.status).toBe('active');
  });

  it('starts the new version when the old one is still loading', async () => {
    const { service, modules, setList } = setup([plugin('lyrics')]);
    let finish = () => {};
    const activate = vi
      .fn<() => void | Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>(r => (finish = r)));
    modules.set('lyrics', { activate });
    await service.refresh();
    await vi.waitFor(() => expect(activate).toHaveBeenCalledTimes(1));

    setList({
      canManage: true,
      plugins: [plugin('lyrics', { version: '1.1.0' })],
    });
    await service.refresh();
    await vi.waitFor(() =>
      expect(service.entry('lyrics')?.status).toBe('active'),
    );
    finish();
    await service.activateAll();
    expect(activate).toHaveBeenCalledTimes(2);
    expect(service.entry('lyrics')?.status).toBe('active');
  });

  it('stops and forgets a removed plugin', async () => {
    const { service, modules, setList } = setup([plugin('lyrics')]);
    const deactivate = vi.fn();
    modules.set('lyrics', { activate: vi.fn(), deactivate });
    await settled(service);

    setList({ canManage: false, plugins: [] });
    await settled(service);

    expect(deactivate).toHaveBeenCalledOnce();
    expect(service.entry('lyrics')).toBeUndefined();
    expect(service.canManage).toBe(false);
  });

  it('stops a plugin turned off on the server for an account that does not manage plugins', async () => {
    const { service, modules, setList } = setup([plugin('lyrics')]);
    const deactivate = vi.fn();
    modules.set('lyrics', { activate: vi.fn(), deactivate });
    await settled(service);

    // since spec 6.1.1 the list leaves disabled plugins out for them
    setList({ canManage: false, plugins: [] });
    await settled(service);

    expect(deactivate).toHaveBeenCalledOnce();
    expect(service.list()).toEqual([]);
  });

  it('uses the last list when the server cannot be reached', async () => {
    const { service, api, modules } = setup([plugin('lyrics')]);
    modules.set('lyrics', { activate: vi.fn() });
    await settled(service);
    await new Promise(resolve => setTimeout(resolve));

    const offline = setup();
    offline.api.list.mockRejectedValue(new Error('offline'));
    offline.modules.set('lyrics', { activate: vi.fn() });
    await settled(offline.service);

    expect(api.list).toHaveBeenCalled();
    expect(offline.service.entry('lyrics')?.status).toBe('active');
    expect(offline.service.listError).toBeUndefined();
  });

  it('reports a list it cannot read without a saved one', async () => {
    const { service, api } = setup();
    api.list.mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await settled(service);
    expect(service.listError).toBe('offline');
    expect(service.supported).toBeUndefined();
  });

  it('turns everything off on signing out', async () => {
    const { service, api, modules } = setup([plugin('lyrics')]);
    const deactivate = vi.fn();
    modules.set('lyrics', { activate: vi.fn(), deactivate });
    await settled(service);

    api.server.mockResolvedValue(undefined);
    await settled(service);

    expect(deactivate).toHaveBeenCalledOnce();
    expect(service.list()).toEqual([]);
    expect(service.supported).toBeUndefined();
  });

  it('gives the page a running plugin defined', async () => {
    const page = { element: 'lyrics-page' };
    const { service, modules } = setup([
      plugin('lyrics', {
        contributes: { pages: [{ path: '/', title: 'Lyrics' }] },
      }),
    ]);
    modules.set('lyrics', {
      activate: host => host.pages.define('/', page),
    });
    await service.refresh();

    // loads the plugin on the way, if it was not yet
    const result = await service.page('lyrics', '/');
    expect(result).toMatchObject({ title: 'Lyrics', page });
    expect(service.pageTitle('/plugins/lyrics')).toBe('Lyrics');
    expect(service.pages().map(({ item }) => item.title)).toEqual(['Lyrics']);
    expect(await service.page('lyrics', '/other')).toEqual({
      error: 'This plugin has no such page.',
    });
  });

  it('says why there is no such plugin, and who can add it', async () => {
    const { service, setList } = setup();
    const errorOf = async () => {
      await service.refresh();
      return (await service.page('history', '/month')).error;
    };
    expect(await errorOf()).toContain('You can add it in Preferences');
    setList({ canManage: false, plugins: [] });
    expect(await errorOf()).toContain('The owner of the server can add it');
    setList(null);
    expect(await errorOf()).toContain('does not support plugins yet');
  });

  it('finds a page by its pattern, and lists those it can link to', async () => {
    const page = { element: 'history-page' };
    const { service, modules } = setup([
      plugin('history', {
        contributes: {
          pages: [
            { path: '/{:period}?', title: 'History' },
            { path: '/day/:date', title: 'A day' },
          ],
        },
      }),
    ]);
    modules.set('history', {
      activate: host => host.pages.define('/{:period}?', page),
    });
    await service.refresh();

    expect(await service.page('history', '/month')).toMatchObject({
      page,
      path: '/{:period}?',
      params: { period: 'month' },
    });
    expect(service.pageTitle('/plugins/history/year')).toBe('History');
    expect(service.pages().map(({ item }) => item.address)).toEqual(['/']);
  });

  it('lists home panels only of running plugins that defined them', async () => {
    const render = vi.fn();
    const { service, modules } = setup([
      plugin('stats', {
        contributes: {
          homePanels: [
            { id: 'week', title: 'This week' },
            { id: 'year', title: 'This year' },
          ],
        },
      }),
    ]);
    modules.set('stats', {
      activate: host => host.homePanels.define('week', render),
    });
    expect(service.homePanels()).toEqual([]);

    await settled(service);

    expect(
      service.homePanels().map(({ item }) => [item.id, item.render]),
    ).toEqual([['week', render]]);
  });

  it('keeps settings per plugin, with the manifest defaults', async () => {
    const { service, modules } = setup([
      plugin('lyrics', {
        contributes: {
          settings: [
            {
              type: 'number',
              key: 'size',
              title: 'Size',
              min: 1,
              max: 9,
              default: 3,
            },
            {
              type: 'boolean',
              key: 'karaoke',
              title: 'Karaoke',
              default: true,
            },
          ],
        },
      }),
    ]);
    modules.set('lyrics', { activate: vi.fn() });
    await settled(service);

    expect(service.settings('lyrics')).toEqual({ size: 3, karaoke: true });
    await service.setSetting('lyrics', 'size', 7);
    expect(service.setting('lyrics', 'size')).toBe(7);
    expect(db.get('settings')).toEqual({ lyrics: { size: 7 } });
  });

  it('reads the list again after managing a plugin', async () => {
    const { service, api } = setup([plugin('lyrics', {}, false)]);
    await settled(service);
    api.list.mockClear();

    await service.setEnabled('lyrics', true);

    expect(api.setEnabled).toHaveBeenCalledWith(SERVER, 'lyrics', true);
    expect(api.list).toHaveBeenCalledOnce();
  });

  it('reads the list once more when asked again while reading it', async () => {
    const { service, api } = setup();
    await Promise.all([
      service.refresh(),
      service.refresh(),
      service.refresh(),
    ]);
    await new Promise(resolve => setTimeout(resolve));
    expect(api.list).toHaveBeenCalledTimes(2);
  });
});
