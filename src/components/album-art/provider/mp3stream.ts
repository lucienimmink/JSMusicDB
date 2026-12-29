import { artRequest, type ArtRequestOptions } from '../art-requests';
import { findCachedImage, getServer } from '../../../utils/node-mp3stream';

export const resolveCachedImageUrl = (imageUrl: string, server: string) =>
  new URL(imageUrl, `${server.replace(/\/+$/, '')}/`).href;

export const isNodeMp3StreamCachedImageUrl = (
  imageUrl: string,
  server: string,
) => {
  try {
    const resolvedImageUrl = new URL(imageUrl, server);
    return resolvedImageUrl.pathname.startsWith('/data/cache/');
  } catch {
    return false;
  }
};

const fetchArt = async (mbid: string, options?: ArtRequestOptions) => {
  const server = await getServer();
  if (!server) {
    throw Error('No node-mp3stream server configured');
  }
  if (!mbid) {
    throw Error('Cannot search without an mbid or album key');
  }
  const result = await artRequest(
    signal => findCachedImage(server, mbid, signal),
    options,
  );
  if (result?.url) {
    return resolveCachedImageUrl(result.url, server);
  }
  throw Error('no art found in provider mp3stream');
};

/**
 * Album art from the server: by the album's MusicBrainz ID, or, without one,
 * by its key in the collection, which art-downloader names such art after.
 */
const fetchAlbumArt = (
  { mbid, key }: { mbid?: string; key?: string },
  options?: ArtRequestOptions,
) => fetchArt(mbid || key || '', options);

export { fetchAlbumArt, fetchArt };
