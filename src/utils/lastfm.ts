import { del, get, set } from 'idb-keyval';
import { Encryption } from './encryption';
import { fetchWithTimeout } from './fetch';
import { SK } from './lastfm-session';
import { artistName } from './album-info';
import { RefusedError } from './refused-error';
import type { Track } from '../components/musicdb';

export const LASTFMAPIKEY = import.meta.env.VITE_LASTFM_APIKEY;
export const LASTFMSECRET = import.meta.env.VITE_LASTFM_SECRET;
const USERNAME = 'lastfm-username';

const encryption = new Encryption();

export { getSK, setSk } from './lastfm-session';

const API = 'https://ws.audioscrobbler.com/2.0/';

/** What a Last.fm call needs of a track. */
type LastFmTrack = Pick<Track, 'title' | 'credit'> & {
  album: { name: string; artist: { name: string } };
};

/**
 * Reads from Last.fm. It never rejects: when it can't read, it resolves with
 * the error, whose `message` callers may show, and whose missing fields they
 * treat as no data.
 */
const read = (
  method: string,
  query: Record<string, string>,
  { signal, timeout }: { signal?: AbortSignal; timeout?: number } = {},
) => {
  const params = new URLSearchParams({
    api_key: LASTFMAPIKEY,
    format: 'json',
    method,
    ...query,
  });
  return fetchWithTimeout(`${API}?${params}`, {
    signal,
    ...(timeout && { timeout }),
  })
    .then(response => response.json().catch(error => error))
    .catch(error => error);
};

/** Sends a form to Last.fm, as its write calls take it. */
const post = (url: string, form: URLSearchParams, timeout?: number) =>
  fetchWithTimeout(url, {
    method: 'post',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form,
    ...(timeout && { timeout }),
  });

/** Last.fm's errors about the call itself, which stay when it is sent again:
 *  invalid parameters, an invalid resource and an invalid signature. */
const REFUSED = [6, 7, 13];

/** Rejects when Last.fm did not take a call. It answers in XML, unless the
 *  form asks for JSON. */
const checked = async (method: string, response: Response) => {
  const text = await response.text();
  const code =
    /<error code="(\d+)"/.exec(text)?.[1] ?? /"error":\s*(\d+)/.exec(text)?.[1];
  if (response.ok && !code) return text;
  const reason =
    /<error[^>]*>([^<]*)</.exec(text)?.[1].trim() ||
    /"message":\s*"([^"]*)"/.exec(text)?.[1] ||
    response.status;
  const message = `Last.fm ${method} failed: ${reason}`;
  throw REFUSED.includes(Number(code))
    ? new RefusedError(message)
    : new Error(message);
};

/** The session key of a linked account; none for a skipped one. */
const sessionKey = async () => {
  const sk = await get<string>(SK);
  if (!sk) throw Error('No sign key');
  return sk === 'dummy' ? undefined : sk;
};

/** Whether the user chose a Last.fm account, rather than to skip it. */
const hasUsername = async () => {
  const username = await get<string>(USERNAME);
  return !!username && username !== 'mdb-skipped';
};

/** A signed call about one track, such as a scrobble or a love. */
const trackCall = (
  method: string,
  sk: string,
  fields: Record<string, string | undefined>,
) => {
  const form = new URLSearchParams({ method, api_key: LASTFMAPIKEY, sk });
  for (const [name, value] of Object.entries(fields))
    if (value !== undefined) form.set(name, value);
  form.set('api_sig', _sign(form));
  return form;
};

/** Seconds since the epoch, as Last.fm counts a play's time. */
const seconds = (at: Date) => String(Math.floor(at.getTime() / 1000));

export const getSimilairArtists = (artist: string, signal?: AbortSignal) =>
  read(
    'artist.getSimilar',
    { limit: '20', autocorrect: '1', artist },
    { signal },
  );

export const getArtistTopTracks = (
  artist: string,
  limit = 50,
  signal?: AbortSignal,
) =>
  read(
    'artist.getTopTracks',
    { limit: String(limit), autocorrect: '1', artist },
    { signal },
  );

export const getLovedTracks = (user: string, signal?: AbortSignal) =>
  read(
    'user.getlovedtracks',
    { limit: '1000', user },
    { signal, timeout: 10000 },
  );

export const getTrackInfo = (track: LastFmTrack, user: string) =>
  read('track.getInfo', {
    artist: artistName(track.album.artist),
    album: track.album.name,
    track: track.title,
    user,
  });

export const getTopArtists = (
  user: string,
  period: string,
  signal?: AbortSignal,
) => read('user.gettopartists', { limit: '50', period, user }, { signal });

export const getRecentlyListened = (user: string, limit = '6') =>
  read('user.getrecenttracks', { limit, extended: 'true', user });

export const getTopTracks = (
  user: string,
  max = 100,
  period = '3month',
  signal?: AbortSignal,
) =>
  read('user.gettoptracks', { period, limit: String(max), user }, { signal });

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

/** Loves or unloves a track, under its album's artist. Rejects when Last.fm
 *  does not take it. */
export const toggleLoved = async (track: LastFmTrack, isLoved = true) => {
  const sk = await sessionKey();
  if (!sk) return;
  const method = isLoved ? 'track.love' : 'track.unlove';
  const form = trackCall(method, sk, {
    artist: artistName(track.album.artist),
    album: track.album.name,
    track: track.title,
  });
  await checked(method, await post(API, form, 10000));
};

export const authenticate = async ({
  username,
  password,
}: {
  username: string;
  password: string;
}) => {
  const form = new URLSearchParams({
    api_key: LASTFMAPIKEY,
    method: 'auth.getMobileSession',
    username,
    password,
  });
  const signature = _sign(form);
  // the method goes in the address, the rest in the form
  const sent = new URLSearchParams({
    api_key: LASTFMAPIKEY,
    api_sig: signature,
    format: 'json',
    username,
    password,
  });
  return post(`${API}?method=auth.getMobileSession`, sent, 5000).then(
    response => response.json().catch(error => error),
  );
};

/** A play of a track, now or when it started, under its credit. */
const play = async (method: string, track: LastFmTrack, at: Date) => {
  if (!(await hasUsername())) return undefined;
  const sk = await sessionKey();
  if (!sk) return undefined;
  return trackCall(method, sk, {
    artist: track.credit,
    album: track.album.name,
    track: track.title,
    timestamp: seconds(at),
  });
};

/** Tells Last.fm what plays now. */
export const announceNowPlaying = async (track: LastFmTrack) => {
  const form = await play('track.updateNowPlaying', track, new Date());
  return form && post(API, form);
};

/** Scrobbles a play that started `at`: now, unless it played earlier.
 *  Rejects when Last.fm does not take it. */
export const scrobbleTrack = async (track: LastFmTrack, at = new Date()) => {
  const form = await play('track.scrobble', track, at);
  if (form) await checked('track.scrobble', await post(API, form, 10000));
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
  const text = await checked('track.scrobble', response);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = {};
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
