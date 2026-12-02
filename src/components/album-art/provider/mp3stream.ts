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

const fetchArt = async (mbid: string) => {
  const server = await getServer();
  if (!server) {
    throw Error('No node-mp3stream server configured');
  }
  if (!mbid) {
    throw Error('Cannot search without a proper mbid');
  }
  const result = await findCachedImage(server, mbid);
  if (result?.url) {
    return resolveCachedImageUrl(result.url, server);
  }
  throw Error('no art found in provider mp3stream');
};

export { fetchArt };
