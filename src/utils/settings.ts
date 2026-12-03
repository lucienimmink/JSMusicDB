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
}
export type SettingName = keyof Settings;

export const getLastParsed = () => get<Date | undefined>(LAST_PARSED);
export const setLastParsed = (timestamp: Date) => set(LAST_PARSED, timestamp);
export const getSettings = () => get<Partial<Settings>>(SETTINGS);
export const setSetting = async <K extends SettingName>(
  prop: K,
  value: Settings[K],
) => {
  const settings = (await getSettings()) ?? {};
  settings[prop] = value;
  return set(SETTINGS, settings);
};

/** A stored setting, or `null` when it is unset or falsy. */
export const getSettingByName = async <K extends SettingName>(
  prop: K,
): Promise<Settings[K] | null> => {
  const settings = await getSettings();
  return settings?.[prop] || null;
};
export const getScrobbleCache = () => get(SCROBBLE_CACHE);
export const setScrobbleCache = (cachedTracks: Array<any>) =>
  set(SCROBBLE_CACHE, cachedTracks);
