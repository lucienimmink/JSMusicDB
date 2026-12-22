import { trackIdFromV1 } from '@addasoft/musicdbcore';
import type { MusicDB, Track } from './index';

/** The track with this id; the collection answers with an empty one. */
const lookUp = (mdb: MusicDB, id: string): Track | undefined => {
  try {
    const track: Track | undefined = mdb.getTrackById(id);
    return track?.id === id ? track : undefined;
  } catch {
    return undefined;
  }
};

/**
 * The collection's track with this id. An id saved before the collection
 * moved to format 2, in a playlist or by a plugin, is converted first: the
 * track found has the new id.
 */
export const findTrackById = async (
  mdb: MusicDB,
  id: unknown,
): Promise<Track | undefined> => {
  if (typeof id !== 'string' || !id) return undefined;
  const track = lookUp(mdb, id);
  if (track) return track;
  const converted = await trackIdFromV1(id);
  return converted ? lookUp(mdb, converted) : undefined;
};

/** The collection's tracks with these ids, in their order; unknown ones left out. */
export const findTracksByIds = async (
  mdb: MusicDB,
  ids: readonly unknown[],
): Promise<Track[]> =>
  (await Promise.all(ids.map(id => findTrackById(mdb, id)))).filter(
    (track): track is Track => !!track,
  );
