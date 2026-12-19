import { fetchWithTimeout } from '../../../../utils/fetch';
import { getReleaseGroup } from '../release-group';

type Image = { front?: boolean; types?: string[]; thumbnails: { 500: string } };

const fetchFront = async (path: string) => {
  const response = await fetchWithTimeout(
    `https://coverartarchive.org/${path}/`,
    { timeout: 10000 },
  );
  if (response.status === 200) {
    const { images } = (await response.json()) as { images: Image[] };
    const front = images.find(
      image => image.front || image.types?.includes('Front'),
    );
    if (front) return front.thumbnails['500'];
  }
  throw Error('no art found in provider coverartarchive');
};

/** The cover of this very release. */
const fetchArt = async (mbid: string) => {
  if (!mbid) throw Error('no mbid');
  return fetchFront(`release/${mbid}`);
};

/** The cover of the album the release is an edition of. */
const fetchReleaseGroupArt = async (mbid: string) =>
  fetchFront(`release-group/${await getReleaseGroup(mbid)}`);

export { fetchArt, fetchReleaseGroupArt };
