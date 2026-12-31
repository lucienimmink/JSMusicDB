import type { Album, MusicDB, Track } from '../../components/musicdb';
import { folderOf } from './files';
import type { LocalTrack } from '../../components/musicdb/local';
import { artistName } from '../album-info';

/** A match only counts when the lengths differ by this much at most. */
export const DURATION_TOLERANCE = 2000;

export const closeInLength = (a: number, b: number) =>
  a > 0 && b > 0 && Math.abs(a - b) <= DURATION_TOLERANCE;

const same = (a = '', b = '') =>
  a.toLowerCase().trim() === b.toLowerCase().trim();

/** What a dropped track says of itself, before any match. */
export interface MatchQuery {
  title: string;
  credit: string;
  albumArtist: string;
  album: string;
  disc: number;
  number: number;
  /** In milliseconds. */
  duration: number;
  releaseMbid?: string;
}

export const queryOf = (track: LocalTrack): MatchQuery => {
  const own = track.local.own ?? track;
  return {
    title: own.title,
    credit: own.credit,
    albumArtist: artistName(track.album?.artist),
    album: track.album?.name ?? '',
    disc: own.disc,
    number: own.number,
    duration: track.local.audio.duration || track.duration,
    releaseMbid: track.album?.mbid || undefined,
  };
};

/** The track of an album by its place on the album, or else by its title. */
const inAlbum = (album: Album, query: MatchQuery) => {
  const candidates = [
    query.number
      ? album.tracks.find(
          track =>
            track.number === query.number &&
            (track.disc || 1) === (query.disc || 1),
        )
      : undefined,
    album.tracks.find(track => same(track.title, query.title)),
  ];
  return candidates.find(
    track => track && closeInLength(track.duration, query.duration),
  );
};

/**
 * Finds a dropped track in the collection: on its album first, preferring
 * the album with the same MusicBrainz release, then by artist and title.
 * Names are compared as the collection compares them: without case, and
 * an artist without a leading "The".
 */
export const findInCollection = (
  mdb: MusicDB,
  query: MatchQuery,
  hint?: Album,
): Track | undefined => {
  if (hint) {
    const track = inAlbum(hint, query);
    if (track) return track;
  }
  const artist = query.albumArtist
    ? mdb.getArtistByName(query.albumArtist)
    : undefined;
  if (artist && query.album) {
    const albums = artist.albums
      .filter(album => same(album.name, query.album))
      .sort(
        (a, b) =>
          Number(!!query.releaseMbid && b.mbid === query.releaseMbid) -
          Number(!!query.releaseMbid && a.mbid === query.releaseMbid),
      );
    for (const album of albums) {
      const track = inAlbum(album, query);
      if (track) return track;
    }
  }
  for (const name of new Set([query.credit, query.albumArtist])) {
    if (!name) continue;
    const track = mdb.getTrackByArtistAndName(name, query.title);
    if (track && closeInLength(track.duration, query.duration)) {
      return track;
    }
  }
  return undefined;
};

/**
 * Gives a dropped track the collection track's details: names, album,
 * gains and ids, so its album link, loved state, highlight, scrobbles and
 * art are those of the collection. Its audio stays the dropped file's.
 */
export const applyMatch = (track: LocalTrack, match: Track) => {
  track.local.own ??= {
    title: track.title,
    credit: track.credit,
    disc: track.disc,
    number: track.number,
    trackGain: track.trackGain,
  };
  track.local.match = match;
  track.id = match.id;
  track.title = match.title;
  track.credit = match.credit;
  track.artists = match.artists;
  track.artist = match.artist;
  track.album = match.album;
  track.disc = match.disc;
  track.number = match.number;
  track.trackGain = match.trackGain;
  for (const field of [
    'title',
    'artist',
    'albumArtist',
    'album',
    'year',
    'disc',
    'number',
    'trackGain',
    'albumGain',
    'releaseMbid',
  ] as const) {
    track.local.sources[field] = 'collection';
  }
};

/** The collection's tracks of uploaded files, by the path they were saved as. */
const savedTracks = (mdb: MusicDB, tracks: LocalTrack[]) => {
  const paths = new Set(
    tracks.flatMap(({ local }) => (local.savedAs ? [local.savedAs] : [])),
  );
  const saved = new Map<string | undefined, Track>();
  if (!paths.size) return saved;
  for (const track of Object.values(mdb.tracks)) {
    const path = track.source?.url;
    if (path && paths.has(path)) saved.set(path, track);
  }
  return saved;
};

/**
 * Matches the dropped tracks: an uploaded one by where it was saved, the
 * rest by name. Once most tracks of a folder are on one
 * collection album, that album is tried first for the rest of the folder,
 * which finds tracks whose tags differ a little.
 */
export const matchTracks = (mdb: MusicDB, tracks: LocalTrack[]) => {
  const matched: LocalTrack[] = [];
  const saved = savedTracks(mdb, tracks);
  const candidates = tracks.filter(
    track => !track.local.hidden && !track.local.match,
  );
  const missed: LocalTrack[] = [];
  for (const track of candidates) {
    const match =
      saved.get(track.local.savedAs) ?? findInCollection(mdb, queryOf(track));
    if (match) {
      applyMatch(track, match);
      matched.push(track);
    } else {
      missed.push(track);
    }
  }
  const folders = new Map<string, LocalTrack[]>();
  for (const track of tracks) {
    const folder = folderOf(track.local.path);
    folders.set(folder, [...(folders.get(folder) ?? []), track]);
  }
  for (const track of missed) {
    const folder = folders.get(folderOf(track.local.path)) ?? [];
    const albums = new Map<Album, number>();
    for (const other of folder) {
      if (other.local.match) {
        albums.set(other.album, (albums.get(other.album) ?? 0) + 1);
      }
    }
    const [hint, count = 0] = [...albums].sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!hint || count <= folder.length / 2) continue;
    const match = findInCollection(mdb, queryOf(track), hint);
    if (match) {
      applyMatch(track, match);
      matched.push(track);
    }
  }
  return matched;
};
