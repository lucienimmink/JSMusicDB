import { createStore, get } from 'idb-keyval';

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
