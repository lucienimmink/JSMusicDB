import type { Album, Track } from '../components/musicdb';

/** What an artist is shown as: its album artist, or else its name. */
export const artistName = (
  artist: { albumArtist?: string; name?: string } | null | undefined,
) => artist?.albumArtist || artist?.name || '';

/** The artist an album is shown under. */
export const albumArtistName = (album: Album) => artistName(album.artist);

/** How long the tracks play together, in milliseconds. */
export const totalDuration = (tracks: readonly Track[] = []) =>
  tracks.reduce((total, { duration }) => total + (duration || 0), 0);

/** A count with its noun, plural unless there is one: "1 track", "3 tracks". */
export const countOf = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;
