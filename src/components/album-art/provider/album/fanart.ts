import { artFetch, type ArtRequestOptions } from '../../art-requests';
import { getReleaseGroup } from '../release-group';

const FANARTAPIKEY = import.meta.env.VITE_FANART_APIKEY;

/** The album cover on fanart.tv, which keeps them by release group. */
const fetchArt = async (mbid: string, options?: ArtRequestOptions) => {
  if (!FANARTAPIKEY) throw Error('no fanart.tv api key provided');
  const releaseGroup = await getReleaseGroup(mbid, options);
  const response = await artFetch(
    `https://webservice.fanart.tv/v3/music/albums/${releaseGroup}?api_key=${FANARTAPIKEY}&format=json`,
    { timeout: 10000 },
    options,
  );
  if (response.status === 200) {
    const { albums } = await response.json();
    const url = albums?.[releaseGroup]?.albumcover?.[0]?.url;
    if (url) return url;
  }
  throw Error('no art found in provider fanart');
};

export { fetchArt };
