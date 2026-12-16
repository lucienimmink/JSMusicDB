import { formatPath, parse, type Fields } from '@addasoft/titleformat';
import type { UploadMetadata } from '../../api/node-mp3stream';

/** A file's fields for the naming scheme, as the server fills them. */
export const schemeFields = (
  metadata: UploadMetadata,
  relativePath: string,
  codec?: string,
): Fields => {
  const name = relativePath.split('/').pop() ?? relativePath;
  const dot = name.lastIndexOf('.');
  return {
    'album artist': metadata.albumArtist,
    artist: metadata.artist,
    album: metadata.album,
    title: metadata.title,
    date: metadata.year,
    genre: metadata.genre,
    tracknumber: metadata.track,
    totaltracks: metadata.totalTracks,
    discnumber: metadata.disc,
    totaldiscs: metadata.totalDiscs,
    musicbrainz_albumid: metadata.releaseMbid,
    musicbrainz_artistid: metadata.artistMbid,
    musicbrainz_trackid: metadata.recordingMbid,
    codec: codec?.toUpperCase(),
    filename: dot > 0 ? name.slice(0, dot) : name,
  };
};

/** A track to show a pattern with, when nothing was dropped. */
export const SAMPLE = {
  metadata: {
    albumArtist: 'Pink Floyd',
    artist: 'Pink Floyd',
    album: 'The Wall',
    year: '1979',
    genre: 'Rock',
    disc: 2,
    totalDiscs: 2,
    track: 6,
    totalTracks: 13,
    title: 'Comfortably Numb',
  } satisfies UploadMetadata,
  relativePath: 'Comfortably Numb.flac',
  codec: 'flac',
};

export interface NamingPreview {
  /** Where the file would be saved, relative to the music folder. */
  path: string;
  /** Fields that were empty, which show as `_` in the path. */
  missing: string[];
}

/**
 * What a pattern does to a file, or its problems when it cannot be used.
 * With `keepName`, as for the files of a cue sheet, which name them, the
 * pattern only gives the folder: the file keeps its own name.
 */
export const preview = (
  pattern: string,
  file: { metadata: UploadMetadata; relativePath: string; codec?: string },
  { keepName = false } = {},
): { problems: string[] } | NamingPreview => {
  const parsed = parse(pattern);
  if (!pattern.trim()) return { problems: ['The pattern is empty'] };
  if (parsed.problems.length) return { problems: parsed.problems };
  const extension = file.relativePath.split('.').pop() ?? '';
  const result = formatPath(
    parsed,
    schemeFields(file.metadata, file.relativePath, file.codec),
    extension,
  );
  if (!keepName) return result;
  const slash = result.path.lastIndexOf('/');
  const name = file.relativePath.slice(file.relativePath.lastIndexOf('/') + 1);
  return {
    ...result,
    path: slash === -1 ? name : `${result.path.slice(0, slash + 1)}${name}`,
  };
};
