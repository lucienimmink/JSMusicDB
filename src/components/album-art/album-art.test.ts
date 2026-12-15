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
});
