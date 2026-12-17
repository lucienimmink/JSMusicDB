import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
}));

const { createEqualizer } = await import('./equalizer');
const { settingsService } = await import('../services/settings-service');
const { getSettingByName, setSetting } = await import('../utils/settings');

const peak = {
  type: 'peak' as const,
  frequency: 1000,
  q: 1,
  gain: 3,
  enabled: true,
};
const mine = {
  id: 'mine',
  name: 'Mine',
  autoPreamp: true,
  preamp: 0,
  bands: [peak],
};

describe('host.equalizer', () => {
  let controller: AbortController;
  const equalizer = (permissions: string[], id = 'plugin') =>
    createEqualizer(id, permissions, controller.signal);

  beforeEach(async () => {
    controller = new AbortController();
    // through the settings, which keep what they read
    await setSetting('eq', {
      enabled: true,
      activePresetId: 'mine',
      presets: [mine as never],
    });
  });
  afterEach(() => {
    controller.abort();
    db.clear();
  });

  it('reads with equalizer:read, as copies', async () => {
    const eq = await equalizer(['equalizer:read']);
    expect(eq.enabled).toBe(true);
    expect(eq.presets().map(preset => preset.name)).toEqual(['Flat', 'Mine']);
    const active = eq.active();
    active.bands[0].gain = 99;
    expect(eq.active().bands[0].gain).toBe(3);
  });

  it('needs the permissions in plugin.json', async () => {
    const none = await equalizer([]);
    expect(() => none.enabled).toThrow(
      'equalizer:read is not in the permissions of plugin.json',
    );
    expect(() => none.on('change', () => {})).toThrow('equalizer:read');
    const reader = await equalizer(['equalizer:read']);
    await expect(reader.setEnabled(false)).rejects.toThrow(
      'equalizer:write is not in the permissions of plugin.json',
    );
    await expect(reader.savePreset({ ...mine, id: undefined })).rejects.toThrow(
      'equalizer:write',
    );
  });

  it('saves presets of its own, within the limits and with a free name', async () => {
    const eq = await equalizer(['equalizer:write']);
    const id = await eq.savePreset({
      name: 'Mine',
      autoPreamp: false,
      preamp: 12,
      bands: [{ ...peak, frequency: 1, gain: 100 }, { type: 'bogus' } as never],
    });
    const saved = (await getSettingByName('eq')).presets.find(
      preset => preset.id === id,
    );
    expect(saved).toEqual({
      id,
      name: 'Mine 2',
      autoPreamp: false,
      preamp: 0,
      bands: [{ ...peak, frequency: 10, gain: 30 }],
      owner: 'plugin',
    });
    // and replaces it
    await eq.savePreset({ ...saved!, id, name: 'Renamed' });
    expect(eq.presets().find(preset => preset.id === id)?.name).toBe('Renamed');
  });

  it("never changes or deletes another's preset", async () => {
    const eq = await equalizer(['equalizer:write']);
    await expect(eq.savePreset({ ...mine })).rejects.toThrow(
      'Preset mine was not saved by this plugin',
    );
    await expect(eq.deletePreset('mine')).rejects.toThrow('not saved by');
    await expect(eq.deletePreset('flat')).rejects.toThrow('not saved by');
    await expect(eq.activate('nope')).rejects.toThrow('There is no preset');
  });

  it('plays Flat after deleting the active preset', async () => {
    const eq = await equalizer(['equalizer:write']);
    const id = await eq.savePreset({ ...mine, id: undefined, name: 'Own' });
    await eq.activate(id);
    expect(eq.active().id).toBe(id);
    await eq.deletePreset(id);
    expect(eq.active().id).toBe('flat');
    expect((await getSettingByName('eq')).presets).toHaveLength(2);
  });

  it('tells of changes, until the plugin stops', async () => {
    const eq = await equalizer(['equalizer:read']);
    const listener = vi.fn();
    eq.on('change', listener);
    settingsService.notifyChange({
      setting: 'eq',
      value: { enabled: false, activePresetId: 'flat', presets: [] },
    });
    expect(listener).toHaveBeenCalledWith({
      enabled: false,
      active: expect.objectContaining({ id: 'flat' }),
    });
    expect(eq.enabled).toBe(false);
    controller.abort();
    settingsService.notifyChange({ setting: 'balance', value: 0 });
    settingsService.notifyChange({
      setting: 'eq',
      value: { enabled: true, activePresetId: 'flat', presets: [] },
    });
    expect(listener).toHaveBeenCalledOnce();
  });

  it('parses APO text as the app does', async () => {
    const eq = await equalizer(['equalizer:read']);
    expect(
      eq.parse('Preamp: -1 dB\nFilter: ON PK Fc 100 Hz Gain 1 dB Q 1', 'x.txt'),
    ).toMatchObject({ name: 'x', preamp: -1, bands: [{ type: 'peak' }] });
  });
});
