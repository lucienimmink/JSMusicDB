import { createStore } from 'idb-keyval';
import type { SettingValue } from '../../plugins/api.js';
import { takeStoredSettings } from '../../utils/settings';

/** The plugin that listening history became. */
export const HISTORY_PLUGIN = 'history';

const SOURCE = { lastfm: 'Last.fm', listenbrainz: 'ListenBrainz' };
const PERIOD = {
  week: 'Week',
  month: 'Month',
  year: 'Year',
  all: 'All time',
};

const choice = (names: Record<string, string>) => (value: unknown) =>
  typeof value === 'string' && Object.hasOwn(names, value)
    ? names[value]
    : undefined;
const boolean = (value: unknown) =>
  typeof value === 'boolean' ? value : undefined;

/** The app's setting, the plugin's, and how its value is written there. */
const SETTINGS: Record<
  string,
  [string, (value: unknown) => SettingValue | undefined]
> = {
  historySource: ['source', choice(SOURCE)],
  historyPeriod: ['period', choice(PERIOD)],
  historyHomePanel: ['homePanel', boolean],
  historyOnlyOwned: ['onlyOwned', boolean],
};

/** The app's answers of Last.fm and ListenBrainz: the plugin has its own. */
const forgetAnswers = () =>
  createStore('keyval-store', 'keyval')('readwrite', store => {
    store.delete(IDBKeyRange.bound('history:', 'history:\uffff'));
    return new Promise<void>((resolve, reject) => {
      store.transaction.oncomplete = () => resolve();
      store.transaction.onabort = store.transaction.onerror = () =>
        reject(store.transaction.error);
    });
  });

/**
 * Listening history was part of the app until 4.12. Hands its settings to
 * `save`, under the plugin's names, and removes them and its answers from the
 * app's own store once they are saved. Whether the plugin is installed does
 * not matter: its settings wait for it.
 */
export const migrateHistory = async (
  save: (values: Record<string, SettingValue>) => Promise<void>,
) => {
  await takeStoredSettings(Object.keys(SETTINGS), async stored => {
    const values: Record<string, SettingValue> = {};
    for (const [name, [key, convert]] of Object.entries(SETTINGS)) {
      const value = convert(stored[name]);
      if (value !== undefined) values[key] = value;
    }
    await save(values);
  });
  await forgetAnswers();
};
