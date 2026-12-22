import type { Album, Artist, Track } from '../../components/musicdb';
import {
  type LocalCue,
  addToAlbum,
  isLocalTrack,
  standInAlbum,
  standInArtist,
  type FieldSource,
  type LocalArt,
  type LocalField,
  type LocalTrack,
  type Segment,
} from '../../components/musicdb/local';
import {
  baseName,
  extension,
  folderOf,
  naturalCompare,
  type DroppedFile,
} from './files';
import type { FileTags } from './tag-fields';
import { artistName } from '../album-info';

/** The details a track is made from, each with where it came from. */
export type Layer = [FieldSource, FileTags];

const FIELDS: Record<LocalField, keyof FileTags> = {
  title: 'title',
  artist: 'artist',
  albumArtist: 'albumArtist',
  album: 'album',
  year: 'year',
  disc: 'disc',
  number: 'number',
  trackGain: 'trackGain',
  albumGain: 'albumGain',
  releaseMbid: 'releaseMbid',
  artistMbid: 'artistMbid',
  recordingMbid: 'recordingMbid',
};

const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === '';

/**
 * Merges what each source says: the first that has a value wins, and is
 * remembered as where that detail came from.
 */
export const mergeLayers = (layers: Layer[]) => {
  const tags: FileTags = {};
  const sources: Partial<Record<LocalField, FieldSource>> = {};
  for (const [source, layer] of layers) {
    for (const [key, value] of Object.entries(layer) as [
      keyof FileTags,
      unknown,
    ][]) {
      if (isEmpty(value) || !isEmpty(tags[key])) continue;
      (tags as Record<string, unknown>)[key] = value;
      const field = (Object.keys(FIELDS) as LocalField[]).find(
        name => FIELDS[name] === key,
      );
      if (field) sources[field] = source;
    }
  }
  return { tags, sources };
};

/** The stand-in artists and albums of one drop, shared by their tracks. */
export class DropAlbums {
  private readonly artists = new Map<string, Artist>();
  private readonly albums = new Map<string, Album>();

  artist(name: string, mbid = '') {
    const key = name.toLowerCase();
    let artist = this.artists.get(key);
    if (!artist) {
      artist = standInArtist(name, mbid);
      this.artists.set(key, artist);
    }
    if (mbid && !artist.mbid) artist.mbid = mbid;
    return artist;
  }

  /** One album per folder, album artist and album name. */
  album(folder: string, artistName: string, tags: FileTags) {
    const name = tags.album ?? '';
    const key = [folder, artistName, name].join('\u0000').toLowerCase();
    let album = this.albums.get(key);
    if (!album) {
      album = standInAlbum(name, this.artist(artistName, tags.artistMbid), {
        year: tags.year,
        albumGain: tags.albumGain,
        mbid: tags.releaseMbid,
      });
      this.albums.set(key, album);
    }
    return album;
  }
}

export interface TrackInput {
  key: string;
  entry: Pick<DroppedFile, 'path' | 'handle' | 'root'> & { file?: File };
  /** In order: what comes first wins. */
  layers: Layer[];
  /** The folder the album is in: a cue sheet's, or the file's. */
  folder?: string;
  segment?: Segment;
  hidden?: boolean;
  art?: LocalArt;
  cue?: LocalCue;
}

let unknownCount = 0;

