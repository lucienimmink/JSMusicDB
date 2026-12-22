import { del, get, set } from 'idb-keyval';
import { Encryption } from './encryption';
import { fetchWithTimeout } from './fetch';
import { SK } from './lastfm-session';
import { artistName } from './album-info';

export const LASTFMAPIKEY = import.meta.env.VITE_LASTFM_APIKEY;
export const LASTFMSECRET = import.meta.env.VITE_LASTFM_SECRET;
const USERNAME = 'lastfm-username';

const encryption = new Encryption();

export { getSK, setSk } from './lastfm-session';

export const getSimilairArtists = (artist: any, signal?: AbortSignal) => {
  const params = new URLSearchParams();
  params.set('api_key', LASTFMAPIKEY);
  params.set('format', 'json');
  params.set('limit', '20');
  params.set('autocorrect', '1');
  params.set('method', 'artist.getSimilar');
  params.set('artist', artist);
  return fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/?${params.toString()}`,
    { signal },
  )
    .then(response => response.json().catch(e => e))
    .catch(e => e);
};

export const getArtistTopTracks = (
  artist: string,
  limit = 50,
  signal?: AbortSignal,
) => {
  const params = new URLSearchParams();
  params.set('api_key', LASTFMAPIKEY);
  params.set('format', 'json');
  params.set('limit', limit.toString());
  params.set('autocorrect', '1');
  params.set('method', 'artist.getTopTracks');
  params.set('artist', artist);
  return fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/?${params.toString()}`,
    { signal },
  )
    .then(response => response.json().catch(e => e))
    .catch(e => e);
};

export const getLovedTracks = (user: string, signal?: AbortSignal) => {
  const params = new URLSearchParams();
  params.set('api_key', LASTFMAPIKEY);
  params.set('format', 'json');
  params.set('limit', '1000');
  params.set('method', 'user.getlovedtracks');
  params.set('user', user);
  return fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/?${params.toString()}`,
    { timeout: 10000, signal },
  )
    .then(response => response.json().catch(e => e))
    .catch(e => e);
};

export const getTrackInfo = (track: any, user: string) => {
  const params = new URLSearchParams();
  params.set('method', 'track.getInfo');
  params.set('artist', artistName(track.album.artist));
  params.set('album', track.album.name);
  params.set('track', track.title);
  params.set('api_key', LASTFMAPIKEY);
  params.set('format', 'json');
  params.set('user', user);
  return fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/?${params.toString()}`,
  )
    .then(response => response.json().catch(e => e))
    .catch(e => e);
};

