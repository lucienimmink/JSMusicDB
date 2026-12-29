import { artFetch, type ArtRequestOptions } from '../../art-requests';
import { getReleaseGroup } from '../release-group';

type Image = { front?: boolean; types?: string[]; thumbnails: { 500: string } };

const fetchFront = async (path: string, options?: ArtRequestOptions) => {
  const response = await artFetch(
    `https://coverartarchive.org/${path}/`,
    { timeout: 10000 },
    options,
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
const fetchArt = async (mbid: string, options?: ArtRequestOptions) => {
  if (!mbid) throw Error('no mbid');
  return fetchFront(`release/${mbid}`, options);
};

/** The cover of the album the release is an edition of. */
const fetchReleaseGroupArt = async (
  mbid: string,
  options?: ArtRequestOptions,
) =>
  fetchFront(`release-group/${await getReleaseGroup(mbid, options)}`, options);

export { fetchArt, fetchReleaseGroupArt };
