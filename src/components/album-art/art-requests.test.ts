import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  artFetch,
  artRequest,
  forgetWaits,
  mayAsk,
  noteFailure,
} from './art-requests';

const URL_ = 'https://art.example/a.jpg';
const later = () => new Promise(resolve => setTimeout(resolve));
const failed = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers });

describe('artRequest', () => {
  it.each([
    ['lookups', false, 2],
    ['images', true, 6],
  ])(
    'runs a few %s at a time, art the page is about first',
    async (_, image, max) => {
      const order: string[] = [];
      const ends: (() => void)[] = [];
      const ask = (name: string, first = false) =>
        artRequest(
          () => {
            order.push(name);
            return new Promise<void>(resolve => ends.push(resolve));
          },
          { first, image },
        );
      const some = Array.from({ length: max }, (_, i) => `${i}`);
      const all = [...some, 'next', 'last'].map(name => ask(name));
      all.push(ask('big', true));
      await later();
      expect(order).toEqual(some);
      for (let i = 0; i < all.length; i++) {
        ends.shift()!();
        await later();
      }
      await Promise.all(all);
      expect(order).toEqual([...some, 'big', 'next', 'last']);
    },
  );

  it('loads images while slow lookups run', async () => {
    const ends: (() => void)[] = [];
    const slow = [1, 2].map(() =>
      artRequest(() => new Promise<void>(resolve => ends.push(resolve))),
    );
    expect(await artRequest(async () => 'image', { image: true })).toBe(
      'image',
    );
    ends.forEach(end => end());
    await Promise.all(slow);
  });

  it('never starts one that is aborted while it waits', async () => {
    const ends: (() => void)[] = [];
    const block = () =>
      artRequest(() => new Promise<void>(resolve => ends.push(resolve)));
    const running = [block(), block()];
    const stop = new AbortController();
    const call = vi.fn(async () => 'art');
    const waits = artRequest(call, { signal: stop.signal });
    stop.abort();
    await expect(waits).rejects.toThrow();
    ends.forEach(end => end());
    await Promise.all(running);
    await later();
    expect(call).not.toHaveBeenCalled();
  });

  it('gives the place of an aborted one to the next once it stopped', async () => {
    const stop = new AbortController();
    const stopped = [1, 2].map(() =>
      artRequest(
        signal =>
          new Promise((_, reject) =>
            signal.addEventListener('abort', () => reject(signal.reason)),
          ),
        { signal: stop.signal },
      ).catch(() => 'stopped'),
    );
    const next = artRequest(async () => 'next');
    stop.abort();
    expect(await Promise.all(stopped)).toEqual(['stopped', 'stopped']);
    expect(await next).toBe('next');
  });
});

describe('asking again', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    forgetWaits();
  });

  it('is always fine after a 404 as Cloudinary gives it', () => {
    noteFailure(
      URL_,
      failed(404, {
        'Cache-Control': 'private, no-transform, max-age=0, no-cache',
      }),
    );
    expect(mayAsk(URL_)).toBe(true);
  });

  it('waits as long as the answer holds', () => {
    noteFailure(URL_, failed(404, { 'Cache-Control': 'public, max-age=60' }));
    expect(mayAsk(URL_)).toBe(false);
    expect(mayAsk('https://art.example/b.jpg')).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(mayAsk(URL_)).toBe(true);
  });

  it('leaves all of a busy service alone for as long as it asks', () => {
    noteFailure(URL_, failed(429, { 'Retry-After': '5' }));
    expect(mayAsk('https://art.example/b.jpg')).toBe(false);
    expect(mayAsk('https://other.example/a.jpg')).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(mayAsk(URL_)).toBe(true);
  });

  it('sends no request while it has to wait', async () => {
    vi.useRealTimers();
    const fetch = vi.fn(async () => failed(503));
    vi.stubGlobal('fetch', fetch);
    await artFetch(URL_, {});
    await expect(artFetch(URL_, {})).rejects.toThrow('wait');
    expect(fetch).toHaveBeenCalledOnce();
  });
});