export const getTopArtists = (
  user: string,
  period: string,
  signal?: AbortSignal,
) => {
  const params = new URLSearchParams();
  params.set('api_key', LASTFMAPIKEY);
  params.set('format', 'json');
  params.set('limit', '50');
  params.set('method', 'user.gettopartists');
  params.set('period', period);
  params.set('user', user);
  return fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/?${params.toString()}`,
    { signal },
  )
    .then(response => response.json().catch(e => e))
    .catch(e => e);
};
export const getRecentlyListened = (user: string, limit = '6') => {
  const params = new URLSearchParams();
  params.set('api_key', LASTFMAPIKEY);
  params.set('format', 'json');
  params.set('limit', limit);
  params.set('method', 'user.getrecenttracks');
  params.set('extended', 'true');
  params.set('user', user);
  return fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/?${params.toString()}`,
  )
    .then(response => response.json().catch(e => e))
    .catch(e => e);
};
export const getTopTracks = (
  user: string,
  max = 100,
  period = '3month',
  signal?: AbortSignal,
) => {
  const params = new URLSearchParams();
  params.set('api_key', LASTFMAPIKEY);
  params.set('format', 'json');
  params.set('period', period);
  params.set('limit', max.toString());
  params.set('method', 'user.gettoptracks');
  params.set('user', user);
  return fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/?${params.toString()}`,
    { signal },
  )
    .then(response => response.json().catch(e => e))
    .catch(e => e);
};
export const getLastFMUserName = () => {
  return get(USERNAME);
};
export const setLastFMUserName = (username: string) => {
  return set(USERNAME, username);
};

export const removeLastFMLink = async () => {
  await del(SK);
  await del(USERNAME);
  return true;
};

export const toggleLoved = async (track: any, isLoved = true) => {
  const sk: any = await get(SK);
  if (!sk) {
    throw Error('No sign key');
  }
  if (sk === 'dummy') return;
  const method = isLoved ? 'track.love' : 'track.unlove';
  const params = new URLSearchParams();
  params.set('method', method);
  params.set('api_key', LASTFMAPIKEY);
  params.set(
    'api_sig',
    _signTrack(
      artistName(track.album.artist),
      track.album.name,
      track.title,
      null,
      sk,
      method,
    ),
  );
  params.set('artist', artistName(track.album.artist));
  params.set('album', track.album.name);
  params.set('track', track.title);
  params.set('sk', sk);
  return fetchWithTimeout(`https://ws.audioscrobbler.com/2.0/`, {
    method: 'post',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: params,
  });
};
export const authenticate = async ({
  username,
  password,
}: {
  username: string;
  password: string;
}) => {
  const params = new URLSearchParams();
  params.set('api_key', LASTFMAPIKEY);
  params.set('api_sig', _signAuthentication(username, password));
  params.set('format', 'json');
  params.set('username', username);
  params.set('password', password);
  return fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/?method=auth.getMobileSession`,
    {
      method: 'post',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: params,
      timeout: 5000,
    },
  ).then(response => response.json().catch(e => e));
};
export const announceNowPlaying = async (track: any) => {
  const username: any = await get(USERNAME);
  if (!username || username === 'mdb-skipped') {
    return;
  }
  const now = new Date();
  const timestamp =
    Date.UTC(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      now.getHours(),
      now.getMinutes() + now.getTimezoneOffset(),
      now.getSeconds(),
    ) / 1000;
  const sk: any = await get(SK);
  if (!sk) {
    throw Error('No sign key');
  }
  const params = new URLSearchParams();
  params.set('method', 'track.updateNowPlaying');
  params.set('api_key', LASTFMAPIKEY);
  params.set(
    'api_sig',
    _signTrack(
      track.credit,
      track.album.name,
      track.title,
      timestamp,
      sk,
      'track.updateNowPlaying',
    ),
  );
  params.set('artist', track.credit);
  params.set('album', track.album.name);
  params.set('track', track.title);
  params.set('timestamp', timestamp.toString());
  params.set('sk', sk);
  return fetchWithTimeout(`https://ws.audioscrobbler.com/2.0/`, {
    method: 'post',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: params,
  });
};
/** Scrobbles a play that started `at`: now, unless it played earlier. */
export const scrobbleTrack = async (track: any, at = new Date()) => {
  const username: any = await get(USERNAME);
  if (!username || username === 'mdb-skipped') {
    return;
  }
  const now = at;
  const timestamp =
    Date.UTC(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      now.getHours(),
      now.getMinutes() + now.getTimezoneOffset(),
      now.getSeconds(),
    ) / 1000;

  const sk: any = await get(SK);
  if (!sk) {
    throw Error('No sign key');
  }
  const params = new URLSearchParams();
  params.set('method', 'track.scrobble');
  params.set('api_key', LASTFMAPIKEY);
  params.set(
    'api_sig',
    _signTrack(
      track.credit,
      track.album.name,
      track.title,
      timestamp,
      sk,
      'track.scrobble',
    ),
  );
  params.set('artist', track.credit);
  params.set('album', track.album.name);
  params.set('track', track.title);
  params.set('timestamp', timestamp.toString());
  params.set('sk', sk);
  return fetchWithTimeout(`https://ws.audioscrobbler.com/2.0/`, {
    method: 'post',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: params,
    timeout: 10000,
  }).then(response => response.json().catch(e => e));
};

/** Signs any Last.fm call: its parameters by name, then the secret. */
const _sign = (params: URLSearchParams): string => {
  const names = [...new Set(params.keys())]
    .filter(name => name !== 'format' && name !== 'callback')
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return encryption.hex_md5(
    `${names.map(name => `${name}${params.get(name)}`).join('')}${LASTFMSECRET}`,
  );
};

