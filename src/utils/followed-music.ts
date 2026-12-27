import type { Playlist } from './player';

/** For the user: adding to the playlist while following. */
export const CANT_QUEUE =
  "You can't add to the playlist of a device you follow";

/** The music of another device, while this one follows it. */
export interface FollowedMusic {
  /** What plays there; undefined until it is known. */
  playlist(): Playlist | undefined;
  /** Music chosen here, to play there once it is started. */
  choose(playlist: Playlist): void;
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
