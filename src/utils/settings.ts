import { get, set } from 'idb-keyval';

const LAST_PARSED = 'last-parsed';
const SETTINGS = 'settings';
const SCROBBLE_CACHE = 'scrobble-cache';

export type Theme = 'light' | 'dark' | 'system';

/** User settings, stored together in IndexedDB. */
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
  showNowPlayingInAlbumOverlay: boolean;
  /** URL of the RSS feed with new releases. */
  feed: string;
  recentlyListenedLimit: string;
  listenbrainzToken: string;
  /** Number of tracks in a generated playlist. */
  playlistSize: number;
}
export type SettingName = keyof Settings;

export const getLastParsed = () => get<Date | undefined>(LAST_PARSED);
export const setLastParsed = (timestamp: Date) => set(LAST_PARSED, timestamp);

/** Used for every setting the user has not changed. */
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
  showNowPlayingInAlbumOverlay: true,
  feed: '',
  recentlyListenedLimit: '4',
  listenbrainzToken: '',
  playlistSize: 100,
};

/** Only the settings the user changed; defaults are never stored. */
const getStoredSettings = () => get<Partial<Settings>>(SETTINGS);

/** All settings: the user's changes on top of the defaults. */
export const getSettings = async (): Promise<Settings> => ({
  ...DEFAULT_SETTINGS,
  ...(await getStoredSettings()),
});
export const setSetting = async <K extends SettingName>(
  prop: K,
  value: Settings[K],
) => {
  const settings = (await getStoredSettings()) ?? {};
  settings[prop] = value;
  return set(SETTINGS, settings);
};

/** A setting as the user set it, or its default. */
export const getSettingByName = async <K extends SettingName>(
  prop: K,
): Promise<Settings[K]> => (await getSettings())[prop];
export const PLAYLIST_SIZE = {
  default: DEFAULT_SETTINGS.playlistSize,
  min: 10,
  max: 250,
} as const;

/** The stored playlist size, or the default when unset or out of range. */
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
