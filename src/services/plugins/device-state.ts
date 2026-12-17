import { createStore, get, set } from 'idb-keyval';
import type { PluginList } from '../../api/node-mp3stream/index.js';
import type { SettingValue } from '../../plugins/api.js';

/**
 * What this device keeps about plugins, apart from the server: which are
 * turned off here, their settings, and the list it saw last.
 */
const store = () => createStore('jsmusicdb-plugins', 'state');
const DEVICE_OFF = 'device-off';
const SETTINGS = 'settings';
const LIST = 'list';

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
  private loaded: Promise<void> | undefined;

  /** Reads the state once; later calls wait for that same read. */
  load() {
    return (this.loaded ??= (async () => {
      try {
        const [off, values] = await Promise.all([
          get<string[]>(DEVICE_OFF, store()),
          get<Values>(SETTINGS, store()),
        ]);
        this.off = new Set(off ?? []);
        this.values = values ?? {};
      } catch (error) {
        console.error('Unable to read plugin state:', error);
      }
    })());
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
