import { describe, expect, it, vi } from 'vitest';
import {
  isNodeMp3StreamCachedImageUrl,
  resolveCachedImageUrl,
} from './mp3stream';

describe('node-mp3stream cached artwork URLs', () => {
  const server = 'http://localhost:16882';

  it('resolves protocol-relative image paths using the configured server', () => {
    expect(
      resolveCachedImageUrl('//localhost:16882/data/cache/example.jpg', server),
    ).toBe('http://localhost:16882/data/cache/example.jpg');
  });

  it('identifies direct node-mp3stream cache URLs', () => {
    expect(
      isNodeMp3StreamCachedImageUrl(
        'http://localhost:16882/data/cache/example.jpg',
        server,
      ),
    ).toBe(true);
    expect(
      isNodeMp3StreamCachedImageUrl(
        'http://localhost:16882/data/cache/example.jpg',
        'https://musicdb.example',
      ),
    ).toBe(true);
    expect(
      isNodeMp3StreamCachedImageUrl(
        'https://images.example/example.jpg',
        server,
      ),
    ).toBe(false);
    expect(
      isNodeMp3StreamCachedImageUrl(
        'http://localhost:16882/proxy/example.jpg',
        server,
      ),
    ).toBe(false);
  });
});

describe('album art from node-mp3stream', () => {
  it('asks by the MusicBrainz ID, or else by the album key', async () => {
    vi.resetModules();
    const findCachedImage = vi.fn(async () => ({ url: '/data/cache/x.jpg' }));
    vi.doMock('../../../utils/node-mp3stream', () => ({
      getServer: async () => 'https://music.example',
      findCachedImage,
    }));
    const { fetchAlbumArt } = await import('./mp3stream');

    await fetchAlbumArt({ mbid: 'release-id', key: 'album-key' });
    expect(findCachedImage).toHaveBeenLastCalledWith(
      'https://music.example',
      'release-id',
      expect.any(AbortSignal),
    );

    expect(await fetchAlbumArt({ mbid: '', key: 'album-key' })).toBe(
      'https://music.example/data/cache/x.jpg',
    );
    expect(findCachedImage).toHaveBeenLastCalledWith(
      'https://music.example',
      'album-key',
      expect.any(AbortSignal),
    );

    findCachedImage.mockClear();
    await expect(fetchAlbumArt({})).rejects.toThrow();
    expect(findCachedImage).not.toHaveBeenCalled();
    vi.doUnmock('../../../utils/node-mp3stream');
  });
});
