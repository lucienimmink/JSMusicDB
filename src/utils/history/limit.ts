import { fetchWithTimeout, sleep } from '../fetch';

/**
 * Last.fm and ListenBrainz ask clients to spread their calls out: at most a
 * few at a time, and not all in the same instant.
 */
export const MAX_CALLS = 3;
export const CALL_GAP = 150;

const TIMEOUT = 10_000;

let running = 0;
let lastStart = 0;
const waiting: (() => void)[] = [];

const next = () => {
  if (running >= MAX_CALLS) return;
  const start = waiting.shift();
  if (!start) return;
  running++;
  start();
};

/** Runs a call when there is room for it. */
export const limited = <T>(call: () => Promise<T>): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    waiting.push(() => {
      const wait = Math.max(0, lastStart + CALL_GAP - Date.now());
      lastStart = Date.now() + wait;
      void sleep(wait)
        .then(call)
        .then(resolve, reject)
        .finally(() => {
          running--;
          next();
        });
    });
    next();
  });

/** Fetches through the limiter, with a longer timeout than the default. */
export const limitedFetch = (url: string, init: RequestInit = {}) =>
  limited(() => fetchWithTimeout(url, { timeout: TIMEOUT, ...init }));
