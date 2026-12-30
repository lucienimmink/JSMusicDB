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

/** The service worker's messages, as Workbox's broadcast update sends them. */
const serviceWorker = new EventTarget();
const broadcastUpdate = (updatedURL: string) =>
  serviceWorker.dispatchEvent(
    new MessageEvent('message', {
      data: { meta: 'workbox-broadcast-update', payload: { updatedURL } },
    }),
  );

describe('<lit-musicdb>', () => {
  let app: any;
  let navigation: import('./test/fake-navigation').FakeNavigation;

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
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: serviceWorker,
    });
    vi.stubGlobal('MediaMetadata', class {});
    vi.stubGlobal('requestIdleCallback', () => 0);
    const { stubNavigation } = await import('./test/fake-navigation');
    navigation = stubNavigation();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).endsWith('/data/node-music.v2.json')
          ? Response.json({ version: 2, artists: {}, albums: {} })
          : new Response('{}', { status: 404 }),
      ),
    );
    await import('./LitMusicdb');
    app = document.createElement('lit-musicdb');
    document.body.append(app);
    await waitFor(() => !!app.shadowRoot?.querySelector('view-switcher[bar]'));
  }, 20000);

  afterAll(async () => {
    await import('./components/player/player');
    app.remove();
    vi.unstubAllGlobals();
  });

  const bar = () => app.shadowRoot.querySelector('view-switcher[bar]');

  it('renders the view switcher bar', async () => {
    await bar().updateComplete;
    expect(bar().shadowRoot?.querySelectorAll('a')).toHaveLength(5);
  });

  it('in a folder, keeps to its own addresses', async () => {
    vi.stubEnv('BASE_URL', '/app/');
    try {
      await navigation.navigate('/app/albums').finished;
      expect(app.route).toBe('/albums');

      // a plugin's own link, without the folder
      void navigation.navigate('/artists');
      await waitFor(() => app.route === '/artists');
      expect(location.pathname).toBe('/app/artists');

      // the website's pages are not the app's
      await navigation.navigate('/').finished;
      await navigation.navigate('/cast/').finished;
      expect(app.route).toBe('/artists');
      expect(location.pathname).toBe('/cast/');
    } finally {
      vi.unstubAllEnvs();
      history.replaceState({}, '', '/');
      await app._changeUrl('/');
    }
  });

  it('redirects the old addresses into their views', async () => {
    for (const [from, to] of [
      ['/letters', '/artists'],
      ['/years', '/albums/by-year'],
    ]) {
      history.replaceState({}, '', from);
      await app._changeUrl(from);
      expect(location.pathname).toBe(to);
      expect(app.route).toBe(to);
    }
  });

  it('opens artists and albums in the column browser while it is on', async () => {
    app.browseColumns = true;
    history.pushState({}, '', '/letter/C/artist/CURE/album/DISINTEGRATION');
    await app._changeUrl('/letter/C/artist/CURE/album/DISINTEGRATION');
    expect(location.pathname).toBe('/browse/CURE/DISINTEGRATION');
    expect(app.route).toBe('/browse/CURE/DISINTEGRATION');
    expect(app.browseLink).toBe('/browse/CURE/DISINTEGRATION');

    // its tab goes back to the same address, but is not a link to the album
    await app._changeUrl('/');
    await app._changeUrl('/browse/CURE/DISINTEGRATION');
    expect(app.browseLink).toBe('');

    // a window too narrow for the columns keeps the pages
    const matchMedia = vi
      .spyOn(window, 'matchMedia')
      .mockReturnValue({ matches: false } as MediaQueryList);
    history.pushState({}, '', '/letter/C/artist/CURE');
    await app._changeUrl('/letter/C/artist/CURE');
    expect(app.route).toBe('/letter/C/artist/CURE');
    matchMedia.mockRestore();
    app.browseColumns = false;
  });

  it('shows the page of a navigation in place, but leaves reloads alone', async () => {
    navigation.navigate('/artists');
    await waitFor(() => app.route === '/artists');

    const intercept = vi.fn();
    const outside = (fields: object) =>
      Object.assign(new Event('navigate'), {
        canIntercept: true,
        hashChange: false,
        downloadRequest: null,
        formData: null,
        navigationType: 'push',
        destination: { url: location.href },
        intercept,
        ...fields,
      });
    navigation.dispatchEvent(outside({ navigationType: 'reload' }));
    navigation.dispatchEvent(outside({ downloadRequest: 'cover.jpg' }));
    navigation.dispatchEvent(
      outside({ destination: { url: 'https://elsewhere.example/' } }),
    );
    expect(intercept).not.toHaveBeenCalled();
  });

  it('takes the player away when it closes, unless it plays again', async () => {
    const shown = () => !!app.shadowRoot.querySelector('lit-player');
    app.player._setActive(true);
    await app.updateComplete;
    expect(shown()).toBe(true);
    const start = vi.spyOn(document, 'startViewTransition');
    app.player._setActive(false);
    await waitFor(() => !shown());
    expect(start.mock.calls.at(-1)?.[0]).toMatchObject({
      types: ['player-closes'],
    });

    // stopped for another playlist, which plays at once
    app.player._setActive(true);
    await app.updateComplete;
    let update: any;
    start.mockImplementationOnce((options: any) => {
      update = options.update;
      const done = Promise.resolve();
      return { ready: done, updateCallbackDone: done, finished: done } as any;
    });
    app.player._setActive(false);
    app.player._setActive(true);
    await update();
    expect(shown()).toBe(true);
    start.mockRestore();
    app.player._setActive(false);
    await waitFor(() => !shown());
  });

  it('tells the styles whether the player grows into a panel', async () => {
    const panel = () => app.hasAttribute('small-art');
    const page = { hasPanel: true };
    const find = app.shadowRoot.querySelector.bind(app.shadowRoot);
    const spy = vi
      .spyOn(app.shadowRoot, 'querySelector')
      .mockImplementation(((selector: string) =>
        selector === 'now-playing'
          ? { ...page, artShown: async () => {} }
          : find(selector)) as any);
    await app._changeUrl('/playing');
    await waitFor(panel);
    // the setting changed meanwhile
    page.hasPanel = false;
    await app._changeUrl('/albums');
    await waitFor(() => !panel());
    spy.mockRestore();
  });

  it('marks the view a page was pushed onto', async () => {
    await app._changeUrl('/albums');
    await app.updateComplete;
    expect(bar().view).toBe('albums');
    expect(bar().top).toBe(true);

    await app._changeUrl('/letter/C/artist/CURE');
    await app.updateComplete;
    expect(bar().view).toBe('albums');
    expect(bar().top).toBe(false);

    await app._changeUrl('/artists');
    await app.updateComplete;
    expect(bar().view).toBe('artists');
    expect(bar().routes.albums).toBe('/albums');
  });

  const dialogOf = async (tag: string) => {
    await waitFor(() => !!app.shadowRoot.querySelector(tag)?.shadowRoot);
    const host = app.shadowRoot.querySelector(tag);
    await host.updateComplete;
    return host.shadowRoot.querySelector('dialog') as HTMLDialogElement;
  };

  it('opens the preferences dialog over Home from an old address', async () => {
    history.replaceState({}, '', '/settings/library');
    await app._changeUrl('/settings/library');
    const dialog = await dialogOf('preferences-dialog');
    await waitFor(() => dialog.open);

    expect(location.pathname).toBe('/');
    expect(app.route).toBe('/');
    const selected = dialog.querySelector('[role=tab][aria-selected=true]');
    expect(selected?.textContent).toContain('Library');
    expect(
      dialog.querySelector('[role=tabpanel] collection-preferences'),
    ).not.toBeNull();
    dialog.close();
  });

  it('shows a sub-page in the header of Preferences, with a way back', async () => {
    const { SubpageEvent } =
      await import('./components/settings/subpage-event');
    await app._changeUrl('/settings/library');
    const dialog = await dialogOf('preferences-dialog');
    await waitFor(() => dialog.open);
    const root = dialog.getRootNode() as ShadowRoot;
    const host = root.host as HTMLElement & { updateComplete: Promise<void> };
    const part = dialog.querySelector('.preferences-page')!
      .firstElementChild as HTMLElement;
    const back = vi.fn();
    const close = vi.fn();

    part.setAttribute('subpage', '');
    part.dispatchEvent(
      new SubpageEvent({ title: 'Naming scheme', depth: 1, back, close }),
    );
    await host.updateComplete;
    expect(dialog.querySelector('.dialog-title')?.textContent).toContain(
      'Naming scheme',
    );
    const button = dialog.querySelector<HTMLButtonElement>('.back-button')!;
    await waitFor(() => root.activeElement === button);
    button.click();
    expect(back).toHaveBeenCalledOnce();

    // it opens again at the tab
    dialog.close();
    await host.updateComplete;
    await (host as unknown as { show: () => Promise<void> }).show();
    expect(close).toHaveBeenCalledOnce();
    await host.updateComplete;
    expect(dialog.querySelector('.back-button')).toBeNull();
    expect(dialog.querySelector('.dialog-title')?.textContent).toContain(
      'Preferences',
    );
    part.removeAttribute('subpage');
    dialog.close();
  });

  it('opens each dialog the navigation service asks for', async () => {
    app.navigation.openDialog('preferences', 'playback');
    const preferences = await dialogOf('preferences-dialog');
    await waitFor(
      () =>
        !!preferences
          .querySelector('[role=tab][aria-selected=true]')
          ?.textContent?.includes('Playback'),
    );
    await waitFor(() => preferences.open);
    expect(preferences.open).toBe(true);

    // the arrow keys move between pages
    preferences
      .querySelector('[role=tablist]')!
      .dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      );
    await waitFor(
      () =>
        !!preferences
          .querySelector('[role=tab][aria-selected=true]')
          ?.textContent?.includes('Appearance'),
    );
    preferences.close();

    app.navigation.openDialog('about');
    const about = await dialogOf('about-dialog');
    await waitFor(() => about.open);
    expect(about.textContent).toContain('JSMusicDB');
    about.close();

    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: '?', ctrlKey: true }),
    );
    const shortcuts = await dialogOf('shortcuts-dialog');
    await waitFor(() => shortcuts.open);
    expect(shortcuts.textContent).toContain('Keyboard Shortcuts');
    shortcuts.close();
  });

  it('shows the login when the session is reset', async () => {
    store.delete('jwt');
    app.session.changed('mp3stream');
    await app.updateComplete;

    await customElements.whenDefined('mp3stream-login');
    const login = app.shadowRoot.querySelector('mp3stream-login');
    await login.updateComplete;
    expect(login.shadowRoot).toBeTruthy();
    expect(bar()).toBeNull();
  });

  it('reloads the collection when the service worker has a new one', async () => {
    const refreshed = vi.fn();
    app.library.on('refresh', refreshed);
    const fetch = vi.mocked(globalThis.fetch);
    const collectionFetches = () =>
      fetch.mock.calls.filter(([input]) =>
        String(input).endsWith('/data/node-music.v2.json'),
      ).length;
    const before = collectionFetches();

    broadcastUpdate('https://music.example/data/node-music.json');
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(refreshed).not.toHaveBeenCalled();

    broadcastUpdate('https://music.example/data/node-music.v2.json');
    await waitFor(() => refreshed.mock.calls.length > 0);
    expect(collectionFetches()).toBe(before + 1);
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
