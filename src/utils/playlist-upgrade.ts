import type { MusicDB, Track } from '../components/musicdb';
import { isLocalTrack, type LocalTrack } from '../components/musicdb/local';
import { findTrackById } from '../components/musicdb/track-ids';
import type { Playlist } from './player';

/**
 * A track id of the collection in format 1: base64 of the track's key, far
 * longer than format 2's 16 hex characters.
 */
const FORMAT_1_ID =
  /^(?:[A-Za-z0-9+/]{4}){5,}(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const isFormat1Id = (id: unknown) =>
  typeof id === 'string' && FORMAT_1_ID.test(id);

/** A collection track saved before the collection moved to format 2. */
const isFormat1 = (track: Track) =>
  !isLocalTrack(track) && isFormat1Id(track?.id);

/** A dropped file that matched a collection track saved before format 2. */
const hasFormat1Match = (track: Track) =>
  isLocalTrack(track) && isFormat1Id(track.local.match?.id);

/** Whether a saved playlist holds tracks saved before format 2. */
export const needsUpgrade = (playlist: Playlist | undefined) =>
  !!playlist?.tracks?.some(track => isFormat1(track) || hasFormat1Match(track));

/** A dropped track with its match found again, or without one. */
const upgradeMatch = async (track: LocalTrack, mdb: MusicDB) => {
  const match = await findTrackById(mdb, track.local.match!.id);
  return {
    ...track,
    id: match?.id ?? `local:${track.local.key}`,
    local: { ...track.local, match },
  } as LocalTrack;
};

/**
 * A playlist saved before the collection moved to format 2, with the
 * collection's tracks in place of the saved ones: found by their converted
 * ids. Tracks the collection no longer has are left out; the index, the
 * shuffled order and the play counts follow the tracks that are kept.
 */
export const upgradePlaylist = async (
  playlist: Playlist,
  mdb: MusicDB,
): Promise<Playlist> => {
  const found = await Promise.all(
    playlist.tracks.map(async (track): Promise<Track | undefined> => {
      if (isFormat1(track)) return findTrackById(mdb, track.id);
      if (hasFormat1Match(track)) {
        return upgradeMatch(track as LocalTrack, mdb);
      }
      return track;
    }),
  );
  /** Each saved track's place in the new list; undefined when left out. */
  const places: (number | undefined)[] = [];
  const tracks: Track[] = [];
  const playcounts: Record<string, number> = {};
  found.forEach((track, place) => {
    if (!track) {
      places.push(undefined);
      return;
    }
    places.push(tracks.length);
    tracks.push(track);
    const count = playlist.playcounts?.[playlist.tracks[place]!.id];
    if (count !== undefined) playcounts[track.id] = count;
  });
  const index = playlist.index ?? 0;
  // the track that played, or the next one kept, or the last one
  const nextKept = places.slice(index).find(place => place !== undefined);
  const upgraded: Playlist = {
    ...playlist,
    tracks,
    index: nextKept ?? Math.max(tracks.length - 1, 0),
  };
  if (playlist.shuffledIndices) {
    upgraded.shuffledIndices = playlist.shuffledIndices
      .map(place => places[place])
      .filter((place): place is number => place !== undefined);
  }
  if (playlist.playcounts) upgraded.playcounts = playcounts;
  if (playlist.album) upgraded.album = tracks[0]?.album ?? playlist.album;
  return upgraded;
};
