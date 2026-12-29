import { artRequest, type ArtRequestOptions } from './art-requests';
import { editionOf } from '../../utils/editions';
import {
  config as albumConfig,
  editionConfig,
  editionFallbackConfig,
  fallbackConfig as albumFallbackConfig,
  type AlbumArtId,
} from './provider/album/config';
import {
  config as artistConfig,
  type ArtistArtId,
} from './provider/artist/config';
import { getMBID, getMetaInfo } from './provider/metainfo';
import { findArt } from './provider/populate';

const fetchArtForArtist = async (
  artist: string,
  id: string,
  options?: ArtRequestOptions,
) => {
  const album = '';
  let iid: ArtistArtId;
  if (id) {
    iid = { mbid: id, artist };
  } else {
    try {
      const json = await artRequest(
        () => getMetaInfo({ artist, album }),
        options,
      );
      // Last.fm does not know the artist
      if (!json.artist) return '';
      const mbid = json.artist.mbid || (await getMBID(artist, options));
      iid = { mbid, artist };
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (e) {
      return '';
    }
  }
  return await findArt(iid, artistConfig, [], options);
};
const fetchArtForAlbum = async (
  {
    artist,
    album,
    id,
    key = '',
  }: {
    artist: string;
    album: string;
    id: string;
    /** The album's key in the collection, for the server's art. */
    key?: string;
  },
  options?: ArtRequestOptions,
) => {
  const edition = editionOf(key);
  if (edition) {
    // services that go by name mostly know the first edition
    return await findArt(
      { artist, album, mbid: id, key, year: edition.year },
      editionConfig,
      editionFallbackConfig,
      options,
    );
  }
  let iid: AlbumArtId;
  if (id) {
    iid = { artist, album, mbid: id, key };
  } else {
    try {
      const json = await artRequest(
        () => getMetaInfo({ artist, album }),
        options,
      );
      if (!json.album) throw new Error('Last.fm does not know the album');
      iid = { artist, album, mbid: json.album.mbid ?? '', key };
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (e) {
      // without an ID the server may still have art by the album's key
      if (!key) return '';
      iid = { artist, album, mbid: '', key };
    }
  }
  return await findArt(iid, albumConfig, albumFallbackConfig, options);
};

export { fetchArtForAlbum, fetchArtForArtist };
