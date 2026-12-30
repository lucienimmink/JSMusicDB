import {
  MusicDBCore,
  UnsupportedFormatError,
  type SourceCollection,
  type TrackQuery,
} from '@addasoft/musicdbcore';
import type CoreAlbum from '@addasoft/musicdbcore/models/Album';
import type CoreArtist from '@addasoft/musicdbcore/models/Artist';
import type CoreLetter from '@addasoft/musicdbcore/models/Letter';
import type CoreTrack from '@addasoft/musicdbcore/models/Track';
import type CoreYear from '@addasoft/musicdbcore/models/Year';
import { noteEditions } from '../../utils/editions';
import { fetchData } from '../../api/node-mp3stream/collection';
import { whenIdle } from '../../utils/idle-preload';
import { showLoadingProgress } from '../../utils/loading-progress';
import {
  getServer,
  getVersion,
  isAtLeast,
  MINIMALSTREAMVERSION,
} from '../../utils/node-mp3stream';
import { setLastParsed } from '../../utils/settings';
import { readJson } from './download';

export interface Letter extends Omit<CoreLetter, 'artists'> {
  artists: Artist[];
}
export interface Artist extends Omit<CoreArtist, 'letter' | 'albums'> {
  letter: Letter;
  albums: Album[];
}
export interface Album extends Omit<
  CoreAlbum,
  'artist' | 'artists' | 'tracks' | 'discs' | 'sortedDiscs'
> {
  artist: Artist;
  artists: Artist[];
  tracks: Track[];
  discs: Record<string, Track[]>;
  sortedDiscs: Track[][];
}
/**
 * What the player keeps on a track once it plays, or its loved state is
 * known. The collection knows nothing of it.
 */
export interface PlayerState {
  isPlaying?: boolean;
  isPaused?: boolean;
  isLoved?: boolean;
  /** Where in the track it is, in ms. */
  position?: number;
  /** What of the file has loaded, in ms. */
  buffered?: { start: number; end: number };
}
export interface Track
  extends Omit<CoreTrack, 'artist' | 'artists' | 'album'>, PlayerState {
  artist: Artist;
  artists: Artist[];
  album: Album;
}
export interface Year extends Omit<CoreYear, 'albums'> {
  albums: Album[];
}

/** The collection, with its models as this app types them. */
export interface MusicDB extends Pick<
  MusicDBCore,
  'parseSourceJson' | 'totals'
> {
  artists: Record<string, Artist>;
  albums: Record<string, Album>;
  tracks: Record<string, Track>;
  letters: Record<string, Letter>;
  years: Record<string, Year>;
  sortedLetters: Letter[];
  sortedAlbums: Album[];
  getTrackByArtistAndName(
    artistName: string,
    trackName: string,
  ): Track | undefined;
  matchTrack(query: TrackQuery): Track | undefined;
  getTrackById(id: string): Track | undefined;
  findTrackById(id: unknown): Promise<Track | undefined>;
  findTracksByIds(ids: readonly unknown[]): Promise<Track[]>;
  getArtistByName(artistName: string): Artist | undefined;
  getAlbumByArtistAndName(artist: Artist, albumName: string): Album | undefined;
  artistsList(): Artist[];
  getLatestAdditions(amount?: number): Album[];
  getNextAlbum(album: Album): Album | undefined;
  searchArtist(query: string): Artist[];
  searchAlbum(query: string): Album[];
  searchTrack(query: string): Track[];
}

/** Why the collection could not be loaded. */
export type CollectionErrorCode = 'server-too-old' | 'not-found' | 'empty';

export const SERVER_TOO_OLD = `Your node-mp3stream server is too old for this version of JSMusicDB: update it to ${MINIMALSTREAMVERSION} or later`;

export class CollectionError extends Error {
  constructor(
    readonly code: CollectionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CollectionError';
  }
}

/**
 * The collection can be many megabytes: the timeout covers reading it too,
 * so it is far longer than the default for small API calls.
 */
const COLLECTION_TIMEOUT = 60_000;
/** The name of the collection file in format 2, as scanner.py 3 writes it. */
export const COLLECTION_FILE = 'node-music.v2.json';

