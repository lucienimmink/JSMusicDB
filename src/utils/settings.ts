import { get, set } from 'idb-keyval';
import { DEFAULT_EQ_SETTINGS, type EqSettings } from './eq/model';

const LAST_PARSED = 'last-parsed';
const SETTINGS = 'settings';

export type Theme = 'light' | 'dark' | 'system';

/** The spectrum, as bars or classic LEDs, or modern or classic VU meters. */
export type VisualStyle = 'spectrum' | 'led' | 'vu' | 'vu-classic';

export interface Settings {
  theme: Theme;
  dynamicTheme: boolean;
  visual: boolean;
  visualStyle: VisualStyle;
  smallArt: boolean;
  playliststate: boolean;
  continues: boolean;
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
}
export type SettingName = keyof Settings;

export const getLastParsed = () => get<Date | undefined>(LAST_PARSED);
export const setLastParsed = (timestamp: Date) => set(LAST_PARSED, timestamp);

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  theme: 'system',
  dynamicTheme: true,
  visual: true,
  visualStyle: 'spectrum',
  smallArt: true,
  playliststate: true,
  continues: true,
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
};

/** Before there were VU meters, the LEDs were a switch: `classicVis`. */
const migrateVisualStyle = (
  settings: Partial<Settings> & { classicVis?: boolean },
): Partial<Settings> => {
  const { classicVis, ...rest } = settings;
  return classicVis ? { visualStyle: 'led', ...rest } : rest;
};

/**
 * The stored settings, read from IndexedDB once and then kept: every change
 * goes through setSetting, which writes it to both.
 */
let stored: Promise<Partial<Settings>> | undefined;
const getStoredSettings = () =>
  (stored ??= get<Partial<Settings>>(SETTINGS).then(
    settings => migrateVisualStyle(settings ?? {}),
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
