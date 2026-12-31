import type { MusicDB } from '../components/musicdb';
import musicdb from '../components/musicdb';
import type { PluginReleaseSource } from '../plugins/api.js';
import type { PluginService } from '../services/plugin-service';

export interface Release {
  /** Artist name as its source writes it. */
  artist: string;
  /** The library artist's escapedName, to match it against routes. */
  artistKey: string;
  album: string;
  /** Only http(s) links are kept; anything else is dropped. */
  link?: string;
  isHires: boolean;
}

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

/** Returns the URL when it is an http(s) link, so a source cannot inject e.g. javascript: URLs. */
const safeLink = (raw?: string | null) => {
  if (!raw) return undefined;
  try {
    const url = new URL(String(raw).trim());
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
};

/** Each release once: another edition of it is left out. */
const distinctReleases = (releases: Release[]) => {
  const seen = new Set<string>();
  return releases.filter(release => {
    const key = `${release.artistKey}\n${release.album.toLowerCase()}\n${release.isHires}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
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
 * New releases by artists in the collection, of the plugins that have some.
 * One that fails leaves the others.
 */
export const loadReleases = async (
  plugins: Plugins | undefined,
): Promise<Release[]> => {
  const mdb = await musicdb;
  const lists = await Promise.all(
    (plugins?.releaseSources() ?? []).map(({ item }) =>
      fromSource(item.source, mdb).catch((error): Release[] => {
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
