import { beforeEach, describe, expect, it, vi } from 'vitest';

// two databases, as in the browser: the app's own and the plugins' state
const { app, plugins, range } = vi.hoisted(() => ({
  app: new Map<string, unknown>(),
  plugins: new Map<string, unknown>(),
  range: vi.fn((lower: string, upper: string) => ({ lower, upper })),
}));
vi.mock('idb-keyval', () => ({
  createStore: (name: string) =>
    name === 'jsmusicdb-plugins'
      ? plugins
      : async (
          _mode: string,
          use: (store: unknown) => Promise<void>,
        ): Promise<void> => {
          const transaction: { oncomplete?: () => void } = {};
          const done = use({
            transaction,
            delete: ({ lower, upper }: { lower: string; upper: string }) => {
              for (const key of app.keys()) {
                if (key >= lower && key <= upper) app.delete(key);
              }
            },
          });
          transaction.oncomplete?.();
          return done;
        },
  get: async (key: string, store = app) => structuredClone(store.get(key)),
  set: async (key: string, value: unknown, store = app) =>
    void store.set(key, structuredClone(value)),
}));
vi.stubGlobal('IDBKeyRange', { bound: range });

/** As after the app starts again: the settings are read anew. */
const start = async () => {
  vi.resetModules();
  const { PluginDeviceState } = await import('./device-state');
  const device = new PluginDeviceState();
  await device.load();
  return device;
};

beforeEach(() => {
  app.clear();
  plugins.clear();
});

describe('moving listening history to its plugin', () => {
  it('moves the settings under the names the plugin gives them', async () => {
    app.set('settings', {
      theme: 'dark',
      historySource: 'listenbrainz',
      historyPeriod: 'all',
      historyHomePanel: false,
      historyOnlyOwned: true,
    });
    const device = await start();
    expect(device.value('history', 'source')).toBe('ListenBrainz');
    expect(device.value('history', 'period')).toBe('All time');
    expect(device.value('history', 'homePanel')).toBe(false);
    expect(device.value('history', 'onlyOwned')).toBe(true);
    expect(app.get('settings')).toEqual({ theme: 'dark' });
    // and they are there the next time
    expect((await start()).value('history', 'period')).toBe('All time');
  });

  it('leaves what was never set to the plugin', async () => {
    app.set('settings', { historyPeriod: 'month', historySource: 'unknown' });
    const device = await start();
    expect(device.value('history', 'period')).toBe('Month');
    expect(device.value('history', 'source')).toBeUndefined();
    expect(device.value('history', 'homePanel')).toBeUndefined();
  });

  it("keeps what is set for the plugin, and other plugins' settings", async () => {
    plugins.set('settings', {
      history: { period: 'Year' },
      lyrics: { size: 2 },
    });
    app.set('settings', { historyPeriod: 'month', historyOnlyOwned: true });
    const device = await start();
    expect(device.value('history', 'period')).toBe('Year');
    expect(device.value('history', 'onlyOwned')).toBe(true);
    expect(device.value('lyrics', 'size')).toBe(2);
  });

  it('removes only the answers the app kept for it', async () => {
    app.set('history:overview:lastfm:me:week', {});
    app.set('history:count:lastfm:me:1:2', 3);
    app.set('recentlyplayed', []);
    await start();
    expect([...app.keys()]).toEqual(['recentlyplayed']);
  });

  it('runs once', async () => {
    await start();
    app.set('settings', { historyPeriod: 'month' });
    expect((await start()).value('history', 'period')).toBeUndefined();
  });

  it('keeps the old settings and tries again when saving fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    app.set('settings', { historyPeriod: 'month' });
    const save = vi.spyOn(plugins, 'set').mockImplementation(() => {
      throw new Error('full');
    });
    await start();
    expect(app.get('settings')).toEqual({ historyPeriod: 'month' });
    save.mockRestore();
    error.mockRestore();
    expect((await start()).value('history', 'period')).toBe('Month');
    expect(app.get('settings')).toEqual({});
  });
});
