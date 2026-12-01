import { describe, expect, it } from 'vitest';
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
