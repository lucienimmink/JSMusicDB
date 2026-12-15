import type { MusicDB, Track } from '../../../components/musicdb';
import {
  AUDIO_EXTENSIONS,
  extension,
  folderOf,
  withoutExtension,
  type DroppedFile,
} from '../files';
import { DURATION_TOLERANCE } from '../match';
import type { M3uEntry } from './m3u';

const parts = (path: string) => path.toLowerCase().split('/').filter(Boolean);

/** `a/b/../c/./d` as `a/c/d`. */
export const normalisePath = (path: string) => {
  const result: string[] = [];
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') result.pop();
    else result.push(part);
  }
  return result.join('/');
};

const join = (folder: string, path: string) =>
  normalisePath(folder ? `${folder}/${path}` : path);

/** How many parts, from the end, two paths share, without case. */
export const sharedSuffix = (a: string[], b: string[]) => {
  let count = 0;
  while (
    count < a.length &&
    count < b.length &&
    a[a.length - 1 - count] === b[b.length - 1 - count]
  ) {
    count++;
  }
  return count;
};

/** The file whose path ends most like `path`, with at least `min` parts. */
export const longestSuffix = <T>(
  path: string,
  candidates: T[],
  pathOf: (candidate: T) => string,
  min = 1,
) => {
  const wanted = parts(path);
  let best: T | undefined;
  let bestCount = min - 1;
  for (const candidate of candidates) {
    const count = sharedSuffix(wanted, parts(pathOf(candidate)));
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
};

const byPath = (files: DroppedFile[], path: string) => {
  const wanted = path.toLowerCase();
  return files.find(file => file.path.toLowerCase() === wanted);
};

/**
 * An entry of a playlist file, in the drop: a relative path from the
 * playlist file's folder, or an absolute path by the longest path suffix.
 */
export const resolveInDrop = (
  location: string,
  absolute: boolean,
  playlistFolder: string,
  files: DroppedFile[],
) =>
  absolute
    ? longestSuffix(location, files, file => file.path)
    : byPath(files, join(playlistFolder, location));

/** The collection's tracks by file name, to find paths among them fast. */
export class CollectionPaths {
  private readonly byName = new Map<string, Track[]>();

  constructor(mdb: MusicDB) {
    for (const track of Object.values(mdb.tracks)) {
      const url = track.source?.url?.replaceAll('\\', '/');
      if (!url) continue;
      const name = url.slice(url.lastIndexOf('/') + 1).toLowerCase();
      this.byName.set(name, [...(this.byName.get(name) ?? []), track]);
    }
  }

  /** The track whose path ends like `path`, in at least its file and folder. */
  find(path: string) {
    const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
    return longestSuffix(
      path,
      this.byName.get(name) ?? [],
      track => track.source?.url?.replaceAll('\\', '/') ?? '',
      2,
    );
  }
}

/**
 * An entry of a playlist file, in the collection: by its path, or else by
 * the artist and title of its #EXTINF, within two seconds of its length.
 */
export const resolveInCollection = (
  mdb: MusicDB,
  paths: CollectionPaths,
  entry: M3uEntry,
) => {
  const byPathFound = paths.find(entry.location);
  if (byPathFound) return byPathFound;
  if (!entry.artist || !entry.title) return undefined;
  const track = mdb.getTrackByArtistAndName(entry.artist, entry.title);
  if (!track?.id) return undefined;
  if (
    entry.duration &&
    Math.abs(track.duration - entry.duration * 1000) > DURATION_TOLERANCE
  ) {
    return undefined;
  }
  return track;
};

/**
 * The audio file a cue sheet's FILE names: by its name from the cue
 * sheet's folder; else by the same name with another audio extension (a
 * `.wav` rip converted to `.flac`); else the folder's only audio file.
 */
export const resolveCueFile = (
  name: string,
  cueFolder: string,
  files: DroppedFile[],
  isAudio: (file: DroppedFile) => boolean,
) => {
  const location = join(cueFolder, name.replaceAll('\\', '/'));
  const exact = byPath(files, location);
  if (exact && isAudio(exact)) return exact;
  const stem = withoutExtension(location).toLowerCase();
  const renamed = files.find(
    file =>
      isAudio(file) &&
      withoutExtension(file.path).toLowerCase() === stem &&
      AUDIO_EXTENSIONS.includes(extension(file.path)),
  );
  if (renamed) return renamed;
  const inFolder = files.filter(
    file => isAudio(file) && folderOf(file.path) === cueFolder,
  );
  return inFolder.length === 1 ? inFolder[0] : undefined;
};
