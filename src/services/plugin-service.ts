import { createStore, get, set } from 'idb-keyval';
import {
  getServer,
  installPlugin,
  listPlugins,
  removePlugin,
  setPluginEnabled,
} from '../api/node-mp3stream/index.js';
import type {
  PluginList,
  PluginManifest,
  ServerPlugin,
} from '../api/node-mp3stream/index.js';
import type {
  PanelRenderer,
  PluginAction,
  PluginAlbum,
  PluginArtist,
  PluginHost,
  PluginModule,
  PluginPage,
  PluginPageAction,
  PluginScrobble,
  PluginSettingsPage,
  ScrobbleHolder,
  ScrobbleService,
  SettingValue,
} from '../plugins/api.js';
import { PLUGIN_API_VERSION } from '../plugins/api.js';
import { satisfies } from '../plugins/semver.js';
import { TypedEventTarget } from './typed-event-target';

/**
 * Where a plugin is:
 * - `off`: turned off on the server, for everyone. Only plugin managers
 *   see these: for other accounts the server leaves them out of the list,
 *   so turning one off stops it as removing it does;
 * - `device-off`: turned off on this device;
 * - `incompatible`: its `jsmusicdb` range does not include this app;
 * - `idle`: may run, and waits to be loaded;
 * - `loading`, `active`, `failed`.
 */
export type PluginStatus =
  | 'off'
  | 'device-off'
  | 'incompatible'
  | 'idle'
  | 'loading'
  | 'active'
  | 'failed';

export interface PluginEntry {
  plugin: ServerPlugin;
  /** Where its files are, ending in `/`. */
  base: string;
  status: PluginStatus;
  /** Why it failed to load. */
  error?: string;
  /** Loaded from a dev server with loadPlugin(); not on the server. */
  dev?: boolean;
}

/** What a plugin added while it was active. */
interface Registry {
  pages: Map<string, PluginPage>;
  panels: Map<string, PanelRenderer>;
  actions: Map<string, PluginAction>;
  artistActions: Map<string, PluginPageAction<PluginArtist>>;
  albumActions: Map<string, PluginPageAction<PluginAlbum>>;
  settingsPages: Map<string, PluginSettingsPage>;
  /** The text under a settings page's row. */
  subtitles: Map<string, string>;
  /**
   * Hidden contributions: an id for home panels and Now playing actions,
   * `{point}:{id}` for the actions on the artist and album pages, and
   * `settings:{key}` for settings rows.
   */
  hidden: Set<string>;
}

/** The extension points on the artist and album pages. */
export type PageActionPoint = 'artistActions' | 'albumActions';

interface Running {
  controller: AbortController;
  module?: PluginModule;
  registry: Registry;
  /** `ready` and `settings-change`, for the host to pass on. */
  events: EventTarget;
}

export interface PluginServiceEvents {
  /** The plugins, their state or what they add changed. */
  change: Record<string, never>;
}

/** What a plugin contributes, with its plugin, for the app to show. */
export interface Contribution<T> {
  entry: PluginEntry;
  item: T;
}

export interface PluginApi {
  server(): Promise<string | undefined>;
  list(server: string): Promise<PluginList | null>;
  install(server: string, zip: Blob): Promise<ServerPlugin>;
  setEnabled(server: string, id: string, enabled: boolean): Promise<unknown>;
  remove(server: string, id: string): Promise<void>;
}

export interface PluginServiceOptions {
  api: PluginApi;
  /** Imports a plugin's entry module. */
  importModule?: (url: string) => Promise<PluginModule>;
  /** Makes the host object for a plugin. */
  createHost?: (
    service: PluginService,
    entry: PluginEntry,
    signal: AbortSignal,
  ) => Promise<PluginHost>;
  /** Runs work once the app is idle. */
  whenIdle?: (work: () => void) => void;
  /** How long activate() may take, in ms. */
  timeout?: number;
}

const ACTIVATE_TIMEOUT = 10_000;
const PLUGIN_ROUTE = /^\/plugins\/([a-z0-9-]+)(\/.*)?$/;

const store = () => createStore('jsmusicdb-plugins', 'state');
const DEVICE_OFF = 'device-off';
const SETTINGS = 'settings';
const LIST = 'list';

