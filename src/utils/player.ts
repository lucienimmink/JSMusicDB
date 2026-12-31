import { get, set } from 'idb-keyval';
import musicdb, {
  type Album,
  type Artist,
  type MusicDB,
  type Track,
} from '../components/musicdb';
import { playerService } from '../services/player-service';
import {
  getArtistTopTracks,
  getLovedTracks,
  getSimilairArtists,
  getTopArtists,
  getTopTracks,
} from './lastfm';
import { revokeLocalArt } from './drop/art';
import { currentDroppedPlaylist, setDroppedPlaylist } from './drop/current';
import { holdsDroppedFiles, savedPlaylist } from './drop/persist';
import { followedMusic } from './followed-music';
import { getWeeklyJams } from './listenbrainz';
import { getSettingByName } from './settings';
import { albumArtistName, artistName } from './album-info';
import { needsUpgrade, upgradePlaylist } from './playlist-upgrade';

export {
  PAUSE_PLAYER,
  PLAY_PLAYER,
  PLAY_PLAYER_START,
} from '../services/player-service';

const CURRENT_PLAYLIST = 'current-playlist';
const CURRENT_TIME = 'current-time';
const IS_SHUFFLED = 'is-shuffled';

export type PlaylistType =
  | 'album'
  | 'random'
  | 'radio-pref'
  | 'radio'
  | 'loved'
  | 'top'
  | 'weekly-jams'
  | 'playlist'
  | 'dropped'
  /** Played here from another device: not remembered. */
  | 'remote';

/** What a dropped playlist remembers besides its tracks. */
export interface DroppedPlaylist {
  /** Keep playing the dropped files: the question is not asked again. */
  keep?: boolean;
  /** Dropped tracks left out when it was saved: there were no handles. */
  unresumable?: number;
}

export interface Playlist {
  name: string;
  tracks: Track[];
  type: PlaylistType;
  index?: number;
  shuffledIndices?: number[];
  max?: number;
  username?: string;
  artist?: string;
  playcounts?: Record<string, number>;
  album?: Album;
  dropped?: DroppedPlaylist;
  /** The plugin's queue provider that picks what follows it, by its key. */
  provider?: string;
}

export type PlaylistRequest = Partial<
  Pick<Playlist, 'max' | 'username' | 'artist' | 'album'>
>;

export { currentDroppedPlaylist };

export const getCurrentPlaylist = async () => {
  // following another device: what plays there. This one's own stays stored
  const followed = followedMusic();
  if (followed) return followed.playlist();
  const dropped = currentDroppedPlaylist();
  if (dropped) return dropped;
  const playlist = await get<Playlist | undefined>(CURRENT_PLAYLIST);
  if (!playlist || !needsUpgrade(playlist)) return playlist;
  // saved before the collection moved to format 2: its track ids changed
  try {
    const upgraded = await upgradePlaylist(playlist, await musicdb);
    await set(CURRENT_PLAYLIST, upgraded);
    return upgraded;
  } catch (error) {
    console.error('Unable to upgrade the saved playlist:', error);
    return playlist;
  }
};
export const setCurrentPlaylist = async (playlist: Playlist) => {
  const followed = followedMusic();
  if (followed) {
    // it plays on the device that is followed; dropped files can't
    if (!holdsDroppedFiles(playlist)) return followed.choose(playlist);
    followed.leave();
  }
  // played from another device: the playlist of this one stays
  if (playlist.type === 'remote') return;
  const before = currentDroppedPlaylist();
  if (before && before !== playlist) revokeLocalArt();
  const dropped = holdsDroppedFiles(playlist) ? playlist : undefined;
  setDroppedPlaylist(dropped);
  return set(CURRENT_PLAYLIST, dropped ? savedPlaylist(playlist) : playlist);
};

/**
 * The playlist with `added` at its end. Shuffled, each of them comes up
 * somewhere among the tracks still to play.
 */
