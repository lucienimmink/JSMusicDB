import { findCachedImage, getServer } from '../../../utils/node-mp3stream';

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
    return `https:${result.url}`;
  }
  throw Error('no art found in provider mp3stream');
};

export { fetchArt };