/** The most scrobbles `track.scrobble` takes in one call. */
export const MAX_SCROBBLES_PER_CALL = 50;

export interface BatchScrobble {
  artist: string;
  track: string;
  album?: string;
  /** In seconds since the epoch. */
  timestamp: number;
  /** In seconds. */
  duration?: number;
}

/** Whether a Last.fm account is linked, rather than skipped. */
export const isLastFmLinked = async () => {
  const [username, sk] = await Promise.all([get(USERNAME), get(SK)]);
  return !!sk && sk !== 'dummy' && !!username && username !== 'mdb-skipped';
};

/**
 * Sends up to 50 scrobbles in one signed `track.scrobble` call, for scrobbles
 * that were held back. Resolves with how many Last.fm accepted and ignored.
 */
export const scrobbleBatch = async (scrobbles: BatchScrobble[]) => {
  if (!scrobbles.length) return { accepted: 0, ignored: 0 };
  if (scrobbles.length > MAX_SCROBBLES_PER_CALL) {
    throw new Error(`At most ${MAX_SCROBBLES_PER_CALL} scrobbles at a time`);
  }
  if (!(await isLastFmLinked())) throw new Error('No Last.fm account linked');
  const sk = String(await get(SK));
  const params = new URLSearchParams();
  params.set('method', 'track.scrobble');
  params.set('api_key', LASTFMAPIKEY);
  params.set('sk', sk);
  scrobbles.forEach((scrobble, index) => {
    params.set(`artist[${index}]`, String(scrobble.artist));
    params.set(`track[${index}]`, String(scrobble.track));
    params.set(`timestamp[${index}]`, String(Math.floor(scrobble.timestamp)));
    if (scrobble.album) params.set(`album[${index}]`, String(scrobble.album));
    if (scrobble.duration) {
      params.set(`duration[${index}]`, String(Math.round(scrobble.duration)));
    }
  });
  params.set('api_sig', _sign(params));
  params.set('format', 'json');
  const response = await fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/`,
    {
      method: 'post',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: params,
      timeout: 20000,
    },
  );
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.error) {
    throw new Error(
      `Last.fm track.scrobble failed: ${body.message ?? response.status}`,
    );
  }
  const counts = body.scrobbles?.['@attr'] ?? {};
  return {
    accepted: Number(counts.accepted ?? 0),
    ignored: Number(counts.ignored ?? 0),
  };
};

/** Where the app kept held-back scrobbles until 4.5.1. */
const LEGACY_SCROBBLES = 'scrobble-cache';

/**
 * The scrobbles the app saved until 4.5.1, newest first; the list is then
 * removed, so it is handed over once.
 */
export const takeLegacyScrobbles = async (): Promise<BatchScrobble[]> => {
  const saved = await get<unknown>(LEGACY_SCROBBLES);
  if (saved === undefined) return [];
  const list = Array.isArray(saved) ? saved : [];
  const scrobbles = list.flatMap(item => {
    const { artist, album, track, timestamp } = (item ?? {}) as Record<
      string,
      unknown
    >;
    const seconds = Number(timestamp);
    return typeof artist === 'string' &&
      typeof track === 'string' &&
      Number.isFinite(seconds)
      ? [
          {
            artist,
            track,
            ...(typeof album === 'string' && album ? { album } : {}),
            timestamp: seconds,
          },
        ]
      : [];
  });
  await del(LEGACY_SCROBBLES);
  return scrobbles;
};

const _signAuthentication = (user: string, password: string): string =>
  encryption.hex_md5(
    `api_key${LASTFMAPIKEY}methodauth.getMobileSessionpassword${password}username${user}${LASTFMSECRET}`,
  );

const _signTrack = (
  artist: string,
  album: string,
  track: string,
  timestamp: any,
  sk: string,
  method: string,
): string => {
  return timestamp
    ? encryption.hex_md5(
        `album${album}api_key${LASTFMAPIKEY}artist${artist}method${method}sk${sk}timestamp${timestamp}track${track}${LASTFMSECRET}`,
      )
    : encryption.hex_md5(
        `album${album}api_key${LASTFMAPIKEY}artist${artist}method${method}sk${sk}track${track}${LASTFMSECRET}`,
      );
};
