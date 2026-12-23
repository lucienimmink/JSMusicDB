import {
  musicdbcore,
  UnsupportedFormatError,
  type SourceCollection,
  type Totals,
} from '@addasoft/musicdbcore';
import type CoreAlbum from '@addasoft/musicdbcore/models/Album';
import type CoreArtist from '@addasoft/musicdbcore/models/Artist';
import type CoreLetter from '@addasoft/musicdbcore/models/Letter';
import type CoreTrack from '@addasoft/musicdbcore/models/Track';
import type CoreYear from '@addasoft/musicdbcore/models/Year';
import { fetchWithTimeout } from '../../utils/fetch';
import {
  getServer,
  getVersion,
  isAtLeast,
  MINIMALSTREAMVERSION,
} from '../../utils/node-mp3stream';
import { setLastParsed } from '../../utils/settings';

export interface Letter extends Omit<
  CoreLetter,
  'artists' | 'sortAndReturnArtistsBy'
> {
  artists: Artist[];
  sortAndReturnArtistsBy(sortkey?: string, direction?: string): Artist[];
}
export interface Artist extends Omit<
  CoreArtist,
  'letter' | 'albums' | 'sortAndReturnAlbumsBy'
> {
  letter: Letter;
  albums: Album[];
  sortAndReturnAlbumsBy(sortkey?: string, direction?: string): Album[];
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
export interface Track extends Omit<CoreTrack, 'artist' | 'artists' | 'album'> {
  artist: Artist;
  artists: Artist[];
  album: Album;
}
export interface Year extends Omit<CoreYear, 'albums'> {
  albums: Album[];
}

type CoreLookups =
  | 'artists'
  | 'albums'
  | 'tracks'
  | 'letters'
  | 'years'
  | 'sortedLetters'
  | 'sortedAlbums'
  | 'getTrackByArtistAndName'
  | 'getTrackById'
  | 'getArtistByName'
  | 'getAlbumByArtistAndName'
  | 'getTrackByAlbumAndName'
  | 'artistsList'
  | 'trackList'
  | 'getLatestAdditions'
  | 'getNextAlbum'
  | 'getNextArtist'
  | 'getNextLetter'
  | 'searchArtist'
  | 'searchAlbum'
  | 'searchTrack';

export interface MusicDB extends Omit<musicdbcore, CoreLookups> {
  artists: Record<string, Artist>;
  albums: Record<string, Album>;
  tracks: Record<string, Track>;
  letters: Record<string, Letter>;
  years: Record<string, Year>;
  totals: Totals;
  sortedLetters: Letter[];
  sortedAlbums: Album[];
  getTrackByArtistAndName(artistName: string, trackName: string): Track;
  getTrackById(id: string): Track;
  getArtistByName(artistName: string): Artist | undefined;
  getAlbumByArtistAndName(artist: Artist, albumName: string): Album;
  getTrackByAlbumAndName(album: Album, trackName: string): Track;
  artistsList(): Artist[];
  trackList(): Track[];
  getLatestAdditions(amount?: number): Album[];
  getNextAlbum(album: Album): Album;
  getNextArtist(artist: Artist): Artist;
  getNextLetter(letter: Letter): Letter;
  searchArtist(query: string): Promise<Artist[]>;
  searchAlbum(query: string): Promise<Album[]>;
  searchTrack(query: string): Promise<Track[]>;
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
const COLLECTION = (server: string) => `${server}/data/${COLLECTION_FILE}`;

const mdb = new musicdbcore() as unknown as MusicDB;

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
  try {
    response = await fetchWithTimeout(COLLECTION(server), {
      timeout: COLLECTION_TIMEOUT,
    });
  } catch {
    throw new CollectionError('not-found', 'music data file not found');
  }
  if (response.status === 404) throw await notFound(server);
  try {
    data = await response.json();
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
  if (server) {
    await fetchWithTimeout(COLLECTION(server), {
      timeout: COLLECTION_TIMEOUT,
    });
  }
};

export const updateAndRefresh = async () => {
  const server = await getServer();
  if (server) {
    await fetchWithTimeout(COLLECTION(server), {
      timeout: COLLECTION_TIMEOUT,
    })
      .then((response: Response) => response.json())
      .then((data: SourceCollection | null) => {
        if (!data) return;
        parse(data);
        resolveMusicDB(mdb);
      });
  }
};

export { musicdb as default };
