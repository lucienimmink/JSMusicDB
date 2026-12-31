import { get, set } from 'idb-keyval';
import musicdb, { type Album, type Track } from '../components/musicdb';
import { playerService } from '../services/player-service';
import { revokeLocalArt } from './drop/art';
import { currentDroppedPlaylist, setDroppedPlaylist } from './drop/current';
import { holdsDroppedFiles, savedPlaylist } from './drop/persist';
import { followedMusic } from './followed-music';
import { albumArtistName } from './album-info';
import { needsUpgrade, upgradePlaylist } from './playlist-upgrade';

export {
  PAUSE_PLAYER,
  PLAY_PLAYER,
  PLAY_PLAYER_START,
} from '../services/player-service';

const CURRENT_PLAYLIST = 'current-playlist';
const CURRENT_TIME = 'current-time';
const IS_SHUFFLED = 'is-shuffled';

export type PlaylistType =
  | 'album'
  | 'random'
  | 'playlist'
  | 'dropped'
  /** Played here from another device: not remembered. */
  | 'remote';

/** What a dropped playlist remembers besides its tracks. */
export interface DroppedPlaylist {
  /** Keep playing the dropped files: the question is not asked again. */
  keep?: boolean;
  /** Dropped tracks left out when it was saved: there were no handles. */
  unresumable?: number;
}

export interface Playlist {
  name: string;
  tracks: Track[];
  type: PlaylistType;
  index?: number;
  shuffledIndices?: number[];
  max?: number;
  /** How often the user played them, by track id: shown with each. */
  playcounts?: Record<string, number>;
  album?: Album;
  dropped?: DroppedPlaylist;
  /** The plugin's queue provider that picks what follows it, by its key. */
  provider?: string;
}

export type PlaylistRequest = Partial<Pick<Playlist, 'max' | 'album'>>;

export { currentDroppedPlaylist };

export const getCurrentPlaylist = async () => {
  // following another device: what plays there. This one's own stays stored
  const followed = followedMusic();
  if (followed) return followed.playlist();
  const dropped = currentDroppedPlaylist();
  if (dropped) return dropped;
  const playlist = await get<Playlist | undefined>(CURRENT_PLAYLIST);
  if (!playlist || !needsUpgrade(playlist)) return playlist;
  // saved before the collection moved to format 2: its track ids changed
  try {
    const upgraded = await upgradePlaylist(playlist, await musicdb);
    await set(CURRENT_PLAYLIST, upgraded);
    return upgraded;
  } catch (error) {
    console.error('Unable to upgrade the saved playlist:', error);
    return playlist;
  }
};
export const setCurrentPlaylist = async (playlist: Playlist) => {
  const followed = followedMusic();
  if (followed) {
    // it plays on the device that is followed; dropped files can't
    if (!holdsDroppedFiles(playlist)) return followed.choose(playlist);
    followed.leave();
  }
  // played from another device: the playlist of this one stays
  if (playlist.type === 'remote') return;
  const before = currentDroppedPlaylist();
  if (before && before !== playlist) revokeLocalArt();
  const dropped = holdsDroppedFiles(playlist) ? playlist : undefined;
  setDroppedPlaylist(dropped);
  return set(CURRENT_PLAYLIST, dropped ? savedPlaylist(playlist) : playlist);
};

/**
 * The playlist with `added` at its end. Shuffled, each of them comes up
 * somewhere among the tracks still to play.
 */
export const withTracks = (playlist: Playlist, added: Track[]): Playlist => {
  const tracks = [...playlist.tracks, ...added];
  if (!playlist.shuffledIndices) return { ...playlist, tracks };
  const shuffledIndices = [...playlist.shuffledIndices];
  const from = Math.min((playlist.index ?? 0) + 1, shuffledIndices.length);
  added.forEach((_track, at) => {
    const place =
      from + Math.floor(Math.random() * (shuffledIndices.length - from + 1));
    shuffledIndices.splice(place, 0, playlist.tracks.length + at);
  });
  return { ...playlist, tracks, shuffledIndices };
};

