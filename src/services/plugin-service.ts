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
  PluginHost,
  PluginModule,
  PluginScrobble,
  ScrobbleHolder,
  ScrobbleService,
  SettingValue,
} from '../plugins/api.js';
import { PLUGIN_API_VERSION } from '../plugins/api.js';
import { satisfies } from '../plugins/semver.js';
import {
  PluginContributions,
  emptyRegistry,
  type PageActionPoint,
  type Registry,
} from './plugins/contributions';
import { matchPage } from './plugins/routes';
import { PluginDeviceState, saveList, savedList } from './plugins/device-state';
import { ScrobbleHold } from './plugins/scrobble-hold';
import { message, type PluginEntry, type PluginStatus } from './plugins/types';
import { TypedEventTarget } from './typed-event-target';
import { telemetry } from './telemetry';

export type { PageActionPoint } from './plugins/contributions';
export { matchPage, parsePluginRoute, pluginRoute } from './plugins/routes';
export type { Contribution, PluginEntry, PluginStatus } from './plugins/types';

/** A plugin while it runs. */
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

const idle = (work: () => void) => {
  if ('requestIdleCallback' in globalThis) {
    globalThis.requestIdleCallback(() => work(), { timeout: 5000 });
  } else {
    setTimeout(work, 1000);
  }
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
  private readonly device = new PluginDeviceState();
  private readonly contributions = new PluginContributions({
    list: () => this.list(),
    entry: id => this.entry(id),
    mayRun: entry => this.mayRun(entry),
    registryOf: id => this.running.get(id)?.registry,
  });
  private readonly scrobbleHold = new ScrobbleHold(
    id => this.entries.get(id)?.plugin.manifest.name,
  );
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
  /** Whether it is known which plugins there are. */
  get listed() {
    return (
      this._supported !== undefined ||
      this._listError !== undefined ||
      this.entries.size > 0
    );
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
    await this.device.load();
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
      const base = new URL(plugin.baseUrl, `${server}/`).href;
      // the same version keeps its entry: a load in progress sets the
      // status of that object when it is done, not of a copy
      const entry: PluginEntry =
        old && !changed
          ? Object.assign(old, { plugin, base })
          : { plugin, base, status: 'idle', error: undefined };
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
    if (this.device.isOff(manifest.id)) return 'device-off';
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
      const loading = this._activate(entry).finally(() => {
        if (this.loading.get(id) === loading) this.loading.delete(id);
      });
      pending = loading;
      this.loading.set(id, loading);
    }
    return pending;
  }

  private async _activate(entry: PluginEntry) {
    const { id, entry: file } = entry.plugin.manifest;
    const controller = new AbortController();
    const running: Running = {
      controller,
      registry: emptyRegistry(),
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
      telemetry.plugin('Plugin failed to load', error, {
        id,
        version: entry.plugin.manifest.version,
      });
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
    // what comes in its place does not wait for this one: it loads itself
    this.loading.delete(id);
    running.controller.abort();
    try {
      await running.module?.deactivate?.();
    } catch (error) {
      console.error(`Plugin ${id} failed to deactivate:`, error);
      telemetry.plugin('Plugin failed to deactivate', error, { id });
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

  /**
   * Why a plugin is not in the list. Accounts that cannot manage plugins do
   * not see the ones that are turned off, so it can be either for them.
   */
  private get missingMessage() {
    if (this.supported === false) {
      return 'This is part of a plugin, and your server does not support plugins yet.';
    }
    return this.canManage
      ? 'This plugin is not on your server. You can add it in Preferences.'
      : 'This plugin is not on your server, or is turned off there. The owner of the server can add it.';
  }

  /** A plugin's page at `path`, loading the plugin when it has not. */
  async page(id: string, path: string) {
    const entry = this.entries.get(id);
    if (!entry) return { error: this.missingMessage } as const;
    const match = matchPage(entry.plugin.manifest.contributes?.pages, path);
    if (!match) return { error: 'This plugin has no such page.' };
    if (!this.mayRun(entry)) {
      return { error: `${entry.plugin.manifest.name} is turned off.` };
    }
    await this.activate(id);
    if (entry.status === 'failed') {
      return { error: `${entry.plugin.manifest.name} failed to load.` };
    }
    const page = this.running.get(id)?.registry.pages.get(match.page.path);
    if (!page) {
      return { error: `${entry.plugin.manifest.name} has no page here.` };
    }
    return {
      entry,
      title: match.page.title,
      page,
      path: match.page.path,
      params: match.params,
    };
  }

  // what the app shows of them: see PluginContributions
  pages() {
    return this.contributions.pages();
  }
  pageTitle(route: string) {
    return this.contributions.pageTitle(route);
  }
  homePanels() {
    return this.contributions.homePanels();
  }
  nowPlayingActions() {
    return this.contributions.nowPlayingActions();
  }
  nowPlayingOverlays() {
    return this.contributions.nowPlayingOverlays();
  }
  /**
   * The overlay that shows on Now playing. The one that was open stays the
   * choice while its plugin is loading, hides it or is turned off. With
   * `onTop`, the small one that shows over it.
   */
  openOverlay(onTop = false) {
    const key = onTop ? this.device.overlayOnTop : this.device.overlay;
    return key === undefined
      ? undefined
      : this.nowPlayingOverlays().find(
          ({ item }) => item.key === key && item.onTop === onTop,
        );
  }
  /**
   * Shows an overlay, by its key, in place of any other; or none. Those that
   * open on top have a place of their own.
   */
  setOverlay(key: string | undefined, onTop = false) {
    const saved = this.device.setOverlay(key, onTop);
    this.emit('change', {});
    return saved;
  }
  nowPlayingVisualizers() {
    return this.contributions.nowPlayingVisualizers();
  }
  skins() {
    return this.contributions.skins();
  }
  /** Whether a plugin is still to load, so what it adds is not known yet. */
  toLoad(id: string) {
    const status = this.entries.get(id)?.status;
    return status === 'idle' || status === 'loading';
  }
  playlistSources() {
    return this.contributions.playlistSources();
  }
  /** The visualizer to show: the chosen one, by its key, or else the first. */
  visualizer(choice: string) {
    const all = this.nowPlayingVisualizers();
    return all.find(({ item }) => item.key === choice) ?? all[0];
  }
  pageActions<P extends PageActionPoint>(point: P) {
    return this.contributions.pageActions(point);
  }
  artSources() {
    return this.contributions.artSources();
  }
  releaseSources() {
    return this.contributions.releaseSources();
  }
  queueProviders() {
    return this.contributions.queueProviders();
  }
  settingHidden(id: string, key: string) {
    return this.contributions.settingHidden(id, key);
  }
  settingsPages(id: string) {
    return this.contributions.settingsPages(id);
  }

  // --- held-back scrobbles: see ScrobbleHold -------------------------------

  /** Called by the host: a plugin holds scrobbles back until it stops. */
  holdScrobbles(id: string, signal: AbortSignal, holder: ScrobbleHolder) {
    this.scrobbleHold.set(id, signal, holder);
  }

  /**
   * The services, of those given, that a plugin holds this scrobble back
   * from. The player asks as it scrobbles.
   */
  heldServices(scrobble: PluginScrobble, linked: ScrobbleService[]) {
    return this.scrobbleHold.services(scrobble, linked);
  }

  /** Hands a held-back scrobble to the plugin; rejects when it cannot. */
  hold(scrobble: PluginScrobble, services: ScrobbleService[]) {
    return this.scrobbleHold.hold(scrobble, services);
  }

  // --- this device -----------------------------------------------------------

  /** Whether a plugin is on for this device. */
  onThisDevice(id: string) {
    return !this.device.isOff(id);
  }

  /** Turns a plugin on or off for this device only. */
  async setOnThisDevice(id: string, on: boolean) {
    await this.device.setOn(id, on);
    const entry = this.entries.get(id);
    if (!entry) return;
    await this.settle(entry);
    this.emit('change', {});
    if (on) await this.activate(id);
  }

  /** A plugin's setting: the value set here, or the manifest's default. */
  setting(id: string, key: string): SettingValue | undefined {
    return (
      this.device.value(id, key) ??
      this.settingsOf(id).find(setting => setting.key === key)?.default
    );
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
    await this.device.setValue(id, key, value);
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
    await this.device.load();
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
