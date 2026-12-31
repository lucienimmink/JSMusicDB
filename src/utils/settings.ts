import { get, set } from 'idb-keyval';
import { DEFAULT_EQ_SETTINGS } from './eq/defaults';
import type { EqSettings } from './eq/model';

const LAST_PARSED = 'last-parsed';
const SETTINGS = 'settings';

export type Theme = 'light' | 'dark' | 'system';

/** Headings of lists stay in sight or scroll along; as the skin has it when empty. */
export type Headings = '' | 'sticky' | 'scroll';

export interface Settings {
  theme: Theme;
  /** The chosen skin, as `{plugin}/{id}`; the app's own look when empty. */
  skin: string;
  dynamicTheme: boolean;
  headings: Headings;
  visual: boolean;
  /** The chosen visualizer, as `{plugin}/{id}`; the first when empty. */
  visualizer: string;
  smallArt: boolean;
  /** The playlist over Now playing is open, on wide windows. */
  playlistPane: boolean;
  playliststate: boolean;
  continues: boolean;
  /** What picks the next playlist, as `{plugin}/{id}`; the app when empty. */
  continuesWith: string;
  replaygain: boolean;
  followTrack: boolean;
  browseColumns: boolean;
  /** The bar of letters under the header bar, on wide screens. */
  letterBar: boolean;
  /** Height of the column browser's panes, in percent of the viewport. */
  browseSplit: number;
  showNowPlayingInAlbumOverlay: boolean;
  feed: string;
  recentlyListenedLimit: string;
  listenbrainzToken: string;
  playlistSize: number;
  /** The parametric equalizer and its presets (utils/eq). */
  eq: EqSettings;
  /** Stereo balance, from -1 (left) through 0 (centre) to 1 (right). */
  balance: number;
  /** The DAC players, by target id, that play with the equalizer and balance too. */
  soundTargets: string[];
  /** Play on, and following what other devices play. */
  playOn: boolean;
  /** The installed app can be played on from the account's other devices. */
  playHere: boolean;
  /** How the account's other devices list this one; empty for the browser and system's name. */
  deviceName: string;
}
export type SettingName = keyof Settings;

export const getLastParsed = () => get<Date | undefined>(LAST_PARSED);
export const setLastParsed = (timestamp: Date) => set(LAST_PARSED, timestamp);

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  theme: 'system',
  skin: '',
  dynamicTheme: true,
  headings: '',
  visual: true,
  visualizer: '',
  smallArt: true,
  playlistPane: false,
  playliststate: true,
  continues: true,
  continuesWith: '',
  replaygain: true,
  followTrack: true,
  browseColumns: false,
  letterBar: false,
  browseSplit: 33,
  showNowPlayingInAlbumOverlay: true,
  feed: '',
  recentlyListenedLimit: '4',
  listenbrainzToken: '',
  playlistSize: 100,
  eq: DEFAULT_EQ_SETTINGS,
  balance: 0,
  soundTargets: [],
  playOn: true,
  playHere: true,
  deviceName: '',
};

/** The LEDs were a switch, `classicVis`, before visualizers were plugins. */
const migrateVisualizer = (
  settings: Partial<Settings> & { classicVis?: boolean },
): Partial<Settings> => {
  const { classicVis, ...rest } = settings;
  return classicVis ? { visualizer: 'spectrum-analyser/leds', ...rest } : rest;
};

/**
 * The stored settings, read from IndexedDB once and then kept: every change
 * goes through setSetting, which writes it to both.
 */
let stored: Promise<Partial<Settings>> | undefined;
const getStoredSettings = () =>
  (stored ??= get<Partial<Settings>>(SETTINGS).then(
    settings => migrateVisualizer(settings ?? {}),
    error => {
      // try the database again next time
      stored = undefined;
      throw error;
    },
  ));

export const getSettings = async (): Promise<Settings> => ({
  ...DEFAULT_SETTINGS,
  ...(await getStoredSettings()),
});
export const setSetting = async <K extends SettingName>(
  prop: K,
  value: Settings[K],
) => {
  const settings = await getStoredSettings();
  settings[prop] = value;
  return set(SETTINGS, settings);
};

/**
 * Settings the app no longer has: gives those that are stored to `use`, and
 * removes them when it is done with them.
 */
export const takeStoredSettings = async (
  names: string[],
  use: (stored: Record<string, unknown>) => Promise<void>,
) => {
  const settings = (await getStoredSettings()) as Record<string, unknown>;
  const found = names.filter(name => Object.hasOwn(settings, name));
  if (!found.length) return;
  await use(Object.fromEntries(found.map(name => [name, settings[name]])));
  for (const name of found) delete settings[name];
  await set(SETTINGS, settings);
};

export const getSettingByName = async <K extends SettingName>(
  prop: K,
): Promise<Settings[K]> => (await getSettings())[prop];
export const RECENTLY_LISTENED_LIMIT = { min: 1, max: 10 } as const;
export const PLAYLIST_SIZE = {
  default: DEFAULT_SETTINGS.playlistSize,
  min: 10,
  max: 250,
} as const;

export const getPlaylistSize = async (): Promise<number> => {
  const size = await getSettingByName('playlistSize');
  return Number.isInteger(size) &&
    size >= PLAYLIST_SIZE.min &&
    size <= PLAYLIST_SIZE.max
    ? size
    : PLAYLIST_SIZE.default;
};
