// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { followedMusic } from '../../utils/followed-music';
import { PlayerService } from '../../services/player-service';

const stored = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => stored.get(key),
  set: async (key: string, value: unknown) => void stored.set(key, value),
  del: async (key: string) => void stored.delete(key),
  createStore: () => ({}),
}));
vi.mock('../album-art/album-art', () => ({}));
vi.mock('../../utils/lastfm', async importOriginal => ({
  ...(await importOriginal<typeof import('../../utils/lastfm')>()),
  getTrackInfo: async () => undefined,
  getLastFMUserName: async () => undefined,
}));
const tracks = vi.hoisted(
  () =>
    new Map(
      ['t1', 't2', 't3', 't4'].map(id => [
        id,
        { id, title: id, credit: 'x', duration: 200_000, album: { name: 'A' } },
      ]),
    ),
);
vi.mock('../musicdb', () => ({
  default: Promise.resolve({
    findTrackById: async (id: string) => tracks.get(id),
  }),
}));
vi.stubGlobal('MediaMetadata', class {});
Object.defineProperty(navigator, 'mediaSession', {
  configurable: true,
  value: { setPositionState: () => {}, setActionHandler: () => {} },
});

await import('./follow-player');
const {
  appendToCurrentPlaylist,
  getCurrentPlaylist,
  setCurrentPlaylist,
  setCurrentTime,
} = await import('../../utils/player');

/** A follow player, on a device that plays t1, of a queue with a track unknown here. */
const following = async () => {
  const element = document.createElement('lit-follow-player') as any;
  const follow = {
    followed: { id: 'd', name: 'Desktop' } as object | undefined,
    state: {
      transport: 'playing',
      trackId: 't1',
      revision: 'r1',
      index: 0,
    } as object,
    queue: { revision: 'r1', name: 'Mix', trackIds: ['t1', 'gone', 't2'] },
    isPlaying: true,
    positionMs: 5000,
    canAppend: true,
    send: vi.fn<(command: object) => Promise<void>>(async () => {}),
    stop: vi.fn(() => element._end()),
  };
  const playback = new PlayerService();
  const updates = vi.fn();
  playback.on('track-update', updates);
  for (const [name, value] of Object.entries({
    follow,
    playback,
    navigation: undefined,
    targets: undefined,
  }))
    Object.defineProperty(element, name, { value: { value } });
  Object.defineProperty(element, 'silence', {
    value: { play: vi.fn(), pause: vi.fn(), dispose: vi.fn() },
  });
  element._start();
  await vi.waitFor(() => expect(element.track).toBeTruthy());
  return { element, follow, playback, updates };
};

describe('FollowPlayer', () => {
  afterEach(() => {
    followedMusic()?.leave();
    stored.clear();
  });

  it('shows what plays there as the current playlist, and keeps its own', async () => {
    stored.set('current-playlist', { name: 'Own', tracks: [] });
    stored.set('current-time', 42);
    const { playback, element } = await following();
    expect((await getCurrentPlaylist())?.name).toBe('Mix');
    expect(playback.currentTrack).toMatchObject({
      id: 't1',
      isPlaying: true,
      position: 5000,
    });
    await setCurrentTime(0);
    element._end();
    expect((await getCurrentPlaylist())?.name).toBe('Own');
    expect(stored.get('current-time')).toBe(42);
    expect(playback.currentTrack?.isPlaying).toBe(false);
  });

  it('presses explicit buttons there', async () => {
    const { playback, follow } = await following();
    playback.togglePlayPause();
    playback.next();
    playback.setPosition(12.3);
    playback.toggleShuffle();
    expect(follow.send.mock.calls.map(([command]) => command)).toEqual([
      { type: 'pause' },
      { type: 'next' },
      { type: 'seek', positionMs: 12_300 },
      { type: 'shuffle', shuffled: true },
    ]);
  });

  it('jumps to a track of the queue, by its place there', async () => {
    const { playback, follow } = await following();
    const playlist = (await getCurrentPlaylist())!;
    expect(playlist.tracks.map(({ id }) => id)).toEqual(['t1', 't2']);
    await setCurrentPlaylist({ ...playlist, index: 1 });
    playback.startCurrentPlaylist();
    expect(follow.send).toHaveBeenCalledWith({
      type: 'jump',
      revision: 'r1',
      index: 2,
    });
  });

  it('starts other music there, not here', async () => {
    const { playback, follow } = await following();
    await setCurrentPlaylist({
      name: 'Album',
      type: 'album',
      tracks: [tracks.get('t3'), tracks.get('t4')] as never,
      index: 1,
    });
    playback.startCurrentPlaylist();
    expect(follow.send).toHaveBeenCalledWith({
      type: 'start',
      playlist: { name: 'Album', trackIds: ['t3', 't4'], index: 1 },
    });
    expect(stored.has('current-playlist')).toBe(false);
  });

  it('adds to the playlist there, and keeps its own as it is', async () => {
    stored.set('current-playlist', { name: 'Own', tracks: [] });
    const { follow } = await following();
    const added = [tracks.get('t3'), tracks.get('t4')] as never[];
    expect(await appendToCurrentPlaylist(added)).toBe('Desktop');
    expect(follow.send).toHaveBeenCalledWith({
      type: 'append',
      trackIds: ['t3', 't4'],
    });
    expect(stored.get('current-playlist')).toMatchObject({ tracks: [] });

    vi.spyOn(console, 'warn').mockImplementation(() => {});
    follow.send.mockRejectedValueOnce({ code: 'MEDIA_NOT_FOUND' });
    await expect(appendToCurrentPlaylist(added)).rejects.toThrow(
      "Desktop doesn't have this music",
    );
    follow.canAppend = false;
    follow.send.mockClear();
    await expect(appendToCurrentPlaylist(added)).rejects.toThrow('update');
    expect(follow.send).not.toHaveBeenCalled();
  });

  it('stops following for dropped files: they play here', async () => {
    const { follow } = await following();
    await setCurrentPlaylist({
      name: 'Drop',
      type: 'dropped',
      tracks: [{ id: 'x', local: { key: 'x' } }] as never,
    });
    expect(follow.stop).toHaveBeenCalled();
    expect((await getCurrentPlaylist())?.name).toBe('Drop');
  });

  it('says why a button did nothing', async () => {
    const { element, playback, follow } = await following();
    const toast = vi.fn();
    element.addEventListener('show-toast', toast);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    follow.send.mockRejectedValue({ code: 'AUTOPLAY_BLOCKED' });
    playback.togglePlayPause();
    await vi.waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast.mock.calls[0][0].title).toBe(
      'Click in JSMusicDB on Desktop once to allow sound there',
    );
  });

  it('shows a file dropped there, which is not in the collection', async () => {
    const { element, follow } = await following();
    follow.state = { transport: 'paused', title: 'Demo', artist: 'Someone' };
    follow.isPlaying = false;
    await element._sync();
    expect(element.track).toMatchObject({
      title: 'Demo',
      credit: 'Someone',
      isPaused: true,
    });
  });
});
