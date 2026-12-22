/**
 * Plain copies of the library's objects, as plugins get them. Kept apart
 * from the host, so pages can make them without loading the host.
 */
import type { Album, Artist, Track } from '../components/musicdb';
import { artistPath, trackAlbumPath } from '../services/navigation-service';
import type { PluginAlbum, PluginArtist, PluginTrack } from './api.js';
import { hasCollectionAlbum } from '../components/musicdb/local';
import { albumArtistName, artistName } from '../utils/album-info';

const year = (album: Album | undefined) => {
  const value = Number(album?.year);
  return Number.isFinite(value) && value > 0 ? value : undefined;
};

export const toPluginTrack = (track: Track): PluginTrack => ({
  id: track.id,
  title: track.title,
  artist: track.credit || track.artist?.name || '',
  artists: track.artists?.length
    ? track.artists.map(artistName)
    : [track.credit || artistName(track.artist)].filter(Boolean),
  albumArtist: albumArtistName(track.album),
  album: track.album?.name ?? '',
  year: year(track.album),
  number: track.number,
  disc: track.disc,
  duration: track.duration / 1000,
  type: track.type,
  // a dropped file is not on the server: no path to it there
  file: track.source?.url ?? '',
  mbid: track.album?.mbid || undefined,
  trackMbid: track.mbid || undefined,
  path: hasCollectionAlbum(track) ? trackAlbumPath(track) : '',
});

export const toPluginArtist = (artist: Artist): PluginArtist => ({
  name: artistName(artist),
  albums: artist.albums?.length ?? 0,
  mbid: artist.mbid || undefined,
  path: artistPath(artist),
});

export const toPluginAlbum = (album: Album): PluginAlbum => ({
  name: album.name,
  artist: albumArtistName(album),
  year: year(album),
  tracks: album.tracks?.length ?? 0,
  mbid: album.mbid || undefined,
  path: `${artistPath(album.artist ?? {})}/album/${album.escapedName}`,
});
