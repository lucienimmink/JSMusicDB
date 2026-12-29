import { fetchWithTimeout, sleep } from './fetch';

/**
 * MusicBrainz asks clients for at most one call a second. Every MusicBrainz
 * call of the app and of its plugins goes through this one queue, so
 * together they keep to that, and each call is retried when MusicBrainz
 * answers 503 (busy).
 */
export const MUSICBRAINZ = 'https://musicbrainz.org/ws/2';
const CALL_GAP = 1000;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY = 1000;
const MAX_RETRY_DELAY = 30000;
const TIMEOUT = 10000;

const retryDelay = (response: Response, retryNumber: number) => {
  const retryAfter = response.headers.get('Retry-After');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1000, MAX_RETRY_DELAY);
    }
    const retryAt = Date.parse(retryAfter);
    if (!Number.isNaN(retryAt)) {
      return Math.min(Math.max(0, retryAt - Date.now()), MAX_RETRY_DELAY);
    }
  }
  return Math.min(RETRY_DELAY * 2 ** (retryNumber - 1), MAX_RETRY_DELAY);
};

export interface MusicBrainzOptions {
  /** Aborted once the answer is no longer wanted. */
  signal?: AbortSignal;
  /** Runs each request, for a caller that limits its own. */
  through?: (
    request: (signal?: AbortSignal) => Promise<Response>,
  ) => Promise<Response>;
}

const withRetries = async (
  url: string,
  { signal, through = request => request(signal) }: MusicBrainzOptions,
) => {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    signal?.throwIfAborted();
    const response = await through(signal =>
      fetchWithTimeout(url, { timeout: TIMEOUT, signal }),
    );
    if (response.status !== 503) return response;
    if (attempt === MAX_ATTEMPTS) {
      throw new Error(
        `MusicBrainz request failed with status 503 after ${attempt} attempts`,
      );
    }
    const delay = retryDelay(response, attempt);
    if (delay > 0) await sleep(delay);
  }
  throw new Error('MusicBrainz request exhausted its retry attempts');
};

let queue: Promise<unknown> = Promise.resolve();
let lastStart = 0;

/** Fetches a MusicBrainz URL in turn, one a second, with retries. */
export const musicbrainzFetch = (
  url: string,
  options: MusicBrainzOptions = {},
): Promise<Response> => {
  const call = queue.then(async () => {
    options.signal?.throwIfAborted();
    const wait = lastStart + CALL_GAP - Date.now();
    if (wait > 0) await sleep(wait);
    lastStart = Date.now();
    return withRetries(url, options);
  });
  // the next call waits for this one, whether it worked or not
  queue = call.catch(() => undefined);
  return call;
};

/**
 * Reads `path` of the MusicBrainz API as JSON, such as `/artist/{mbid}`
 * with `{ inc: 'url-rels' }`. Throws when MusicBrainz answers an error.
 */
export const musicbrainzGet = async (
  path: string,
  params: Record<string, string> = {},
  options?: MusicBrainzOptions,
): Promise<Record<string, unknown>> => {
  if (!/^\/[a-z-]+(\/[A-Za-z0-9-]+)?\/?$/.test(path)) {
    throw new Error(
      'musicbrainz.get() takes a path such as /artist or /artist/{mbid}',
    );
  }
  const query = new URLSearchParams({ ...params, fmt: 'json' });
  const response = await musicbrainzFetch(
    `${MUSICBRAINZ}${path}?${query}`,
    options,
  );
  if (!response.ok) {
    throw new Error(`MusicBrainz ${path} failed: ${response.status}`);
  }
  return response.json();
};
