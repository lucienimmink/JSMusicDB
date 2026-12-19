// @vitest-environment happy-dom
import { LitElement } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecentTrack } from '../../utils/recently-played';

const state = vi.hoisted(() => ({
  source: { kind: 'lastfm', user: 'u' } as unknown,
  cached: undefined as RecentTrack[] | undefined,
  server: [] as RecentTrack[],
  fetches: 0,
  fail: false,
  gate: undefined as Promise<void> | undefined,
}));

vi.mock('../../utils/settings', () => ({
  DEFAULT_SETTINGS: { recentlyListenedLimit: '4' },
  RECENTLY_LISTENED_LIMIT: { min: 1, max: 10 },
  getSettingByName: async () => '4',
}));
vi.mock('../../utils/recently-played', async importOriginal => ({
  ...(await importOriginal<object>()),
  getRecentSource: async () => state.source,
  readCachedTracks: async () => state.cached,
  writeCachedTracks: async () => {},
  fetchRecentTracks: async () => {
    state.fetches++;
    await state.gate;
    if (state.fail) throw new Error('offline');
    return state.server;
  },
}));

const { RecentlyPlayedController } =
  await import('./recently-played-controller');

const now = () => Math.floor(Date.now() / 1000);
const listen = (title: string, ago = 600): RecentTrack => ({
  artist: 'Sirenia',
  title,
  album: 'Riddles',
  loved: false,
  listenedAt: now() - ago,
});

class Host extends LitElement {
  recent = new RecentlyPlayedController(this, {
    pollInterval: 60_000,
    scrobbleDelay: 10_000,
    staleAfter: 30_000,
  });
}
customElements.define('recent-host', Host);

const setVisibility = (value: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => value,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

const titles = (host: Host) => host.recent.tracks.map(t => t.title);

const mount = async () => {
  const host = new Host();
  document.body.append(host);
  await vi.advanceTimersByTimeAsync(0);
  return host;
};

describe('RecentlyPlayedController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility('visible');
    state.source = { kind: 'lastfm', user: 'u' };
    state.cached = undefined;
    state.server = [listen('From server')];
    state.fetches = 0;
    state.fail = false;
    state.gate = undefined;
  });
  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  const holdFetch = () => {
    let release!: () => void;
    state.gate = new Promise<void>(resolve => (release = resolve));
    return () => release();
  };

  it('shows the cached list while the fresh one loads', async () => {
    state.cached = [listen('From cache')];
    const release = holdFetch();
    const host = await mount();
    expect(titles(host)).toEqual(['From cache']);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(titles(host)).toEqual(['From server']);
  });

  it('shows placeholders when there is no cache yet', async () => {
    const release = holdFetch();
    const host = await mount();
    expect(host.recent.tracks).toHaveLength(4);
    expect(host.recent.tracks.every(t => t.dummy)).toBe(true);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(titles(host)).toEqual(['From server']);
  });

  it('shows nothing without a source and never fetches', async () => {
    state.source = undefined;
    const host = await mount();
    expect(host.recent.tracks).toEqual([]);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(state.fetches).toBe(0);
  });

  it('adds a scrobbled listen at once and confirms it later', async () => {
    const host = await mount();
    expect(state.fetches).toBe(1);

    host.recent.addListen(listen('Just scrobbled', 0));
    expect(titles(host)).toEqual(['Just scrobbled', 'From server']);

    state.server = [listen('Just scrobbled', 0), listen('From server')];
    await vi.advanceTimersByTimeAsync(10_000);
    expect(state.fetches).toBe(2);
    expect(titles(host)).toEqual(['Just scrobbled', 'From server']);
  });

  it('polls once a minute while visible', async () => {
    await mount();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(state.fetches).toBe(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(state.fetches).toBe(3);
  });

  it('stops polling while hidden and catches up when shown again', async () => {
    await mount();
    setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(state.fetches).toBe(1);

    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(0);
    expect(state.fetches).toBe(2);
  });

  it('does not re-fetch a list that is still fresh when shown again', async () => {
    await mount();
    setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(5_000);
    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(0);
    expect(state.fetches).toBe(1);
  });

  it('keeps the shown list when a refresh fails', async () => {
    const host = await mount();
    state.fail = true;
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await vi.advanceTimersByTimeAsync(60_000);
    expect(titles(host)).toEqual(['From server']);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('stops all work once disconnected', async () => {
    const host = await mount();
    host.remove();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(state.fetches).toBe(1);
  });
});
