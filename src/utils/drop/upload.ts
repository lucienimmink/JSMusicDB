import type {
  UploadCapabilities,
  UploadFieldSource,
  UploadFileRequest,
  UploadMetadata,
} from '../../api/node-mp3stream';
import type { Album, Track } from '../../components/musicdb';
import {
  isLocalTrack,
  type FieldSource,
  type LocalField,
  type LocalTrack,
} from '../../components/musicdb/local';
import { extension, folderOf } from './files';
import { artistName } from '../album-info';

/**
 * What an upload sends: the dropped files that are not in the collection,
 * each with the details the app found and where each came from, so the
 * server writes them into its copy. A cue sheet goes with its audio file.
 */

/** A file to send, and how to read it. */
export interface UploadItem {
  request: Omit<UploadFileRequest, 'sha256'>;
  /** The dropped file; a restored track reads it from its handle first. */
  file: () => Promise<Blob>;
  /** The tracks it carries: one, or every track of a cue sheet. */
  tracks: LocalTrack[];
  /** For grouping in the dialog. */
  album: Album;
}

/** Tracks that cannot go, and why. */
export interface Blocked {
  reason: string;
  tracks: LocalTrack[];
}

export interface UploadPlan {
  items: UploadItem[];
  blocked: Blocked[];
  /** Dropped tracks the collection has, left out unless asked for. */
  inCollection?: LocalTrack[];
}

const SOURCE: Record<FieldSource, UploadFieldSource> = {
  tag: 'tag',
  cue: 'cue',
  path: 'path',
  collection: 'collection',
  // what the tags miss is looked up on MusicBrainz; Last.fm only finds its id
  lookup: 'musicbrainz',
};

const FIELD: Partial<Record<LocalField, keyof UploadMetadata>> = {
  title: 'title',
  artist: 'artist',
  albumArtist: 'albumArtist',
  album: 'album',
  year: 'year',
  disc: 'disc',
  number: 'track',
  trackGain: 'trackGain',
  albumGain: 'albumGain',
  releaseMbid: 'releaseMbid',
  artistMbid: 'artistMbid',
  recordingMbid: 'recordingMbid',
};

/** Only what has a value. */
const defined = <T extends object>(values: T): T =>
  Object.fromEntries(
    Object.entries(values).filter(
      ([, value]) => value !== undefined && value !== '' && value !== 0,
    ),
  ) as T;

const sourcesOf = (
  track: LocalTrack,
  metadata: UploadMetadata,
): UploadFileRequest['sources'] => {
  const sources: NonNullable<UploadFileRequest['sources']> = {};
  for (const [local, field] of Object.entries(FIELD) as [
    LocalField,
    keyof UploadMetadata,
  ][]) {
    const source = track.local.sources[local];
    if (source && metadata[field] !== undefined) {
      sources[field] = SOURCE[source];
    }
  }
  if (metadata.genre !== undefined) sources.genre = 'tag';
  return sources;
};

/** The highest disc of the tracks of an album in the drop. */
const discsOf = (track: LocalTrack, all: LocalTrack[]) => {
  const discs = all
    .filter(other => other.album === track.album)
    .map(other => other.disc || 1);
  const most = Math.max(1, ...discs);
  return most > 1 ? most : undefined;
};

/** A track's details, as the server takes them. */
export const metadataOf = (
  track: LocalTrack,
  all: LocalTrack[],
  albumOnly = false,
): UploadMetadata => {
  const album = track.album;
  const albumFields = defined({
    albumArtist: artistName(album.artist),
    album: album.name,
    year: album.year ? String(album.year) : undefined,
    genre: track.local.genre,
    releaseMbid: album.mbid || undefined,
    albumGain: track.local.sources.albumGain ? album.albumGain : undefined,
    totalDiscs: track.local.discTotal ?? discsOf(track, all),
  } satisfies UploadMetadata);
  if (albumOnly) return albumFields;
  return {
    ...albumFields,
    ...defined({
      title: track.title,
      artist: track.trackArtist,
      disc: track.disc || undefined,
      track: track.number || undefined,
      totalTracks: track.local.trackTotal,
      artistMbid: track.local.artistMbid,
      recordingMbid: track.local.recordingMbid,
      trackGain: track.local.sources.trackGain ? track.trackGain : undefined,
    } satisfies UploadMetadata),
  };
};

/** The dropped file of a track: read from its handle when the page restarted. */
const reader = (track: LocalTrack) => async () => {
  if (track.local.file) return track.local.file;
  const { loadFile } = await import('./access');
  await loadFile(track);
  if (!track.local.file) throw new Error(`${track.local.path} cannot be read`);
  return track.local.file;
};

const size = (track: LocalTrack) => track.local.file?.size;

/**
 * The files to upload of a dropped playlist: its tracks that are not in the
 * collection, with their cue sheets and art. With `includeCollection`, the
 * tracks the collection has go too, as copies next to the ones there.
 */
