import { values } from 'idb-keyval';
import type { ArtOutcome, ArtProgress } from '../../services/art-service';
import { artistName } from '../../utils/album-info';
import musicdb from '../musicdb';
import { artFetch, mayAsk, type ArtRequestOptions } from './art-requests';
import { artStore, findAlbumArtUrl, findArtistArtUrl } from './art-store';
import { CLOUDINARY, cloudinaryImageUrl } from './provider/cloudinary';

/**
 * At most this many at once: fewer than MAX_IMAGES, so there is always room
 * for the art of the page.
 */
const AT_ONCE = 4;

/** As an <img> asks, as Cloudinary picks the format by it. */
const ACCEPT =
  'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8';

/** The size of art in a grid, when this device has not shown any yet. */
const USUAL_SIZE = 180;

/** Smaller art is that of a list: a grid shows the most of it at once. */
const GRID_FROM = 100;

interface Item {
  name: string;
  isAlbum: boolean;
  find: (options: ArtRequestOptions) => Promise<string>;
}

const listItems = async (): Promise<Item[]> => {
  const mdb = await musicdb;
  return [
    ...mdb.sortedAlbums.map((album): Item => {
      const artist = artistName(album.artist);
      const { name, mbid, key } = album;
      return {
        name: `${artist} - ${name}`,
        isAlbum: true,
        find: how => findAlbumArtUrl({ artist, album: name, mbid, key }, how),
      };
    }),
    ...mdb.artistsList().map((artist): Item => {
      const name = artistName(artist);
      return {
        name,
        isAlbum: false,
        find: how => findArtistArtUrl(name, artist.mbid, how),
      };
    }),
  ];
};

/** The transformation this device asks for most, of the art in its grids. */
const usualTransformation = (shown: unknown[], isAlbum: boolean) => {
  const counts = new Map<string, number>();
  const crop = isAlbum ? 'c_lfill' : 'c_thumb,g_faces';
  let usual: string | undefined;
  for (const url of shown) {
    if (typeof url !== 'string' || !url.startsWith(`${CLOUDINARY},`)) continue;
    const transformation = url.slice(CLOUDINARY.length + 1).split('/')[0];
    const width = Number(/w_(\d+)/.exec(transformation)?.[1]);
    if (!(width >= GRID_FROM) || !transformation.endsWith(crop)) continue;
    const count = (counts.get(transformation) ?? 0) + 1;
    counts.set(transformation, count);
    if (count > (counts.get(usual ?? '') ?? 0)) usual = transformation;
  }
  return usual;
};

/**
 * Looks up the art of every album and artist, and has Cloudinary get it and
 * make it to the size its grids show most. Getting it is what takes Cloudinary
 * seconds; from then on another size takes it far less. Only the headers come
 * here, not the images. What is done already takes hardly any time, so it can
 * be stopped and started again.
 */
export const prepareArt = async (
  signal: AbortSignal,
  onProgress: (progress: ArtProgress) => void,
): Promise<ArtOutcome> => {
  const [items, shown] = await Promise.all([
    listItems(),
    values<unknown>(artStore).catch((): unknown[] => []),
  ]);
  const usual = {
    album: usualTransformation(shown, true),
    artist: usualTransformation(shown, false),
  };
  const total = items.length;
  let next = 0;
  let done = 0;
  let found = 0;
  let ended: ArtOutcome['ended'];

  const prepare = async ({ isAlbum, find }: Item) => {
    const url = await find({ signal });
    if (!url) return;
    found++;
    const transformation = isAlbum ? usual.album : usual.artist;
    const image = transformation
      ? `${CLOUDINARY},${transformation}/${url}`
      : cloudinaryImageUrl(url, CLOUDINARY, USUAL_SIZE, isAlbum);
    await artFetch(
      image,
      { method: 'HEAD', headers: { Accept: ACCEPT }, timeout: 30_000 },
      { signal, image: true },
    );
  };

  const work = async () => {
    while (next < total && !ended) {
      signal.throwIfAborted();
      if (navigator.onLine === false) ended = 'offline';
      else if (!mayAsk(CLOUDINARY)) ended = 'busy';
      if (ended) return;
      const item = items[next++];
      onProgress({ done, total, current: item.name });
      try {
        await prepare(item);
      } catch {
        // art nobody has, or that Cloudinary can't get now: on to the next
        signal.throwIfAborted();
      }
      done++;
      onProgress({ done, total, current: item.name });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return { found, total, ended };
};
