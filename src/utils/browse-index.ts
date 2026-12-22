import type { Album } from '../components/musicdb';
import { artistName } from './album-info';

/**
 * An album artist in the column browser, with their albums. A compilation is
 * listed under its album artist (such as "Various Artists"), and an album of
 * several album artists under each of them, just like on the Artists page.
 */
export interface BrowseArtist {
  /** The album artist's `escapedName`, as in the rest of the app's URLs. */
  key: string;
  name: string;
  sortName: string;
  /** The first letter for the jump list, or `#` for anything else. */
  letter: string;
  /** Sorted by year, then name. */
  albums: Album[];
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base' });
const year = (album: Album) => Number(album.year) || 0;
const byYearThenName = (a: Album, b: Album) =>
  year(a) - year(b) || collator.compare(a.sortName, b.sortName);
const letterOf = (sortName: string) => {
  const letter = sortName.charAt(0).toUpperCase();
  return /[A-Z]/.test(letter) ? letter : '#';
};

/** Every album artist with their albums, sorted by name. */
export const buildBrowseIndex = (albums: Iterable<Album>): BrowseArtist[] => {
  const artists = new Map<string, BrowseArtist>();
  for (const album of albums) {
    const albumArtists = album.artists?.length ? album.artists : [album.artist];
    for (const artist of albumArtists) {
      if (!artist?.escapedName) continue;
      let entry = artists.get(artist.escapedName);
      if (!entry) {
        const sortName = artist.sortName || artist.name.toUpperCase();
        entry = {
          key: artist.escapedName,
          name: artistName(artist),
          sortName,
          letter: letterOf(sortName),
          albums: [],
        };
        artists.set(entry.key, entry);
      }
      entry.albums.push(album);
    }
  }
  for (const artist of artists.values()) artist.albums.sort(byYearThenName);
  return [...artists.values()].sort((a, b) =>
    collator.compare(a.sortName, b.sortName),
  );
};

/** The column browser's URL for a selection. */
export const browseUrl = (artist?: string, album?: string) =>
  ['/browse', artist, artist && album].filter(Boolean).join('/');
