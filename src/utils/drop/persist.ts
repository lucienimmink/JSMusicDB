import type { Track } from '../../components/musicdb';
import {
  isLocalTrack,
  type LocalArt,
  type LocalTrack,
} from '../../components/musicdb/local';
import type { Playlist } from '../player';

/**
 * What of a dropped playlist is saved, to resume it after a restart. A
 * dropped file is never copied into the browser's storage: with a handle
 * (Chromium) the handle is saved, and the file is read again once the user
 * allows it; without one the track is left out, and counted.
 */
export const savedPlaylist = (playlist: Playlist): Playlist => {
  const current = playlist.index ?? 0;
  let index = current;
  let unresumable = playlist.dropped?.unresumable ?? 0;
  const arts = new Map<LocalArt, LocalArt>();
  const savedArt = (art: LocalArt | undefined) => {
    if (!art || (!art.handle && !art.embedded)) return undefined;
    let saved = arts.get(art);
    if (!saved) {
      saved = { handle: art.handle, embedded: art.embedded };
      arts.set(art, saved);
    }
    return saved;
  };
  const tracks: Track[] = [];
  playlist.tracks.forEach((track, position) => {
    if (!isLocalTrack(track)) {
      tracks.push(track);
      return;
    }
    if (track.local.handle) {
      tracks.push({
        ...track,
        isPlaying: false,
        isPaused: false,
        local: {
          ...track.local,
          file: undefined,
          art: savedArt(track.local.art),
        },
      } as LocalTrack);
      return;
    }
    unresumable++;
    if (position < current) index--;
  });
  return {
    ...playlist,
    tracks,
    index: Math.max(0, Math.min(index, tracks.length - 1)),
    shuffledIndices: undefined,
    dropped: { ...playlist.dropped, unresumable },
  };
};

/** Whether a playlist holds dropped files: it stays in memory as it is. */
export const holdsDroppedFiles = (playlist: Playlist | undefined) =>
  !!playlist?.tracks.some(isLocalTrack);
