import {
  config as albumConfig,
  fallbackConfig as albumFallbackConfig,
  type AlbumArtId,
} from './provider/album/config';
import {
  config as artistConfig,
  type ArtistArtId,
} from './provider/artist/config';
import { getMBID, getMetaInfo } from './provider/metainfo';
import { findArt } from './provider/populate';

const fetchArtForArtist = async (artist: string, id: string) => {
  const album = '';
  let iid: ArtistArtId;
  if (id) {
    iid = { mbid: id, artist };
  } else {
    try {
      const json = await getMetaInfo({ artist, album });
      // Last.fm does not know the artist
      if (!json.artist) return '';
      const mbid = json.artist.mbid || (await getMBID(artist));
      iid = { mbid, artist };
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (e) {
      return '';
    }
  }
  return await findArt(iid, artistConfig);
};
const fetchArtForAlbum = async ({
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
}) => {
  let iid: AlbumArtId;
  if (id) {
    iid = { artist, album, mbid: id, key };
  } else {
    try {
      const json = await getMetaInfo({ artist, album });
      if (!json.album) throw new Error('Last.fm does not know the album');
      iid = { artist, album, mbid: json.album.mbid ?? '', key };
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (e) {
      // without an ID the server may still have art by the album's key
      if (!key) return '';
      iid = { artist, album, mbid: '', key };
    }
  }
  return await findArt(iid, albumConfig, albumFallbackConfig);
};

export { fetchArtForAlbum, fetchArtForArtist };