export const withTracks = (playlist: Playlist, added: Track[]): Playlist => {
  const tracks = [...playlist.tracks, ...added];
  if (!playlist.shuffledIndices) return { ...playlist, tracks };
  const shuffledIndices = [...playlist.shuffledIndices];
  const from = Math.min((playlist.index ?? 0) + 1, shuffledIndices.length);
  added.forEach((_track, at) => {
    const place =
      from + Math.floor(Math.random() * (shuffledIndices.length - from + 1));
    shuffledIndices.splice(place, 0, playlist.tracks.length + at);
  });
  return { ...playlist, tracks, shuffledIndices };
};

/**
 * Adds to what plays, which plays on: here, or on the device that is
 * followed, whose name it gives then. `as` names the longer playlist.
 */
export const appendToCurrentPlaylist = async (
  added: Track[],
  as: (
    current: Playlist | undefined,
  ) => Pick<Playlist, 'name' | 'type' | 'album'> = () => QUEUED,
): Promise<string | undefined> => {
  const followed = followedMusic();
  if (followed) return followed.append(added);
  const current = await getCurrentPlaylist();
  const playlist = withTracks(
    { index: 0, tracks: [], ...current, ...as(current) },
    added,
  );
  await setCurrentPlaylist(playlist);
  await playerService.playlistExtended();
  return undefined;
};
const QUEUED = {
  name: 'Queued albums',
  type: 'playlist',
  album: undefined,
} as const;

export const getNextPlaylist = (playlist: Playlist): Promise<Playlist> => {
  const type =
    (playlist.type as string) === 'random-pref' ? 'radio-pref' : playlist.type;
  switch (type) {
    case 'album':
      return _getNewPlaylistForAlbum(playlist);
    case 'random':
      return getNewPlaylistForRandom(playlist);
    case 'radio-pref':
      return getNewPlaylistForRadioPref(playlist);
    case 'radio':
      return getNewPlaylistForRadio(playlist);
    case 'loved':
      return getNewPlaylistForLovedTracks(playlist);
    case 'top':
      return getTopTracksForUser(playlist);
    case 'weekly-jams':
      return getNewPlaylistForWeeklyJams();
    case 'dropped':
      throw new Error('A dropped playlist has nothing to follow it');
    default:
      throw new Error(
        `No implementation to generate a new playlist for type ${type}`,
      );
  }
};
export const setCurrentTime = async (time: number) => {
  // following another device: this one's own position stays
  if (followedMusic()) return;
  return set(CURRENT_TIME, time);
};

/** Sorts album tracks in place: by disc, then by track number. */
export const sortAlbumTracks = (tracks: Track[]) =>
  tracks.sort((a, b) => a.disc - b.disc || a.number - b.number);

/**
 * Plays an album, from `track` or from its first track. The album page and the
 * column browser share this, so playing an album works the same everywhere.
 */
export const playAlbum = async (album: Album, track?: Track) => {
  sortAlbumTracks(album.tracks);
  const index = track?.id
    ? album.tracks.findIndex(albumTrack => albumTrack.id === track.id)
    : 0;
  await setCurrentPlaylist({
    name: `${albumArtistName(album)} • ${album.name}`,
    tracks: album.tracks,
    index: Math.max(index, 0),
    type: 'album',
    album,
  });
  await setCurrentTime(0);
  playerService.startCurrentPlaylist();
};
export const getCurrentTime = () => {
  return get<number | undefined>(CURRENT_TIME);
};
export const setIsShuffled = (state: boolean) => {
  return set(IS_SHUFFLED, state);
};
export const getIsShuffled = () => {
  return get<boolean | undefined>(IS_SHUFFLED);
};
/* The generators below stop, and reject, once their `signal` is aborted. */
export const getNewPlaylistForRandom = async (
  playlist: PlaylistRequest,
  signal?: AbortSignal,
): Promise<Playlist> => {
  const mdb = await musicdb;
  signal?.throwIfAborted();
  playerService.setPlaylistLength(0);
  const tracks = _shuffle(Object.keys(mdb.tracks))
    .slice(0, playlist.max)
    .map(id => mdb.tracks[id]);

  tracks.forEach((_, index) => playerService.setPlaylistLength(index + 1));
  return {
    name: `${playlist.max} random tracks`,
    tracks,
    type: 'random',
    max: playlist.max,
  };
};
export type Rotation = 'high' | 'medium' | 'low';

