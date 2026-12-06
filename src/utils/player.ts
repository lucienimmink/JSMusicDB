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
import { getWeeklyJams } from './listenbrainz';
import { getSettingByName } from './settings';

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
  | 'pasted'
  /** ListenBrainz Weekly Jams. */
  | 'weekly-jams'
  /** Albums queued after each other. */
  | 'playlist';

export interface Playlist {
  name: string;
  tracks: Track[];
  type: PlaylistType;
  /** Position of the current track in `tracks` (or `shuffledIndices`). */
  index?: number;
  shuffledIndices?: number[];
  max?: number;
  username?: string;
  /** Escaped artist name the radio started from. */
  artist?: string;
  /** Last.fm play counts by track id ('top' playlists only). */
  playcounts?: Record<string, number>;
  album?: Album;
}

/** What a playlist generator needs to build (or continue) a playlist. */
export type PlaylistRequest = Partial<
  Pick<Playlist, 'max' | 'username' | 'artist' | 'album'>
>;

export const getCurrentPlaylist = () =>
  get<Playlist | undefined>(CURRENT_PLAYLIST);
export const setCurrentPlaylist = (playlist: Playlist) =>
  set(CURRENT_PLAYLIST, playlist);

export const getNextPlaylist = (playlist: Playlist): Promise<Playlist> => {
  // 'random-pref' (tracks by preference) was removed; a saved one continues
  // as radio by preference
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
    default:
      throw new Error(
        `No implementation to generate a new playlist for type ${type}`,
      );
  }
};
export const setCurrentTime = (time: number) => {
  return set(CURRENT_TIME, time);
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
export const getTrackById = async (id: string) => {
  const mdb = await musicdb;
  // The core returns an empty Track when the id is unknown.
  const track = mdb.getTrackById(id);
  if (!track.id) {
    throw new Error(`Track with id ${id} not found`);
  }
  return track;
};
export const getNewPlaylistForRandom = async (
  playlist: PlaylistRequest,
): Promise<Playlist> => {
  const mdb = await musicdb;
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

/**
 * The rotation a radio slot plays, for a 1-based position: high on the 1st
 * song and every 3rd after it, medium every 5th after the 1st, low
 * otherwise. High wins when both are due.
 */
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
/** Top artists in the collection: 1–10 are high, 11–25 medium rotation. */
const HIGH_ROTATION_ARTISTS = 10;
const MEDIUM_ROTATION_ARTISTS = 25;

/**
 * Radio by preference, built from the user's last.fm top artists of the last
 * 3 months. High and medium rotation play on schedule (see
 * `rotationForPosition`); the rest of the collection is filler. A slot with
 * no eligible track falls back to the next lower rotation.
 */
export const getNewPlaylistForRadioPref = async (
  playlist: PlaylistRequest,
): Promise<Playlist> => {
  const mdb = await musicdb;
  playerService.setPlaylistLength(0);
  const { topartists } = await getTopArtists(playlist.username ?? '', '3month');
  const topArtists = [
    ...new Set(
      (topartists?.artist ?? [])
        .map(({ name }: { name: string }) => mdb.artists[_getSortName(name)])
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

  const getPopular = _popularTracksLookup(mdb);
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
/** A track is popular when it is in its artist's top 50 on last.fm. */
const POPULAR_TRACKS_PER_ARTIST = 50;
/** Artists tried per rotation for a slot, to bound last.fm requests. */
const MAX_ARTISTS_PER_SLOT = 10;

/**
 * Looks up, once per artist, which of their tracks in the collection are
 * popular with all last.fm listeners. `null` when last.fm could not be
 * asked, so the radio does not go silent when last.fm is down.
 */
const _popularTracksLookup = (mdb: MusicDB) => {
  const cache = new Map<Artist, Promise<Track[] | null>>();
  return (artist: Artist) => {
    if (!cache.has(artist)) {
      cache.set(
        artist,
        getArtistTopTracks(artist.name, POPULAR_TRACKS_PER_ARTIST).then(
          ({ toptracks }) =>
            toptracks
              ? (toptracks.track ?? [])
                  .map(({ name }: { name: string }) =>
                    mdb.getTrackByArtistAndName(artist.name, name),
                  )
                  .filter((track?: Track) => !!track?.id)
              : null,
        ),
      );
    }
    return cache.get(artist)!;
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
    // nothing eligible in this rotation: try the next one down
  }
  return undefined;
};
/** A random popular, eligible track by one of `artists`. */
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
/**
 * Artist radio: a popular high rotation track (at most 15 minutes) by the
 * chosen artist, or any of their tracks when none is popular, then a chain where each track is a popular track by an
 * artist similar to the previous one, with medium or low rotation length (at
 * most 6 minutes). The playlist ends when no similar artist has a popular,
 * short enough track left.
 */
export const getNewPlaylistForRadio = async (
  playlist: PlaylistRequest,
): Promise<Playlist> => {
  const mdb = await musicdb;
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
  const getPopular = _popularTracksLookup(mdb);
  const firstTrack =
    (await _getPopularTrack(
      [startArtist],
      newPlaylist,
      RADIO_ROTATIONS.high.maxDuration,
      getPopular,
    )) ??
    // no popular track by the chosen artist: start with any of theirs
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
      similarCache.set(artist, _getNextSimilarArtist(artist, mdb));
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
/** How many of the last tracks' artists the radio tries not to repeat. */
const RECENT_ARTISTS = 5;
/**
 * A popular medium or low rotation track by one of `similar`, preferring
 * artists that did not play in the last few tracks; undefined when none is
 * left.
 */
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
    // nothing eligible among these artists
  }
  return undefined;
};
const _addCollectionTracks = (
  mdb: MusicDB,
  namedTracks: { name?: string; artist?: { name?: string } }[] | undefined,
  isPlayable: (track: Track) => boolean,
) => {
  const tracks: Track[] = [];
  for (const track of namedTracks ?? []) {
    const coretrack = mdb.getTrackByArtistAndName(
      track?.artist?.name ?? '',
      track?.name ?? '',
    );
    if (coretrack && isPlayable(coretrack)) {
      tracks.push(coretrack);
      playerService.setPlaylistLength(tracks.length);
    }
  }
  return tracks;
};
export const getNewPlaylistForLovedTracks = async (
  playlist: PlaylistRequest,
): Promise<Playlist> => {
  const mdb = await musicdb;
  playerService.setPlaylistLength(0);
  const { lovedtracks } = await getLovedTracks(playlist.username ?? '');
  return {
    name: `${playlist.username} loved tracks on Last.FM`,
    tracks: _addCollectionTracks(
      mdb,
      lovedtracks?.track,
      track => track.id !== '',
    ),
    type: 'loved',
    username: playlist.username,
  };
};
export const getTopTracksForUser = async (
  playlist: PlaylistRequest,
): Promise<Playlist> => {
  const mdb = await musicdb;
  playerService.setPlaylistLength(0);
  const { toptracks } = await getTopTracks(
    playlist.username ?? '',
    playlist.max,
  );
  const lastFmTracks: {
    name?: string;
    artist?: { name?: string };
    playcount?: string;
  }[] = toptracks?.track ?? [];
  const playcounts: Record<string, number> = {};
  for (const { name, artist, playcount } of lastFmTracks) {
    const track = mdb.getTrackByArtistAndName(artist?.name ?? '', name ?? '');
    if (track?.id && playcount) playcounts[track.id] = Number(playcount);
  }
  return {
    name: `Most played tracks by ${playlist.username} in the last 3 months`,
    tracks: _addCollectionTracks(
      mdb,
      lastFmTracks,
      track => !!(track.artist && track.album && track.title),
    ),
    type: 'top',
    username: playlist.username,
    playcounts,
  };
};
/**
 * The latest ListenBrainz Weekly Jams, without the tracks that are not in the
 * collection.
 */
export const getNewPlaylistForWeeklyJams = async (): Promise<Playlist> => {
  const mdb = await musicdb;
  playerService.setPlaylistLength(0);
  const token = await getSettingByName('listenbrainzToken');
  if (!token) throw new Error('Weekly Jams need a ListenBrainz token');
  const { title, tracks } = await getWeeklyJams(token);
  return {
    name: title,
    tracks: _addCollectionTracks(
      mdb,
      tracks.map(({ title, creator }) => ({
        name: title,
        artist: { name: creator },
      })),
      track => track.id !== '',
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
  return {
    name: `${nextAlbum.artist?.albumArtist || nextAlbum.artist?.name} • ${
      nextAlbum.name
    }`,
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
const _getSortName = (artistname: string) =>
  encodeURIComponent(_stripFromName(artistname, ['the ', '"', 'a ']));
const _stripFromName = (name: string, strip: string[]) => {
  let f = name ? name.toUpperCase() : '';
  f = f.trim();
  strip.forEach(str => {
    const s = str.toUpperCase();
    if (f.indexOf(s) === 0) {
      f = f.substring(s.length);
    }
  });
  return f;
};
const _getNextSimilarArtist = async (
  artist: Artist,
  mdb: MusicDB,
): Promise<Artist[]> => {
  const { similarartists } = await getSimilairArtists(artist.name);
  const foundSimilar = (similarartists?.artist || [])
    .map(({ name }: { name: string }) => mdb.getArtistByName(name))
    .filter(Boolean);

  return foundSimilar;
};
