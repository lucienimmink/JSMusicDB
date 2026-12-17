import { settingsService } from '../services/settings-service';
import { parseApo } from '../utils/eq/apo';
import {
  activePreset,
  FLAT_PRESET_ID,
  presetId,
  sanitizeEqSettings,
  sanitizePreset,
  uniqueName,
  type EqSettings,
} from '../utils/eq/model';
import { getSettingByName } from '../utils/settings';
import type { On, PluginEqPreset, PluginEqualizer } from './api.js';

const READ = 'equalizer:read';
const WRITE = 'equalizer:write';

/**
 * host.equalizer for one plugin: the equalizer's settings, kept up to date
 * so they can be read at once, and changed through the settings service, as
 * Preferences does. `equalizer:read` lets a plugin read them;
 * `equalizer:write` also change them.
 */
export async function createEqualizer(
  pluginId: string,
  permissions: readonly string[] = [],
  signal: AbortSignal,
): Promise<PluginEqualizer> {
  const canWrite = permissions.includes(WRITE);
  const canRead = canWrite || permissions.includes(READ);
  const need = (write: boolean) => {
    if (write ? !canWrite : !canRead) {
      throw new Error(
        `${write ? WRITE : READ} is not in the permissions of plugin.json`,
      );
    }
  };

  let eq: EqSettings = sanitizeEqSettings(
    canRead ? await getSettingByName('eq') : undefined,
  );
  const events = new EventTarget();
  /** Changes this plugin made, so they are not told back to it twice. */
  const source = {};
  if (canRead) {
    settingsService.on(
      'change',
      ({ setting, value }) => {
        if (setting !== 'eq') return;
        eq = sanitizeEqSettings(value);
        events.dispatchEvent(
          new CustomEvent('change', {
            detail: {
              enabled: eq.enabled,
              active: structuredClone(activePreset(eq)),
            },
          }),
        );
      },
      { signal },
    );
  }

  const save = async (next: EqSettings) => {
    if (signal.aborted) throw new Error('The plugin has stopped');
    eq = sanitizeEqSettings(next);
    await settingsService.set('eq', eq, source);
  };
  const own = (id: string) => {
    const preset = eq.presets.find(preset => preset.id === id);
    if (!preset) throw new Error(`There is no preset ${id}`);
    if (preset.owner !== pluginId) {
      throw new Error(`Preset ${id} was not saved by this plugin`);
    }
    return preset;
  };

  const on: On<{
    change: { enabled: boolean; active: PluginEqPreset };
  }> = (type, listener, options) => {
    need(false);
    const controller = new AbortController();
    const until = [signal, controller.signal, options?.signal].filter(
      (each): each is AbortSignal => !!each,
    );
    events.addEventListener(
      type,
      event =>
        listener(
          (event as CustomEvent<{ enabled: boolean; active: PluginEqPreset }>)
            .detail,
        ),
      { signal: AbortSignal.any(until) },
    );
    return () => controller.abort();
  };

  return {
    get enabled() {
      need(false);
      return eq.enabled;
    },
    async setEnabled(enabled) {
      need(true);
      await save({ ...eq, enabled: enabled === true });
    },
    presets() {
      need(false);
      return structuredClone(eq.presets);
    },
    active() {
      need(false);
      return structuredClone(activePreset(eq));
    },
    async activate(id) {
      need(true);
      if (!eq.presets.some(preset => preset.id === id)) {
        throw new Error(`There is no preset ${id}`);
      }
      await save({ ...eq, activePresetId: id });
    },
    async savePreset(input) {
      need(true);
      const id = input?.id === undefined ? presetId() : String(input.id);
      const replacing = input?.id !== undefined;
      if (replacing) own(id);
      const others = eq.presets.filter(preset => preset.id !== id);
      const preset = sanitizePreset({
        ...input,
        id,
        owner: pluginId,
        name: uniqueName(String(input?.name ?? ''), others),
      });
      if (!preset) throw new Error('A preset needs a name');
      await save({
        ...eq,
        presets: replacing
          ? eq.presets.map(each => (each.id === id ? preset : each))
          : [...eq.presets, preset],
      });
      return id;
    },
    async deletePreset(id) {
      need(true);
      own(id);
      await save({
        ...eq,
        activePresetId:
          eq.activePresetId === id ? FLAT_PRESET_ID : eq.activePresetId,
        presets: eq.presets.filter(preset => preset.id !== id),
      });
    },
    parse: (text, filename) => parseApo(String(text), filename),
    on,
  };
}
