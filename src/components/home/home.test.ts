// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  feed: 'https://feed.example/rss',
  responses: [] as Array<{
    resolve: (xml: string) => void;
    reject: (error: Error) => void;
  }>,
}));

vi.mock('../../utils/settings', () => ({
  DEFAULT_SETTINGS: { recentlyListenedLimit: 7 },
  getSettingByName: async (name: string) =>
    name === 'feed'
      ? state.feed
      : name === 'recentlyListenedLimit'
        ? 7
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
vi.mock('../../utils/musicdb', () => ({
  DUMMY_TRACK: {},
  getRecentlyPlayed: async () => [],
  setRecentlyPlayed: async () => {},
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
  beforeEach(() => {
    state.feed = 'https://feed.example/rss';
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
