import type { PluginAlbum, PluginArtist } from '../../plugins/api.js';
import { toPluginAlbum, toPluginArtist } from '../../plugins/convert';
import type { BrowseArtist } from '../../utils/browse-index';
import type { Album } from '../musicdb';

/**
 * What plugins' buttons get, made once per artist or album: a new copy
 * would have the buttons ask the plugins again at every render.
 */
const artistSubjects = new WeakMap<BrowseArtist, PluginArtist | undefined>();
const albumSubjects = new WeakMap<Album, PluginAlbum>();

export const artistSubject = (artist: BrowseArtist | undefined) => {
  if (!artist) return undefined;
  if (!artistSubjects.has(artist)) {
    const found = artist.albums.find(album => album.artist)?.artist;
    artistSubjects.set(artist, found ? toPluginArtist(found) : undefined);
  }
  return artistSubjects.get(artist);
};

export const albumSubject = (album: Album | undefined) => {
  if (!album) return undefined;
  let subject = albumSubjects.get(album);
  if (!subject) albumSubjects.set(album, (subject = toPluginAlbum(album)));
  return subject;
};
