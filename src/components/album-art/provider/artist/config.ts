import { fetchArt as mp3stream } from '../mp3stream';
import { fetchArt as deezer } from './deezer';
import { fetchArt as fanart } from './fanart';

/** The server first, on its own; then the others at once (see findArt). */
const config = [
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
