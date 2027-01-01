import { foldText } from '../../../../utils/text-filter';
import { artFetch, type ArtRequestOptions } from '../../art-requests';

interface ItunesAlbum {
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
}

/** What a shop adds to the name of an album that has the same cover. */
const EDITION =
  /\s*[([][^)\]]*\b(edition|version|remaster(ed)?|deluxe|expanded|anniversary|bonus)\b[^)\]]*[)\]]/gi;

/** A name without case, accents and punctuation. */
const plain = (name: string) => {
  const text = foldText(name).replaceAll('&', ' and ');
  // a name of only punctuation, such as "!!!", stays as it is
  return text.replace(/[^\p{L}\p{N}]+/gu, '') || text.trim();
};

/** iTunes ends the name of a short release with what it is. */
const title = (name: string) => plain(name.replace(/ - (single|ep)$/i, ''));
const baseTitle = (name: string) => title(name.replace(EDITION, ''));

/**
 * The album's cover in the iTunes Store. Its search also returns other albums
 * when it doesn't have this one, so the artist and the name must match.
 */
const fetchArt = async (
  { artist, album }: { artist: string; album: string },
  options?: ArtRequestOptions,
): Promise<string> => {
  const params = new URLSearchParams({
    term: `${artist} ${album}`,
    media: 'music',
    entity: 'album',
    limit: '25',
  });
  const response = await artFetch(
    `https://itunes.apple.com/search?${params}`,
    { timeout: 10000 },
    options,
  );
  if (response.status === 200) {
    const { results = [] } = (await response.json()) as {
      results?: ItunesAlbum[];
    };
    const ofArtist = results.filter(
      ({ artistName = '', artworkUrl100 }) =>
        artworkUrl100 && plain(artistName) === plain(artist),
    );
    const found =
      ofArtist.find(
        ({ collectionName = '' }) => title(collectionName) === title(album),
      ) ??
      ofArtist.find(
        ({ collectionName = '' }) =>
          baseTitle(collectionName) === baseTitle(album),
      );
    // the size is in the address; a smaller original is not enlarged
    if (found) {
      return found.artworkUrl100!.replace(/\/100x100bb\./, '/1200x1200bb.');
    }
  }
  throw Error('no art found in provider itunes');
};

export { fetchArt };
