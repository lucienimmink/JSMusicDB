import { get, set } from 'idb-keyval';
import musicdb, {
  type Album,
  type Artist,
  type MusicDB,
  type Track,
} from '../components/musicdb';
import { playerService } from '../services/player-service';
import {
  getLovedTracks,
  getSimilairArtists,
  getTopArtists,
  getTopTracks,
} from './lastfm';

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
  | 'random-pref'
  | 'radio-pref'
  | 'radio'
  | 'loved'
  | 'top'
  | 'pasted'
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
  switch (playlist.type) {
    case 'album':
      return _getNewPlaylistForAlbum(playlist);
    case 'random':
      return getNewPlaylistForRandom(playlist);
    case 'random-pref':
      return getNewPlaylistForRandomPref(playlist);
    case 'radio-pref':
      return getNewPlaylistForRadioPref(playlist);
    case 'radio':
      return getNewPlaylistForRadio(playlist);
    case 'loved':
      return getNewPlaylistForLovedTracks(playlist);
    case 'top':
      return getTopTracksForUser(playlist);
    default:
      throw new Error(
        `No implementation to generate a new playlist for type ${playlist.type}`,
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
const _getArtistRotations = async (
  username: string,
  mdb: MusicDB,
  highRotationLimit: number,
) => {
  const { topartists } = await getTopArtists(username);
  const highRotation: Artist[] = [];
  const mediumRotation: Artist[] = [];

  (topartists?.artist || []).forEach(
    (artist: { name: string }, index: number) => {
      const coreArtist = mdb.artists[_getSortName(artist.name)];
      if (!coreArtist) return;
      (index < highRotationLimit ? highRotation : mediumRotation).push(
        coreArtist,
      );
    },
  );

  return { highRotation, mediumRotation };
};

const _createPreferencePlaylist = (
  playlist: PlaylistRequest,
  name: string,
  type: 'random-pref' | 'radio-pref',
): Playlist => ({
  name,
  tracks: [],
  type,
  max: playlist.max,
  username: playlist.username,
});
const _isHighRotationIndex = (index: number) =>
  index % 3 === 0 || index % 5 === 0;
const _isMediumRotationIndex = (index: number) =>
  index % 4 === 0 || index % 7 === 0;

export const getNewPlaylistForRandomPref = async (
  playlist: PlaylistRequest,
): Promise<Playlist> => {
  const mdb = await musicdb;
  playerService.setPlaylistLength(0);
  const { highRotation, mediumRotation } = await _getArtistRotations(
    playlist.username ?? '',
    mdb,
    10,
  );
  const newPlaylist = _createPreferencePlaylist(
    playlist,
    `Random tracks based on ${playlist.username} recently listened tracks`,
    'random-pref',
  );
  const allArtists = mdb.artistsList();

  for (let index = 0; index < (playlist.max ?? 0); index++) {
    let artists = allArtists;
    if (_isHighRotationIndex(index)) {
      artists = highRotation;
    } else if (_isMediumRotationIndex(index)) {
      artists = mediumRotation;
    }
    newPlaylist.tracks.push(_getRandomTrackFromArtists(artists, newPlaylist));
    playerService.setPlaylistLength(newPlaylist.tracks.length);
  }

  return newPlaylist;
};

export const getNewPlaylistForRadioPref = async (
  playlist: PlaylistRequest,
): Promise<Playlist> => {
  const mdb = await musicdb;
  playerService.setPlaylistLength(0);
  const { highRotation, mediumRotation } = await _getArtistRotations(
    playlist.username ?? '',
    mdb,
    15,
  );
  const newPlaylist = _createPreferencePlaylist(
    playlist,
    `Radio based on ${playlist.username} recently listened tracks`,
    'radio-pref',
  );

  for (let index = 0; index < (playlist.max ?? 0); index++) {
    if (_isHighRotationIndex(index)) {
      newPlaylist.tracks.push(
        _getRandomTrackFromArtists(highRotation, newPlaylist),
      );
    } else if (_isMediumRotationIndex(index)) {
      newPlaylist.tracks.push(
        _getRandomTrackFromArtists(mediumRotation, newPlaylist),
      );
    } else {
      try {
        const preferredArtist = _shuffle(highRotation)[0];
        const relatedArtists = await _getNextSimilarArtist(
          preferredArtist,
          mdb,
        );
        newPlaylist.tracks.push(
          _getRandomTrackFromArtists(relatedArtists, newPlaylist),
        );
      } catch (error) {
        console.error('Unable to find a related radio track:', error);
      }
    }

    playerService.setPlaylistLength(newPlaylist.tracks.length);
  }

  return newPlaylist;
};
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
    tracks: [_getRandomTrackFromArtists([startArtist], null)],
    type: 'radio',
    max: playlist.max,
    artist: playlist.artist,
  };
  await _getNextTrack(startArtist, mdb, newPlaylist);
  return newPlaylist;
};
const _addLastFmTracks = (
  mdb: MusicDB,
  lastFmTracks: { name?: string; artist?: { name?: string } }[] | undefined,
  isPlayable: (track: Track) => boolean,
) => {
  const tracks: Track[] = [];
  for (const track of lastFmTracks ?? []) {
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
    tracks: _addLastFmTracks(mdb, lovedtracks?.track, track => track.id !== ''),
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
  return {
    name: `Most played tracks by ${playlist.username} in the last 3 months`,
    tracks: _addLastFmTracks(
      mdb,
      toptracks?.track,
      track => !!(track.artist && track.album && track.title),
    ),
    type: 'top',
    username: playlist.username,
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
const MAX_TRACK_SELECTION_ATTEMPTS = 100;
const _getRandomTrackFromArtists = (
  artists: Artist[],
  playlist: Playlist | null,
): Track => {
  for (let attempt = 0; attempt < MAX_TRACK_SELECTION_ATTEMPTS; attempt++) {
    const artist = _sample(artists);
    const album = _sample(artist?.albums || []);
    const track = _sample(album?.tracks || []);
    if (_isEligibleTrack(track, playlist)) return track;
  }

  for (const artist of _shuffle(artists)) {
    for (const album of _shuffle(artist?.albums || [])) {
      const tracks = _shuffle(
        (album?.tracks || []).filter((track: Track) =>
          _isEligibleTrack(track, playlist),
        ),
      );
      if (tracks.length) return tracks[0];
    }
  }

  throw new Error('No eligible tracks found for playlist.');
};
const _isEligibleTrack = (
  track: Track | undefined,
  playlist: Playlist | null,
): track is Track =>
  !!track &&
  track.duration <= 1000 * 60 * 10 &&
  !playlist?.tracks.includes(track);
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
const _getNextTrack = async (
  artist: Artist,
  mdb: MusicDB,
  playlist: Playlist,
) => {
  while (playlist.tracks.length < (playlist.max ?? 0)) {
    const similarArtists = await _getNextSimilarArtist(artist, mdb);
    if (!similarArtists.length) return;

    const track = _getRandomTrackFromArtists(similarArtists, playlist);
    playlist.tracks.push(track);
    playerService.setPlaylistLength(playlist.tracks.length);
    const nextArtist = track.album?.artist;
    if (!nextArtist) return;
    artist = nextArtist;
  }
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
