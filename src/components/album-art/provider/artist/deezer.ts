import { sleep } from '../../../../utils/fetch';
import { useCorsProxy, getServer } from '../../../../utils/node-mp3stream';
import { artRequest, type ArtRequestOptions } from '../../art-requests';
import { SLEEPTIMER } from '../../album-art';

const fetchArt = async (
  artist: string,
  options?: ArtRequestOptions,
): Promise<string> => {
  const server = (await getServer()) ?? '';
  const remote = `https://api.deezer.com/search/artist?q=artist:"${encodeURIComponent(artist)}"`;
  const response = await artRequest(
    signal => useCorsProxy(server, '', remote, signal),
    options,
  );
  if (response.status === 200) {
    const json = await response.json();
    const { data, error, total } = json;
    if (data && total > 0) {
      const url = data[0].picture_xl;
      if (!url.includes('/artist//')) return url;
    }
    if (error.code === 4) {
      const cache = await caches.open('shortlived');
      await cache.delete(
        `${server}/proxy?remote=${encodeURIComponent(remote)}`,
      );
      await sleep(SLEEPTIMER);
      return await fetchArt(artist, options);
    }
  }
  throw Error('no art found in provider deezer');
};

export { fetchArt };
