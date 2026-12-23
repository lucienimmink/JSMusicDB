import { sleep } from '../../../../utils/fetch';
import { useCorsProxy, getServer } from '../../../../utils/node-mp3stream';
import { SLEEPTIMER } from '../../album-art';

const fetchArt = async ({
  artist,
  album,
}: {
  artist: string;
  album: string;
}) => {
  const server = (await getServer()) ?? '';
  const remote = `https://api.deezer.com/search/album?q=artist:"${encodeURIComponent(artist)}" album:"${encodeURIComponent(album)}"`;
  const response = await useCorsProxy(server, '', remote);
  if (response.status === 200) {
    const json = await response.json();
    const { data, error, total } = json;
    if (data && total > 0) {
      return data[0].cover_xl;
    }
    if (error.code === 4) {
      const cache = await caches.open('shortlived');
      await cache.delete(
        `${server}/proxy?remote=${encodeURIComponent(remote)}`,
      );
      await sleep(SLEEPTIMER);
      return await fetchArt({ artist, album });
    }
  }
  throw Error('no art found in provider deezer');
};

export { fetchArt };
