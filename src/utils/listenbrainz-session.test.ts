import { beforeEach, expect, test, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => structuredClone(store.get(key)),
  set: async (key: string, value: unknown) => {
    store.set(key, structuredClone(value));
  },
  del: async (key: string) => {
    store.delete(key);
  },
}));

const {
  getLinkedListenBrainzUser,
  isListenBrainzSetUp,
  isListenBrainzSkipped,
  linkListenBrainz,
  resetListenBrainzSetUp,
  skipListenBrainz,
} = await import('./listenbrainz-session');
const { getSettingByName, setSetting } = await import('./settings');

beforeEach(() => store.clear());

test('is not set up without a token or a skip', async () => {
  expect(await isListenBrainzSetUp()).toBe(false);
});

test('is set up once skipped, until the skip is reset', async () => {
  await skipListenBrainz();
  expect(await isListenBrainzSetUp()).toBe(true);
  await resetListenBrainzSetUp();
  expect(await isListenBrainzSetUp()).toBe(false);
});

test('linking saves the token and user and forgets an earlier skip', async () => {
  await skipListenBrainz();
  await linkListenBrainz('token', 'user');
  expect(await getSettingByName('listenbrainzToken')).toBe('token');
  expect(await getLinkedListenBrainzUser()).toBe('user');
  expect(await isListenBrainzSkipped()).toBe(false);
  await setSetting('listenbrainzToken', '');
  expect(await isListenBrainzSetUp()).toBe(false);
});

test('a token set before the set-up step existed counts as set up', async () => {
  await setSetting('listenbrainzToken', 'token');
  expect(await isListenBrainzSetUp()).toBe(true);
});

test('unlinking forgets the user, so the set-up asks again', async () => {
  await linkListenBrainz('token', 'user');
  await setSetting('listenbrainzToken', '');
  await resetListenBrainzSetUp();
  expect(await getLinkedListenBrainzUser()).toBeUndefined();
  expect(await isListenBrainzSetUp()).toBe(false);
});
