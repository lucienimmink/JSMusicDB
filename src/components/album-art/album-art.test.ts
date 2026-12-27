// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const ARTBASE =
  'https://res.cloudinary.com/jsmusicdb-com/image/fetch/f_auto,q_auto';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => void store.set(key, value),
  del: async (key: string) => void store.delete(key),
  clear: async () => store.clear(),
}));

const fetchArt = vi.hoisted(() => ({
  fetchArtForArtist: vi.fn(),
  fetchArtForAlbum: vi.fn(),
}));
vi.mock('./fetchArt', () => fetchArt);
vi.mock('../../utils/settings', () => ({
  getSettingByName: async () => 'light',
}));

import './album-art';
import { noteEditions } from '../../utils/editions';
import { clearArt } from './art-store';

const mountArtist = async (artist: string) => {
  const element = document.createElement('album-art') as any;
  element.noLazy = true;
  element.artist = artist;
  element.dimension = 236;
  document.body.append(element);
  const start = Date.now();
  while (element.art?.startsWith('data:') && Date.now() - start < 2000) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  return element;
};

describe('album-art caching', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    store.clear();
    vi.clearAllMocks();
  });

  it('refetches artist art when the cache holds a Cloudinary URL without an image', async () => {
    store.set('Empty Cache', `${ARTBASE},w_300,h_300,c_thumb,g_faces/`);
    fetchArt.fetchArtForArtist.mockResolvedValue(
      'https://images.example/artist.jpg',
    );

    const element = await mountArtist('Empty Cache');

    expect(fetchArt.fetchArtForArtist).toHaveBeenCalledOnce();
    expect(element.art).toBe(
      `${ARTBASE},w_236,h_236,c_thumb,g_faces/https://images.example/artist.jpg`,
    );
    expect(store.get('Empty Cache')).toBe(element.art);
  });

  it('ends the loading state when the art found is the one already shown', async () => {
    store.set('Shown', `${ARTBASE}/https://images.example/shown.jpg`);
    const element = document.createElement('album-art') as any;
    element.artist = 'Shown';
    element.dimension = 236;
    document.body.append(element);
    element.visible = 'true';
    await vi.waitFor(() => expect(element.art).toContain('shown.jpg'));
    element.loading = false;
    await element.updateComplete;

    // looked up again, as after a resize while out of view: same art
    await element.initArt();
    await element.updateComplete;

    expect(element.art).toContain('shown.jpg');
    expect(element.loading).toBe(false);
    expect(
      element.shadowRoot.querySelector('img').classList.contains('loading'),
    ).toBe(false);
  });

  it('shows the default art without requesting Cloudinary when nothing is found', async () => {
    fetchArt.fetchArtForArtist.mockRejectedValue(new AggregateError([]));

    const element = await mountArtist('Nobody');

    expect(element.isDefault).toBe(true);
    expect(element.art).not.toContain('res.cloudinary.com');
    expect(store.has('Nobody')).toBe(false);
  });

  it('shows the art it is given, a dropped image, without looking any up', async () => {
    const element = document.createElement('album-art') as any;
    element.noLazy = true;
    element.artist = 'Opeth';
    element.album = 'Damnation';
    element.src = 'blob:dropped-cover';
    document.body.append(element);
    await element.updateComplete;
    expect(element.art).toBe('blob:dropped-cover');
    expect(fetchArt.fetchArtForAlbum).not.toHaveBeenCalled();
    expect(fetchArt.fetchArtForArtist).not.toHaveBeenCalled();
  });

  it('keeps art from the server, as any other', async () => {
    fetchArt.fetchArtForArtist.mockResolvedValue(
      'https://music.example/data/cache/a.jpg',
    );
    const first = await mountArtist('On Server');
    const second = await mountArtist('On Server');
    expect(second.art).toBe(first.art);
    expect(fetchArt.fetchArtForArtist).toHaveBeenCalledOnce();
  });

  it('looks art up once when it is on the page twice', async () => {
    fetchArt.fetchArtForArtist.mockImplementation(async () => {
      await new Promise(resolve => setTimeout(resolve, 30));
      return 'https://images.example/twice.jpg';
    });
    const [a, b] = await Promise.all([
      mountArtist('Twice'),
      mountArtist('Twice'),
    ]);
    expect(a.art).toContain('twice.jpg');
    expect(b.art).toBe(a.art);
    expect(fetchArt.fetchArtForArtist).toHaveBeenCalledOnce();
  });

  it('does not ask again for a while when nobody has the art', async () => {
    fetchArt.fetchArtForArtist.mockRejectedValue(new AggregateError([]));
    await mountArtist('Unknown');
    const again = await mountArtist('Unknown');
    expect(again.isDefault).toBe(true);
    expect(fetchArt.fetchArtForArtist).toHaveBeenCalledOnce();
  });

  it('replaces art that does not load, and asks for it once', async () => {
    store.set('Moved', `${ARTBASE}/https://images.example/old.jpg`);
    const element = await mountArtist('Moved');
    expect(element.art).toContain('old.jpg');
    fetchArt.fetchArtForArtist.mockResolvedValue(
      'https://images.example/new.jpg',
    );
    const fail = async () => {
      element.shadowRoot.querySelector('img').dispatchEvent(new Event('error'));
      await new Promise(resolve => setTimeout(resolve, 20));
      await element.updateComplete;
    };
    await fail();
    expect(element.art).toContain('new.jpg');
    expect(element.isDefault).toBe(false);
    expect(store.get('remoteURL-Moved')).toBe('https://images.example/new.jpg');
    await fail();
    expect(element.isDefault).toBe(true);
    expect(fetchArt.fetchArtForArtist).toHaveBeenCalledOnce();
  });

  it('looks up the art on the page again when all art is cleared', async () => {
    fetchArt.fetchArtForArtist.mockResolvedValue(
      'https://images.example/before.jpg',
    );
    const element = await mountArtist('Cleared');
    expect(element.art).toContain('before.jpg');
    fetchArt.fetchArtForArtist.mockResolvedValue(
      'https://images.example/after.jpg',
    );
    await clearArt();
    await vi.waitFor(() => expect(element.art).toContain('after.jpg'));
  });

  it('keeps the art of two editions of an album apart', async () => {
    const artist = { key: 'ayreon' };
    noteEditions([
      { key: 'old', name: 'Equation', artist },
      { key: 'new', name: 'Equation', artist },
    ]);
    fetchArt.fetchArtForAlbum.mockImplementation(
      async ({ key }) => `https://images.example/${key}.jpg`,
    );
    const mount = async (key: string) => {
      const element = document.createElement('album-art') as any;
      Object.assign(element, {
        noLazy: true,
        artist: 'Ayreon',
        album: 'Equation',
        albumKey: key,
      });
      document.body.append(element);
      await vi.waitFor(() => expect(element.art).toContain('images.example'));
      return element.art;
    };
    expect(await mount('old')).toContain('/old.jpg');
    expect(await mount('new')).toContain('/new.jpg');
    // and from what is kept
    expect(await mount('old')).toContain('/old.jpg');
    expect(await mount('new')).toContain('/new.jpg');
    expect(fetchArt.fetchArtForAlbum).toHaveBeenCalledTimes(2);
    expect(store.get('remoteURL-Ayreon-Equation')).toContain('/old.jpg');
    noteEditions([]);
  });
});