/**
 * Adds to what plays, which plays on: here, or on the device that is
 * followed, whose name it gives then. `as` names the longer playlist.
 */
export const appendToCurrentPlaylist = async (
  added: Track[],
  as: (
    current: Playlist | undefined,
  ) => Pick<Playlist, 'name' | 'type' | 'album'> = () => QUEUED,
): Promise<string | undefined> => {
  const followed = followedMusic();
  if (followed) return followed.append(added);
  const current = await getCurrentPlaylist();
  const playlist = withTracks(
    { index: 0, tracks: [], ...current, ...as(current) },
    added,
  );
  await setCurrentPlaylist(playlist);
  await playerService.playlistExtended();
  return undefined;
};
const QUEUED = {
  name: 'Queued albums',
  type: 'playlist',
  album: undefined,
} as const;

export const getNextPlaylist = (playlist: Playlist): Promise<Playlist> => {
  switch (playlist.type) {
    case 'album':
      return _getNewPlaylistForAlbum(playlist);
    case 'random':
      return getNewPlaylistForRandom(playlist);
    case 'dropped':
      throw new Error('A dropped playlist has nothing to follow it');
    default:
      throw new Error(
        `No implementation to generate a new playlist for type ${playlist.type}`,
      );
  }
};
export const setCurrentTime = async (time: number) => {
  // following another device: this one's own position stays
  if (followedMusic()) return;
  return set(CURRENT_TIME, time);
};

/** Sorts album tracks in place: by disc, then by track number. */
export const sortAlbumTracks = (tracks: Track[]) =>
  tracks.sort((a, b) => a.disc - b.disc || a.number - b.number);

/**
 * Plays an album, from `track` or from its first track. The album page and the
 * column browser share this, so playing an album works the same everywhere.
 */
/** Adds the album to what plays, and gives what to tell about it. */
export const queueAlbum = async (album: Album): Promise<string> => {
  try {
    const name = await appendToCurrentPlaylist(
      sortAlbumTracks([...album.tracks]),
    );
    return name ? `Added to the playlist of ${name}` : 'Added to the playlist';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};
export const playAlbum = async (album: Album, track?: Track) => {
  sortAlbumTracks(album.tracks);
  const index = track?.id
    ? album.tracks.findIndex(albumTrack => albumTrack.id === track.id)
    : 0;
  await setCurrentPlaylist({
    name: `${albumArtistName(album)} • ${album.name}`,
    tracks: album.tracks,
    index: Math.max(index, 0),
    type: 'album',
    album,
  });
  await setCurrentTime(0);
  playerService.startCurrentPlaylist();
};
export const getCurrentTime = () => {
  return get<number | undefined>(CURRENT_TIME);
};
export const setIsShuffled = (state: boolean) => {
  return set(IS_SHUFFLED, state);
};
export const getIsShuffled = () => {
  return get<boolean | undefined>(IS_SHUFFLED);
};
/** Rejects once `signal` is aborted. */
export const getNewPlaylistForRandom = async (
  playlist: PlaylistRequest,
  signal?: AbortSignal,
): Promise<Playlist> => {
  const mdb = await musicdb;
  signal?.throwIfAborted();
  const tracks = _shuffle(Object.keys(mdb.tracks))
    .slice(0, playlist.max)
    .map(id => mdb.tracks[id]);

  return {
    name: `${playlist.max} random tracks`,
    tracks,
    type: 'random',
    max: playlist.max,
  };
};
const _getNewPlaylistForAlbum = async (
  playlist: PlaylistRequest,
): Promise<Playlist> => {
  const mdb = await musicdb;
  if (!playlist.album) throw new Error('Album playlist without an album');
  const nextAlbum = mdb.getNextAlbum(playlist.album);
  if (!nextAlbum) throw new Error('No album follows this one');
  return {
    name: `${albumArtistName(nextAlbum)} • ${nextAlbum.name}`,
    tracks: nextAlbum.tracks,
    index: 0,
    type: 'album',
    album: nextAlbum,
  };
};
const _shuffle = <T>(list: T[]): T[] => {
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = temp;
  }
  return shuffled;
};
export const shuffle = _shuffle;
