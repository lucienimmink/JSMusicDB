import type { Track } from '../components/musicdb';

/** What an artist is shown as: its name. */
export const artistName = (artist: { name?: string } | null | undefined) =>
  artist?.name || '';

/**
 * The album artist as shown: the album's credit, such as "A & B", or else
 * the name of the artist it is listed under.
 */
export const albumArtistName = (
  album:
    { credit?: string; artist?: { name?: string } | null } | null | undefined,
) => album?.credit || artistName(album?.artist);

/** How long the tracks play together, in milliseconds. */
export const totalDuration = (tracks: readonly Track[] = []) =>
  tracks.reduce((total, { duration }) => total + (duration || 0), 0);

/** A count with its noun, plural unless there is one: "1 track", "3 tracks". */
export const countOf = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;
