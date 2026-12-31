import type { ArtOutcome, ArtProgress } from '../../services/art-service';
import { artistName } from '../../utils/album-info';
import { artName } from '../../utils/editions';
import musicdb from '../musicdb';
import { artFetch, mayAsk, type ArtRequestOptions } from './art-requests';
import { findAlbumArtUrl, findArtistArtUrl } from './art-store';
import { isDirectArt } from './direct-art';
import { isRefused } from './load-image';
import { CLOUDINARY, baseImageUrl } from './provider/cloudinary';
import { findServerArt } from './server-art';

/**
 * At most this many at once: fewer than MAX_IMAGES, so there is always room
 * for the art of the page.
 */
const AT_ONCE = 4;

/** As an <img> asks, as Cloudinary picks the format by it. */
const ACCEPT =
  'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8';

/**
 * Cloudinary gives up on a source that is slow, and keeps to that for a few
 * minutes. It mostly gets it another time.
 */
const RETRY_AFTER = 5 * 60_000;
const TRIES = 3;

interface Item {
  name: string;
  /** What its art is kept by. */
  artKey: string;
  isAlbum: boolean;
  find: (options: ArtRequestOptions) => Promise<string>;
}

interface Job {
  item: Item;
  tries: number;
  /** Not before then. */
  from: number;
}

const listItems = async (): Promise<Item[]> => {
  const mdb = await musicdb;
  return [
    ...mdb.sortedAlbums.map((album): Item => {
      const artist = artistName(album.artist);
      const { name, mbid, key } = album;
      return {
        name: `${artist} - ${name}`,
        artKey: artName(artist, name, key),
        isAlbum: true,
        find: how => findAlbumArtUrl({ artist, album: name, mbid, key }, how),
      };
    }),
    ...mdb.artistsList().map((artist): Item => {
      const name = artistName(artist);
      return {
        name,
        artKey: name,
        isAlbum: false,
        find: how => findArtistArtUrl(name, artist.mbid, how),
      };
    }),
  ];
};

/** Waits, until the signal aborts at most. */
const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>(resolve => {
    const wake = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', wake);
      resolve();
    };
    const timer = setTimeout(wake, ms);
    signal.addEventListener('abort', wake, { once: true });
    if (signal.aborted) wake();
  });

/**
 * Looks up the art of every album and artist, and has Cloudinary get it and
 * make it to the size of the grids, unless the server has it at that size. Getting it is what takes Cloudinary
 * seconds; from then on another size takes it far less. Only the headers come
 * here, not the images. What is done already takes hardly any time, so it can
 * be stopped and started again.
 */
export const prepareArt = async (
  signal: AbortSignal,
  onProgress: (progress: ArtProgress) => void,
): Promise<ArtOutcome> => {
  const items = await listItems();
  const total = items.length;
  const jobs = items.map((item): Job => ({ item, tries: 0, from: 0 }));
  let done = 0;
  let found = 0;
  let failed = 0;
  let ended: ArtOutcome['ended'];
  /** Wakes the others that wait once it has to end. */
  const over = new AbortController();
  const awake = AbortSignal.any([signal, over.signal]);

  /** Whether it is done with: false for art to ask for another time. */
  const prepare = async ({ artKey, isAlbum, find }: Item): Promise<boolean> => {
    // art nobody has, or that can't be looked up now
    const url = await find({ signal }).catch(() => '');
    signal.throwIfAborted();
    if (!url) return true;
    // shows from its own address
    if (isDirectArt(url)) {
      found++;
      return true;
    }
    // ready on the user's own server: Cloudinary has nothing to make
    if (await findServerArt(artKey, true)) {
      signal.throwIfAborted();
      found++;
      return true;
    }
    signal.throwIfAborted();
    const image = baseImageUrl(url, isAlbum);
    try {
      const response = await artFetch(
        image,
        { method: 'HEAD', headers: { Accept: ACCEPT }, timeout: 30_000 },
        { signal, image: true },
      );
      if (response.ok) found++;
      return response.ok || isRefused(response);
    } catch {
      signal.throwIfAborted();
      return false;
    }
  };

  const mayGoOn = () => {
    if (navigator.onLine === false) ended ??= 'offline';
    else if (!mayAsk(CLOUDINARY)) ended ??= 'busy';
    if (ended) over.abort();
    return !ended;
  };

  const work = async () => {
    let job: Job | undefined;
    while ((job = jobs.shift())) {
      const wait = job.from - Date.now();
      if (wait > 0) await pause(wait, awake);
      signal.throwIfAborted();
      if (!mayGoOn()) return;
      const { item } = job;
      onProgress({ done, total, current: item.name });
      if (await prepare(item)) done++;
      else if (++job.tries < TRIES) {
        job.from = Date.now() + RETRY_AFTER;
        jobs.push(job);
      } else {
        failed++;
        done++;
      }
      onProgress({ done, total, current: item.name });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return { found, failed, total, ended };
};
