import { fetchWithTimeout } from '../../../../utils/fetch';
import { getMetaInfo } from './../metainfo';

/**
 * Last.fm names its images at 300 pixels at most. Of most there is the
 * original too, at the same address without the size, but not of all.
 */
const largest = async (url: string) => {
  const original = url.replace(/\/i\/u\/[^/]+\//, '/i/u/');
  if (original === url) return url;
  try {
    const { ok } = await fetchWithTimeout(original, { method: 'HEAD' });
    return ok ? original : url;
  } catch {
    return url;
  }
};

const fetchArt = async ({
  artist,
  album,
}: {
  artist: string;
  album: string;
}) => {
  const json = await getMetaInfo({ artist, album });
  const url = json.album?.image?.at(-1)?.['#text'];
  if (!url) throw new Error('Last.fm has no image for this album');
  return await largest(url);
};

export { fetchArt };
