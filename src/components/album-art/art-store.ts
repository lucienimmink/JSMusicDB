import { clear, createStore, get, set } from 'idb-keyval';
import { artName } from '../../utils/editions';
import { fetchArtForAlbum, fetchArtForArtist } from './fetchArt';
import sharedCache from './shared-cache';

/** The art URLs found, shared by every album-art: one database connection. */
export const artStore = createStore('album-art-db', 'album-art-store');

/** At most this long, as node-mp3stream takes a track's art address. */
const MAX_URL = 2048;

/** An address anyone can fetch: https, not a picture kept in this browser. */
const isPublic = (url: unknown): url is string => {
  if (typeof url !== 'string' || url.length > MAX_URL) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * The public address of the art the app shows for an album, for a device
 * to show: the art as the app found it, else as it shows it. None when the
 * app hasn't looked it up yet, or for art that exists only in this browser,
 * such as a picture the user chose.
 */
export const shownArtUrl = async (
  artist: string,
  album: string,
  albumKey?: string,
): Promise<string | undefined> => {
  const key = artName(artist, album, albumKey);
  try {
    const [shown, found] = await Promise.all([
      get<unknown>(key, artStore),
      get<unknown>(`remoteURL-${key}`, artStore),
    ]);
    if (!isPublic(shown)) return undefined;
    return isPublic(found) ? found : shown;
  } catch {
    return undefined;
  }
};

/** How long art that nobody has is not asked for again. */
const MISSING_FOR = 10 * 60 * 1000;

/** The lookups that run, so art on the page more than once is found once. */
const lookups = new Map<string, Promise<string>>();
/** The lookups that found nothing, and when. */
const missing = new Map<string, number>();

/**
 * The address of art as it was found, kept once found. `ids` are what it is
 * looked up by, next to its name: a lookup with an ID may find what one
 * without didn't. `fresh` looks it up again, whatever is kept.
 */
const findArtUrl = async (
  name: string,
  ids: string[],
  lookup: () => Promise<string>,
  fresh: boolean,
): Promise<string> => {
  const stored = `remoteURL-${name}`;
  const question = [name, ...ids].join('\0');
  if (!fresh) {
    const known = await get<string>(stored, artStore);
    if (known) return known;
    if (Date.now() - (missing.get(question) ?? -Infinity) < MISSING_FOR) {
      return '';
    }
  }
  const running = lookups.get(question);
  if (running) return running;
  const search = (async () => {
    try {
      const found = await lookup();
      if (found) {
        missing.delete(question);
        await set(stored, found, artStore).catch(error =>
          console.error('Unable to cache artwork URL:', error),
        );
      } else noteMissing(question);
      return found;
    } catch (error) {
      noteMissing(question);
      throw error;
    } finally {
      lookups.delete(question);
    }
  })();
  lookups.set(question, search);
  return search;
};

/** Offline nothing is found, which says nothing about the art. */
const noteMissing = (question: string) => {
  if (globalThis.navigator?.onLine !== false) missing.set(question, Date.now());
};

/** Tells every album-art that the art was cleared, with a `clear` event. */
export const artEvents = new EventTarget();

/**
 * Forgets all art: what is stored, what this session remembers, and the
 * images the service worker keeps. What is on the page looks its art up again.
 */
export const clearArt = async () => {
  await clear(artStore);
  for (const key of Object.keys(sharedCache)) delete sharedCache[key];
  missing.clear();
  await globalThis.caches?.delete('images').catch(() => false);
  artEvents.dispatchEvent(new Event('clear'));
};

/** What album art is found by: the album, and its IDs when known. */
export interface AlbumArtQuery {
  artist: string;
  album: string;
  mbid?: string;
  /** The album's key in the collection, for the server's art. */
  key?: string;
}

/**
 * An album's art as found on the internet or on the server, kept once
 * found: an album-art shows it, and a device is sent it.
 */
export const findAlbumArtUrl = (
  { artist, album, mbid = '', key = '' }: AlbumArtQuery,
  fresh = false,
): Promise<string> =>
  findArtUrl(
    artName(artist, album, key),
    [mbid, key],
    () => fetchArtForAlbum({ artist, album, id: mbid, key }),
    fresh,
  );

/** An artist's photo, as findAlbumArtUrl finds an album's art. */
export const findArtistArtUrl = (
  artist: string,
  mbid = '',
  fresh = false,
): Promise<string> =>
  findArtUrl(artist, [mbid], () => fetchArtForArtist(artist, mbid), fresh);

/** How long a device waits for art that has yet to be found. */
const FIND_WAIT = 2000;

/**
 * The art to send a device with an album's track: as shownArtUrl, and when
 * the app has none yet, as it finds it, for a moment, so a track that plays
 * before its art has been shown has it too. Not art the user chose: that
 * stays in this browser.
 */
export const artUrlForDevice = async (
  query: AlbumArtQuery,
): Promise<string | undefined> => {
  const shown = artName(query.artist, query.album, query.key);
  try {
    if (await get<unknown>(shown, artStore)) {
      return await shownArtUrl(query.artist, query.album, query.key);
    }
    const found = await Promise.race([
      findAlbumArtUrl(query),
      new Promise<undefined>(resolve => setTimeout(resolve, FIND_WAIT)),
    ]);
    return isPublic(found) ? found : undefined;
  } catch {
    return undefined;
  }
};
