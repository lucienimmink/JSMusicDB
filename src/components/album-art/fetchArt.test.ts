// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({
  getServer: async () => 'https://music.example',
  findCachedImage: vi.fn(),
  useCorsProxy: vi.fn(),
}));
vi.mock('../../utils/node-mp3stream', () => server);
vi.mock('./provider/album/coverartarchive', () => ({
  fetchArt: vi.fn().mockRejectedValue(new Error('none')),
  fetchReleaseGroupArt: vi.fn().mockRejectedValue(new Error('none')),
}));
vi.mock('./provider/album/fanart', () => ({
  fetchArt: vi.fn().mockRejectedValue(new Error('none')),
}));
vi.mock('./provider/album/itunes', () => ({
  fetchArt: vi.fn().mockRejectedValue(new Error('none')),
}));
vi.mock('./provider/metainfo', () => ({
  getMetaInfo: vi.fn().mockRejectedValue(new Error('none')),
  getMBID: vi.fn(),
}));

import { noteEditions } from '../../utils/editions';
import { fetchArtForAlbum } from './fetchArt';

const album = (key: string, year: string) => ({
  key,
  year,
  name: 'The Human Equation',
  artist: { key: 'ayreon' },
});
const find = (key: string) =>
  fetchArtForAlbum({
    artist: 'Ayreon',
    album: 'The Human Equation',
    id: `id-${key}`,
    key,
  });
const onDeezer = (...titles: string[]) =>
  server.useCorsProxy.mockResolvedValue({
    status: 200,
    json: async () => ({
      total: titles.length,
      data: titles.map(title => ({ title, cover_xl: `cover of ${title}` })),
    }),
  });

describe('art of an edition', () => {
  beforeEach(() => noteEditions([album('a', '2004'), album('b', '2025')]));
  afterEach(() => vi.clearAllMocks());

  it('is that of its year', async () => {
    onDeezer('The Human Equation', 'The Human Equation (2025 Remixed)');
    expect(await find('a')).toBe('cover of The Human Equation');
    expect(await find('b')).toBe('cover of The Human Equation (2025 Remixed)');
  });

  it('is that of the server when it has some, by its own ID', async () => {
    onDeezer('The Human Equation (2025 Remixed)');
    server.findCachedImage.mockResolvedValueOnce({ url: '/data/cache/b.jpg' });
    expect(await find('b')).toBe('https://music.example/data/cache/b.jpg');
    expect(server.findCachedImage).toHaveBeenCalledWith(
      'https://music.example',
      'id-b',
      expect.any(AbortSignal),
    );
  });

  it('is that of another edition rather than none', async () => {
    onDeezer('The Human Equation');
    expect(await find('b')).toBe('cover of The Human Equation');
  });
});
