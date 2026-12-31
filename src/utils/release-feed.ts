import type { MusicDB } from '../components/musicdb';
import { getRSSFeed } from './node-mp3stream';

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
/** Between album and artist, as ListenBrainz writes it. */
const BY = /\s+by\s+/gi;
/** A compilation's: in many collections, but nobody to follow. */
const VARIOUS = /^various artists$/i;
/** How long a feed is used before it is read again. */
const FRESH_MS = 60 * 60 * 1000;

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

/**
 * Splits "Album by Artist". Both can hold a "by" (Stand by Me), so each is
 * tried, the last one first, and the first whose artist is in the library wins.
 */
const splitByTitle = (title: string, mdb: ArtistLookup) => {
  for (const by of [...title.matchAll(BY)].reverse()) {
    const album = title.slice(0, by.index).trim();
    const artist = title.slice(by.index + by[0].length).trim();
    if (!artist || !album || VARIOUS.test(artist)) continue;
    const libraryArtist = mdb.getArtistByName(artist);
    if (libraryArtist) return { artist, album, libraryArtist };
  }
  return undefined;
};

/**
 * ListenBrainz's page of a release: a new one often isn't there yet ("Page not
 * found"), while MusicBrainz, where it comes from, has it by the same ID.
 */
const LISTENBRAINZ_RELEASE =
  /^https:\/\/listenbrainz\.org\/release\/+([\da-f-]{36})\/?$/i;

/** The page of an item: the text of RSS's <link>, the address in Atom's. */
const linkOf = (item: Element) => {
  const links = [...item.querySelectorAll('link')];
  const page =
    links.find(
      link => (link.getAttribute('rel') ?? 'alternate') === 'alternate',
    ) ?? links[0];
  const address = page?.getAttribute('href') ?? page?.textContent;
  return address
    ?.trim()
    .replace(LISTENBRAINZ_RELEASE, 'https://musicbrainz.org/release/$1');
};

export const parseReleaseItem = (
  item: Element,
  mdb: ArtistLookup,
): Release | undefined => {
  const title = item.querySelector('title')?.textContent?.trim();
  if (!title) return undefined;
  const split =
    item.localName === 'entry'
      ? (splitByTitle(title, mdb) ?? splitTitle(title, mdb))
      : splitTitle(title, mdb);
  if (!split) return undefined;
  return {
    artist: split.artist,
    artistKey: split.libraryArtist.escapedName,
    album: split.album.replace(LOSSLESS, '').trim(),
    link: safeLink(linkOf(item)),
    isHires: LOSSLESS.test(title),
  };
};

/** Parses an RSS or Atom feed into releases by artists that are in the library. */
export const parseReleaseFeed = (xml: string, mdb: ArtistLookup) => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('The release feed is not valid XML');
  }
  return distinctReleases(
    [...doc.querySelectorAll('item, entry')].flatMap(
      item => parseReleaseItem(item, mdb) ?? [],
    ),
  );
};

/** Each release once: another edition of it is left out. */
export const distinctReleases = (releases: Release[]) => {
  const seen = new Set<string>();
  return releases.filter(release => {
    const key = `${release.artistKey}\n${release.album.toLowerCase()}\n${release.isHires}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

let latest: { url: string; at: number; feed: Promise<string> } | undefined;

/** The feed's text, for the home page and every artist page: read once an hour. */
export const readReleaseFeed = (server: string, jwt: string, url: string) => {
  const now = Date.now();
  if (latest?.url === url && now - latest.at < FRESH_MS) return latest.feed;
  const feed = getRSSFeed(server, jwt, url);
  const reading = { url, at: now, feed };
  latest = reading;
  feed.catch(() => {
    if (latest === reading) latest = undefined;
  });
  return feed;
};
