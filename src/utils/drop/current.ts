import type { Playlist } from '../player';

/**
 * The current playlist while it holds dropped files. Those are never copied
 * into storage (see savedPlaylist), so this one object is the playlist, with
 * its files, until another replaces it. On its own, so that track rows can
 * read it without loading the player's playlist code.
 */
let dropped: Playlist | undefined;

/** The dropped playlist that plays, if one does, without waiting. */
export const currentDroppedPlaylist = () => dropped;

export const setDroppedPlaylist = (playlist: Playlist | undefined) => {
  dropped = playlist;
};
