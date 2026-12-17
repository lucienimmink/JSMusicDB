/**
 * The layers of tags a dropped track is made of, besides its own tags:
 * what its path says, and what its cue sheet says.
 */
import type { CueSheet, cueSegments } from './playlist-files/cue';
import { tagsFromPath, type FileTags } from './tag-fields';

/** What the path says, where the tags have nothing. */
export const pathLayer = (tags: FileTags, path: string): FileTags => {
  const fromPath = tagsFromPath(path);
  if (tags.artist || tags.albumArtist) {
    delete fromPath.artist;
    delete fromPath.albumArtist;
  }
  if (tags.album) delete fromPath.album;
  return fromPath;
};

/** The fields of an audio file that hold for every track of its cue sheet. */
export const albumFields = (tags: FileTags): FileTags => ({
  albumArtist: tags.albumArtist ?? tags.artist,
  album: tags.album,
  year: tags.year,
  albumGain: tags.albumGain,
  releaseMbid: tags.releaseMbid,
  artistMbid: tags.artistMbid,
  genre: tags.genre,
  type: tags.type,
  bitrate: tags.bitrate,
  samplerate: tags.samplerate,
  channels: tags.channels,
  bitsPerSample: tags.bitsPerSample,
  duration: tags.duration,
});

export const sheetLayer = (
  sheet: CueSheet,
  segment: ReturnType<typeof cueSegments>[number],
  disc?: number,
): FileTags => ({
  title: segment.hidden
    ? (segment.track.title ?? 'Hidden track')
    : segment.track.title,
  artist: segment.track.performer ?? sheet.performer,
  albumArtist: sheet.performer,
  album: sheet.title,
  year: Number(sheet.date?.match(/\d{4}/)?.[0]) || undefined,
  disc,
  number: segment.number,
  trackGain: segment.track.trackGain,
  albumGain: sheet.albumGain,
  releaseMbid: sheet.releaseMbid,
  genre: sheet.genre,
});
