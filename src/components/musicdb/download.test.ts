import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWithTimeout } from '../../utils/fetch';
import { PROGRESS_AFTER, readJson } from './download';

const ask: Parameters<typeof readJson>[1] = options =>
  fetchWithTimeout('https://music.example/data/node-music.v2.json', options);
const json = JSON.stringify({ title: 'Blackwater Park' });
const half = Math.floor(json.length / 2);

/** A response whose body arrives as the test sends it. */
const slow = () => {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start: c => void (controller = c),
  });
  const send = (text: string) =>
    controller.enqueue(new TextEncoder().encode(text));
  return { response: new Response(body), send, end: () => controller.close() };
};

const size = (length: number | undefined) => {
  const fetch = vi.fn(
    async (input: string, init: RequestInit) => (
      void input,
      void init,
      new Response(null, {
        headers: length ? { 'Content-Length': String(length) } : {},
      })
    ),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

describe('readJson', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reports nothing when it is there at once', async () => {
    const fetch = size(json.length);
    const report = vi.fn();

    expect(await readJson(new Response(json), ask, report)).toEqual(
      JSON.parse(json),
    );
    await vi.advanceTimersByTimeAsync(PROGRESS_AFTER);
    expect(report).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reports how far it is, of the size once unpacked', async () => {
    const fetch = size(json.length);
    const report = vi.fn();
    const { response, send, end } = slow();
    const read = readJson(response, ask, report);

    send(json.slice(0, half));
    await vi.advanceTimersByTimeAsync(PROGRESS_AFTER);
    expect(fetch.mock.calls[0]![1]).toMatchObject({
      method: 'HEAD',
      headers: { Range: 'bytes=0-' },
    });
    expect(report).toHaveBeenLastCalledWith(half / json.length);

    send(json.slice(half));
    end();
    expect(await read).toEqual(JSON.parse(json));
    expect(report).toHaveBeenLastCalledWith(1);
  });

  it('stops reporting when there is more than the size it was told', async () => {
    size(half);
    const report = vi.fn();
    const { response, send, end } = slow();
    const read = readJson(response, ask, report);

    send(json.slice(0, half));
    await vi.advanceTimersByTimeAsync(PROGRESS_AFTER);
    send(json.slice(half));
    end();
    await read;
    expect(report).toHaveBeenLastCalledWith(undefined);
  });

  it('reads on without a size', async () => {
    size(undefined);
    const report = vi.fn();
    const { response, send, end } = slow();
    const read = readJson(response, ask, report);

    await vi.advanceTimersByTimeAsync(PROGRESS_AFTER);
    send(json);
    end();
    expect(await read).toEqual(JSON.parse(json));
    expect(report).not.toHaveBeenCalled();
  });
});
