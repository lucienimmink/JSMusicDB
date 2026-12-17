import type { Album, Track } from '../components/musicdb';

/** The artist an album is shown under: its album artist, or else its artist. */
export const albumArtistName = (album: Album) =>
  album.artist?.albumArtist || album.artist?.name || '';

/** How long the tracks play together, in milliseconds. */
export const totalDuration = (tracks: readonly Track[] = []) =>
  tracks.reduce((total, { duration }) => total + (duration || 0), 0);

/** A count with its noun, plural unless there is one: "1 track", "3 tracks". */
export const countOf = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;
