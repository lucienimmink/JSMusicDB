import { setSetting, type SettingName, type Settings } from '../utils/settings';
import { TypedEventTarget } from './typed-event-target';

/** A changed setting; narrowing on `setting` types its `value`. */
export type SettingChange = {
  [K in SettingName]: {
    setting: K;
    value: Settings[K];
    /** The object that caused the change, so it can ignore its own changes. */
    source?: object;
  };
}[SettingName];

export interface SettingsEvents {
  change: SettingChange;
}

export class SettingsService extends TypedEventTarget<SettingsEvents> {
  /** Persists a setting and notifies listeners. */
  async set<K extends SettingName>(
    setting: K,
    value: Settings[K],
    source?: object,
  ) {
    await setSetting(setting, value);
    this.notifyChange({ setting, value, source } as SettingChange);
  }

  /** Notifies listeners about a setting whose effect changed. */
  notifyChange(change: SettingChange) {
    this.emit('change', change);
  }
}

export const settingsService = new SettingsService();
