import { setSetting, type SettingName, type Settings } from '../utils/settings';
import { TypedEventTarget } from './typed-event-target';

export type SettingChange = {
  [K in SettingName]: {
    setting: K;
    value: Settings[K];
    source?: object;
  };
}[SettingName];

export interface SettingsEvents {
  change: SettingChange;
}

export class SettingsService extends TypedEventTarget<SettingsEvents> {
  async set<K extends SettingName>(
    setting: K,
    value: Settings[K],
    source?: object,
  ) {
    await setSetting(setting, value);
    this.notifyChange({ setting, value, source } as SettingChange);
  }

  notifyChange(change: SettingChange) {
    this.emit('change', change);
  }
}

export const settingsService = new SettingsService();