export const rotationForPosition = (position: number): Rotation =>
  (position - 1) % 3 === 0
    ? 'high'
    : (position - 1) % 5 === 0
      ? 'medium'
      : 'low';

const MINUTE = 1000 * 60;
const RADIO_ROTATIONS: Record<
  Rotation,
  { maxDuration: number; fallbacks: Rotation[] }
> = {
  high: { maxDuration: 15 * MINUTE, fallbacks: ['high', 'medium', 'low'] },
  medium: { maxDuration: 6 * MINUTE, fallbacks: ['medium', 'low'] },
  low: { maxDuration: 6 * MINUTE, fallbacks: ['low'] },
};
const HIGH_ROTATION_ARTISTS = 10;
const MEDIUM_ROTATION_ARTISTS = 25;

export const getNewPlaylistForRadioPref = async (
  playlist: PlaylistRequest,
  signal?: AbortSignal,
): Promise<Playlist> => {
  const mdb = await musicdb;
  signal?.throwIfAborted();
  playerService.setPlaylistLength(0);
  const { topartists } = await getTopArtists(
    playlist.username ?? '',
    '3month',
    signal,
  );
  signal?.throwIfAborted();
  const topArtists = [
    ...new Set(
      (topartists?.artist ?? [])
        .map(({ name }: { name: string }) => mdb.getArtistByName(name))
        .filter(Boolean) as Artist[],
    ),
  ].slice(0, MEDIUM_ROTATION_ARTISTS);
  const inRotation = new Set(topArtists);
  const artists: Record<Rotation, Artist[]> = {
    high: topArtists.slice(0, HIGH_ROTATION_ARTISTS),
    medium: topArtists.slice(HIGH_ROTATION_ARTISTS),
    low: mdb.artistsList().filter(artist => !inRotation.has(artist)),
  };
  const newPlaylist: Playlist = {
    name: `Radio based on ${playlist.username} recently listened tracks`,
    tracks: [],
    type: 'radio-pref',
    max: playlist.max,
    username: playlist.username,
  };

  const getPopular = _popularTracksLookup(mdb, signal);
  for (let position = 1; position <= (playlist.max ?? 0); position++) {
    const track = await _getRadioTrack(
      rotationForPosition(position),
      artists,
      newPlaylist,
      getPopular,
    );
    if (!track) break;
    newPlaylist.tracks.push(track);
    playerService.setPlaylistLength(newPlaylist.tracks.length);
  }

  return newPlaylist;
};
const POPULAR_TRACKS_PER_ARTIST = 50;
const MAX_ARTISTS_PER_SLOT = 10;

/** The popular tracks of an artist that are in the collection. Rejects once
 * `signal` is aborted, which ends the playlist that asks for them. */
const _popularTracksLookup = (mdb: MusicDB, signal?: AbortSignal) => {
  const cache = new Map<Artist, Promise<Track[] | null>>();
  return async (artist: Artist) => {
    signal?.throwIfAborted();
    if (!cache.has(artist)) {
      // the artist as the library files it, not a track's credit
      const name = artistName(artist);
      cache.set(
        artist,
        getArtistTopTracks(name, POPULAR_TRACKS_PER_ARTIST, signal).then(
          ({ toptracks }) =>
            toptracks
              ? (toptracks.track ?? [])
                  .map(({ name: title }: { name: string }) =>
                    mdb.getTrackByArtistAndName(name, title),
                  )
                  .filter((track?: Track) => !!track?.id)
              : null,
        ),
      );
    }
    const popular = await cache.get(artist)!;
    signal?.throwIfAborted();
    return popular;
  };
};
type PopularTracksLookup = ReturnType<typeof _popularTracksLookup>;

