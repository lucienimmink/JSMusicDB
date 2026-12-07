import { get, set } from 'idb-keyval';
import { getLastFMUserName, getRecentlyListened } from './lastfm';
import { getRecentListens, type ListenBrainzListen } from './listenbrainz';
import { getSettingByName } from './settings';

/** One listen, the same for Last.fm and ListenBrainz. */
export interface RecentTrack {
  artist: string;
  title: string;
  album: string;
  /**
   * MusicBrainz release id when the service knows it. Art is never taken
   * from the service: <album-art> finds it, and this id helps it do so.
   */
  mbid?: string;
  loved: boolean;
  /** Unix time in seconds. */
  listenedAt: number;
  /** Placeholder shown while the first list loads. */
  dummy?: boolean;
}

export type RecentSource =
  { kind: 'lastfm'; user: string } | { kind: 'listenbrainz'; token: string };

export const RECENTLYPLAYED = 'recentlyplayed';
/** A listen this app scrobbled stays visible this long while servers catch up. */
export const PENDING_TTL = 10 * 60;
/** Listens this close together (in seconds) are taken to be the same one. */
const SAME_LISTEN_WINDOW = 5 * 60;

interface CachedList {
  source: string;
  tracks: RecentTrack[];
}

/** Last.fm when it is linked, otherwise ListenBrainz when a token is set. */
export const getRecentSource = async (): Promise<RecentSource | undefined> => {
  const user = await getLastFMUserName();
  if (typeof user === 'string' && user && user !== 'mdb-skipped') {
    return { kind: 'lastfm', user };
  }
  const token = await getSettingByName('listenbrainzToken');
  return token ? { kind: 'listenbrainz', token } : undefined;
};

/** Cache key for a source; never holds the ListenBrainz token. */
export const sourceKey = (source: RecentSource) =>
  source.kind === 'lastfm' ? `lastfm:${source.user}` : 'listenbrainz';

interface LastFMTrack {
  artist?: { name?: string; '#text'?: string };
  name?: string;
  album?: { '#text'?: string; mbid?: string };
  loved?: string;
  date?: { uts?: string };
  '@attr'?: { nowplaying?: string };
}

export const fromLastFM = (track: LastFMTrack): RecentTrack => ({
  artist: track.artist?.name ?? track.artist?.['#text'] ?? '',
  title: track.name ?? '',
  album: track.album?.['#text'] ?? '',
  mbid: track.album?.mbid || undefined,
  loved: track.loved === '1',
  listenedAt: Number(track.date?.uts ?? 0),
});

export const fromListenBrainz = ({
  listened_at,
  track_metadata: meta,
}: ListenBrainzListen): RecentTrack => ({
  artist: meta.artist_name,
  title: meta.track_name,
  album: meta.release_name ?? '',
  mbid:
    meta.mbid_mapping?.release_mbid ||
    meta.mbid_mapping?.caa_release_mbid ||
    undefined,
  loved: false,
  listenedAt: listened_at,
});

export const fetchRecentTracks = async (
  source: RecentSource,
  limit: number,
): Promise<RecentTrack[]> => {
  if (source.kind === 'listenbrainz') {
    const listens = await getRecentListens(source.token, limit);
    return listens.map(fromListenBrainz);
  }
  // Last.fm counts the track that is playing now, so ask for one more.
  const response = await getRecentlyListened(source.user, String(limit + 1));
  const tracks: LastFMTrack[] | undefined = response?.recenttracks?.track;
  if (!Array.isArray(tracks)) {
    throw new Error(
      `Last.fm recent tracks failed: ${response?.message ?? response}`,
    );
  }
  return tracks
    .filter(track => !track['@attr']?.nowplaying)
    .map(fromLastFM)
    .slice(0, limit);
};

export const readCachedTracks = async (source: RecentSource) => {
  const cached = (await get(RECENTLYPLAYED)) as CachedList | undefined;
  // Older versions stored Last.fm's raw list, without a source.
  if (cached?.source !== sourceKey(source)) return undefined;
  return Array.isArray(cached.tracks) ? cached.tracks : undefined;
};

export const writeCachedTracks = (
  source: RecentSource,
  tracks: RecentTrack[],
) => set(RECENTLYPLAYED, { source: sourceKey(source), tracks });

const normalise = (value: string) => value.trim().toLowerCase();

export const isSameListen = (a: RecentTrack, b: RecentTrack) =>
  normalise(a.artist) === normalise(b.artist) &&
  normalise(a.title) === normalise(b.title) &&
  Math.abs(a.listenedAt - b.listenedAt) <= SAME_LISTEN_WINDOW;

/**
 * Combines the server's list with listens this app scrobbled that the server
 * does not show yet. Those are dropped once the server has them, or when they
 * are older than PENDING_TTL.
 */
export const mergeRecentTracks = (
  server: RecentTrack[],
  pending: RecentTrack[],
  limit: number,
  now = Date.now() / 1000,
) => {
  const stillPending = pending.filter(
    local =>
      now - local.listenedAt < PENDING_TTL &&
      !server.some(remote => isSameListen(local, remote)),
  );
  const tracks = [...stillPending, ...server]
    .sort((a, b) => b.listenedAt - a.listenedAt)
    .slice(0, limit);
  return { tracks, pending: stillPending };
};

export const placeholderTracks = (count: number): RecentTrack[] =>
  Array.from({ length: count }, () => ({
    artist: 'Artist',
    title: 'Title',
    album: 'Album',
    loved: false,
    listenedAt: Date.now() / 1000,
    dummy: true,
  }));
