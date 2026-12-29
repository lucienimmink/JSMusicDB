import { sleep } from '../../../../utils/fetch';
import { useCorsProxy, getServer } from '../../../../utils/node-mp3stream';
import { artRequest, type ArtRequestOptions } from '../../art-requests';
import { SLEEPTIMER } from '../../album-art';

interface DeezerAlbum {
  title?: string;
  cover_xl?: string;
}

const search = async (
  artist: string,
  album: string,
  options?: ArtRequestOptions,
): Promise<DeezerAlbum[]> => {
  const server = (await getServer()) ?? '';
  const remote = `https://api.deezer.com/search/album?q=artist:"${encodeURIComponent(artist)}" album:"${encodeURIComponent(album)}"`;
  const response = await artRequest(
    signal => useCorsProxy(server, '', remote, signal),
    options,
  );
  if (response.status === 200) {
    const json = await response.json();
    const { data, error, total } = json;
    if (data && total > 0) {
      return data;
    }
    if (error.code === 4) {
      const cache = await caches.open('shortlived');
      await cache.delete(
        `${server}/proxy?remote=${encodeURIComponent(remote)}`,
      );
      await sleep(SLEEPTIMER);
      return await search(artist, album, options);
    }
  }
  throw Error('no art found in provider deezer');
};

const fetchArt = async (
  { artist, album }: { artist: string; album: string },
  options?: ArtRequestOptions,
) => (await search(artist, album, options))[0].cover_xl;

/** The edition with its year in the title: "Album (2025 Remixed)". */
const fetchEditionArt = async (
  { artist, album, year }: { artist: string; album: string; year?: string },
  options?: ArtRequestOptions,
) => {
  if (!year) throw Error('no year to tell the edition by');
  const name = album.toLowerCase();
  const found = (await search(artist, album, options)).find(
    ({ title = '' }) => {
      const text = title.toLowerCase();
      return text.startsWith(name) && text.slice(name.length).includes(year);
    },
  );
  if (!found) throw Error('no art of this edition in provider deezer');
  return found.cover_xl;
};

export { fetchArt, fetchEditionArt };