const _getRadioTrack = async (
  rotation: Rotation,
  artists: Record<Rotation, Artist[]>,
  playlist: Playlist,
  getPopular: PopularTracksLookup,
): Promise<Track | undefined> => {
  for (const fallback of RADIO_ROTATIONS[rotation].fallbacks) {
    const track = await _getPopularTrack(
      artists[fallback],
      playlist,
      RADIO_ROTATIONS[fallback].maxDuration,
      getPopular,
    );
    if (track) return track;
  }
  return undefined;
};
const _getPopularTrack = async (
  artists: Artist[],
  playlist: Playlist,
  maxDuration: number,
  getPopular: PopularTracksLookup,
): Promise<Track | undefined> => {
  for (const artist of _shuffle(artists).slice(0, MAX_ARTISTS_PER_SLOT)) {
    const popular =
      (await getPopular(artist)) ??
      artist.albums.flatMap((album: Album) => album.tracks);
    const eligible = popular.filter((track: Track) =>
      _isEligibleTrack(track, playlist, maxDuration),
    );
    if (eligible.length) return _sample(eligible);
  }
  return undefined;
};
export const getNewPlaylistForRadio = async (
  playlist: PlaylistRequest,
  signal?: AbortSignal,
): Promise<Playlist> => {
  const mdb = await musicdb;
  signal?.throwIfAborted();
  const startArtist = mdb.artists[playlist.artist ?? ''];
  if (!startArtist) {
    throw new Error(`Artist not found: ${playlist.artist}`);
  }

  playerService.setPlaylistLength(0);
  const newPlaylist: Playlist = {
    name: `Artist radio for ${startArtist.name}`,
    tracks: [],
    type: 'radio',
    max: playlist.max,
    artist: playlist.artist,
  };
  const getPopular = _popularTracksLookup(mdb, signal);
  const firstTrack =
    (await _getPopularTrack(
      [startArtist],
      newPlaylist,
      RADIO_ROTATIONS.high.maxDuration,
      getPopular,
    )) ??
    _sample(
      startArtist.albums
        .flatMap((album: Album) => album.tracks)
        .filter((track: Track) =>
          _isEligibleTrack(
            track,
            newPlaylist,
            RADIO_ROTATIONS.high.maxDuration,
          ),
        ),
    );
  if (!firstTrack) {
    throw new Error('No eligible tracks found for playlist.');
  }
  newPlaylist.tracks.push(firstTrack);
  playerService.setPlaylistLength(1);

  const similarCache = new Map<Artist, Promise<Artist[]>>();
  const getSimilar = (artist: Artist) => {
    if (!similarCache.has(artist)) {
      similarCache.set(artist, _getNextSimilarArtist(artist, mdb, signal));
    }
    return similarCache.get(artist)!;
  };

  let artist = startArtist;
  while (newPlaylist.tracks.length < (playlist.max ?? 0)) {
    const track = await _getSimilarRadioTrack(
      await getSimilar(artist),
      newPlaylist,
      getPopular,
    );
    if (!track) break;
    newPlaylist.tracks.push(track);
    playerService.setPlaylistLength(newPlaylist.tracks.length);
    artist = track.album.artist;
  }
  return newPlaylist;
};
const RECENT_ARTISTS = 5;
const _getSimilarRadioTrack = async (
  similar: Artist[],
  playlist: Playlist,
  getPopular: PopularTracksLookup,
): Promise<Track | undefined> => {
  const recent = new Set(
    playlist.tracks.slice(-RECENT_ARTISTS).map(track => track.album?.artist),
  );
  const fresh = similar.filter(artist => !recent.has(artist));
  for (const artists of [fresh, similar]) {
    const track = await _getPopularTrack(
      artists,
      playlist,
      RADIO_ROTATIONS.low.maxDuration,
      getPopular,
    );
    if (track) return track;
  }
  return undefined;
};
const _addCollectionTracks = (
  mdb: MusicDB,
  namedTracks: { name?: string; artist?: { name?: string } }[] | undefined,
) => {
  const tracks: Track[] = [];
  for (const track of namedTracks ?? []) {
    const coretrack = mdb.matchTrack({
      artist: track?.artist?.name ?? '',
      title: track?.name ?? '',
    });
    // two names can be one track here, such as with and without "(Remastered)"
    if (coretrack && !tracks.includes(coretrack)) {
      tracks.push(coretrack);
      playerService.setPlaylistLength(tracks.length);
    }
  }
  return tracks;
};
export const getNewPlaylistForLovedTracks = async (
  playlist: PlaylistRequest,
  signal?: AbortSignal,
): Promise<Playlist> => {
  const mdb = await musicdb;
  signal?.throwIfAborted();
  playerService.setPlaylistLength(0);
  const { lovedtracks } = await getLovedTracks(playlist.username ?? '', signal);
  signal?.throwIfAborted();
  return {
    name: `${playlist.username} loved tracks on Last.FM`,
    tracks: _addCollectionTracks(mdb, lovedtracks?.track),
    type: 'loved',
    username: playlist.username,
  };
};
export const getTopTracksForUser = async (
  playlist: PlaylistRequest,
  signal?: AbortSignal,
): Promise<Playlist> => {
  const mdb = await musicdb;
  signal?.throwIfAborted();
  playerService.setPlaylistLength(0);
  const { toptracks } = await getTopTracks(
    playlist.username ?? '',
    playlist.max,
    undefined,
    signal,
  );
  signal?.throwIfAborted();
  const lastFmTracks: {
    name?: string;
    artist?: { name?: string };
    playcount?: string;
  }[] = toptracks?.track ?? [];
  const playcounts: Record<string, number> = {};
  for (const { name, artist, playcount } of lastFmTracks) {
    const track = mdb.matchTrack({
      artist: artist?.name ?? '',
      title: name ?? '',
    });
    if (track && playcount) {
      playcounts[track.id] = (playcounts[track.id] ?? 0) + Number(playcount);
    }
  }
  return {
    name: `Most played tracks by ${playlist.username} in the last 3 months`,
    tracks: _addCollectionTracks(mdb, lastFmTracks),
    type: 'top',
    username: playlist.username,
    playcounts,
  };
};
export const getNewPlaylistForWeeklyJams = async (
  signal?: AbortSignal,
): Promise<Playlist> => {
  const mdb = await musicdb;
  signal?.throwIfAborted();
  playerService.setPlaylistLength(0);
  const token = await getSettingByName('listenbrainzToken');
  if (!token) throw new Error('Weekly Jams need a ListenBrainz token');
  const { title, tracks } = await getWeeklyJams(token, signal);
  signal?.throwIfAborted();
  return {
    name: title,
    tracks: _addCollectionTracks(
      mdb,
      tracks.map(({ title, creator }) => ({
        name: title,
        artist: { name: creator },
      })),
    ),
    type: 'weekly-jams',
  };
};
const _getNewPlaylistForAlbum = async (
  playlist: PlaylistRequest,
): Promise<Playlist> => {
  const mdb = await musicdb;
  if (!playlist.album) throw new Error('Album playlist without an album');
  const nextAlbum = mdb.getNextAlbum(playlist.album);
  if (!nextAlbum) throw new Error('No album follows this one');
  return {
    name: `${albumArtistName(nextAlbum)} • ${nextAlbum.name}`,
    tracks: nextAlbum.tracks,
    index: 0,
    type: 'album',
    album: nextAlbum,
  };
};
const _isEligibleTrack = (
  track: Track | undefined,
  playlist: Playlist | null,
  maxDuration: number,
): track is Track =>
  !!track && track.duration <= maxDuration && !playlist?.tracks.includes(track);
const _sample = <T>(items: T[]): T | undefined =>
  items[Math.floor(Math.random() * items.length)];
const _shuffle = <T>(list: T[]): T[] => {
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = temp;
  }
  return shuffled;
};
export const shuffle = _shuffle;
const _getNextSimilarArtist = async (
  artist: Artist,
  mdb: MusicDB,
  signal?: AbortSignal,
): Promise<Artist[]> => {
  const { similarartists } = await getSimilairArtists(
    artistName(artist),
    signal,
  );
  signal?.throwIfAborted();
  const foundSimilar = (similarartists?.artist || [])
    .map(({ name }: { name: string }) => mdb.getArtistByName(name))
    .filter(Boolean);

  return foundSimilar;
};
