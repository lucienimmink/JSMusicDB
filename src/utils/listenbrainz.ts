import packageJson from '../../package.json';
import { limitedFetch } from './limit';
import { RefusedError } from './refused-error';

const LISTENBRAINZ_API_URL = 'https://api.listenbrainz.org/1/submit-listens';
const USER_AGENT = `JSMusicDB/${packageJson.version} ( https://github.com/lucienimmink/JSMusicDB )`;

export interface ListenBrainzTrack {
  artist: string;
  title: string;
  album?: string;
  durationMs?: number;
  recordingMbid?: string;
  releaseMbid?: string;
  artistMbids?: string[];
}

interface ListenBrainzAdditionalInfo {
  submission_client: string;
  submission_client_version?: string;
  duration_ms?: number;
  recording_mbid?: string;
  release_mbid?: string;
  artist_mbids?: string[];
}

interface ListenBrainzTrackMetadata {
  artist_name: string;
  track_name: string;
  release_name?: string;
  additional_info: ListenBrainzAdditionalInfo;
}

interface ListenBrainzPayloadItem {
  listened_at?: number;
  track_metadata: ListenBrainzTrackMetadata;
}

interface Track {
  artist: { name: string } | null;
  title: string;
  album?: { name: string } | null;
  trackMbid?: string;
}

interface ListenBrainzLookupResponse {
  recording_mbid?: string;
  recording_name?: string;
  artist_credit_name?: string;
  release_name?: string;
}

type ListenBrainzFeedback = -1 | 0 | 1;

/** An error for an answer that is not OK; 400 is about what was sent. */
const failure = (status: number, message: string) =>
  status === 400 ? new RefusedError(message) : new Error(message);

function createTrackMetadata(
  track: ListenBrainzTrack,
): ListenBrainzTrackMetadata {
  return {
    artist_name: track.artist,
    track_name: track.title,
    ...(track.album && {
      release_name: track.album,
    }),
    additional_info: {
      submission_client: 'JSMusicDB',
      submission_client_version: packageJson.version,
      ...(track.durationMs !== undefined && {
        duration_ms: track.durationMs,
      }),
      ...(track.recordingMbid && {
        recording_mbid: track.recordingMbid,
      }),
      ...(track.releaseMbid && {
        release_mbid: track.releaseMbid,
      }),
      ...(track.artistMbids?.length && {
        artist_mbids: track.artistMbids,
      }),
    },
  };
}

async function submit(
  token: string,
  listenType: 'playing_now' | 'single' | 'import',
  payload: ListenBrainzPayloadItem[],
): Promise<void> {
  const response = await fetch(LISTENBRAINZ_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Token ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
    },
    body: JSON.stringify({
      listen_type: listenType,
      payload,
    }),
  });

  if (!response.ok) {
    const message = await response.text();

    throw failure(
      response.status,
      `ListenBrainz request failed with status ${response.status}: ${message}`,
    );
  }
}

export async function announceListenBrainzNowPlaying(
  token: string,
  track: ListenBrainzTrack,
): Promise<void> {
  if (!token) {
    return;
  }

  await submit(token, 'playing_now', [
    {
      track_metadata: createTrackMetadata(track),
    },
  ]);
}

export async function scrobbleListenBrainzTrack(
  token: string,
  track: ListenBrainzTrack,
  startedAt: number,
): Promise<void> {
  if (!token) {
    return;
  }

  await submit(token, 'single', [
    {
      listened_at: Math.floor(startedAt / 1000),
      track_metadata: createTrackMetadata(track),
    },
  ]);
}

/** The most listens ListenBrainz takes in one call. */
export const MAX_LISTENS_PER_CALL = 1000;

/**
 * Sends listens that were held back, as an `import`: the kind ListenBrainz
 * asks for listens sent later. Up to 1000 at a time.
 */
export async function importListenBrainzListens(
  token: string,
  listens: { track: ListenBrainzTrack; listenedAt: number }[],
): Promise<void> {
  if (!token) throw new Error('No ListenBrainz account linked');
  if (!listens.length) return;
  if (listens.length > MAX_LISTENS_PER_CALL) {
    throw new Error(`At most ${MAX_LISTENS_PER_CALL} listens at a time`);
  }
  await submit(
    token,
    'import',
    listens.map(({ track, listenedAt }) => ({
      listened_at: Math.floor(listenedAt),
      track_metadata: createTrackMetadata(track),
    })),
  );
}

async function lookupTrackMbid(
  track: Track,
  token: string,
): Promise<string | undefined> {
  const params = new URLSearchParams({
    artist_name: track.artist?.name ?? '',
    recording_name: track.title,
  });

  if (track.album) {
    params.set('release_name', track.album.name);
  }

  const response = await fetch(
    `https://api.listenbrainz.org/1/metadata/lookup/?${params.toString()}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Token ${token}`,
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
    },
  );

  if (!response.ok) {
    throw failure(
      response.status,
      `ListenBrainz metadata lookup failed: ` +
        `${response.status} ${await response.text()}`,
    );
  }

  const metadata = (await response.json()) as ListenBrainzLookupResponse;

  return metadata.recording_mbid;
}

async function ensureTrackMbid(track: Track, token: string): Promise<string> {
  if (track.trackMbid) {
    return track.trackMbid;
  }

  const trackMbid = await lookupTrackMbid(track, token);

  if (!trackMbid) {
    throw new RefusedError(
      `Could not resolve MusicBrainz recording for ` +
        `"${track.artist?.name} - ${track.title}"`,
    );
  }

  track.trackMbid = trackMbid;

  return trackMbid;
}

