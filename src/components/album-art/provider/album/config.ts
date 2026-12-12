import { fetchArt as mp3stream } from './../mp3stream';
import { fetchArt as lastfm } from './lastfm';
import { fetchArt as deezer } from './deezer';
import { fetchArt as coverartarchive } from './coverartarchive';

/** The server first, on its own; then the others at once (see findArt). */
const config = [
  {
    provider: mp3stream,
    key: 'mbid',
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

export { config };
