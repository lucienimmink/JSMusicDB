import type { Album, Artist, Letter, Track } from './index';

/** Where a detail of a dropped track came from. */
export type FieldSource = 'tag' | 'cue' | 'path' | 'collection' | 'lookup';

/** The details of a dropped track whose source is kept. */
export type LocalField =
  | 'title'
  | 'artist'
  | 'albumArtist'
  | 'album'
  | 'year'
  | 'disc'
  | 'number'
  | 'trackGain'
  | 'albumGain'
  | 'releaseMbid'
  | 'artistMbid'
  | 'recordingMbid';

/** Part of a file, in seconds: a track of a cue sheet. */
export interface Segment {
  start: number;
  /** Until the end of the file when there is none. */
  end?: number;
}

/** The dropped file's own audio details, to compare with the collection's. */
export interface DroppedAudio {
  type: string;
  bitrate: number;
  samplerate: number;
  bits_per_sample: number;
  channels: number;
  /** In milliseconds, as a track's duration. */
  duration: number;
}

/** A picture that came with the drop: in the folder, or in the tags. */
export interface LocalArt {
  file?: Blob;
  handle?: FileSystemFileHandle;
  /** From the tags: read again from the audio file after a restart. */
  embedded?: boolean;
}

/** The cue sheet a track is part of: a dropped file, or in the audio file. */
export interface LocalCue {
  /** The `.cue` file's path within the drop; none for one in the audio file. */
  path?: string;
  file?: File;
  handle?: FileSystemFileHandle;
}

export interface LocalSource {
  /** Stable and unique within the drop, also once the track matched. */
  key: string;
  /** The path within the drop, folders included. */
  path: string;
  /** The audio; a restored track has only its handle until it is allowed. */
  file?: File;
  handle?: FileSystemFileHandle;
  /** The folder dropped, whose permission covers the file after a restart. */
  root?: FileSystemHandle;
  audio: DroppedAudio;
  art?: LocalArt;
  /** Where each detail came from. */
  sources: Partial<Record<LocalField, FieldSource>>;
  /** The collection track it is, when it matched one. */
  match?: Track;
  /** The tags' details before a match replaced them, to undo it. */
  own?: Pick<Track, 'title' | 'credit' | 'disc' | 'number' | 'trackGain'>;
  recordingMbid?: string;
  artistMbid?: string;
  /** Audio before track 1 of a cue sheet: never matched or looked up. */
  hidden?: boolean;
  /** The cue sheet that split the file into tracks. */
  cue?: LocalCue;
  /** Details of the tags that only an upload uses. */
  genre?: string;
  discTotal?: number;
  trackTotal?: number;
  /** Uploaded to the collection: the copies are the same now. */
  uploaded?: boolean;
  /** Where the server saved it: the path of the collection's file. */
  savedAs?: string;
}

/**
 * A track that plays a dropped file. It has the shape of a collection
 * track, so the player, the lists and scrobbling take it as it is.
 */
export interface LocalTrack extends Track {
  local: LocalSource;
  segment?: Segment;
}

export const isLocalTrack = (
  track: Track | null | undefined,
): track is LocalTrack => !!(track as LocalTrack | null | undefined)?.local;

/**
 * Whether a track has an album page: a collection track, or a dropped one
 * that matched. Stand-ins for dropped albums have no letter.
 */
export const hasCollectionAlbum = (track: Track | null | undefined) =>
  !!track?.album?.artist?.letter;

/** Plays a dropped file in place of the collection's copy. */
export const playsDroppedCopy = (track: Track | null | undefined) =>
  isLocalTrack(track) && !!track.local.match;

const sortName = (name: string) =>
  name
    .toUpperCase()
    .trim()
    .replace(/^(THE |"|A )/, '');

/**
 * An artist for a dropped album that is not in the collection: no letter,
 * so nothing links to a page it does not have. Plain data, so it can be
 * saved with the playlist.
 */
export const standInArtist = (name: string, mbid = ''): Artist => {
  const sort = sortName(name);
  return {
    name,
    albums: [],
    letter: undefined as unknown as Letter,
    sortName: sort,
    escapedName: encodeURIComponent(sort),
    mbid,
    key: '',
  } as unknown as Artist;
};

export const standInAlbum = (
  name: string,
  artist: Artist,
  details: { year?: number; albumGain?: number; mbid?: string } = {},
): Album => {
  const album = {
    name,
    sortName: name.toUpperCase(),
    escapedName: encodeURIComponent(name.toUpperCase()),
    artist,
    artists: [artist],
    credit: artist.name,
    compilation: false,
    isCollection: false,
    folder: '',
    key: '',
    tracks: [],
    discs: {},
    sortedDiscs: [],
    duration: 0,
    year: details.year ? String(details.year) : undefined,
    modified: 0,
    type: '',
    albumGain: details.albumGain ?? 0,
    mbid: details.mbid ?? '',
  } as unknown as Album;
  artist.albums.push(album);
  return album;
};

/**
 * Notes a track's disc in its stand-in album, so the lists know when an
 * album has more than one. The album does not hold its tracks: it is saved
 * with the playlist, and the tracks hold the dropped files.
 */
export const addToAlbum = (album: Album, track: Track) => {
  const discs = (album.discs ??= {});
  discs[`disc-${track.disc || 1}`] ??= [];
};
