/*
 * Every request for art, to look it up or to load it, goes through here: a
 * few at a time, whatever the page shows, and only while it is wanted.
 */
import { fetchWithTimeout } from '../../utils/fetch';

/**
 * At most this many run at once. The services that are asked for art want few
 * requests at a time. Images come from Cloudinary, which takes seconds for one
 * it doesn't have yet: with more at once, a slow one doesn't hold up the rest.
 */
export const MAX_LOOKUPS = 2;
export const MAX_IMAGES = 6;

/** A request that takes longer gives its place to the next. */
const TIMEOUT = 30_000;

/** How long to leave a busy service that doesn't say for how long. */
const BUSY_FOR = 60_000;

export interface ArtRequestOptions {
  /** Aborted once the art is no longer wanted. */
  signal?: AbortSignal;
  /** Goes before the others that wait, for art the page is about. */
  first?: boolean;
  /** Art that can't be shown: other art is looked for. */
  avoid?: string;
  /** An image, not a lookup: these have a queue of their own. */
  image?: boolean;
}

interface Queue {
  max: number;
  running: number;
  waiting: { start: () => void; first: boolean }[];
}
const lookups: Queue = { max: MAX_LOOKUPS, running: 0, waiting: [] };
const images: Queue = { max: MAX_IMAGES, running: 0, waiting: [] };

const next = (queue: Queue) => {
  while (queue.running < queue.max && queue.waiting.length) {
    queue.running++;
    queue.waiting.shift()!.start();
  }
};

/**
 * Runs `call` when there is room for it. When its signal aborts it rejects at
 * once: one that waits never starts, and one that runs gets the signal, and
 * keeps its place until it has really stopped.
 */
export const artRequest = <T>(
  call: (signal: AbortSignal) => Promise<T>,
  { signal, first = false, image = false }: ArtRequestOptions = {},
): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const queue = image ? images : lookups;
    const { waiting } = queue;
    const job = {
      first,
      start: () => {
        const timeout = AbortSignal.timeout(TIMEOUT);
        void (async () =>
          call(signal ? AbortSignal.any([signal, timeout]) : timeout))()
          .then(resolve, reject)
          .finally(() => {
            signal?.removeEventListener('abort', stop);
            queue.running--;
            next(queue);
          });
      },
    };
    const stop = () => {
      const place = waiting.indexOf(job);
      if (place !== -1) waiting.splice(place, 1);
      reject(signal!.reason);
    };
    signal?.addEventListener('abort', stop, { once: true });
    // after the others that go first, before the rest
    const place = first ? waiting.findIndex(other => !other.first) : -1;
    if (place === -1) waiting.push(job);
    else waiting.splice(place, 0, job);
    next(queue);
  });

/** Until when not to ask: an address, or everything of a service. */
const waits = new Map<string, number>();

const isBusy = (status: number) =>
  status === 420 || status === 429 || status === 503;

const retryAfter = (value: string | null) => {
  if (!value) return BUSY_FOR;
  const seconds = Number(value);
  const wait = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - Date.now();
  return Number.isNaN(wait) ? BUSY_FOR : Math.max(0, wait);
};

/** How long an answer says that it holds; not at all when it doesn't say. */
const holdsFor = (cacheControl: string | null) => {
  if (!cacheControl || /no-(cache|store)/i.test(cacheControl)) return 0;
  return Number(/max-age=(\d+)/i.exec(cacheControl)?.[1] ?? 0) * 1000;
};

/** Notes what a failed answer says about asking again. */
export const noteFailure = (url: string, { status, headers }: Response) => {
  if (isBusy(status)) {
    waits.set(
      new URL(url).origin,
      Date.now() + retryAfter(headers.get('Retry-After')),
    );
    return;
  }
  const wait = holdsFor(headers.get('Cache-Control'));
  if (wait) waits.set(url, Date.now() + wait);
};

/** Whether an address may be asked now, going by its earlier answers. */
export const mayAsk = (url: string) =>
  [url, new URL(url).origin].every(key => (waits.get(key) ?? 0) <= Date.now());

export const forgetWaits = () => waits.clear();

/** Fetches for art, when there is room and the service isn't busy. */
export const artFetch = (
  url: string,
  init: RequestInit & { timeout?: number },
  options?: ArtRequestOptions,
): Promise<Response> =>
  artRequest(async signal => {
    if (!mayAsk(url)) throw new Error(`Asked to wait: ${new URL(url).origin}`);
    const response = await fetchWithTimeout(url, { ...init, signal });
    if (!response.ok) noteFailure(url, response);
    return response;
  }, options);
