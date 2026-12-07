import type { MusicDB } from '../components/musicdb';

export interface Release {
  /** Artist name as written in the feed. */
  artist: string;
  /** The library artist's escapedName, to match it against routes. */
  artistKey: string;
  album: string;
  /** Only http(s) links are kept; anything else is dropped. */
  link?: string;
  isHires: boolean;
}

type ArtistLookup = Pick<MusicDB, 'getArtistByName'>;

const LOSSLESS = /\s*\(Lossless\)/i;
// A dash between artist and album: hyphen, en dash or em dash.
const SEPARATOR = /\s*[-–—]\s*/g;

/** Returns the URL when it is an http(s) link, so a feed cannot inject e.g. javascript: URLs. */
export const safeLink = (raw?: string | null) => {
  if (!raw) return undefined;
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Splits "Artist - Album" into a library artist and an album. Artist names can
 * hold dashes themselves (Static-X, Jay-Z), so every dash is tried, spaced
 * dashes first, and the first split whose artist is in the library wins.
 */
const splitTitle = (title: string, mdb: ArtistLookup) => {
  const dashes = [...title.matchAll(SEPARATOR)].sort(
    (a, b) => Number(/\s/.test(b[0])) - Number(/\s/.test(a[0])),
  );
  for (const dash of dashes) {
    const artist = title.slice(0, dash.index).trim();
    const album = title.slice(dash.index + dash[0].length).trim();
    if (!artist || !album) continue;
    const libraryArtist = mdb.getArtistByName(artist);
    if (libraryArtist) return { artist, album, libraryArtist };
  }
  return undefined;
};

export const parseReleaseItem = (
  item: Element,
  mdb: ArtistLookup,
): Release | undefined => {
  const title = item.querySelector('title')?.textContent?.trim();
  if (!title) return undefined;
  const split = splitTitle(title, mdb);
  if (!split) return undefined;
  return {
    artist: split.artist,
    artistKey: split.libraryArtist.escapedName,
    album: split.album.replace(LOSSLESS, '').trim(),
    link: safeLink(item.querySelector('link')?.textContent),
    isHires: LOSSLESS.test(title),
  };
};

/** Parses an RSS feed into releases by artists that are in the library. */
export const parseReleaseFeed = (xml: string, mdb: ArtistLookup) => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('The release feed is not valid XML');
  }
  return [...doc.querySelectorAll('item')].flatMap(item => {
    const release = parseReleaseItem(item, mdb);
    return release ? [release] : [];
  });
};
