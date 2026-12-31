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

const images = vi.hoisted(() => ({
  loadImage: vi.fn(async (url: string): Promise<string> =>
    url ? 'loaded' : 'failed',
  ),
  forgetLoaded: () => {},
  anySize: new Map<string, string>(),
}));
vi.mock('./load-image', () => images);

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
      `${ARTBASE},w_400,h_400,c_thumb,g_faces/https://images.example/artist.jpg`,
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

    const reported = vi.spyOn(console, 'error').mockImplementation(() => {});

    const element = await mountArtist('Nobody');

    expect(reported).not.toHaveBeenCalled();
    reported.mockRestore();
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

  it('asks again, each time it comes into view, for art nobody had', async () => {
    fetchArt.fetchArtForArtist.mockRejectedValue(new AggregateError([]));
    await mountArtist('Unknown');
    fetchArt.fetchArtForArtist.mockResolvedValue(
      'https://images.example/by-now.jpg',
    );
    const again = await mountArtist('Unknown');
    expect(again.art).toContain('by-now.jpg');
    expect(again.isDefault).toBe(false);
  });

  const mountLazy = async (artist: string) => {
    const element = document.createElement('album-art') as any;
    element.artist = artist;
    document.body.append(element);
    element.visible = 'true';
    await element.updateComplete;
    return element;
  };
  const spinner = (element: any) =>
    element.shadowRoot.querySelector('loading-indicator');

  it('shows a spinner until the image has loaded', async () => {
    store.set('Slow', `${ARTBASE}/https://images.example/slow.jpg`);
    const slow = Promise.withResolvers<string>();
    images.loadImage.mockReturnValueOnce(slow.promise);
    const element = await mountLazy('Slow');
    await vi.waitFor(() => expect(spinner(element)).not.toBeNull());
    await vi.waitFor(() => expect(images.loadImage).toHaveBeenCalled());
    expect(element.shadowRoot.querySelector('img').src).toContain('data:');
    slow.resolve('loaded');
    await vi.waitFor(() => expect(spinner(element)).toBeNull());
    expect(element.shadowRoot.querySelector('img').src).toContain('slow.jpg');
  });

  it('shows the size it has until its own has loaded', async () => {
    store.set('Sizes', `${ARTBASE}/https://images.example/sizes.jpg`);
    await mountArtist('Sizes');
    const own = Promise.withResolvers<string>();
    images.loadImage.mockReturnValueOnce(own.promise);
    const large = document.createElement('album-art') as any;
    Object.assign(large, { artist: 'Sizes', noLazy: true, dimension: 500 });
    document.body.append(large);
    const src = () => large.shadowRoot.querySelector('img').src;
    await large.updateComplete;
    expect(src()).toContain('w_400');
    await vi.waitFor(() => expect(large.art).toContain('w_600'));
    expect(spinner(large)).toBeNull();
    own.resolve('loaded');
    await vi.waitFor(() => expect(src()).toContain('w_600'));
  });

  it('stops asking when it leaves the view, and asks anew when back', async () => {
    let signal!: AbortSignal;
    fetchArt.fetchArtForArtist.mockImplementationOnce((_artist, _id, how) => {
      signal = how.signal;
      return new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason)),
      );
    });
    const element = await mountLazy('Passing');
    await vi.waitFor(() => expect(signal).toBeDefined());
    element.visible = 'false';
    await vi.waitFor(() => expect(signal.aborted).toBe(true));
    expect(element.loading).toBe(false);
    expect(element.isDefault).toBe(false);

    fetchArt.fetchArtForArtist.mockResolvedValue(
      'https://images.example/passing.jpg',
    );
    element.visible = 'true';
    await vi.waitFor(() => expect(element.art).toContain('passing.jpg'));
  });

  it('keeps a lookup going while other art on the page waits for it', async () => {
    const found = Promise.withResolvers<string>();
    let signal!: AbortSignal;
    fetchArt.fetchArtForArtist.mockImplementationOnce((_artist, _id, how) => {
      signal = how.signal;
      return found.promise;
    });
    const a = await mountLazy('Shared');
    const b = await mountLazy('Shared');
    await vi.waitFor(() => expect(signal).toBeDefined());
    await new Promise(resolve => setTimeout(resolve, 10));
    a.remove();
    expect(signal.aborted).toBe(false);
    found.resolve('https://images.example/shared.jpg');
    await vi.waitFor(() => expect(b.art).toContain('shared.jpg'));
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
    await fail();
    expect(element.isDefault).toBe(true);
    expect(fetchArt.fetchArtForArtist).toHaveBeenCalledOnce();
  });

  it('shows the art from where it was found when Cloudinary fails', async () => {
    const found = 'https://music.example/data/cache/slow.jpg';
    images.loadImage.mockResolvedValueOnce('failed');
    fetchArt.fetchArtForArtist.mockResolvedValue(found);
    const element = await mountArtist('Slow source');
    await vi.waitFor(() => expect(element.source).toBe(found));
    expect(element.art).toBe(found);
    expect(element.isDefault).toBe(false);
    expect(fetchArt.fetchArtForArtist).toHaveBeenCalledOnce();
    // Cloudinary is asked again the next time
    expect(store.get('Slow source')).toContain(ARTBASE);
  });

  it("takes Cloudinary's image once it answers, while the art stays in view", async () => {
    const found = 'https://music.example/data/cache/later.jpg';
    let up = false;
    images.loadImage.mockImplementation(async (url: string) =>
      url === found || up ? 'loaded' : 'failed',
    );
    fetchArt.fetchArtForArtist.mockResolvedValue(found);
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      const element = document.createElement('album-art') as any;
      Object.assign(element, { artist: 'Later', noLazy: true });
      document.body.append(element);
      const settle = async () => {
        for (let i = 0; i < 50; i++) await Promise.resolve();
      };
      await settle();
      expect(element.source).toBe(found);
      await vi.advanceTimersByTimeAsync(60_000);
      await settle();
      expect(element.source).toBe(found);
      expect(element.loading).toBe(false);
      up = true;
      await vi.advanceTimersByTimeAsync(60_000);
      await settle();
      expect(element.source).toContain(ARTBASE);
      expect(element.art).toBe(element.source);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['refused', true],
    ['failed', false],
  ])('shows other art for an image that is %s', async (outcome, kept) => {
    const large = 'https://music.example/data/cache/large.png';
    const name = `Large ${outcome}`;
    images.loadImage.mockImplementation(async (url: string) =>
      url.includes('large.png') ? outcome : 'loaded',
    );
    fetchArt.fetchArtForArtist.mockImplementation(async (_artist, _id, how) =>
      how.avoid === large ? 'https://images.example/other.jpg' : large,
    );
    const element = await mountArtist(name);
    await vi.waitFor(() => expect(element.art).toContain('other.jpg'));
    await vi.waitFor(() => expect(element.source).toContain('other.jpg'));
    expect(element.isDefault).toBe(false);
    expect(store.get(`remoteURL-${name}`)).toBe(
      kept ? 'https://images.example/other.jpg' : large,
    );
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
