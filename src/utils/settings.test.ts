import { beforeEach, expect, test, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => structuredClone(store.get(key)),
  set: async (key: string, value: unknown) => {
    store.set(key, structuredClone(value));
  },
}));

let settings: typeof import('./settings');
const { DEFAULT_SETTINGS } = await import('./settings');

beforeEach(async () => {
  store.clear();
  // a fresh module: it keeps what it read
  vi.resetModules();
  settings = await import('./settings');
});
const getSettings = () => settings.getSettings();
const getSettingByName: typeof import('./settings').getSettingByName = name =>
  settings.getSettingByName(name);
const setSetting: typeof import('./settings').setSetting = (name, value) =>
  settings.setSetting(name, value);

test('unset settings use the defaults', async () => {
  expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  expect(await getSettingByName('continues')).toBe(true);
  expect(await getSettingByName('theme')).toBe('system');
  expect(await getSettingByName('recentlyListenedLimit')).toBe('4');
});

test('a setting switched off stays off when its default is on', async () => {
  await setSetting('replaygain', false);
  expect(await getSettingByName('replaygain')).toBe(false);
  expect((await getSettings()).replaygain).toBe(false);
});

test('only changed settings are stored', async () => {
  await setSetting('theme', 'dark');
  expect(store.get('settings')).toEqual({ theme: 'dark' });
});

test('reads the database once, and keeps changes', async () => {
  store.set('settings', { theme: 'dark' });
  expect(await getSettingByName('theme')).toBe('dark');
  store.set('settings', { theme: 'light' });
  expect(await getSettingByName('theme')).toBe('dark');
  await setSetting('visual', false);
  expect(await getSettings()).toMatchObject({ theme: 'dark', visual: false });
  expect(store.get('settings')).toEqual({ theme: 'dark', visual: false });
});

test('the classic LED switch of before becomes the LED visualizer', async () => {
  store.set('settings', { theme: 'dark', classicVis: true });
  expect(await getSettingByName('visualizer')).toBe('spectrum-analyser/leds');
  await setSetting('visualizer', 'a/b');
  expect(store.get('settings')).toEqual({ theme: 'dark', visualizer: 'a/b' });
});

test('the classic LED switch that was off leaves the default', async () => {
  store.set('settings', { classicVis: false });
  expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
});
