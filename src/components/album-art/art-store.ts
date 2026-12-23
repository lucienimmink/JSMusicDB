import { createStore, get, set } from 'idb-keyval';
import { fetchArtForAlbum } from './fetchArt';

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
): Promise<string | undefined> => {
  const key = `${artist}-${album}`;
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
export const findAlbumArtUrl = async ({
  artist,
  album,
  mbid = '',
  key = '',
}: AlbumArtQuery): Promise<string> => {
  const stored = `remoteURL-${artist}-${album}`;
  const known = await get<string>(stored, artStore);
  if (known) return known;
  const found = await fetchArtForAlbum({ artist, album, id: mbid, key });
  if (found) {
    await set(stored, found, artStore).catch(error =>
      console.error('Unable to cache album artwork URL:', error),
    );
  }
  return found;
};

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
  const shown = `${query.artist}-${query.album}`;
  try {
    if (await get<unknown>(shown, artStore)) {
      return await shownArtUrl(query.artist, query.album);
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
