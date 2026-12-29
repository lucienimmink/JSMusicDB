import { get, set } from 'idb-keyval';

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

const KEY = 'editions';

let editions = new Map<string, Edition>();
/** The collection has told which there are. */
let noted = false;

/**
 * Those of last time, read as the app starts, so that the album art of a
 * playlist is right before the collection has loaded.
 */
export const readEditions = async () => {
  try {
    const kept = await get<Map<string, Edition>>(KEY);
    if (kept && !noted) editions = kept;
  } catch {
    // known once the collection has loaded
  }
};

const keepEditions = async () => {
  try {
    await set(KEY, editions);
  } catch {
    // full, or not allowed: known again once the collection has loaded
  }
};

/** Takes the editions from a collection's albums, in its order. */
export const noteEditions = (albums: Iterable<EditionAlbum>) => {
  const names = new Set<string>();
  editions = new Map();
  for (const { key, name, year, artist } of albums) {
    const id = `${artist?.key ?? ''}|${name.toUpperCase()}`;
    if (names.has(id)) editions.set(key, { year: year ?? '' });
    else names.add(id);
  }
  noted = true;
  void keepEditions();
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
