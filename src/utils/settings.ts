import { get, set } from 'idb-keyval';

const LAST_PARSED = 'last-parsed';
const SETTINGS = 'settings';
const SCROBBLE_CACHE = 'scrobble-cache';

export type Theme = 'light' | 'dark' | 'system';

export interface Settings {
  theme: Theme;
  dynamicTheme: boolean;
  visual: boolean;
  classicVis: boolean;
  smallArt: boolean;
  playliststate: boolean;
  manualScrobble: boolean;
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
}
export type SettingName = keyof Settings;

export const getLastParsed = () => get<Date | undefined>(LAST_PARSED);
export const setLastParsed = (timestamp: Date) => set(LAST_PARSED, timestamp);

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  theme: 'system',
  dynamicTheme: true,
  visual: true,
  classicVis: false,
  smallArt: true,
  playliststate: true,
  manualScrobble: false,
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
};

/**
 * The stored settings, read from IndexedDB once and then kept: every change
 * goes through setSetting, which writes it to both.
 */
let stored: Promise<Partial<Settings>> | undefined;
const getStoredSettings = () =>
  (stored ??= get<Partial<Settings>>(SETTINGS).then(
    settings => settings ?? {},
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

export const getSettingByName = async <K extends SettingName>(
  prop: K,
): Promise<Settings[K]> => (await getSettings())[prop];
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
export const getScrobbleCache = () => get(SCROBBLE_CACHE);
export const setScrobbleCache = (cachedTracks: Array<any>) =>
  set(SCROBBLE_CACHE, cachedTracks);
