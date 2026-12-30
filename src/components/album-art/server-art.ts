import { del, get, set } from 'idb-keyval';
import { NodeMp3StreamApiError } from '../../api/node-mp3stream';
import { findCachedImage, getServer } from '../../utils/node-mp3stream';
import { artStore, foundArtUrl } from './art-store';
import { isBaseSize } from './provider/cloudinary';
import {
  isNodeMp3StreamCachedImageUrl,
  resolveCachedImageUrl,
} from './provider/mp3stream';

/** Art that the user's server has at the base size too, ready to show. */
interface ServerArt {
  url: string;
  thumbnail: string;
}

/** The server is near, or out of reach: art doesn't wait longer for it. */
const TIMEOUT = 3000;

/** How long to leave a server that doesn't answer. */
const PAUSE = 60_000;
let pausedUntil = 0;

/** The art the server was asked about this session, by its address. */
const asked = new Map<string, Promise<ServerArt | undefined>>();

/** Thumbnails that were shown, with the art they are of. */
const originals = new Map<string, string>();

const pause = () => {
  // offline, the images that are kept in this browser still show
  if (globalThis.navigator?.onLine !== false) pausedUntil = Date.now() + PAUSE;
};

/** All art was cleared: the server is asked anew. */
export const forgetServerArt = () => {
  asked.clear();
  pausedUntil = 0;
};

const ask = async (
  found: string,
  server: string,
): Promise<ServerArt | undefined> => {
  // the server names art after what it is found by
  const id = /([^/]+)\.[^./]+$/.exec(new URL(found).pathname)?.[1];
  if (!id) return undefined;
  try {
    const answer = await findCachedImage(
      server,
      decodeURIComponent(id),
      AbortSignal.timeout(TIMEOUT),
    );
    if (!answer?.thumbnail) return undefined;
    return {
      url: resolveCachedImageUrl(answer.url, server),
      thumbnail: resolveCachedImageUrl(answer.thumbnail, server),
    };
  } catch (error) {
    if (!(error instanceof NodeMp3StreamApiError)) {
      asked.delete(found);
      pause();
    }
    return undefined;
  }
};

/**
 * The art by this name as the server has it ready, when it was found there.
 * Whether it has is kept once it does; until then `mayAsk` asks the server,
 * once a session: art-downloader makes thumbnails later than the art.
 */
export const findServerArt = async (
  name: string,
  mayAsk: boolean,
): Promise<ServerArt | undefined> => {
  try {
    if (Date.now() < pausedUntil) return undefined;
    const found = await foundArtUrl(name);
    const server = found && (await getServer());
    if (
      !server ||
      !isNodeMp3StreamCachedImageUrl(found, server) ||
      new URL(found).origin !== new URL(server).origin
    ) {
      return undefined;
    }
    const kept = await get<ServerArt>(`serverArt-${name}`, artStore);
    if (kept?.url === found) return kept;
    if (!mayAsk) return undefined;
    let answer = asked.get(found);
    if (!answer) {
      answer = ask(found, server);
      asked.set(found, answer);
    }
    const art = await answer;
    // other art was found meanwhile
    if (!art || (await foundArtUrl(name)) !== found) return undefined;
    await set(`remoteURL-${name}`, art.url, artStore);
    await set(`serverArt-${name}`, art, artStore);
    return art;
  } catch {
    return undefined;
  }
};

/**
 * The address of the server's own art for this size on the page: its
 * thumbnail, or for large art the art itself. Empty when it has no
 * thumbnail, and Cloudinary has to make the art to size.
 */
export const serverArtUrl = async (
  name: string,
  dimension: number,
  mayAsk: boolean,
): Promise<string> => {
  const art = await findServerArt(name, mayAsk);
  if (!art) return '';
  originals.set(art.thumbnail, art.url);
  return isBaseSize(dimension) ? art.thumbnail : art.url;
};

/** The server's art didn't load: it is gone, or the server is out of reach. */
export const serverArtFailed = async (name: string, isGone: boolean) => {
  if (!isGone) {
    pause();
    return;
  }
  const found = await foundArtUrl(name);
  if (found) asked.set(found, Promise.resolve(undefined));
  await del(`serverArt-${name}`, artStore);
};

/** The art in full, for the thumbnail that shows. */
export const fullArt = (url: string) => originals.get(url) ?? url;
