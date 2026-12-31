// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  listenbrainzToken: '',
  listens: 1,
  cache: new Map<string, unknown>(),
}));

vi.mock('../../utils/settings', () => ({
  DEFAULT_SETTINGS: { recentlyListenedLimit: 7 },
  RECENTLY_LISTENED_LIMIT: { min: 1, max: 10 },
  getSettingByName: async (name: string) =>
    name === 'recentlyListenedLimit'
      ? '4'
      : name === 'listenbrainzToken'
        ? state.listenbrainzToken
        : undefined,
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

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

const mount = async () => {
  const home = new HomeNav();
  document.body.append(home);
  await home.updateComplete;
  await flush();
  return home;
};
describe('<home-nav> recently listened', () => {
  beforeEach(() => {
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
