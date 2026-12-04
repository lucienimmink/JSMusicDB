import { beforeEach, expect, test, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => structuredClone(store.get(key)),
  set: async (key: string, value: unknown) => {
    store.set(key, structuredClone(value));
  },
}));

const { DEFAULT_SETTINGS, getSettingByName, getSettings, setSetting } =
  await import('./settings');

beforeEach(() => store.clear());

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