const requestCollection = (server: string) =>
  fetchData(server, COLLECTION_FILE, { timeout: COLLECTION_TIMEOUT });

const mdb = new MusicDBCore() as unknown as MusicDB;

/** A server older than node-mp3stream 7 serves no format 2 collection. */
const isServerTooOld = async (server: string) => {
  try {
    return !isAtLeast(await getVersion(server), MINIMALSTREAMVERSION);
  } catch {
    return false;
  }
};

const notFound = async (server: string) =>
  (await isServerTooOld(server))
    ? new CollectionError('server-too-old', SERVER_TOO_OLD)
    : new CollectionError('not-found', 'music data file not found');

/** When the server's scan wrote the collection; undefined when unknown. */
let scanned: Date | undefined;
export const lastScanned = () => scanned;

const parse = (data: SourceCollection) => {
  try {
    mdb.parseSourceJson(data, true);
    noteEditions(mdb.sortedAlbums);
    scanned = data.generated ? new Date(data.generated) : undefined;
  } catch (error) {
    if (error instanceof UnsupportedFormatError) {
      throw new CollectionError('server-too-old', SERVER_TOO_OLD);
    }
    throw error;
  }
  void setLastParsed(new Date());
};

const fetchCollection = async (server: string) => {
  let response: Response;
  let data: SourceCollection | null;
  showLoadingProgress(undefined);
  try {
    response = await requestCollection(server);
  } catch {
    throw new CollectionError('not-found', 'music data file not found');
  }
  if (response.status === 404) throw await notFound(server);
  // signed out, or the server failed: what it sent is not the collection
  if (!response.ok) {
    throw new CollectionError('not-found', 'music data file not found');
  }
  try {
    data = await readJson(
      response,
      options => fetchData(server, COLLECTION_FILE, options),
      showLoadingProgress,
    );
  } catch {
    throw new CollectionError('not-found', 'music data file not found');
  }
  if (!data) throw new CollectionError('empty', 'music data file is empty');
  parse(data);
};

/**
 * The collection, once loaded. Without a server it waits for the first
 * sign-in to call loadCollection(), instead of failing.
 *
 * A live binding: a load that failed (no collection before the first scan)
 * is replaced by the next one that succeeds, so the views find it then.
 */
const {
  promise: firstLoad,
  resolve: resolveFirstLoad,
  reject: rejectMusicDB,
} = Promise.withResolvers<MusicDB>();
// a failure is handled where the collection is awaited, not here
firstLoad.catch(() => undefined);
let musicdb: Promise<MusicDB> = firstLoad;

/** The collection is parsed: awaiting it, now or later, gives it. */
const resolveMusicDB = (db: MusicDB) => {
  resolveFirstLoad(db);
  musicdb = Promise.resolve(db);
};

void getServer().then(async server => {
  if (!server) return;
  try {
    await fetchCollection(server);
    resolveMusicDB(mdb);
  } catch (error) {
    rejectMusicDB(error);
  }
});

/** Loads the collection of the server just signed in to. */
export const loadCollection = async () => {
  const server = await getServer();
  if (!server) throw new Error('server not set');
  await fetchCollection(server);
  resolveMusicDB(mdb);
};

export const refresh = async () => {
  const server = await getServer();
  if (server) await requestCollection(server);
};

export const updateAndRefresh = async () => {
  const server = await getServer();
  if (server) {
    const response = await requestCollection(server);
    if (!response.ok) return;
    const data = (await response.json()) as SourceCollection | null;
    if (!data) return;
    parse(data);
    resolveMusicDB(mdb);
  }
};

/**
 * Makes what a search looks in, when the browser is idle: with a large
 * collection that takes a moment, which the first search would wait for.
 * Does nothing when it is there already.
 */
export const prepareSearch = async () => {
  try {
    const db = await musicdb;
    for (const search of [
      () => db.searchTrack(''),
      () => db.searchAlbum(''),
      () => db.searchArtist(''),
    ]) {
      await whenIdle();
      search();
    }
  } catch {
    // no collection: nothing to search
  }
};

export { musicdb as default };
