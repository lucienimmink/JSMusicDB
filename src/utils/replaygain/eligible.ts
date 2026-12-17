import type { Album, Track } from '../../components/musicdb';
import { isLocalTrack } from '../../components/musicdb/local';
import { uploadService } from '../../services/upload-service';

/* Which albums and tracks can get ReplayGain calculated: small, so pages
   can ask without loading the measuring and uploading. */

/** The collection path of a track's file, as the server lists it. */
export const pathOf = (track: Track) =>
  (track.source?.url ?? '').replace(/\\/g, '/').replace(/^\/+/, '');

const extensionOf = (file: string) =>
  file.includes('.') ? file.slice(file.lastIndexOf('.') + 1).toLowerCase() : '';

/**
 * Whether the server can save a track's ReplayGain: a collection track of a
 * file of its own (not part of a cue sheet), of a type the server tags, for
 * an account that may upload.
 */
export const taggable = (track: Track) => {
  const capabilities = uploadService.capabilities;
  const file = pathOf(track);
  const type = extensionOf(file);
  return (
    !!capabilities?.canUpload &&
    !isLocalTrack(track) &&
    !track.segment &&
    !!file &&
    capabilities.acceptedTypes.includes(type as never) &&
    capabilities.writableTagTypes.includes(type as never)
  );
};

/** An album without an album gain, whose every file the server can tag. */
export const canCalculateAlbum = (album: Album | null | undefined) =>
  !!album &&
  !album.albumGain &&
  !!album.tracks?.length &&
  album.tracks.every(taggable);

/** A track without a track gain, whose file the server can tag. */
export const canCalculateTrack = (track: Track | null | undefined) =>
  !!track && !track.trackGain && taggable(track);
