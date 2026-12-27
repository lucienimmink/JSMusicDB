import type { Track } from '../components/musicdb';
import type { Playlist } from './player';

/** For the user: the device that is followed, or the server, is too old for it. */
export const CANT_QUEUE =
  'To add to the playlist of this device, update JSMusicDB there and node-mp3stream';

/** The music of another device, while this one follows it. */
export interface FollowedMusic {
  /** What plays there; undefined until it is known. */
  playlist(): Playlist | undefined;
  /** Music chosen here, to play there once it is started. */
  choose(playlist: Playlist): void;
  /** Adds to what plays there; gives its name, and fails with a text for the user. */
  append(tracks: Track[]): Promise<string>;
  /** Stops following: something plays here instead. */
  leave(): void;
}

/**
 * While this device follows another, the current playlist is the one that
 * plays there, and this device's own stays stored as it was. On its own, as
 * drop/current.ts is, so that the playlist code needs nothing of following.
 */
let followed: FollowedMusic | undefined;

export const followedMusic = () => followed;

export const setFollowedMusic = (music: FollowedMusic | undefined) => {
  followed = music;
};
