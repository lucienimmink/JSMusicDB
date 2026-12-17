/**
 * What the browser's columns show, as data: the artists with a heading per
 * letter, an album's tracks with a heading per disc, and an album's facts.
 * No rendering and no state, so it can be read and tested on its own.
 */
import type { BrowseArtist } from '../../utils/browse-index';
import { countOf, totalDuration } from '../../utils/album-info';
import { formatDuration } from '../../utils/time';
import { formatFileType } from '../../utils/file-type';
import { sortAlbumTracks } from '../../utils/player';
import type { Album, Track } from '../musicdb';

export type Column = 'artists' | 'albums' | 'tracks';
export const COLUMNS: readonly Column[] = ['artists', 'albums', 'tracks'];
/** The columns with a filter above their list. */
export type FilterColumn = Exclude<Column, 'tracks'>;
export const FILTER_COLUMNS: readonly FilterColumn[] = ['artists', 'albums'];

/** The column after or before another, if there is one. */
export const nextColumn = (column: Column) =>
  COLUMNS[COLUMNS.indexOf(column) + 1] as Column | undefined;
export const previousColumn = (column: Column) =>
  COLUMNS[COLUMNS.indexOf(column) - 1] as Column | undefined;

export interface LetterHeading {
  header: string;
  count: number;
}
export interface DiscHeading {
  kind: 'disc';
  disc: number;
}
export type ArtistItem = BrowseArtist | LetterHeading;
export type TrackItem = Track | DiscHeading;

export const isLetter = (item: ArtistItem): item is LetterHeading =>
  'header' in item;
export const isDisc = (item: TrackItem): item is DiscHeading => 'kind' in item;

/** An album's year as a number, 0 when it has none. */
export const albumYear = (album: Album) => Number(album.year) || 0;

/** Artists with a heading before each letter, for the jump list. */
export const withLetters = (artists: readonly BrowseArtist[]) => {
  const items: ArtistItem[] = [];
  let heading: LetterHeading | undefined;
  for (const artist of artists) {
    if (heading?.header !== artist.letter) {
      heading = { header: artist.letter, count: 0 };
      items.push(heading);
    }
    heading.count++;
    items.push(artist);
  }
  return items;
};

/** Album tracks in play order, with a heading before each disc. */
export const withDiscs = (album: Album | undefined): TrackItem[] => {
  if (!album) return [];
  const tracks = sortAlbumTracks(album.tracks);
  if (discCount(album) < 2) return tracks;
  const items: TrackItem[] = [];
  let disc: number | undefined;
  for (const track of tracks) {
    if (track.disc !== disc) {
      disc = track.disc;
      items.push({ kind: 'disc', disc });
    }
    items.push(track);
  }
  return items;
};

const discCount = (album: Album) => Object.keys(album.discs ?? {}).length;

/**
 * The album at a glance, for the tracks column's header: year, tracks,
 * discs, length, format and album gain, each left out when unknown.
 */
export const albumFacts = (album: Album): string[] => {
  const year = albumYear(album);
  const discs = discCount(album);
  return [
    year ? String(year) : '',
    countOf(album.tracks.length, 'track'),
    discs > 1 ? `${discs} discs` : '',
    formatDuration(totalDuration(album.tracks)),
    formatFileType(album.type),
    Number.isFinite(album.albumGain) ? `Gain ${album.albumGain} dB` : '',
  ].filter(Boolean);
};
