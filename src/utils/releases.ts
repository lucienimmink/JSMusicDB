import type { MusicDB } from '../components/musicdb';
import musicdb from '../components/musicdb';
import type { PluginReleaseSource } from '../plugins/api.js';
import type { PluginService } from '../services/plugin-service';
import { getJwt, getServer } from './node-mp3stream';
import {
  distinctReleases,
  parseReleaseFeed,
  readReleaseFeed,
  safeLink,
  type Release,
} from './release-feed';
import { getSettingByName } from './settings';

type Plugins = Pick<PluginService, 'releaseSources' | 'on'>;

/** How long a source's releases are used before it is asked again. */
const FRESH_MS = 60 * 60 * 1000;

const answers = new WeakMap<
  PluginReleaseSource,
  { at: number; releases: ReturnType<PluginReleaseSource['read']> }
>();

const readSource = (source: PluginReleaseSource) => {
  const known = answers.get(source);
  if (known && Date.now() - known.at < FRESH_MS) return known.releases;
  const releases = (async () => source.read())();
  answers.set(source, { at: Date.now(), releases });
  releases.catch(() => answers.delete(source));
  return releases;
};

const fromFeed = async (mdb: MusicDB): Promise<Release[]> => {
  const url = await getSettingByName('feed');
  if (!url) return [];
  const [jwt, server] = await Promise.all([getJwt(), getServer()]);
  if (!jwt || !server) return [];
  return parseReleaseFeed(await readReleaseFeed(server, jwt, url), mdb);
};

/** The releases of a plugin, by artists that are in the collection. */
const fromSource = async (
  source: PluginReleaseSource,
  mdb: MusicDB,
): Promise<Release[]> => {
  const found = await readSource(source);
  if (!Array.isArray(found)) throw new Error('read() resolves with a list');
  return found.flatMap(({ artist, album, link, isHires }) => {
    if (!artist || !album) return [];
    const known = mdb.getArtistByName(String(artist));
    if (!known) return [];
    return [
      {
        artist: String(artist),
        artistKey: known.escapedName,
        album: String(album),
        link: safeLink(link),
        isHires: isHires === true,
      },
    ];
  });
};

/**
 * New releases by artists in the collection: of the feed in Preferences, and
 * of the plugins that have some. One that fails leaves the others.
 */
export const loadReleases = async (
  plugins: Plugins | undefined,
): Promise<Release[]> => {
  const mdb = await musicdb;
  const lists = await Promise.all(
    [
      () => fromFeed(mdb),
      ...(plugins?.releaseSources() ?? []).map(
        ({ item }) =>
          () =>
            fromSource(item.source, mdb),
      ),
    ].map(read =>
      read().catch((error): Release[] => {
        console.error('Unable to load new releases:', error);
        return [];
      }),
    ),
  );
  return distinctReleases(lists.flat());
};

/** Calls `update` when there are other release sources than before. */
export const watchReleaseSources = (
  plugins: Plugins,
  signal: AbortSignal,
  update: () => void,
) => {
  let known: PluginReleaseSource[] = [];
  const look = () => {
    const now = plugins.releaseSources().map(({ item }) => item.source);
    const same =
      now.length === known.length && now.every((item, i) => item === known[i]);
    known = now;
    if (!same) update();
  };
  plugins.on('change', look, { signal });
  look();
};
