import { setSetting } from '../utils/settings';
import { TypedEventTarget } from './typed-event-target';

export interface SettingChange {
  setting: string;
  value: any;
  /** The object that caused the change, so it can ignore its own changes. */
  source?: object;
}

export interface SettingsEvents {
  change: SettingChange;
}

export class SettingsService extends TypedEventTarget<SettingsEvents> {
  /** Persists a setting and notifies listeners. */
  async set(setting: string, value: unknown, source?: object) {
    await setSetting(setting, value);
    this.notifyChange({ setting, value, source });
  }

  /** Notifies listeners about a setting whose effect changed. */
  notifyChange(change: SettingChange) {
    this.emit('change', change);
  }
}

export const settingsService = new SettingsService();
