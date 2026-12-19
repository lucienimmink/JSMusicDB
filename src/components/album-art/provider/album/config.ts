import { fetchArt as mp3stream } from './../mp3stream';
import { fetchArt as lastfm } from './lastfm';
import { fetchArt as deezer } from './deezer';
import {
  fetchArt as coverartarchive,
  fetchReleaseGroupArt as coverartarchiveReleaseGroup,
} from './coverartarchive';
import { fetchArt as fanart } from './fanart';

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

/**
 * Asked at once when none of the above has art. They need the release group,
 * which takes a MusicBrainz call, and those are limited to one a second.
 */
const fallbackConfig = [
  {
    provider: coverartarchiveReleaseGroup,
    key: 'mbid',
  },
  {
    provider: fanart,
    key: 'mbid',
  },
];

export { config, fallbackConfig };
