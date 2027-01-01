import { fetchAlbumArt as mp3stream } from './../mp3stream';
import { fetchArt as lastfm } from './lastfm';
import { fetchArt as deezer, fetchEditionArt as deezerEdition } from './deezer';
import {
  fetchArt as coverartarchive,
  fetchReleaseGroupArt as coverartarchiveReleaseGroup,
} from './coverartarchive';
import { fetchArt as fanart } from './fanart';
import { fetchArt as itunes } from './itunes';
import type { ArtProvider } from '../populate';

/** What album art is looked up by. */
export type AlbumArtId = {
  artist: string;
  album: string;
  mbid: string;
  /** The album's key in the collection, for the server's art. */
  key: string;
  /** The year of another edition of an album by this name. */
  year?: string;
};

/** The server first, on its own; then the others at once (see findArt). */
const config: ArtProvider<AlbumArtId>[] = [
  {
    provider: mp3stream,
  },
  {
    provider: deezer,
  },
  {
    provider: lastfm,
  },
  {
    provider: coverartarchive,
    key: 'mbid',
  },
];

/**
 * Asked at once when none of the above has art, as they allow few calls. Cover
 * Art Archive and fanart.tv need the release group, from MusicBrainz, which
 * takes one call a second; iTunes takes about twenty a minute.
 */
const fallbackConfig: ArtProvider<AlbumArtId>[] = [
  {
    provider: coverartarchiveReleaseGroup,
    key: 'mbid',
  },
  {
    provider: fanart,
    key: 'mbid',
  },
  {
    provider: itunes,
  },
];

/** Another edition of an album: only what is known to be of that one. */
const editionConfig: ArtProvider<AlbumArtId>[] = [
  { provider: mp3stream },
  { provider: coverartarchive, key: 'mbid' },
  { provider: deezerEdition },
];

/** And then the art of any edition, rather than none. */
const editionFallbackConfig: ArtProvider<AlbumArtId>[] = [
  { provider: deezer },
  { provider: lastfm },
  ...fallbackConfig,
];

export { config, editionConfig, editionFallbackConfig, fallbackConfig };
