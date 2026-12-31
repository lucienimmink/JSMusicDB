import type { PluginQueueProvider } from '../plugins/api.js';
import { toPluginTrack } from '../plugins/convert.js';
import type { PluginService } from '../services/plugin-service';
import musicdb from '../components/musicdb';
import { getNextPlaylist, type Playlist } from './player';
import { getPlaylistSize, getSettingByName } from './settings';

type Plugins = Pick<PluginService, 'queueProviders'> | undefined;

/** The playlists the app itself has more of. */
const CONTINUES = new Set<string>(['album', 'random', 'radio-pref', 'radio']);
/** Dropped files, and what another device plays, end where they end. */
const ENDS = new Set<string>(['dropped', 'remote']);
/** How long a plugin may think about what follows. */
const TIMEOUT = 60_000;

/** The plugin that picks what follows: the playlist's own, or the chosen one. */
const providerFor = async (playlist: Playlist, plugins: Plugins) => {
  const providers = plugins?.queueProviders() ?? [];
  if (!providers.length || ENDS.has(playlist.type)) return undefined;
  const find = (key: string | undefined) =>
    key ? providers.find(({ item }) => item.key === key)?.item : undefined;
  return (
    find(playlist.provider) ?? find(await getSettingByName('continuesWith'))
  );
};

/** Whether other music follows once this playlist ends. */
export const isFollowed = async (playlist: Playlist, plugins: Plugins) =>
  !ENDS.has(playlist.type) &&
  !!(await getSettingByName('continues')) &&
  (CONTINUES.has(playlist.type) || !!(await providerFor(playlist, plugins)));

const fromProvider = async (
  playlist: Playlist,
  { key, provider }: { key: string; provider: PluginQueueProvider },
): Promise<Playlist> => {
  const signal = AbortSignal.timeout(TIMEOUT);
  const late = new Promise<never>((_, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason as Error), {
      once: true,
    }),
  );
  const answer = await Promise.race([
    provider.next({
      name: playlist.name,
      tracks: playlist.tracks.map(toPluginTrack),
      max: await getPlaylistSize(),
      signal,
    }),
    late,
  ]);
  const tracks = await (await musicdb).findTracksByIds(answer?.tracks ?? []);
  if (!tracks.length) throw new Error(`${provider.title} has no tracks`);
  return {
    name: String(answer.name ?? provider.title),
    tracks,
    index: 0,
    type: 'playlist',
    ...(answer.plays && { playcounts: { ...answer.plays } }),
    // it goes on as it started, also when another is chosen by then
    ...(playlist.provider === key && { provider: key }),
  };
};

/**
 * The playlist to follow this one: from a plugin, when one is to pick it, and
 * else, or when that fails, more of the same.
 */
export const getFollowing = async (
  playlist: Playlist,
  plugins: Plugins,
): Promise<Playlist> => {
  const item = await providerFor(playlist, plugins);
  if (!item) return getNextPlaylist(playlist);
  try {
    return await fromProvider(playlist, item);
  } catch (error) {
    if (!CONTINUES.has(playlist.type)) throw error;
    console.error(`${item.title} failed:`, error);
    return getNextPlaylist(playlist);
  }
};
