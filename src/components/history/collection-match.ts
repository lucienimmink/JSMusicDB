import type { RankedItem } from '../../utils/history/model';
import type { Album, Artist, MusicDB } from '../musicdb';

export type Ranking = 'artists' | 'albums' | 'tracks';

/** What <album-art> is given: the same as the collection's own pages. */
export interface ArtFor {
  artist: string;
  album?: string;
  mbid?: string;
}

/** An artist, album or track of the history, found in the collection. */
export interface CollectionMatch {
  /** Its page: the artist's, or the album's (of a track, its album). */
  path: string;
  art: ArtFor;
}

export const artistPath = (artist: Artist) =>
  `/letter/${artist.letter.escapedLetter}/artist/${artist.escapedName}`;
export const albumPath = (album: Album) =>
  `${artistPath(album.artist)}/album/${album.escapedName}`;

const artistName = (artist: Artist) => artist.albumArtist || artist.name;

const albumArt = (album: Album): ArtFor => ({
  artist: artistName(album.artist),
  album: album.name,
  mbid: album.mbid || undefined,
});

/**
 * Finds an item in the collection. Names are matched as the collection
 * matches them (an artist without case or "The"), so "ASHES diVIDE" from a
 * service finds "Ashes Divide". The art then uses the collection's names
 * and ids, so it is the art the artist and album pages show, from the same
 * cache.
 */
export const matchInCollection = (
  mdb: MusicDB,
  ranking: Ranking,
  item: RankedItem,
): CollectionMatch | undefined => {
  if (ranking === 'artists') {
    const artist = mdb.getArtistByName(item.name);
    return artist
      ? {
          path: artistPath(artist),
          art: { artist: artistName(artist), mbid: artist.mbid || undefined },
        }
      : undefined;
  }
  const artist = item.artist ? mdb.getArtistByName(item.artist) : undefined;
  if (!artist) return undefined;
  if (ranking === 'albums') {
    const album = mdb.getAlbumByArtistAndName(artist, item.name);
    return album?.name
      ? { path: albumPath(album), art: albumArt(album) }
      : undefined;
  }
  const track = mdb.getTrackByArtistAndName(item.artist ?? '', item.name);
  return track?.album?.name
    ? { path: albumPath(track.album), art: albumArt(track.album) }
    : undefined;
};

/**
 * The art for an item not in the collection: the service's names, and the
 * MusicBrainz id it gave (an artist's for an artist, a release's otherwise).
 */
export const serviceArt = (ranking: Ranking, item: RankedItem): ArtFor =>
  ranking === 'artists'
    ? { artist: item.name, mbid: item.mbid }
    : {
        artist: item.artist ?? '',
        album: ranking === 'albums' ? item.name : item.album,
        mbid: item.mbid,
      };

/** Remembers the matches of one collection, as lookups walk its tracks. */
export class CollectionMatcher {
  private readonly matches = new WeakMap<
    RankedItem,
    CollectionMatch | undefined
  >();

  constructor(readonly mdb: MusicDB | undefined) {}

  match(ranking: Ranking, item: RankedItem) {
    if (!this.mdb) return undefined;
    if (this.matches.has(item)) return this.matches.get(item);
    const found = matchInCollection(this.mdb, ranking, item);
    this.matches.set(item, found);
    return found;
  }

  art(ranking: Ranking, item: RankedItem): ArtFor {
    return this.match(ranking, item)?.art ?? serviceArt(ranking, item);
  }
}
