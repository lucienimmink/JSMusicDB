import { createStore, get, set } from 'idb-keyval';
import type { PluginList } from '../../api/node-mp3stream/index.js';
import type { SettingValue } from '../../plugins/api.js';
import { HISTORY_PLUGIN, migrateHistory } from './migrate-history';

/**
 * What this device keeps about plugins, apart from the server: which are
 * turned off here, their settings, the overlays that are open on Now playing,
 * and the list it saw last.
 */
const store = () => createStore('jsmusicdb-plugins', 'state');
const DEVICE_OFF = 'device-off';
const SETTINGS = 'settings';
const LIST = 'list';
const OVERLAY = 'overlay';
const OVERLAY_ON_TOP = 'overlay-on-top';
/** Set once listening history's settings have moved to its plugin. */
const HISTORY_MOVED = 'history-moved';

type Values = Record<string, Record<string, SettingValue>>;

interface CachedList {
  server: string;
  list: PluginList | null;
}

/** Keeps the list this device saw last, for when the server cannot be reached. */
export const saveList = async (cached: CachedList) => {
  try {
    await set(LIST, cached, store());
  } catch {
    // only a cache
  }
};
export const savedList = async () => {
  try {
    return await get<CachedList>(LIST, store());
  } catch {
    return undefined;
  }
};

/** The plugins turned off on this device, and the settings set here. */
export class PluginDeviceState {
  private off = new Set<string>();
  private values: Values = {};
  /** The key of the overlay that is open on Now playing. */
  overlay: string | undefined;
  /** The same for the small one that opens over it. */
  overlayOnTop: string | undefined;
  private loaded: Promise<void> | undefined;

  /** Reads the state once; later calls wait for that same read. */
  load() {
    return (this.loaded ??= (async () => {
      try {
        const [off, values, overlay, overlayOnTop] = await Promise.all([
          get<string[]>(DEVICE_OFF, store()),
          get<Values>(SETTINGS, store()),
          get<string>(OVERLAY, store()),
          get<string>(OVERLAY_ON_TOP, store()),
        ]);
        this.off = new Set(off ?? []);
        this.values = values ?? {};
        this.overlay = overlay;
        this.overlayOnTop = overlayOnTop;
      } catch (error) {
        console.error('Unable to read plugin state:', error);
        return;
      }
      await this.moveHistory();
    })());
  }

  /** Once: what is set for the plugin already stays as it is. */
  private async moveHistory() {
    try {
      if (await get<boolean>(HISTORY_MOVED, store())) return;
      await migrateHistory(async moved => {
        if (!Object.keys(moved).length) return;
        this.values = {
          ...this.values,
          [HISTORY_PLUGIN]: { ...moved, ...this.values[HISTORY_PLUGIN] },
        };
        await set(SETTINGS, this.values, store());
      });
      await set(HISTORY_MOVED, true, store());
    } catch (error) {
      console.error('Unable to move the listening history settings:', error);
    }
  }

  isOff(id: string) {
    return this.off.has(id);
  }

  async setOn(id: string, on: boolean) {
    await this.load();
    if (on) this.off.delete(id);
    else this.off.add(id);
    await set(DEVICE_OFF, [...this.off], store());
  }

  /** Takes effect at once; that it cannot be kept only shows next time. */
  async setOverlay(key: string | undefined, onTop = false) {
    if (onTop) this.overlayOnTop = key;
    else this.overlay = key;
    try {
      await set(onTop ? OVERLAY_ON_TOP : OVERLAY, key, store());
    } catch (error) {
      console.warn('Unable to remember the open overlay:', error);
    }
  }

  /** The value set here for a setting, if any. */
  value(id: string, key: string): SettingValue | undefined {
    return this.values[id]?.[key];
  }

  async setValue(id: string, key: string, value: SettingValue) {
    await this.load();
    this.values = {
      ...this.values,
      [id]: { ...this.values[id], [key]: value },
    };
    await set(SETTINGS, this.values, store());
  }
}