export const planUpload = (
  tracks: Track[],
  capabilities: Pick<
    UploadCapabilities,
    'acceptedTypes' | 'cueSheets' | 'maxFileSize'
  >,
  { includeCollection = false } = {},
): UploadPlan => {
  const local = tracks.filter(isLocalTrack);
  const inCollection = local.filter(
    track => track.local.match && !track.local.uploaded,
  );
  const waiting = local.filter(
    track => !track.local.uploaded && (includeCollection || !track.local.match),
  );
  const items: UploadItem[] = [];
  const blocked = new Map<string, LocalTrack[]>();
  const block = (reason: string, track: LocalTrack) =>
    blocked.set(reason, [...(blocked.get(reason) ?? []), track]);

  // a file once: a cue sheet's tracks share theirs
  const byFile = new Map<string, LocalTrack[]>();
  for (const track of waiting) {
    byFile.set(track.local.path, [
      ...(byFile.get(track.local.path) ?? []),
      track,
    ]);
  }
  const cueSheets = new Set<string>();
  const artFolders = new Set<string>();
  for (const [path, onFile] of byFile) {
    const first = onFile[0];
    const type = extension(path);
    // a file of which a track is in the collection stays as it is
    const allTracks = local.filter(track => track.local.path === path);
    if (
      allTracks.some(
        track =>
          track.local.uploaded || (!includeCollection && track.local.match),
      )
    ) {
      for (const track of onFile) {
        block('Part of this file is in your collection already.', track);
      }
      continue;
    }
    if (!capabilities.acceptedTypes.includes(type as never)) {
      for (const track of onFile) {
        block(`Your server does not take .${type} files.`, track);
      }
      continue;
    }
    if ((size(first) ?? 0) > capabilities.maxFileSize) {
      for (const track of onFile) {
        block('Larger than your server takes.', track);
      }
      continue;
    }
    const cue = first.local.cue;
    if (cue && !capabilities.cueSheets) {
      for (const track of onFile) {
        block('Your server cannot keep albums with a cue sheet yet.', track);
      }
      continue;
    }
    const metadata = metadataOf(first, local, !!cue);
    items.push({
      request: {
        relativePath: path,
        kind: 'audio',
        size: size(first) ?? 0,
        metadata,
        sources: sourcesOf(first, metadata),
      },
      file: reader(first),
      tracks: onFile,
      album: first.album,
    });
    if (cue?.path && cue.file && !cueSheets.has(cue.path)) {
      cueSheets.add(cue.path);
      const sheet = cue.file;
      items.push({
        request: { relativePath: cue.path, kind: 'cue', size: sheet.size },
        file: async () => sheet,
        tracks: onFile,
        album: first.album,
      });
    }
    const art = first.local.art;
    const folder = folderOf(path);
    if (
      art?.file instanceof File &&
      !art.embedded &&
      !artFolders.has(folder) &&
      ['jpg', 'jpeg', 'png', 'webp'].includes(extension(art.file.name))
    ) {
      artFolders.add(folder);
      const image = art.file;
      items.push({
        request: {
          relativePath: `${folder ? `${folder}/` : ''}${image.name}`,
          kind: 'art',
          size: image.size,
        },
        file: async () => image,
        tracks: [],
        album: first.album,
      });
    }
  }
  return {
    items,
    blocked: [...blocked].map(([reason, tracks]) => ({ reason, tracks })),
    inCollection,
  };
};

/**
 * Dropped files that replace their collection copy: in its place, with the
 * collection's details, so the track stays where it is.
 */
export const planReplacement = (
  tracks: LocalTrack[],
  capabilities: Pick<UploadCapabilities, 'acceptedTypes' | 'maxFileSize'>,
): UploadPlan => {
  const items: UploadItem[] = [];
  const blocked = new Map<string, LocalTrack[]>();
  const block = (reason: string, track: LocalTrack) =>
    blocked.set(reason, [...(blocked.get(reason) ?? []), track]);
  for (const track of tracks) {
    const match = track.local.match;
    const type = extension(track.local.path);
    if (!match?.source?.url) continue;
    if (track.segment || match.segment) {
      block('A track of a cue sheet cannot replace a file.', track);
    } else if (!capabilities.acceptedTypes.includes(type as never)) {
      block(`Your server does not take .${type} files.`, track);
    } else if ((size(track) ?? 0) > capabilities.maxFileSize) {
      block('Larger than your server takes.', track);
    } else {
      const album = match.album;
      const metadata = defined({
        title: match.title,
        artist: match.trackArtist,
        albumArtist: artistName(album?.artist) || undefined,
        album: album?.name,
        year: album?.year ? String(album.year) : undefined,
        disc: match.disc || undefined,
        track: match.number || undefined,
        releaseMbid: album?.mbid || undefined,
      } satisfies UploadMetadata);
      items.push({
        request: {
          relativePath: track.local.path,
          kind: 'audio',
          size: size(track) ?? 0,
          metadata,
          sources: Object.fromEntries(
            Object.keys(metadata).map(field => [field, 'collection']),
          ),
          replaces: match.source.url,
        },
        file: reader(track),
        tracks: [track],
        album: track.album,
      });
    }
  }
  return {
    items,
    blocked: [...blocked].map(([reason, tracks]) => ({ reason, tracks })),
  };
};

/**
 * Collection tracks of the albums being replaced that were not dropped:
 * they keep their old files, so the album ends up in mixed formats.
 */
export const leftBehind = (tracks: LocalTrack[]) => {
  const replaced = new Set(tracks.map(track => track.local.match));
  const albums = new Set(tracks.map(track => track.local.match?.album));
  return [...albums].flatMap(
    album =>
      album?.tracks?.filter(
        (track: Track) => !replaced.has(track) && !track.segment,
      ) ?? [],
  );
};
