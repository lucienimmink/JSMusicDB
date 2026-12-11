// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(
  () =>
    new Map<string, unknown>([
      ['jwt', 'access-token'],
      ['server', 'https://music.example'],
      ['sk', 'lastfm-session'],
    ]),
);
vi.mock('idb-keyval', () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => void store.set(key, value),
  del: async () => {},
  delMany: async () => {},
  setMany: async () => {},
  clear: async () => {},
  createStore: () => ({}),
}));

const waitFor = async (condition: () => boolean, timeout = 5000) => {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeout) throw new Error('Timed out');
    await new Promise(resolve => setTimeout(resolve, 10));
  }
};

describe('<lit-musicdb>', () => {
  let app: any;

  beforeAll(async () => {
    document.startViewTransition = ((
      options: StartViewTransitionOptions | ViewTransitionUpdateCallback,
    ) => {
      const update = typeof options === 'function' ? options : options.update;
      const updateCallbackDone = Promise.resolve(update?.());
      return {
        ready: updateCallbackDone,
        updateCallbackDone,
        finished: updateCallbackDone,
        skipTransition: () => {},
      };
    }) as unknown as Document['startViewTransition'];
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: {
        metadata: null,
        playbackState: 'none',
        setActionHandler: () => {},
        setPositionState: () => {},
      },
    });
    vi.stubGlobal('MediaMetadata', class {});
    vi.stubGlobal('requestIdleCallback', () => 0);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 404 })),
    );
    await import('./LitMusicdb');
    app = document.createElement('lit-musicdb');
    document.body.append(app);
    await waitFor(
      () => app.shadowRoot?.querySelectorAll('side-nav').length === 2,
    );
  }, 20000);

  afterAll(async () => {
    await import('./components/player/player');
    app.remove();
    vi.unstubAllGlobals();
  });

  const sideNavs = () => [...app.shadowRoot.querySelectorAll('side-nav')];

  it('renders and upgrades both side menus', async () => {
    const navs = sideNavs();
    await Promise.all(navs.map(nav => nav.updateComplete));

    expect(navs.map(nav => nav.full)).toEqual([false, true]);
    for (const nav of navs) {
      expect(nav.shadowRoot?.querySelector('ul')).toBeTruthy();
    }
  });

  it('opens the slide-out menu from the header menu button', async () => {
    const header = app.shadowRoot.querySelector('main-header');
    await header.updateComplete;

    header.shadowRoot.querySelector('button').click();

    const [, slideOut] = sideNavs();
    expect(slideOut.open).toBe(true);
  });

  it('shows the login when the session is reset', async () => {
    store.delete('jwt');
    app.session.changed('mp3stream');
    await app.updateComplete;

    await customElements.whenDefined('mp3stream-login');
    const login = app.shadowRoot.querySelector('mp3stream-login');
    await login.updateComplete;
    expect(login.shadowRoot).toBeTruthy();
    expect(sideNavs()).toHaveLength(0);
  });

  it('loads the collection after signing in again, without a reload', async () => {
    const refreshed = vi.fn();
    app.library.on('refresh', refreshed);
    store.set('jwt', 'new-access-token');
    app.session.changed('mp3stream');

    await waitFor(() => !app.shadowRoot.querySelector('mp3stream-login'));
    await waitFor(() => refreshed.mock.calls.length > 0);
    expect(app.loading).toBe(false);
  });
});