interface CachedList {
  server: string;
  list: PluginList | null;
}
/** The list this device saw last, for when the server cannot be reached. */
const saveList = async (cached: CachedList) => {
  try {
    await set(LIST, cached, store());
  } catch {
    // only a cache
  }
};
const savedList = async () => {
  try {
    return await get<CachedList>(LIST, store());
  } catch {
    return undefined;
  }
};

const idle = (work: () => void) => {
  if ('requestIdleCallback' in globalThis) {
    globalThis.requestIdleCallback(() => work(), { timeout: 5000 });
  } else {
    setTimeout(work, 1000);
  }
};

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** The route of a plugin's page: /plugins/{id}{path}. */
export const pluginRoute = (id: string, path = '/') =>
  `/plugins/${id}${path === '/' ? '' : path}`;

/** The plugin id and page path of a route, or null. */
export const parsePluginRoute = (route: string) => {
  const match = PLUGIN_ROUTE.exec(route.split(/[?#]/)[0]);
  if (!match) return null;
  return { id: match[1], path: match[2] && match[2] !== '/' ? match[2] : '/' };
};

/**
 * The plugins of the signed-in node-mp3stream server: which there are,
 * whether they may run here, and what the running ones add to the app.
 * A plugin that fails is marked failed; the app carries on.
 */
export class PluginService extends TypedEventTarget<PluginServiceEvents> {
  private readonly entries = new Map<string, PluginEntry>();
  private readonly running = new Map<string, Running>();
  private readonly loading = new Map<string, Promise<void>>();
  private deviceOff = new Set<string>();
  private values: Record<string, Record<string, SettingValue>> = {};
  private server: string | undefined;
  private refreshing: Promise<void> | undefined;
  private refreshAgain = false;
  private _supported: boolean | undefined;
  private _canManage = false;
  private _listError: string | undefined;
  private readonly options: Required<Omit<PluginServiceOptions, 'createHost'>> &
    Pick<PluginServiceOptions, 'createHost'>;

  constructor(options: PluginServiceOptions) {
    super();
    this.options = {
      importModule: url => import(/* @vite-ignore */ url),
      whenIdle: idle,
      timeout: ACTIVATE_TIMEOUT,
      ...options,
    };
  }

  /** Whether the server has plugin support; undefined until known. */
  get supported() {
    return this._supported;
  }
  /** Why the list of plugins could not be read, when it could not. */
  get listError() {
    return this._listError;
  }
  /** Whether this account may install, enable and remove plugins. */
  get canManage() {
    return this._canManage;
  }

  /** Every plugin, in the server's order. */
  list(): PluginEntry[] {
    return [...this.entries.values()];
  }
  entry(id: string) {
    return this.entries.get(id);
  }

  /** Reads the plugins of the signed-in server again, and applies them. */
  refresh(): Promise<void> {
    if (this.refreshing) {
      this.refreshAgain = true;
      return this.refreshing;
    }
    this.refreshing = this._refresh().finally(() => {
      this.refreshing = undefined;
      if (this.refreshAgain) {
        this.refreshAgain = false;
        void this.refresh();
      }
    });
    return this.refreshing;
  }

  private async _refresh() {
    await this._loadDeviceState();
    const server = await this.options.api.server();
    if (server !== this.server) await this.reset();
    this.server = server;
    if (!server) return;
    let list: PluginList | null;
    try {
      list = await this.options.api.list(server);
      void saveList({ server, list });
    } catch (error) {
      // offline: the list this device saw last
      const cached = await savedList();
      if (cached?.server !== server) {
        console.error('Unable to list plugins:', error);
        this._listError = message(error);
        this.emit('change', {});
        return;
      }
      list = cached.list;
    }
    this._listError = undefined;
    this._supported = list !== null;
    this._canManage = list?.canManage ?? false;
    await this.apply(list?.plugins ?? []);
  }

  /** Turns everything off, as when signing out. */
  async reset() {
    await Promise.all(
      [...this.entries.values()]
        .filter(entry => !entry.dev)
        .map(entry => this.deactivate(entry.plugin.manifest.id)),
    );
    for (const [id, entry] of this.entries) {
      if (!entry.dev) this.entries.delete(id);
    }
    this._supported = undefined;
    this._canManage = false;
    this.server = undefined;
    this.emit('change', {});
  }

  /** Brings the entries in line with the server's list. */
  private async apply(plugins: ServerPlugin[]) {
    const server = this.server ?? '';
    const seen = new Set<string>();
    for (const plugin of plugins) {
      const { id } = plugin.manifest;
      seen.add(id);
      const old = this.entries.get(id);
      if (old?.dev) continue;
      const changed =
        old &&
        (old.plugin.manifest.version !== plugin.manifest.version ||
          old.plugin.baseUrl !== plugin.baseUrl);
      if (changed) await this.deactivate(id);
      const entry: PluginEntry = {
        plugin,
        base: new URL(plugin.baseUrl, `${server}/`).href,
        status: old && !changed ? old.status : 'idle',
        error: old && !changed ? old.error : undefined,
      };
      this.entries.set(id, entry);
      await this.settle(entry);
    }
    for (const [id, entry] of this.entries) {
      if (seen.has(id) || entry.dev) continue;
      await this.deactivate(id);
      this.entries.delete(id);
    }
    this.emit('change', {});
    this.options.whenIdle(() => void this.activateAll());
  }

  /** Sets the status from the switches; turns it off when it may not run. */
  private async settle(entry: PluginEntry) {
    const { id } = entry.plugin.manifest;
    const blocked = this.blockedStatus(entry);
    if (blocked) {
      await this.deactivate(id);
      entry.status = blocked;
      entry.error = undefined;
    } else if (
      entry.status !== 'active' &&
      entry.status !== 'loading' &&
      entry.status !== 'failed'
    ) {
      entry.status = 'idle';
    }
  }

  private blockedStatus(entry: PluginEntry): PluginStatus | null {
    const { manifest, enabled } = entry.plugin;
    if (!enabled) return 'off';
    if (this.deviceOff.has(manifest.id)) return 'device-off';
    if (!satisfies(PLUGIN_API_VERSION, manifest.jsmusicdb))
      return 'incompatible';
    return null;
  }

  /** Whether a plugin may run here: on, on this device and compatible. */
  mayRun(entry: PluginEntry) {
    return this.blockedStatus(entry) === null;
  }

  /** Loads every plugin that may run and has not been loaded; resolves
   *  once those already loading are done too. */
  async activateAll() {
    await Promise.all([
      ...this.list()
        .filter(entry => entry.status === 'idle')
        .map(entry => this.activate(entry.plugin.manifest.id)),
      ...this.loading.values(),
    ]);
  }

  /** Loads a plugin and calls its activate(); resolves when it is done. */
  activate(id: string): Promise<void> {
    const entry = this.entries.get(id);
    if (!entry || !this.mayRun(entry) || entry.status === 'active') {
      return Promise.resolve();
    }
    if (entry.status === 'failed') return Promise.resolve();
    let pending = this.loading.get(id);
    if (!pending) {
      pending = this._activate(entry).finally(() => this.loading.delete(id));
      this.loading.set(id, pending);
    }
    return pending;
  }

  private async _activate(entry: PluginEntry) {
    const { id, entry: file } = entry.plugin.manifest;
    const controller = new AbortController();
    const running: Running = {
      controller,
      registry: {
        pages: new Map(),
        panels: new Map(),
        actions: new Map(),
        artistActions: new Map(),
        albumActions: new Map(),
        settingsPages: new Map(),
        subtitles: new Map(),
        hidden: new Set(),
      },
      events: new EventTarget(),
    };
    this.running.set(id, running);
    entry.status = 'loading';
    entry.error = undefined;
    this.emit('change', {});
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const host = await this.createHost(entry, controller.signal);
      const url = new URL(file, entry.base);
      // a dev plugin loaded again: its new code, not the module cache
      if (entry.dev) url.searchParams.set('t', String(Date.now()));
      const module = await this.options.importModule(url.href);
      if (typeof module?.activate !== 'function') {
        throw new Error(`${file} does not export activate()`);
      }
      running.module = module;
      await Promise.race([
        module.activate(host),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('activate() took too long')),
            this.options.timeout,
          );
        }),
      ]);
      // turned off, updated or removed while it was loading
      if (controller.signal.aborted || this.running.get(id) !== running) return;
      entry.status = 'active';
      running.events.dispatchEvent(new CustomEvent('ready', { detail: {} }));
    } catch (error) {
      console.error(`Plugin ${id} failed to load:`, error);
      if (this.running.get(id) === running) {
        await this.deactivate(id);
        entry.status = 'failed';
        entry.error = message(error);
      }
    } finally {
      clearTimeout(timer);
      this.emit('change', {});
    }
  }

  private async createHost(entry: PluginEntry, signal: AbortSignal) {
    if (this.options.createHost) {
      return this.options.createHost(this, entry, signal);
    }
    const { createHost } = await import('../plugins/host.js');
    return createHost(this, entry, signal);
  }

  /** Aborts a plugin's signal, calls deactivate() and removes what it added. */
  async deactivate(id: string) {
    const running = this.running.get(id);
    if (!running) return;
    this.running.delete(id);
    running.controller.abort();
    try {
      await running.module?.deactivate?.();
    } catch (error) {
      console.error(`Plugin ${id} failed to deactivate:`, error);
    }
    const entry = this.entries.get(id);
    if (entry && (entry.status === 'active' || entry.status === 'loading')) {
      entry.status = 'idle';
    }
    this.emit('change', {});
  }

  /** Tries a failed plugin again. */
  async retry(id: string) {
    const entry = this.entries.get(id);
    if (entry?.status !== 'failed') return;
    entry.status = 'idle';
    entry.error = undefined;
    await this.activate(id);
  }

  // --- what running plugins add -------------------------------------------

  /** Called by the host: the registry of a plugin while it runs. */
  registry(id: string, signal: AbortSignal): Registry | undefined {
    const running = this.running.get(id);
    return running && running.controller.signal === signal
      ? running.registry
      : undefined;
  }

  /** Called by the host after a plugin changed what it adds. */
  contributionsChanged() {
    this.emit('change', {});
  }

  /** The pages in the manifests of plugins that may run. */
  pages(): Contribution<{ path: string; title: string; icon?: string }>[] {
    return this.list()
      .filter(entry => this.mayRun(entry))
      .flatMap(entry =>
        (entry.plugin.manifest.contributes?.pages ?? []).map(item => ({
          entry,
          item,
        })),
      );
  }

  /** A plugin's page at `path`, loading the plugin when it has not. */
  async page(id: string, path: string) {
    const entry = this.entries.get(id);
    if (!entry) return { error: 'There is no such plugin.' } as const;
    const contribution = entry.plugin.manifest.contributes?.pages?.find(
      page => page.path === path,
    );
    if (!contribution) return { error: 'This plugin has no such page.' };
    if (!this.mayRun(entry)) {
      return { error: `${entry.plugin.manifest.name} is turned off.` };
    }
    await this.activate(id);
    if (entry.status === 'failed') {
      return { error: `${entry.plugin.manifest.name} failed to load.` };
    }
    const page = this.running.get(id)?.registry.pages.get(path);
    if (!page) {
      return { error: `${entry.plugin.manifest.name} has no page here.` };
    }
    return { entry, title: contribution.title, page };
  }

  /** The title of a plugin page's route, for the header bar. */
  pageTitle(route: string): string | undefined {
    const match = parsePluginRoute(route);
    if (!match) return undefined;
    const entry = this.entries.get(match.id);
    return entry?.plugin.manifest.contributes?.pages?.find(
      page => page.path === match.path,
    )?.title;
  }

  /** The home panels of running plugins. */
  homePanels(): Contribution<{
    id: string;
    title: string;
    render: PanelRenderer;
  }>[] {
    return this.items('homePanels', (registry, id) => registry.panels.get(id))
      .filter(({ entry, item }) => !this.registryOf(entry)?.hidden.has(item.id))
      .map(({ entry, item, value }) => ({
        entry,
        item: { ...item, render: value },
      }));
  }

  /** The Now playing buttons of running plugins, without the hidden ones. */
  nowPlayingActions(): Contribution<{
    id: string;
    title: string;
    icon?: string;
    action: PluginAction;
  }>[] {
    return this.items('nowPlayingActions', (registry, id) =>
      registry.actions.get(id),
    )
      .filter(({ entry, item }) => !this.registryOf(entry)?.hidden.has(item.id))
      .map(({ entry, item, value }) => ({
        entry,
        item: { ...item, action: value },
      }));
  }

  /** The buttons of running plugins on the artist or album page. */
  pageActions<P extends PageActionPoint>(
    point: P,
  ): Contribution<{
    id: string;
    title: string;
    icon?: string;
    action: Registry[P] extends Map<string, infer A> ? A : never;
  }>[] {
    return this.items(point, (registry, id) => registry[point].get(id))
      .filter(
        ({ entry, item }) =>
          !this.registryOf(entry)?.hidden.has(`${point}:${item.id}`),
      )
      .map(({ entry, item, value }) => ({
        entry,
        item: {
          ...item,
          action: value as Registry[P] extends Map<string, infer A> ? A : never,
        },
      }));
  }

  /** Whether a running plugin hid one of its settings rows. */
  settingHidden(id: string, key: string) {
    return !!this.running.get(id)?.registry.hidden.has(`settings:${key}`);
  }

  /** A running plugin's pages in Preferences, as its manifest lists them. */
  settingsPages(id: string): {
    id: string;
    title: string;
    subtitle?: string;
    page: PluginSettingsPage;
  }[] {
    const entry = this.entries.get(id);
    const registry = this.running.get(id)?.registry;
    if (!entry || entry.status !== 'active' || !registry) return [];
    return (entry.plugin.manifest.contributes?.settingsPages ?? []).flatMap(
      ({ id: page, title }) => {
        const defined = registry.settingsPages.get(page);
        return defined
          ? [
              {
                id: page,
                title,
                subtitle: registry.subtitles.get(page),
                page: defined,
              },
            ]
          : [];
      },
    );
  }

  // --- held-back scrobbles ---------------------------------------------------

  private holder:
    { id: string; signal: AbortSignal; holder: ScrobbleHolder } | undefined;

  /** Called by the host: a plugin holds scrobbles back until it stops. */
  holdScrobbles(id: string, signal: AbortSignal, holder: ScrobbleHolder) {
    const current = this.holder;
    if (current && !current.signal.aborted && current.id !== id) {
      const name = this.entries.get(current.id)?.plugin.manifest.name;
      throw new Error(`${name ?? current.id} holds scrobbles back already`);
    }
    this.holder = { id, signal, holder };
  }

  private activeHolder() {
    const current = this.holder;
    if (!current || current.signal.aborted) return undefined;
    return current.holder;
  }

  /**
   * The services, of those given, that a plugin holds this scrobble back
   * from. The player asks as it scrobbles; a plugin that throws holds
   * nothing back.
   */
  heldServices(
    scrobble: PluginScrobble,
    linked: ScrobbleService[],
  ): ScrobbleService[] {
    const holder = this.activeHolder();
    if (!holder || !linked.length) return [];
    try {
      const asked = holder.services(structuredClone(scrobble));
      return Array.isArray(asked)
        ? linked.filter(service => asked.includes(service))
        : [];
    } catch (error) {
      console.error('Holding back a scrobble failed:', error);
      return [];
    }
  }

  /** Hands a held-back scrobble to the plugin; rejects when it cannot. */
  async hold(scrobble: PluginScrobble, services: ScrobbleService[]) {
    const holder = this.activeHolder();
    if (!holder) throw new Error('No plugin holds scrobbles back');
    await holder.hold(structuredClone(scrobble), [...services]);
  }

  private registryOf(entry: PluginEntry) {
    return this.running.get(entry.plugin.manifest.id)?.registry;
  }

  private items<T>(
    point: 'homePanels' | 'nowPlayingActions' | PageActionPoint,
    lookup: (registry: Registry, id: string) => T | undefined,
  ) {
    return this.list()
      .filter(entry => entry.status === 'active')
      .flatMap(entry => {
        const registry = this.registryOf(entry);
        return (entry.plugin.manifest.contributes?.[point] ?? []).flatMap(
          item => {
            const value = registry && lookup(registry, item.id);
            return value ? [{ entry, item, value }] : [];
          },
        );
      });
  }

  // --- this device ---------------------------------------------------------

  private deviceLoaded: Promise<void> | undefined;
  private _loadDeviceState() {
    return (this.deviceLoaded ??= (async () => {
      try {
        const [off, values] = await Promise.all([
          get<string[]>(DEVICE_OFF, store()),
          get<Record<string, Record<string, SettingValue>>>(SETTINGS, store()),
        ]);
        this.deviceOff = new Set(off ?? []);
        this.values = values ?? {};
      } catch (error) {
        console.error('Unable to read plugin state:', error);
      }
    })());
  }

  /** Whether a plugin is on for this device. */
  onThisDevice(id: string) {
    return !this.deviceOff.has(id);
  }

  /** Turns a plugin on or off for this device only. */
  async setOnThisDevice(id: string, on: boolean) {
    await this._loadDeviceState();
    if (on) this.deviceOff.delete(id);
    else this.deviceOff.add(id);
    await set(DEVICE_OFF, [...this.deviceOff], store());
    const entry = this.entries.get(id);
    if (entry) {
      await this.settle(entry);
      this.emit('change', {});
      if (on) await this.activate(id);
    }
  }

  /** A plugin's setting: the stored value, or the manifest's default. */
  setting(id: string, key: string): SettingValue | undefined {
    const stored = this.values[id]?.[key];
    if (stored !== undefined) return stored;
    return this.settingsOf(id).find(setting => setting.key === key)?.default;
  }

  /** All of a plugin's settings, with their defaults. */
  settings(id: string): Record<string, SettingValue> {
    return Object.fromEntries(
      this.settingsOf(id).map(({ key }) => [key, this.setting(id, key)!]),
    );
  }

  private settingsOf(id: string) {
    return this.entries.get(id)?.plugin.manifest.contributes?.settings ?? [];
  }

  async setSetting(id: string, key: string, value: SettingValue) {
    await this._loadDeviceState();
    this.values = {
      ...this.values,
      [id]: { ...this.values[id], [key]: value },
    };
    await set(SETTINGS, this.values, store());
    this.running
      .get(id)
      ?.events.dispatchEvent(
        new CustomEvent('settings-change', { detail: { key, value } }),
      );
    this.emit('change', {});
  }

  /** Called by the host: where a running plugin hears `ready` and of its
   *  settings. */
  events(id: string, signal: AbortSignal) {
    const running = this.running.get(id);
    return running && running.controller.signal === signal
      ? running.events
      : undefined;
  }

  // --- managing the server's plugins ---------------------------------------

  private async managed<T>(work: (server: string) => Promise<T>) {
    const server = this.server ?? (await this.options.api.server());
    if (!server) throw new Error('Not signed in to node-mp3stream');
    const result = await work(server);
    await this.refresh();
    return result;
  }

  install(zip: Blob) {
    return this.managed(server => this.options.api.install(server, zip));
  }

  setEnabled(id: string, enabled: boolean) {
    return this.managed(server =>
      this.options.api.setEnabled(server, id, enabled),
    );
  }

  remove(id: string) {
    return this.managed(server => this.options.api.remove(server, id));
  }

  // --- dev server ---------------------------------------------------------

  /**
   * Dev server only: loads a plugin straight from its own dev server, such
   * as http://localhost:5174/, without uploading it.
   */
  async loadDev(url: string) {
    const base = new URL(url.endsWith('/') ? url : `${url}/`).href;
    const response = await fetch(new URL('plugin.json', base));
    if (!response.ok) throw new Error(`No plugin.json at ${base}`);
    const manifest = (await response.json()) as PluginManifest;
    await this._loadDeviceState();
    await this.deactivate(manifest.id);
    const entry: PluginEntry = {
      plugin: {
        manifest,
        enabled: true,
        installedAt: new Date().toISOString(),
        baseUrl: base,
      },
      base,
      status: 'idle',
      dev: true,
    };
    this.entries.set(manifest.id, entry);
    await this.settle(entry);
    this.emit('change', {});
    await this.activate(manifest.id);
    return entry;
  }
}

export const pluginService = new PluginService({
  api: {
    server: getServer,
    list: listPlugins,
    install: installPlugin,
    setEnabled: setPluginEnabled,
    remove: removePlugin,
  },
});
