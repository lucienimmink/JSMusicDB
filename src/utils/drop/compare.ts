import type { Track } from '../../components/musicdb';
import {
  isLocalTrack,
  type DroppedAudio,
  type LocalTrack,
} from '../../components/musicdb/local';

/** What the label of a dropped track shows: the two copies side by side. */

/** The matched tracks of the same dropped album as `track`. */
export const albumMates = (tracks: Track[], track: LocalTrack) =>
  tracks.filter(
    (other): other is LocalTrack =>
      isLocalTrack(other) && !!other.local.match && other.album === track.album,
  );

export type CompareRow = {
  label: string;
  dropped: string;
  collection: string;
  /** Which copy is better here, when one is. */
  better?: 'dropped' | 'collection';
};

const LOSSLESS = new Set(['flac', 'alac', 'wav', 'aiff', 'ape', 'wv']);

const higher = (a: number, b: number): CompareRow['better'] =>
  a > b ? 'dropped' : b > a ? 'collection' : undefined;

const kbps = (bitrate: number) =>
  bitrate ? `${Math.round(bitrate / 1024)} kbps` : '–';
const khz = (rate: number) => (rate ? `${rate / 1000} kHz` : '–');
const bits = (value: number) => (value ? `${value} bit` : '–');
const channels = (value: number) =>
  value === 1
    ? 'Mono'
    : value === 2
      ? 'Stereo'
      : value
        ? `${value} channels`
        : '–';
const clock = (ms: number) => {
  if (!ms) return '–';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

/** The two copies side by side, with the better value marked. */
export const compareCopies = (
  dropped: DroppedAudio,
  collection: Track,
): CompareRow[] => {
  const droppedLossless = LOSSLESS.has(dropped.type.toLowerCase());
  const collectionLossless = LOSSLESS.has(collection.type.toLowerCase());
  return [
    {
      label: 'Type',
      dropped: dropped.type.toUpperCase() || '–',
      collection: collection.type.toUpperCase() || '–',
      better:
        droppedLossless === collectionLossless
          ? undefined
          : droppedLossless
            ? 'dropped'
            : 'collection',
    },
    {
      label: 'Bit rate',
      dropped: kbps(dropped.bitrate),
      collection: kbps(collection.bitrate),
      better: higher(dropped.bitrate, collection.bitrate),
    },
    {
      label: 'Sample rate',
      dropped: khz(dropped.samplerate),
      collection: khz(collection.samplerate),
      better: higher(dropped.samplerate, collection.samplerate),
    },
    {
      label: 'Bits per sample',
      dropped: bits(dropped.bits_per_sample),
      collection: bits(collection.bits_per_sample),
      better: higher(dropped.bits_per_sample, collection.bits_per_sample),
    },
    {
      label: 'Channels',
      dropped: channels(dropped.channels),
      collection: channels(collection.channels),
      better: higher(dropped.channels, collection.channels),
    },
    {
      label: 'Duration',
      dropped: clock(dropped.duration),
      collection: clock(collection.duration),
    },
  ];
};

/** The copy that is better in more ways, when one is. */
export const betterCopy = (rows: CompareRow[]) => {
  const dropped = rows.filter(row => row.better === 'dropped').length;
  const collection = rows.filter(row => row.better === 'collection').length;
  return dropped > collection
    ? 'dropped'
    : collection > dropped
      ? 'collection'
      : undefined;
};
