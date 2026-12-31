import { clear, createStore, get, set } from 'idb-keyval';
import { artName } from '../../utils/editions';
import { forgetWaits, type ArtRequestOptions } from './art-requests';
import { fetchArtForAlbum, fetchArtForArtist } from './fetchArt';
import { directArtUrl, isDirectArt } from './direct-art';
import { forgetLoaded } from './load-image';
import { findPluginArt } from './plugin-art';
import { forgetServerArt } from './server-art';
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

/** The size of art for a device, for a plugin's art that comes in sizes. */
const DEVICE_SIZE = 800;

/** Art as it is kept, as an address: a plugin's own has a mark. */
const addressOf = (kept: unknown) =>
  isDirectArt(kept) ? directArtUrl(kept as string, DEVICE_SIZE) : kept;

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
    const [shown, found] = (
      await Promise.all([
        get<unknown>(key, artStore),
        get<unknown>(`remoteURL-${key}`, artStore),
      ])
    ).map(addressOf);
    if (!isPublic(shown)) return undefined;
    return isPublic(found) ? found : shown;
  } catch {
    return undefined;
  }
};

interface Lookup {
  result: Promise<string>;
  /** Who waits for it; without any it stops. */
  askers: number;
  stop: AbortController;
}

/** The lookups that run, so art on the page more than once is found once. */
const lookups = new Map<string, Lookup>();

/** Waits for a lookup with the others, until the signal aborts. */
const join = (question: string, lookup: Lookup, signal?: AbortSignal) =>
  new Promise<string>((resolve, reject) => {
    lookup.askers++;
    const leave = () => {
      reject(signal!.reason);
      if (--lookup.askers) return;
      if (lookups.get(question) === lookup) lookups.delete(question);
      lookup.stop.abort(signal!.reason);
    };
    signal?.addEventListener('abort', leave, { once: true });
    void lookup.result
      .then(resolve, reject)
      .finally(() => signal?.removeEventListener('abort', leave));
  });

/**
 * The address of art as it was found, kept once found. `ids` are what it is
 * looked up by, next to its name: a lookup with an ID may find what one
 * without didn't. `fresh` looks it up again, whatever is kept. Art that
 * nobody has is asked for every time: what an answer says about asking again
 * is for the requests to keep to (see art-requests.ts).
 */
const findArtUrl = async (
  name: string,
  ids: string[],
  find: (options: ArtRequestOptions) => Promise<string>,
  { fresh = false, avoid, keep = true, signal, first }: FindOptions,
): Promise<string> => {
  const stored = `remoteURL-${name}`;
  const question = [name, ...ids, avoid ?? ''].join('\0');
  if (!fresh) {
    const known = await get<string>(stored, artStore);
    if (known) return known;
  }
  signal?.throwIfAborted();
  const running = lookups.get(question);
  if (running) return join(question, running, signal);
  const stop = new AbortController();
  const result = (async () => {
    const found = await find({ signal: stop.signal, first, avoid });
    if (found && keep) {
      await set(stored, found, artStore).catch(error =>
        console.error('Unable to cache artwork URL:', error),
      );
    }
    return found;
  })();
  const lookup: Lookup = { result, askers: 0, stop };
  lookups.set(question, lookup);
  void result
    .catch(() => undefined)
    .finally(() => {
      if (lookups.get(question) === lookup) lookups.delete(question);
    });
  return join(question, lookup, signal);
};

/** Tells every album-art that the art was cleared, with a `clear` event. */
export const artEvents = new EventTarget();

/** The address art was found at, before it is made to size. */
export const foundArtUrl = (name: string) =>
  get<string>(`remoteURL-${name}`, artStore);

/**
 * Forgets all art: what is stored, what this session remembers, and the
 * images and the answers about them that the service worker keeps. What is on the page looks its art up again.
 */
export const clearArt = async () => {
  await clear(artStore);
  for (const key of Object.keys(sharedCache)) delete sharedCache[key];
  forgetWaits();
  forgetLoaded();
  forgetServerArt();
  await Promise.all(
    ['images', 'XHR'].map(name =>
      globalThis.caches?.delete(name).catch(() => false),
    ),
  );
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

/** How to look art up; `fresh` also when it is known. */
export interface FindOptions extends ArtRequestOptions {
  fresh?: boolean;
  /** Whether to keep what is found; it is by default. */
  keep?: boolean;
}

/**
 * An album's art as found on the internet or on the server, kept once
 * found: an album-art shows it, and a device is sent it.
 */
export const findAlbumArtUrl = (
  { artist, album, mbid = '', key = '' }: AlbumArtQuery,
  options: FindOptions = {},
): Promise<string> =>
  findArtUrl(
    artName(artist, album, key),
    [mbid, key],
    async how =>
      (await findPluginArt({ artist, album, mbid: mbid || undefined }, how)) ||
      fetchArtForAlbum({ artist, album, id: mbid, key }, how),
    options,
  );

/** An artist's photo, as findAlbumArtUrl finds an album's art. */
export const findArtistArtUrl = (
  artist: string,
  mbid = '',
  options: FindOptions = {},
): Promise<string> =>
  findArtUrl(
    artist,
    [mbid],
    async how =>
      (await findPluginArt({ artist, mbid: mbid || undefined }, how)) ||
      fetchArtForArtist(artist, mbid, how),
    options,
  );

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
    const found = addressOf(
      await Promise.race([
        findAlbumArtUrl(query),
        new Promise<undefined>(resolve => setTimeout(resolve, FIND_WAIT)),
      ]),
    );
    return isPublic(found) ? found : undefined;
  } catch {
    return undefined;
  }
};