export async function setRecordingFeedback(
  token: string,
  track: Track,
  score: ListenBrainzFeedback,
) {
  const trackMbid = await ensureTrackMbid(track, token);
  const response = await fetch(
    'https://api.listenbrainz.org/1/feedback/recording-feedback',
    {
      method: 'POST',
      headers: {
        Authorization: `Token ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({
        recording_msid: trackMbid,
        score,
      }),
    },
  );

  if (!response.ok) {
    throw failure(
      response.status,
      `ListenBrainz feedback failed: ${response.status} ${await response.text()}`,
    );
  }
}

const LISTENBRAINZ_API_ROOT = 'https://api.listenbrainz.org/1';
const JSPF_PLAYLIST_EXTENSION = 'https://musicbrainz.org/doc/jspf#playlist';
const WEEKLY_JAMS_PATCH = 'weekly-jams';

export interface ListenBrainzPlaylistTrack {
  title: string;
  creator: string;
  album?: string;
}

export interface ListenBrainzPlaylist {
  title: string;
  tracks: ListenBrainzPlaylistTrack[];
}

interface JSPFPlaylist {
  title?: string;
  identifier?: string;
  date?: string;
  track?: { title?: string; creator?: string; album?: string }[];
  extension?: {
    [JSPF_PLAYLIST_EXTENSION]?: {
      additional_metadata?: {
        algorithm_metadata?: { source_patch?: string };
      };
    };
  };
}

async function getJSON<T>(
  path: string,
  token: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`${LISTENBRAINZ_API_ROOT}${path}`, {
    signal,
    headers: {
      Authorization: `Token ${token}`,
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    },
  });

  if (!response.ok) {
    throw new Error(
      `ListenBrainz request failed: ${response.status} ${await response.text()}`,
    );
  }

  return (await response.json()) as T;
}

/** What anyone can read of a user: the statistics, and the listens. */
const PUBLIC_STATS =
  /^\/1\/(stats\/user\/[^/]+\/[a-z-]+|user\/[^/]+\/listens)$/;

/**
 * Reads public statistics, such as `/stats/user/{name}/artists`, without the
 * user's token. Undefined when ListenBrainz has not worked them out yet.
 */
export async function getListenBrainzStats(
  path: string,
  params: Record<string, string> = {},
): Promise<Record<string, unknown> | undefined> {
  const url = new URL(`${LISTENBRAINZ_API_ROOT}${path}`);
  if (
    !path.startsWith('/') ||
    url.search ||
    url.hash ||
    !PUBLIC_STATS.test(url.pathname)
  ) {
    throw new Error(
      'ListenBrainz reads take a path such as /stats/user/{name}/artists',
    );
  }
  url.search = new URLSearchParams(params).toString();
  const response = await limitedFetch(url.href, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
  });
  // worked out once a day: none yet for a new account
  if (response.status === 204) return undefined;
  if (!response.ok) {
    throw new Error(
      `ListenBrainz request failed: ${response.status} ${await response.text()}`,
    );
  }
  return response.json();
}

export async function getListenBrainzUserName(token: string): Promise<string> {
  const { valid, user_name } = await getJSON<{
    valid?: boolean;
    user_name?: string;
  }>('/validate-token', token);

  if (!valid || !user_name) {
    throw new Error('ListenBrainz token is not valid');
  }

  return user_name;
}

const isWeeklyJams = (playlist: JSPFPlaylist) =>
  playlist.extension?.[JSPF_PLAYLIST_EXTENSION]?.additional_metadata
    ?.algorithm_metadata?.source_patch === WEEKLY_JAMS_PATCH ||
  /weekly jams/i.test(playlist.title ?? '');

export async function getWeeklyJams(
  token: string,
  signal?: AbortSignal,
): Promise<ListenBrainzPlaylist> {
  const user = await getListenBrainzUserName(token);
  signal?.throwIfAborted();
  const { playlists = [] } = await getJSON<{
    playlists?: { playlist: JSPFPlaylist }[];
  }>(`/user/${encodeURIComponent(user)}/playlists/createdfor`, token, signal);

  const weeklyJams = playlists
    .map(({ playlist }) => playlist)
    .filter(isWeeklyJams)
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
  const mbid = weeklyJams?.identifier?.split('/').filter(Boolean).pop();

  if (!mbid) {
    throw new Error(`No Weekly Jams playlist found for ${user}`);
  }

  const { playlist } = await getJSON<{ playlist: JSPFPlaylist }>(
    `/playlist/${mbid}`,
    token,
    signal,
  );

  return {
    title: playlist.title ?? weeklyJams.title ?? 'Weekly Jams',
    tracks: (playlist.track ?? []).map(({ title, creator, album }) => ({
      title: title ?? '',
      creator: creator ?? '',
      album,
    })),
  };
}

export interface ListenBrainzListen {
  listened_at: number;
  track_metadata: {
    artist_name: string;
    track_name: string;
    release_name?: string;
    mbid_mapping?: {
      caa_id?: number;
      caa_release_mbid?: string;
      release_mbid?: string;
    };
  };
}

const userNames = new Map<string, Promise<string>>();

/** The token's user name, looked up once per token. */
export function getCachedListenBrainzUserName(token: string): Promise<string> {
  let userName = userNames.get(token);
  if (!userName) {
    userName = getListenBrainzUserName(token);
    userNames.set(token, userName);
    userName.catch(() => userNames.delete(token));
  }
  return userName;
}

export async function getRecentListens(
  token: string,
  count: number,
): Promise<ListenBrainzListen[]> {
  const user = await getCachedListenBrainzUserName(token);
  const { payload } = await getJSON<{
    payload?: { listens?: ListenBrainzListen[] };
  }>(`/user/${encodeURIComponent(user)}/listens?count=${count}`, token);
  return payload?.listens ?? [];
}
