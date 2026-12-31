import { beforeEach, describe, expect, it, vi } from 'vitest';

// what the header of an album has in it draws itself elsewhere
vi.mock('../album-art/album-art', () => ({}));
vi.mock('../album/album-art-overlay', () => ({}));
vi.mock('@lit-labs/virtualizer', () => ({}));
vi.mock('idb-keyval', () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(),
  del: vi.fn(),
}));
vi.mock('../musicdb', () => ({
  default: Promise.resolve({ sortedLetters: [] }),
}));
const player = vi.hoisted(() => ({
  getCurrentPlaylist: vi.fn(),
  getNewPlaylistForRandom: vi.fn(),
  getNewPlaylistForRadioPref: vi.fn(),
}));
vi.mock('../../utils/player', async original => ({
  ...(await original<object>()),
  ...player,
}));

import type { Playlist } from '../../utils/player';
import { LetterNav } from './playlists';

const playlist = (name: string): Playlist => ({
  name,
  tracks: [],
  type: 'random',
});

describe('switching playlists while one is being made', () => {
  let nav: LetterNav;
  let random: PromiseWithResolvers<Playlist>;
  const randomSignal = () =>
    player.getNewPlaylistForRandom.mock.calls[0][1] as AbortSignal;

  beforeEach(() => {
    vi.clearAllMocks();
    random = Promise.withResolvers<Playlist>();
    player.getNewPlaylistForRandom.mockReturnValue(random.promise);
    nav = new LetterNav();
    nav._doSwitchPlaylist('random');
  });

  it('cancels the first and keeps the one chosen after it', async () => {
    const radio = Promise.withResolvers<Playlist>();
    player.getNewPlaylistForRadioPref.mockReturnValue(radio.promise);
    expect(randomSignal().aborted).toBe(false);

    nav._doSwitchPlaylist('pref-radio');
    expect(randomSignal().aborted).toBe(true);

    // the cancelled one settles first: the page still waits for the other
    random.resolve(playlist('random'));
    await random.promise;
    await Promise.resolve();
    expect(nav.playlist).toBeNull();
    expect(nav.loading).toBe(true);

    radio.resolve(playlist('radio'));
    await vi.waitFor(() => expect(nav.playlist?.name).toBe('radio'));
    expect(nav.loading).toBe(false);
  });

  it('stops loading when it shows the current playlist instead', async () => {
    nav.current = playlist('current');

    nav._doSwitchPlaylist('current');

    expect(randomSignal().aborted).toBe(true);
    expect(nav.loading).toBe(false);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    random.reject(randomSignal().reason);
    await random.promise.catch(() => {});
    await Promise.resolve();
    expect(nav.playlist?.name).toBe('current');
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it('cancels when the page goes away', () => {
    nav.disconnectedCallback();
    expect(randomSignal().aborted).toBe(true);
  });
});

it('shows the tracks added to a dropped playlist, which stays one object', async () => {
  const nav = new LetterNav();
  const dropped = playlist('dropped');
  player.getCurrentPlaylist.mockResolvedValue(dropped);
  await nav._loadedPlaylist();
  const update = vi.spyOn(nav, 'requestUpdate');

  await nav._loadedPlaylist();
  expect(update).toHaveBeenCalled();
});

describe("a plugin's playlist source", () => {
  it('is chosen by its key, without a playlist of its own', () => {
    const nav = new LetterNav();
    nav.playlist = playlist('random');
    nav._doSwitchPlaylist('paster.paste');
    expect(nav.source).toBe('paster.paste');
    expect(nav.playlist).toBeNull();
    nav._doSwitchPlaylist('current');
    expect(nav.source).toBe('');
  });
});

it('shows the chosen playlist and the list of them in one go', async () => {
  const nav = new LetterNav();
  player.getCurrentPlaylist.mockResolvedValue(playlist('current'));
  nav.playlistId = 'current';
  const seen: unknown[] = [];
  const choose = nav._doSwitchPlaylist.bind(nav);
  nav._doSwitchPlaylist = id => {
    seen.push(nav.ready, nav.current?.name);
    choose(id);
  };
  (nav as any).willUpdate(new Map([['playlistId', '']]));
  expect(nav.ready).toBe(false);
  await (nav as any).choosing;
  expect(seen).toEqual([false, 'current']);
  expect(nav.ready).toBe(true);
  expect(nav.playlist?.name).toBe('current');
});
