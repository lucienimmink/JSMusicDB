import { get, set } from 'idb-keyval';
import type { HistoryPeriod, SourceKind } from './history/model';
import { DEFAULT_EQ_SETTINGS, type EqSettings } from './eq/model';

const LAST_PARSED = 'last-parsed';
const SETTINGS = 'settings';

export type Theme = 'light' | 'dark' | 'system';

export interface Settings {
  theme: Theme;
  dynamicTheme: boolean;
  visual: boolean;
  classicVis: boolean;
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
  /** Listening history: where it comes from when both accounts are linked. */
  historySource: SourceKind;
  /** Listening history: the period it opens with. */
  historyPeriod: HistoryPeriod;
  /** This week's listening as a panel on the home page. */
  historyHomePanel: boolean;
  /** Listening history: leave out what is not in the collection. */
  historyOnlyOwned: boolean;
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
  classicVis: false,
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
  historySource: 'lastfm',
  historyPeriod: 'week',
  historyHomePanel: false,
  historyOnlyOwned: false,
  eq: DEFAULT_EQ_SETTINGS,
  balance: 0,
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
