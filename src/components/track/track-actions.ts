import type { PlayerService } from '../../services/player-service';
import { getLastFMUserName, getSK, getTrackInfo } from '../../utils/lastfm';
import { getNewPlaylistForRadio, setCurrentPlaylist } from '../../utils/player';
import { getPlaylistSize, getSettingByName } from '../../utils/settings';
import { sendHeart } from '../../utils/unsent';
import type { Track } from '../musicdb';

/* What a track's menu does beyond links. A row loads this module once its
   menu needs it, so a list of rows does not carry Last.fm and the playlist
   generators. */

/** Whether the track is loved on Last.fm; undefined without Last.fm, or
 *  when Last.fm does not answer, and then the menu leaves the item out. */
export const lovedState = async (track: Track) => {
  if (!(await getSK())) return undefined;
  try {
    const username = await getLastFMUserName();
    const info = await getTrackInfo(track, username);
    return info?.track?.userloved === '1';
  } catch {
    return undefined;
  }
};

/**
 * Loves or unloves a track on Last.fm, and on ListenBrainz when it is
 * linked; one that does not answer gets it later. Rejects when they refuse
 * it. The playing track goes through the player, so its heart follows.
 */
export const setLoved = async (
  track: Track,
  loved: boolean,
  playback: PlayerService | undefined,
) => {
  if (playback?.currentTrack?.id === track.id) {
    playback.toggleLoved();
    return;
  }
  const token = (await getSettingByName('listenbrainzToken')) || '';
  if (!(await sendHeart(track, loved, token)))
    throw new Error('No service took the heart');
  track.isLoved = loved;
};

/** Replaces the playlist with a radio of the track's album artist, and
 *  plays it. */
export const startArtistRadio = async (
  track: Track,
  playback: PlayerService | undefined,
) => {
  const artist = track.album?.artist?.escapedName;
  if (!artist) return;
  const playlist = await getNewPlaylistForRadio({
    artist,
    max: await getPlaylistSize(),
  });
  await setCurrentPlaylist(playlist);
  playback?.startCurrentPlaylist();
};
