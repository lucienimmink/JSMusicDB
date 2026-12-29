import { musicbrainzGet } from '../../../utils/musicbrainz';
import { artRequest, type ArtRequestOptions } from '../art-requests';

const releaseGroups = new Map<string, Promise<string>>();

/**
 * The MusicBrainz release group (the album, whatever its edition) of a
 * release. Providers asking for the same release share one call, as
 * MusicBrainz allows only one a second. A failed look-up is not kept.
 */
export const getReleaseGroup = (
  mbid: string,
  options: ArtRequestOptions = {},
): Promise<string> => {
  if (!mbid) return Promise.reject(new Error('no mbid'));
  const known = releaseGroups.get(mbid);
  if (known) return known;

  const lookup = (async () => {
    const release = (await musicbrainzGet(
      `/release/${mbid}`,
      { inc: 'release-groups' },
      {
        signal: options.signal,
        through: request => artRequest(request, options),
      },
    )) as { 'release-group'?: { id?: string } };
    const id = release['release-group']?.id;
    if (!id) throw new Error('release has no release group');
    return id;
  })();
  releaseGroups.set(mbid, lookup);
  lookup.catch(() => releaseGroups.delete(mbid));
  return lookup;
};
