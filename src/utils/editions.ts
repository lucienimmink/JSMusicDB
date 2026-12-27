/**
 * Albums that share their name and artist with another, such as a remix next
 * to the original. What the app keeps by name, such as album art, is that of
 * the first; every other edition has its own.
 */
export interface Edition {
  /** The year as tagged, which tells it from the others. */
  year: string;
}

interface EditionAlbum {
  key: string;
  name: string;
  year?: string;
  artist?: { key: string };
}

const KEY = 'jsmusicdb-editions';

/**
 * Kept, so that the album art of a playlist from last time is right before
 * the collection has loaded.
 */
const read = (): Map<string, Edition> => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Map(Array.isArray(stored) ? stored : []);
  } catch {
    return new Map();
  }
};

let editions = read();

/** Takes the editions from a collection's albums, in its order. */
export const noteEditions = (albums: Iterable<EditionAlbum>) => {
  const names = new Set<string>();
  editions = new Map();
  for (const { key, name, year, artist } of albums) {
    const id = `${artist?.key ?? ''}|${name.toUpperCase()}`;
    if (names.has(id)) editions.set(key, { year: year ?? '' });
    else names.add(id);
  }
  try {
    localStorage.setItem(KEY, JSON.stringify([...editions]));
  } catch {
    // full, or not allowed: known again once the collection has loaded
  }
};

/** The edition an album is, by its key; none for the first of its name. */
export const editionOf = (key: string | undefined) =>
  key ? editions.get(key) : undefined;

/** What the art of an artist or album is kept under. */
export const artName = (artist: string, album?: string, key?: string) => {
  if (!album) return artist;
  const name = `${artist}-${album}`;
  return editionOf(key) ? `${name}|${key}` : name;
};
