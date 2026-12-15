import type { IAudioMetadata, IPicture } from 'music-metadata';
import { baseName, extension, folderOf, withoutExtension } from './files';

/**
 * What a dropped file says about itself: its tags, read by music-metadata
 * as node-mp3stream reads them, so a dropped file and the same file after
 * a scan agree. Kept to plain data, to come back from the worker.
 */
export interface FileTags {
  title?: string;
  artist?: string;
  albumArtist?: string;
  album?: string;
  year?: number;
  disc?: number;
  discTotal?: number;
  number?: number;
  trackTotal?: number;
  /** In seconds. */
  duration?: number;
  trackGain?: number;
  albumGain?: number;
  releaseMbid?: string;
  artistMbid?: string;
  recordingMbid?: string;
  genre?: string;
  type?: string;
  bitrate?: number;
  samplerate?: number;
  channels?: number;
  bitsPerSample?: number;
  picture?: { data: Uint8Array; format: string };
  /** A cue sheet in the file itself (a FLAC CUESHEET comment). */
  cuesheet?: string;
}

const text = (value: string | undefined) => value?.trim() || undefined;
const count = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;
const gain = (value: number | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const yearOf = (year?: number, date?: string) =>
  count(year) ?? count(Number(date?.match(/\d{4}/)?.[0]));

/** The front cover first, then any picture. */
const cover = (pictures: IPicture[] | undefined) =>
  pictures?.find(({ type }) => /front/i.test(type ?? '')) ?? pictures?.[0];

/** Turns music-metadata's answer into the fields a track needs. */
export const toFileTags = (
  { common, format, native }: IAudioMetadata,
  fileName = '',
): FileTags => {
  const picture = cover(common.picture);
  const cuesheet = Object.values(native ?? {})
    .flat()
    .find(({ id }) => id.toUpperCase() === 'CUESHEET')?.value;
  return {
    title: text(common.title),
    artist: text(common.artist),
    albumArtist: text(common.albumArtist),
    album: text(common.album),
    year: yearOf(common.year, common.date),
    disc: count(common.discNumber),
    discTotal: count(common.discTotal),
    number: count(common.trackNumber),
    trackTotal: count(common.trackTotal),
    duration: count(format.duration),
    trackGain: gain(common.replayGainTrackGain?.dB ?? format.trackGain),
    albumGain: gain(common.replayGainAlbumGain?.dB ?? format.albumGain),
    releaseMbid: text(common.mbReleaseId),
    artistMbid: text(common.mbAlbumArtistId?.[0] ?? common.mbArtistId?.[0]),
    recordingMbid: text(common.mbRecordingId),
    genre: text(common.genres?.[0]),
    type: extension(fileName) || text(format.container)?.toLowerCase(),
    bitrate: count(format.bitrate),
    samplerate: count(format.sampleRate),
    channels: count(format.numberOfChannels),
    bitsPerSample: count(format.bitsPerSample),
    picture: picture
      ? { data: picture.data, format: picture.format }
      : undefined,
    cuesheet: typeof cuesheet === 'string' ? cuesheet : undefined,
  };
};

/**
 * What a path says, for a file without tags:
 * `Artist/Album/01 - Title.ext` or `Artist - Album/01 Title.ext`.
 */
export const tagsFromPath = (path: string): FileTags => {
  const name = withoutExtension(baseName(path));
  const numbered = name.match(
    /^(?:(\d+)[-.])?(\d{1,3})(?:\s*[-.]\s*|\s+)(.+)$/,
  );
  const title = (numbered?.[3] ?? name).trim();
  const folders = folderOf(path).split('/').filter(Boolean);
  const albumFolder = folders.at(-1);
  let artist: string | undefined;
  let album: string | undefined;
  const split = albumFolder?.match(/^(.+?)\s+-\s+(.+)$/);
  if (split) {
    [, artist, album] = split;
  } else if (albumFolder) {
    album = albumFolder;
    artist = folders.at(-2);
  }
  // a numbered name without a separator is still a title: "Intro" stays
  const fromName = name.match(/^(.+?)\s+-\s+(.+)$/);
  if (!numbered && fromName && !artist) {
    return { artist: fromName[1], title: fromName[2], album };
  }
  return {
    title: title || name,
    artist,
    albumArtist: artist,
    album,
    disc: numbered?.[1] ? Number(numbered[1]) : undefined,
    number: numbered ? Number(numbered[2]) : undefined,
  };
};