/** A track for a dropped file, in a stand-in album of the drop. */
export const createLocalTrack = (
  input: TrackInput,
  albums: DropAlbums,
): LocalTrack => {
  const { tags, sources } = mergeLayers(input.layers);
  const path = input.entry.path;
  const folder = input.folder ?? folderOf(path);
  const albumArtist = tags.albumArtist ?? tags.artist ?? 'Unknown artist';
  const album = albums.album(folder, albumArtist, {
    ...tags,
    album: tags.album ?? (baseName(folder) || 'Unknown album'),
  });
  const segment = input.segment;
  const seconds =
    segment?.end !== undefined
      ? segment.end - segment.start
      : segment
        ? Math.max((tags.duration ?? 0) - segment.start, 0)
        : (tags.duration ?? 0);
  const duration = Math.round(seconds * 1000);
  const track = {
    id: `local:${input.key}`,
    source: null,
    artist: album.artist,
    album,
    credit: tags.artist ?? albumArtist,
    artists: album.artists,
    mbid: '',
    duration,
    title: tags.title ?? (baseName(path) || `Track ${++unknownCount}`),
    disc: tags.disc ?? 1,
    number: tags.number ?? 0,
    type: tags.type ?? extension(path),
    isPlaying: false,
    isPaused: false,
    isLoved: false,
    position: 0,
    buffered: { start: 0, end: 0 },
    showActions: false,
    date: null,
    nowPlaying: false,
    image: '',
    trackGain: tags.trackGain ?? 0,
    samplerate: tags.samplerate ?? 0,
    bitrate: tags.bitrate ?? 0,
    channels: tags.channels ?? 2,
    bits_per_sample: tags.bitsPerSample ?? 0,
    segment,
    local: {
      key: input.key,
      path,
      file: input.entry.file,
      handle: input.entry.handle,
      root: input.entry.root,
      audio: {
        type: tags.type ?? extension(path),
        bitrate: tags.bitrate ?? 0,
        samplerate: tags.samplerate ?? 0,
        bits_per_sample: tags.bitsPerSample ?? 0,
        channels: tags.channels ?? 2,
        duration,
      },
      art: input.art,
      sources,
      recordingMbid: tags.recordingMbid,
      artistMbid: tags.artistMbid,
      hidden: input.hidden,
      cue: input.cue,
      genre: tags.genre,
      discTotal: tags.discTotal,
      trackTotal: tags.trackTotal,
    },
  } as unknown as LocalTrack;
  addToAlbum(album, track);
  return track;
};

/** The order of a drop: the folders as dropped, each by disc and number. */
export const sortTracks = (tracks: Track[], folders: string[] = []) => {
  const top = (track: Track) => {
    const path = isLocalTrack(track) ? track.local.path : '';
    const index = folders.indexOf(path.split('/')[0]);
    return index === -1 ? folders.length : index;
  };
  const path = (track: Track) => (isLocalTrack(track) ? track.local.path : '');
  const start = (track: Track) =>
    isLocalTrack(track) ? (track.segment?.start ?? 0) : 0;
  return tracks.sort(
    (a, b) =>
      top(a) - top(b) ||
      naturalCompare(folderOf(path(a)), folderOf(path(b))) ||
      a.disc - b.disc ||
      a.number - b.number ||
      naturalCompare(path(a), path(b)) ||
      start(a) - start(b),
  );
};

const albumArtistOf = (track: Track) => artistName(track.album?.artist);

/**
 * The playlist's name: the album, when every track is of one album; else
 * the folder dropped, or the one track's title.
 */
export const playlistName = (
  tracks: Track[],
  folders: string[],
  fallback: string,
) => {
  const [first] = tracks;
  if (!first) return fallback;
  const oneAlbum = tracks.every(
    track =>
      albumArtistOf(track) === albumArtistOf(first) &&
      track.album?.name === first.album?.name,
  );
  if (tracks.length === 1) return first.title;
  if (oneAlbum && first.album?.name) {
    return `${albumArtistOf(first)} • ${first.album.name}`;
  }
  if (folders.length === 1) return folders[0];
  return fallback;
};

/** Every track of one album: the album gain applies. */
export const sharedAlbum = (tracks: Track[]) => {
  const album = tracks[0]?.album;
  return album && tracks.every(track => track.album === album)
    ? album
    : undefined;
};

/* ---------------------------------------------------------------------
   Art in the folder
   --------------------------------------------------------------------- */

const ART_NAMES = ['cover', 'folder', 'front', 'album'];

/**
 * The cover of a folder: an image named cover, folder, front, album or
 * albumart*, in that order; else the largest image.
 */
export const pickFolderArt = (images: DroppedFile[]) => {
  if (!images.length) return undefined;
  const named = (file: DroppedFile) =>
    baseName(file.path)
      .toLowerCase()
      .replace(/\.[^.]+$/, '');
  for (const name of ART_NAMES) {
    const found = images.find(file => named(file) === name);
    if (found) return found;
  }
  const albumArt = images.find(file => named(file).startsWith('albumart'));
  if (albumArt) return albumArt;
  return images.reduce((largest, file) =>
    file.file.size > largest.file.size ? file : largest,
  );
};
