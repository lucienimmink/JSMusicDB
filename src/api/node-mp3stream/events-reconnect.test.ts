import { afterEach, describe, expect, it, vi } from 'vitest';
import { NodeMp3StreamEventSource } from './events';

vi.mock('./auth', () => ({
  getJwt: vi.fn(async () => 'access-token'),
}));

vi.mock('./token-refresh', () => ({
  refreshAccessToken: vi.fn(async () => undefined),
}));

describe('node-mp3stream event stream reconnect', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('reconnects after a network interruption', async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('HTTP/2 stream interrupted'))
      .mockResolvedValueOnce(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.close();
            },
          }),
          {
            headers: { 'Content-Type': 'text/event-stream' },
          },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const stream = new NodeMp3StreamEventSource('https://music.example');
    let openCount = 0;
    stream.onopen = () => {
      openCount++;
      stream.close();
    };

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await vi.advanceTimersByTimeAsync(3000);
    await vi.waitFor(() => expect(openCount).toBe(1));

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tries again when the server or a proxy before it answers with an error', async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }))
      .mockResolvedValueOnce(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.close();
            },
          }),
          { headers: { 'Content-Type': 'text/event-stream' } },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const stream = new NodeMp3StreamEventSource('https://music.example');
    let errors = 0;
    let opened = false;
    stream.onerror = () => errors++;
    stream.onopen = () => {
      opened = true;
      stream.close();
    };

    await vi.waitFor(() => expect(errors).toBe(1));
    await vi.advanceTimersByTimeAsync(3000);
    await vi.waitFor(() => expect(opened).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stops when the server refuses the account', async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('Forbidden', { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);

    const stream = new NodeMp3StreamEventSource('https://music.example');
    let errors = 0;
    stream.onerror = () => errors++;

    await vi.waitFor(() => expect(errors).toBe(1));
    await vi.advanceTimersByTimeAsync(10000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stream.close();
  });
});
