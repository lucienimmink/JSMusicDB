import { afterEach, describe, expect, it, vi } from 'vitest';
import { musicbrainzGet } from './musicbrainz';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('musicbrainzGet', () => {
  it('reads JSON from the MusicBrainz API', async () => {
    const fetch = vi.fn(async () => Response.json({ id: 'a1' }));
    vi.stubGlobal('fetch', fetch);

    await expect(
      musicbrainzGet('/artist/a1', { inc: 'url-rels', fmt: 'xml' }),
    ).resolves.toEqual({ id: 'a1' });
    const [url] = fetch.mock.calls[0] as unknown as [string];
    expect(url).toBe(
      'https://musicbrainz.org/ws/2/artist/a1?inc=url-rels&fmt=json',
    );
  });

  it('takes only API paths', async () => {
    await expect(musicbrainzGet('https://evil.example/')).rejects.toThrow(
      'takes a path',
    );
    await expect(musicbrainzGet('/artist/../../x')).rejects.toThrow(
      'takes a path',
    );
  });

  it('throws on an error answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 404 })),
    );
    await expect(musicbrainzGet('/artist/none')).rejects.toThrow('404');
  });

  it('keeps a second between calls', async () => {
    vi.useFakeTimers();
    const starts: number[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        starts.push(Date.now());
        return Response.json({});
      }),
    );
    const calls = [
      musicbrainzGet('/artist/a'),
      musicbrainzGet('/artist/b'),
      musicbrainzGet('/artist/c'),
    ];
    await vi.runAllTimersAsync();
    await Promise.all(calls);

    expect(starts).toHaveLength(3);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1000);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(1000);
  });
});
