import { musicdbcore, type Totals } from '@addasoft/musicdbcore';
import type CoreAlbum from '@addasoft/musicdbcore/models/Album';
import type CoreArtist from '@addasoft/musicdbcore/models/Artist';
import type CoreLetter from '@addasoft/musicdbcore/models/Letter';
import type CoreTrack from '@addasoft/musicdbcore/models/Track';
import type {
  SourceJson,
  SourceTree,
} from '@addasoft/musicdbcore/models/SourceJson';
import type CoreYear from '@addasoft/musicdbcore/models/Year';
import { fetchWithTimeout } from '../../utils/fetch';
import { getServer } from '../../utils/node-mp3stream';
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
export interface Album extends Omit<CoreAlbum, 'artist' | 'tracks'> {
  artist: Artist;
  tracks: Track[];
}
export interface Track extends Omit<CoreTrack, 'artist' | 'album'> {
  artist: Artist;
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

type SourceCollection = SourceJson[] | { tree: SourceTree };

/**
 * The collection can be many megabytes: the timeout covers reading it too,
 * so it is far longer than the default for small API calls.
 */
const COLLECTION_TIMEOUT = 60_000;
const COLLECTION = (server: string) => `${server}/data/node-music.json`;

const mdb = new musicdbcore() as unknown as MusicDB;

const fetchCollection = async (server: string) => {
  let data: SourceCollection | null;
  try {
    const response = await fetchWithTimeout(COLLECTION(server), {
      timeout: COLLECTION_TIMEOUT,
    });
    data = await response.json();
  } catch {
    throw new Error('music data file not found');
  }
  if (!data) throw new Error('music data file is empty');
  mdb.parseSourceJson(data, true);
  void setLastParsed(new Date());
};

/**
 * The collection, once loaded. Without a server it waits for the first
 * sign-in to call loadCollection(), instead of failing.
 */
const {
  promise: musicdb,
  resolve: resolveMusicDB,
  reject: rejectMusicDB,
} = Promise.withResolvers<MusicDB>();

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
        if (data) {
          mdb.parseSourceJson(data, true);
          setLastParsed(new Date());
        }
      });
  }
};

export default musicdb;
