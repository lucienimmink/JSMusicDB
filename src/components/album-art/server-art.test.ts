// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => void store.set(key, value),
  del: async (key: string) => void store.delete(key),
  clear: async () => store.clear(),
}));
const server = vi.hoisted(() => ({
  getServer: vi.fn(),
  findCachedImage: vi.fn(),
}));
vi.mock('../../utils/node-mp3stream', () => server);
const images = vi.hoisted(() => ({
  loadImage: vi.fn(),
  forgetLoaded: () => {},
  anySize: new Map<string, string>(),
}));
vi.mock('./load-image', () => images);
const fetchArt = vi.hoisted(() => ({
  fetchArtForArtist: vi.fn(),
  fetchArtForAlbum: vi.fn(),
}));
vi.mock('./fetchArt', () => fetchArt);

import './album-art';
import { NodeMp3StreamApiError } from '../../api/node-mp3stream';
import { clearArt } from './art-store';
import { fullArt, serverArtUrl } from './server-art';

const HOST = 'https://music.example';
const OLD = `${HOST}/data/cache/id.jpg`;
const ART = `${HOST}/data/cache/v1/id.jpg`;
const THUMBNAIL = `${HOST}/data/cache/v2/400/id.webp`;
const CLOUD =
  'https://res.cloudinary.com/jsmusicdb-com/image/fetch/f_auto,q_auto,w_400,h_400,c_thumb,g_faces/';
const ANSWER = {
  url: '//music.example/data/cache/v1/id.jpg',
  thumbnail: '//music.example/data/cache/v2/400/id.webp',
};

const mount = async (dimension = 236) => {
  const element = document.createElement('album-art') as any;
  const shown: string[] = [];
  element.addEventListener('art', (e: any) => shown.push(e.detail.art));
  element.noLazy = true;
  element.artist = 'Epica';
  element.dimension = dimension;
  document.body.append(element);
  await vi.waitFor(() =>
    expect(element.isDefault || !element.source.startsWith('data:')).toBe(true),
  );
  return { element, shown };
};

beforeEach(async () => {
  await clearArt();
  vi.clearAllMocks();
  images.anySize.clear();
  images.loadImage.mockResolvedValue('loaded');
  server.getServer.mockResolvedValue(HOST);
  server.findCachedImage.mockResolvedValue(ANSWER);
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe("the server's own art", () => {
  it('is asked for once, also for art that was found before', async () => {
    store.set('remoteURL-Epica', OLD);
    expect(await serverArtUrl('Epica', 236, false)).toBe('');
    expect(await serverArtUrl('Epica', 236, true)).toBe(THUMBNAIL);
    expect(await serverArtUrl('Epica', 50, false)).toBe(THUMBNAIL);
    // large art is the art itself
    expect(await serverArtUrl('Epica', 700, false)).toBe(ART);
    expect(server.findCachedImage).toHaveBeenCalledOnce();
    expect(server.findCachedImage.mock.calls[0].slice(0, 2)).toEqual([
      HOST,
      'id',
    ]);
    // a device, and the system's controls, get it in full
    expect(store.get('remoteURL-Epica')).toBe(ART);
    expect(fullArt(THUMBNAIL)).toBe(ART);
  });

  it('is not asked for art from elsewhere, or from another server', async () => {
    store.set('remoteURL-Epica', 'https://images.example/id.jpg');
    expect(await serverArtUrl('Epica', 236, true)).toBe('');
    store.set('remoteURL-Epica', 'https://other.example/data/cache/id.jpg');
    expect(await serverArtUrl('Epica', 236, true)).toBe('');
    expect(server.findCachedImage).not.toHaveBeenCalled();
  });

  it('is asked for once a session when there is no thumbnail', async () => {
    store.set('remoteURL-Epica', ART);
    server.findCachedImage.mockResolvedValue({ url: ANSWER.url });
    expect(await serverArtUrl('Epica', 236, true)).toBe('');
    expect(await serverArtUrl('Epica', 236, true)).toBe('');
    expect(server.findCachedImage).toHaveBeenCalledOnce();
  });

  it('is left alone for a while when the server does not answer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    store.set('remoteURL-Epica', ART);
    store.set('remoteURL-Faun', `${HOST}/data/cache/faun.jpg`);
    server.findCachedImage.mockRejectedValueOnce(new TypeError('no network'));
    expect(await serverArtUrl('Epica', 236, true)).toBe('');
    expect(await serverArtUrl('Faun', 236, true)).toBe('');
    expect(server.findCachedImage).toHaveBeenCalledOnce();
    vi.setSystemTime(Date.now() + 61_000);
    expect(await serverArtUrl('Epica', 236, true)).toBe(THUMBNAIL);
  });

  it('that is gone does not keep it from other art', async () => {
    store.set('remoteURL-Epica', ART);
    store.set('remoteURL-Faun', `${HOST}/data/cache/faun.jpg`);
    server.findCachedImage.mockRejectedValueOnce(
      new NodeMp3StreamApiError('none', 404),
    );
    expect(await serverArtUrl('Epica', 236, true)).toBe('');
    expect(await serverArtUrl('Faun', 236, true)).toBe(THUMBNAIL);
  });
});

describe('album-art with art on the server', () => {
  const asked = () => images.loadImage.mock.calls.map(([url]) => url);

  it('shows it without asking Cloudinary', async () => {
    fetchArt.fetchArtForArtist.mockResolvedValue(OLD);
    const { element, shown } = await mount();
    expect(element.source).toBe(THUMBNAIL);
    expect(asked()).toEqual([THUMBNAIL]);
    expect(shown).toEqual([THUMBNAIL]);
    // and again, as it is kept
    document.body.innerHTML = '';
    expect((await mount()).element.source).toBe(THUMBNAIL);
    expect(asked().join()).not.toContain('cloudinary');
  });

  it.each(['refused', 'failed'])(
    'shows that of Cloudinary when the thumbnail is %s',
    async outcome => {
      store.set('Epica', `${CLOUD}${ART}`);
      store.set('remoteURL-Epica', ART);
      images.loadImage.mockImplementation(async url =>
        url === THUMBNAIL ? outcome : 'loaded',
      );
      const { element, shown } = await mount();
      expect(element.source).toBe(`${CLOUD}${ART}`);
      expect(shown.at(-1)).toBe(`${CLOUD}${ART}`);
      expect(fetchArt.fetchArtForArtist).not.toHaveBeenCalled();
      // and doesn't try the thumbnail each time
      expect(await serverArtUrl('Epica', 236, true)).toBe('');
    },
  );
});
