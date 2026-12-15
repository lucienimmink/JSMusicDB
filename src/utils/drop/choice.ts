import type { Track } from '../../components/musicdb';
import { isLocalTrack, type LocalTrack } from '../../components/musicdb/local';
import {
  playerService,
  type PlayerService,
} from '../../services/player-service';
import { getCurrentPlaylist, setCurrentPlaylist } from '../player';
import { sharedAlbum } from './build';
import { albumMates } from './compare';

/**
 * A dropped track that is in the collection plays the dropped file, which
 * can differ from the collection's copy, or be better. The user chooses
 * which copy to keep: the collection's, which then streams from the
 * server, or the dropped file, and then the question is not asked again.
 */

export const useCollectionFile = async (
  track: LocalTrack,
  wholeAlbum = false,
  player: PlayerService = playerService,
) => {
  const playlist = await getCurrentPlaylist();
  if (!playlist) return;
  const keys = new Set(
    (wholeAlbum ? albumMates(playlist.tracks, track) : [track])
      .filter(other => other.local.match)
      .map(other => other.local.key),
  );
  const chosen = (other: Track): other is LocalTrack =>
    isLocalTrack(other) && keys.has(other.local.key);
  const current = player.currentTrack;
  playlist.tracks = playlist.tracks.map(other =>
    chosen(other) ? other.local.match! : other,
  );
  playlist.album =
    playlist.type === 'dropped' ? sharedAlbum(playlist.tracks) : playlist.album;
  playlist.shuffledIndices = undefined;
  await setCurrentPlaylist(playlist);
  if (current && chosen(current)) {
    player.replaceTrack(current, current.local.match!);
  }
  player.playlistLoaded();
  player.trackDetailsChanged();
};

export const keepDroppedFiles = async (
  player: PlayerService = playerService,
) => {
  const playlist = await getCurrentPlaylist();
  if (!playlist) return;
  playlist.dropped = { ...playlist.dropped, keep: true };
  await setCurrentPlaylist(playlist);
  player.playlistLoaded();
  player.trackDetailsChanged();
};
