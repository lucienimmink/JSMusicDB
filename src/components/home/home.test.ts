// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  feed: 'https://feed.example/rss',
  listenbrainzToken: '',
  listens: 1,
  cache: new Map<string, unknown>(),
  responses: [] as Array<{
    resolve: (xml: string) => void;
    reject: (error: Error) => void;
  }>,
}));

vi.mock('../../utils/settings', () => ({
  DEFAULT_SETTINGS: { recentlyListenedLimit: 7 },
  RECENTLY_LISTENED_LIMIT: { min: 1, max: 10 },
  getSettingByName: async (name: string) =>
    name === 'feed'
      ? state.feed
      : name === 'recentlyListenedLimit'
        ? '4'
        : name === 'listenbrainzToken'
          ? state.listenbrainzToken
          : undefined,
}));
vi.mock('../../utils/node-mp3stream', () => ({
  getJwt: async () => 'jwt',
  getServer: async () => 'https://music.example',
  getRSSFeed: () =>
    new Promise<string>((resolve, reject) =>
      state.responses.push({ resolve, reject }),
    ),
}));
vi.mock('../../utils/lastfm', () => ({
  getLastFMUserName: async () => 'mdb-skipped',
  getRecentlyListened: async () => ({ recenttracks: { track: [] } }),
}));
vi.mock('../../utils/listenbrainz', () => ({
  getRecentListens: async (_token: string, count: number) =>
    Array.from({ length: Math.min(state.listens, count) }, (_, i) => ({
      listened_at: Math.floor(Date.now() / 1000) - 600 * (i + 1),
      track_metadata: {
        artist_name: 'Sirenia',
        track_name: `Addiction No. ${i + 1}`,
        release_name: 'Riddles, Ruins & Revelations',
      },
    })),
}));
vi.mock('idb-keyval', () => ({
  get: async (key: string) => state.cache.get(key),
  set: async (key: string, value: unknown) => void state.cache.set(key, value),
}));
vi.mock('../musicdb', () => ({
  default: Promise.resolve({
    getLatestAdditions: () => [],
    getArtistByName: (name: string) =>
      name === 'Sirenia' ? { escapedName: 'sirenia' } : undefined,
  }),
}));
vi.mock('../album/album-in-grid', () => ({}));
vi.mock('../album-art/album-art', () => ({}));

const { HomeNav } = await import('./home');
const { ContextProvider } = await import('@lit/context');
const { settingsContext } = await import('../../services/contexts');
const { SettingsService } = await import('../../services/settings-service');

const rss = (...titles: string[]) =>
  `<rss><channel>${titles
    .map(
      t =>
        `<item><title>${t}</title><link>https://example.org/${t.length}</link></item>`,
    )
    .join('')}</channel></rss>`;

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

const mount = async () => {
  const home = new HomeNav();
  document.body.append(home);
  await home.updateComplete;
  await flush();
  return home;
};
const releaseLinks = (home: InstanceType<typeof HomeNav>) =>
  [...home.shadowRoot!.querySelectorAll('ol a')].map(a =>
    a.textContent?.trim(),
  );

describe('<home-nav> release feed', () => {
  let feeds = 0;
  beforeEach(() => {
    // one of its own: a feed that was read is kept for an hour
    state.feed = `https://feed.example/rss/${++feeds}`;
    state.responses = [];
  });
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('renders the releases as soon as the feed has loaded', async () => {
    const home = await mount();
    state.responses[0].resolve(rss('Sirenia - Riddles', 'Unknown - Album'));
    await flush();
    await home.updateComplete;
    expect(releaseLinks(home)).toHaveLength(1);
    expect(releaseLinks(home)[0]).toContain('Riddles');
  });

  it('removes the releases when the feed is cleared', async () => {
    const home = await mount();
    state.responses[0].resolve(rss('Sirenia - Riddles'));
    await flush();
    state.feed = '';
    await home._updateFeed({ setting: 'feed' } as never);
    await home.updateComplete;
    expect(releaseLinks(home)).toHaveLength(0);
  });

  it('logs a failing feed and shows no releases', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const home = await mount();
    state.responses[0].reject(new Error('HTTP 502'));
    await flush();
    await home.updateComplete;
    expect(releaseLinks(home)).toHaveLength(0);
    expect(error).toHaveBeenCalledWith(
      'Unable to load the release feed:',
      expect.any(Error),
    );
  });

  it('ignores a slower, older response', async () => {
    const home = await mount();
    state.feed = 'https://feed.example/another';
    const update = home._updateFeed({ setting: 'feed' } as never);
    await flush();
    state.responses[1].resolve(rss('Sirenia - Newer'));
    await update;
    state.responses[0].resolve(rss('Sirenia - Older'));
    await flush();
    await home.updateComplete;
    expect(releaseLinks(home)).toHaveLength(1);
    expect(releaseLinks(home)[0]).toContain('Newer');
  });
});

describe('<home-nav> recently listened', () => {
  beforeEach(() => {
    state.feed = '';
    state.responses = [];
    state.cache.clear();
  });
  afterEach(() => {
    document.body.innerHTML = '';
    state.listenbrainzToken = '';
    state.listens = 1;
  });

  const rows = (home: InstanceType<typeof HomeNav>) =>
    [
      ...home.shadowRoot!.querySelectorAll('li:not(.dummy, [hidden]) .details'),
    ].map(row => row.textContent?.replace(/\s+/g, ' ').trim());

  it('shows nothing without Last.fm or ListenBrainz', async () => {
    const home = await mount();
    await flush();
    await home.updateComplete;
    expect(rows(home)).toEqual([]);
  });

  it('shows ListenBrainz listens when Last.fm is not linked', async () => {
    state.listenbrainzToken = 'lb-token';
    const home = await mount();
    await flush();
    await home.updateComplete;
    expect(rows(home)).toEqual([
      'Sirenia • Addiction No. 1 Riddles, Ruins & Revelations',
    ]);
  });

  it('shows more or fewer tracks as soon as the setting changes', async () => {
    state.listenbrainzToken = 'lb-token';
    state.listens = 20;
    const settings = new SettingsService();
    new ContextProvider(document.body, {
      context: settingsContext,
      initialValue: settings,
    });
    const home = await mount();
    await flush();
    await home.updateComplete;
    expect(rows(home)).toHaveLength(4);
    for (const value of ['10', '2']) {
      settings.notifyChange({ setting: 'recentlyListenedLimit', value });
      await home.updateComplete;
      expect(rows(home)).toHaveLength(Number(value));
    }
  });
});
