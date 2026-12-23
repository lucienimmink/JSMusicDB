import { fetchArt as mp3stream } from '../mp3stream';
import { fetchArt as deezer } from './deezer';
import { fetchArt as fanart } from './fanart';
import type { ArtProvider } from '../populate';

/** What artist art is looked up by. */
export type ArtistArtId = { artist: string; mbid: string };

/** The server first, on its own; then the others at once (see findArt). */
const config: ArtProvider<ArtistArtId>[] = [
  {
    provider: mp3stream,
    key: 'mbid',
  },
  {
    provider: fanart,
    key: 'mbid',
  },
  {
    provider: deezer,
    key: 'artist',
  },
];

export { config };
