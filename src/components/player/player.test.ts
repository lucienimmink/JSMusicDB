// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLAY_PLAYER, PlayerService } from '../../services/player-service';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  createStore: () => ({}),
}));
vi.mock('../album-art/album-art', () => ({}));
vi.mock('../../utils/lastfm', async importOriginal => ({
  ...(await importOriginal<typeof import('../../utils/lastfm')>()),
  announceNowPlaying: async () => {},
}));
vi.stubGlobal('MediaMetadata', class {});

Object.defineProperty(navigator, 'mediaSession', {
  configurable: true,
  value: { setPositionState: () => {}, setActionHandler: () => {} },
});

await import('./player');

/** A player that is playing a track on a fake output. */
const playing = () => {
  const player = document.createElement('lit-player') as any;
  const service = new PlayerService();
  // the player sends the same track object each time: note its position
  const positions: number[] = [];
  const updates = vi.fn(({ track }) => positions.push(track.position));
  service.on('track-update', updates);
  const output = { paused: false, preload: vi.fn(), soundChanged: vi.fn() };
  Object.defineProperty(player, 'playback', { value: { value: service } });
  Object.defineProperty(player, 'output', { value: output });
  player.track = { id: 't', duration: 20_000, position: 0, buffered: {} };
  // the output counts from the start of the track
  const at = (seconds: number) => player._ontimeupdate(seconds, 300);
  return { player, updates, positions, at, output };
};

describe('lit-player position updates', () => {
  it('sends the position once a second, not on every timeupdate', () => {
    const { updates, positions, at } = playing();
    for (const time of [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2.1]) at(time);
    expect(updates).toHaveBeenCalledTimes(3);
    expect(positions).toEqual([0, 1000, 2100]);
    expect(updates.mock.calls[0][0].type).toBe(PLAY_PLAYER);
  });

  it('redraws its own bar and time each second', async () => {
    const { player, at } = playing();
    const render = vi.spyOn(player, 'requestUpdate');
    for (const time of [0, 0.25, 0.5, 1, 1.5, 2]) at(time);
    expect(render).toHaveBeenCalledTimes(3);
  });

  it('starts counting afresh for the next track', () => {
    const { player, updates, at } = playing();
    at(3);
    player._onloadstart();
    updates.mockClear();
    at(3);
    expect(updates).toHaveBeenCalledOnce();
  });

  it('loads the next track near the end, while it plays', () => {
    const { player, output } = playing();
    const tracks = ['a', 'b'].map(id => ({
      id,
      duration: 200_000,
      position: 0,
      buffered: {},
      source: { url: `/${id}.flac` },
    }));
    player.playlist = { type: 'album', index: 0, tracks };
    player.track = tracks[0];
    player._ontimeupdate(100, 200);
    expect(output.preload).not.toHaveBeenCalled();
    player._ontimeupdate(190, 200);
    expect(output.preload).toHaveBeenCalledWith(tracks[1]);
  });
});

describe('lit-player seeking', () => {
  it('tells of a seek, where to', () => {
    const { player } = playing();
    const seeks: number[] = [];
    player.playback.value.on('seek', ({ position }: { position: number }) =>
      seeks.push(position),
    );
    player._onseeked(90);
    expect(seeks).toEqual([90]);
  });
});

describe('lit-player and the controls of the system', () => {
  it.each([
    ['while it plays', true],
    ['and stays paused', false],
  ])('moves to a place in the track, %s', (_, isPlaying) => {
    const handlers = new Map<string, (details: object) => void>();
    vi.spyOn(navigator.mediaSession, 'setActionHandler').mockImplementation(
      (action, handler) => void handlers.set(action, handler as never),
    );
    const { player } = playing();
    player.isPlaying = isPlaying;
    const play = vi.spyOn(player, '_play').mockResolvedValue(undefined);
    handlers.get('seekto')!({ action: 'seekto', seekTime: 0 });
    expect(play).toHaveBeenCalledExactlyOnceWith(0, null, {
      paused: !isPlaying,
    });
    handlers.get('seekto')!({ action: 'seekto' });
    expect(play).toHaveBeenCalledOnce();
  });
});

describe('lit-player as the app starts', () => {
  it('resumes the track where it was', async () => {
    const player = document.createElement('lit-player') as any;
    const keyval = await import('idb-keyval');
    vi.spyOn(keyval, 'get').mockImplementation(async (key: unknown) =>
      key === 'current-time'
        ? 83.5
        : key === 'current-playlist'
          ? { type: 'album', index: 0, tracks: [{ id: 'a' }] }
          : undefined,
    );
    const play = vi.spyOn(player, '_play').mockResolvedValue(undefined);
    await player._restore(undefined);
    expect(play).toHaveBeenCalledExactlyOnceWith(83.5, null, { paused: false });
  });
});

describe('lit-player opened for files dropped', () => {
  it('has the playlist ready, without playing it or closing again', async () => {
    const player = document.createElement('lit-player') as any;
    const service = new PlayerService();
    service.loadCurrentPlaylist();
    Object.defineProperty(player, 'playback', { value: { value: service } });
    const play = vi.spyOn(player, '_play').mockResolvedValue(undefined);
    await player._restore('load');
    expect(play).toHaveBeenCalledExactlyOnceWith(0, null, { paused: true });
    expect(service.active).toBe(true);
  });
});

describe('lit-player without a pause between tracks', () => {
  /** A player in the page, with its two elements, playing `a`. */
  const decks = async () => {
    const player = document.createElement('lit-player') as any;
    document.body.append(player);
    await player.updateComplete;
    const service = new PlayerService();
    Object.defineProperty(player, 'playback', { value: { value: service } });
    const tracks = ['a', 'b', 'c'].map(id => ({
      id,
      title: id,
      credit: 'Artist',
      album: { name: 'Album', artist: { name: 'Artist' } },
      duration: 200_000,
      position: 0,
      buffered: {},
      source: { url: `/${id}.flac` },
    }));
    player.playlist = { type: 'album', index: 1, tracks };
    player.track = tracks[0];
    return { player, tracks };
  };

  it('hands the events of the audio elements to the output', async () => {
    const { player } = await decks();
    const ended = vi.spyOn(player, '_onended').mockImplementation(() => {});
    const [first, second] = player.renderRoot.querySelectorAll('audio');
    first.src = '/stream/a';
    second.dispatchEvent(new Event('ended'));
    expect(ended).not.toHaveBeenCalled();
    first.dispatchEvent(new Event('ended'));
    expect(ended).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('shows the next track at once when the output follows with it', async () => {
    const { player, tracks } = await decks();
    vi.spyOn(player.output, 'advance').mockReturnValue('switched');
    const play = vi.spyOn(player, '_play').mockResolvedValue(undefined);
    player.playlist.index = 0;
    const keyval = await import('idb-keyval');
    vi.spyOn(keyval, 'get').mockImplementation(async (key: unknown) =>
      key === 'current-playlist' ? player.playlist : undefined,
    );
    await player._next();
    expect(player.track).toBe(tracks[1]);
    expect(play).not.toHaveBeenCalled();
  });

  it('loads the track after this one, not a dropped file or the same file', async () => {
    const { player, tracks } = await decks();
    player.playlist.index = 0;
    expect(player._upcoming()).toBe(tracks[1]);
    player.playlist.index = 2;
    expect(player._upcoming()).toBeUndefined();
    player.playlist.index = 0;
    Object.assign(tracks[1], { local: { key: 'b', path: 'b.flac' } });
    expect(player._upcoming()).toBeUndefined();
  });

  it('plays the track as usual when the output cannot follow at once', async () => {
    const { player, tracks } = await decks();
    vi.spyOn(player.output, 'advance').mockReturnValue(undefined);
    const play = vi.spyOn(player, '_play').mockResolvedValue(undefined);
    player.playlist.index = 0;
    const keyval = await import('idb-keyval');
    vi.spyOn(keyval, 'get').mockImplementation(async (key: unknown) =>
      key === 'current-playlist' ? player.playlist : undefined,
    );
    await player._next();
    expect(play).toHaveBeenCalledWith(0, tracks[1]);
  });
});

describe('lit-player at the end of a playlist', () => {
  /** A player whose playlist ended; `next` settles the one that follows. */
  const ended = async (
    last?: (player: any, next: PromiseWithResolvers<unknown>) => unknown,
  ) => {
    vi.useFakeTimers();
    const { player } = playing();
    const keyval = await import('idb-keyval');
    const playlist = { type: 'random', index: 0, tracks: [{ id: 'a' }] };
    vi.spyOn(keyval, 'get').mockImplementation(async (key: unknown) =>
      key === 'current-playlist'
        ? playlist
        : key === 'settings'
          ? { continues: true }
          : undefined,
    );
    const next = Promise.withResolvers<unknown>();
    const make = vi
      .spyOn(await import('../../utils/player'), 'getNextPlaylist')
      .mockReturnValue(next.promise as never);
    const play = vi.spyOn(player, '_play').mockResolvedValue(undefined);
    const toasts: any[] = [];
    player.addEventListener('show-toast', (event: Event) => toasts.push(event));
    const loaded = vi.fn();
    player.playback.value.on('playlist-loaded', loaded);
    player.output.advance = vi.fn();
    if (last) {
      player.playlist = playlist;
      await last(player, next);
    }
    const done = player._next();
    await vi.advanceTimersByTimeAsync(0);
    return { player, next, make, play, toasts, loaded, done };
  };
  const radio = { type: 'random', name: 'Radio', tracks: [{ id: 'b' }] };
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('says that the next one is being made, once that takes a while', async () => {
    const { player, next, make, play, toasts, loaded, done } = await ended();
    expect(toasts).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(300);
    expect(toasts).toHaveLength(1);
    // pressed again, or still playing: it is on its way
    await player._next();
    player._ontimeupdate(1, 200);
    expect(make).toHaveBeenCalledOnce();
    next.resolve(radio);
    await done;
    expect(await toasts[0].pending).toBe('Playing Radio');
    expect(play).toHaveBeenCalledOnce();
    expect(player.playlist).toBe(radio);
    expect(loaded).toHaveBeenCalledOnce();
  });

  it('has it made while the last track plays, and its first track loaded', async () => {
    const { player, make, play, toasts, done } = await ended(
      async (player, next) => {
        const first = { id: 'b', source: { url: '/b.flac' } };
        player._ontimeupdate(1, 200);
        // not ready yet: nothing to load, and not this playlist again
        player.track.source = { url: '/a.flac' };
        player.playlist.tracks[0].source = { url: '/first.flac' };
        player._ontimeupdate(190, 200);
        player._ontimeupdate(2, 200);
        next.resolve({ ...radio, tracks: [first] });
        await vi.advanceTimersByTimeAsync(0);
        expect(player.output.preload).not.toHaveBeenCalled();
        player._ontimeupdate(190, 200);
        expect(player.output.preload).toHaveBeenCalledWith(first);
        player.output.advance.mockReturnValue('switched');
      },
    );
    await done;
    expect(make).toHaveBeenCalledOnce();
    expect(player.playlist.name).toBe('Radio');
    expect(player.track.id).toBe('b');
    // the audio went on by itself
    expect(play).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(toasts).toHaveLength(0);
  });

  it('waits for the one being made, and makes it again if that failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { player, next, make, play, toasts, done } = await ended(
      async player => {
        player._ontimeupdate(1, 200);
        await vi.advanceTimersByTimeAsync(0);
      },
    );
    await vi.advanceTimersByTimeAsync(300);
    expect(toasts).toHaveLength(1);
    expect(make).toHaveBeenCalledOnce();
    make.mockResolvedValue(radio as never);
    next.reject(new Error('offline'));
    await done;
    expect(make).toHaveBeenCalledTimes(2);
    expect(player.playlist).toBe(radio);
    expect(play).toHaveBeenCalledOnce();
  });

  it('makes none before the last track', async () => {
    const { make, done, next } = await ended(async player => {
      const playlist = player.playlist;
      player.playlist = { ...playlist, tracks: [{ id: 'z' }, { id: 'a' }] };
      player._ontimeupdate(1, 200);
      await vi.advanceTimersByTimeAsync(0);
      player.playlist = playlist;
    });
    expect(make).toHaveBeenCalledOnce();
    next.resolve(radio);
    await done;
  });

  it('says nothing when it is there at once', async () => {
    const { next, play, toasts, done } = await ended();
    next.resolve(radio);
    await done;
    await vi.advanceTimersByTimeAsync(1000);
    expect(toasts).toHaveLength(0);
    expect(play).toHaveBeenCalledOnce();
  });

  it.each([0, 300])('pauses when it fails, and says so once', async after => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { player, next, play, toasts, loaded, done } = await ended();
    Object.assign(player.output, { paused: true, position: () => 0 });
    player.isPlaying = true;
    await vi.advanceTimersByTimeAsync(after);
    next.reject(new Error('offline'));
    await done;
    expect(toasts).toHaveLength(1);
    if (after) await expect(toasts[0].pending).rejects.toThrow('offline');
    expect(player.isPlaying).toBe(false);
    expect(play).not.toHaveBeenCalled();
    expect(loaded).toHaveBeenCalledOnce();
  });

  it('leaves what was chosen in the meantime alone', async () => {
    const { player, next, play, toasts, done } = await ended();
    await vi.advanceTimersByTimeAsync(300);
    const chosen = { type: 'album', index: 0, tracks: [{ id: 'c' }] };
    player.playlist = chosen;
    next.resolve(radio);
    await done;
    expect(await toasts[0].pending).toBe('');
    expect(play).not.toHaveBeenCalled();
    expect(player.playlist).toBe(chosen);
  });
});

describe('lit-player on a device on the network', () => {
  const target = {
    id: 'dlna:uuid:tv',
    type: 'dlna' as const,
    name: 'Living room',
    available: true,
    capabilities: {
      play: true,
      pause: true,
      stop: true,
      seek: true,
      volume: false,
      mute: false,
    },
  };
  const tracks = () =>
    ['a', 'b', 'c'].map(id => ({
      id,
      title: id,
      credit: 'Artist',
      album: { name: 'Album', artist: { name: 'Artist' } },
      duration: 200_000,
      position: 0,
      buffered: {},
      source: { url: `/${id}.flac` },
    }));
  const setup = async () => {
    const { TargetsService } = await import('../../services/targets-service');
    const player = document.createElement('lit-player') as any;
    const service = new PlayerService();
    Object.defineProperty(player, 'playback', { value: { value: service } });
    Object.defineProperty(player, 'targets', {
      value: { value: new TargetsService() },
    });
    const list = tracks();
    player.playlist = { type: 'album', index: 0, tracks: list };
    player.track = list[0];
    return { player, tracks: list };
  };

  it('moves the track to the device, from where it is', async () => {
    const { RemoteOutput } = await import('./remote-output');
    const { player, tracks } = await setup();
    player.isPlaying = true;
    vi.spyOn(player.localOutput, 'position').mockReturnValue(42);
    vi.spyOn(player.targets.value, 'selected', 'get').mockReturnValue(target);
    const stop = vi
      .spyOn(player.localOutput, 'stop')
      .mockImplementation(() => {});
    const play = vi.spyOn(player, '_play').mockResolvedValue(undefined);
    await player._setTarget(target);
    expect(player.output).toBeInstanceOf(RemoteOutput);
    expect(player.playingOn).toBe('Living room');
    expect(stop).toHaveBeenCalled();
    expect(play).toHaveBeenCalledWith(42, tracks[0], { paused: false });

    // and back
    vi.spyOn(player.output, 'position').mockReturnValue(50);
    vi.spyOn(player.output, 'stop').mockImplementation(() => {});
    player.isPlaying = false;
    await player._setTarget(undefined);
    expect(player.output).toBe(player.localOutput);
    expect(player.playingOn).toBeUndefined();
    expect(play).toHaveBeenLastCalledWith(50, tracks[0], { paused: true });
  });

  it('follows the device to the track it plays when the app comes back', async () => {
    const { player, tracks } = await setup();
    player._useOutput(target);
    const remote = player.output;
    vi.spyOn(remote, 'state').mockResolvedValue({
      targetId: target.id,
      transport: 'playing',
      trackId: 'b',
      mediaId: 'm2',
      positionMs: 5000,
    });
    vi.spyOn(remote, 'log').mockResolvedValue([]);
    const adopt = vi.spyOn(remote, 'adopt');
    expect(await player._catchUp(remote)).toBe(true);
    expect(player.track).toBe(tracks[1]);
    expect(player.playlist.index).toBe(1);
    expect(player.isPlaying).toBe(true);
    expect(adopt).toHaveBeenCalledWith(tracks[1], expect.anything());
  });

  it('scrobbles the plays on the device while the app slept, as they played', async () => {
    const keyval = await import('idb-keyval');
    const since = Date.parse('2026-12-22T20:00:00Z');
    vi.spyOn(keyval, 'get').mockImplementation(async (key: unknown) =>
      key === 'remote-scrobbled-at' ? since : undefined,
    );
    const set = vi.spyOn(keyval, 'set');
    const { player, tracks } = await setup();
    player._useOutput(target);
    const remote = player.output;
    vi.spyOn(remote, 'log').mockResolvedValue([
      // played long enough
      {
        trackId: 'a',
        startedAt: '2026-12-22T20:01:00Z',
        playedMs: 190_000,
        durationMs: 200_000,
      },
      // skipped after a few seconds
      {
        trackId: 'b',
        startedAt: '2026-12-22T20:04:10Z',
        playedMs: 5_000,
        durationMs: 200_000,
      },
      {
        trackId: 'c',
        startedAt: '2026-12-22T20:04:15Z',
        playedMs: 150_000,
        durationMs: 200_000,
      },
    ]);
    const send = vi.spyOn(player, '_sendScrobble').mockResolvedValue(undefined);
    await player._scrobblePlaysOn(remote);
    expect(send.mock.calls.map(call => [call[0], call[3]])).toEqual([
      [tracks[0], new Date('2026-12-22T20:01:00Z')],
      [tracks[2], new Date('2026-12-22T20:04:15Z')],
    ]);
    expect(set).toHaveBeenCalledWith(
      'remote-scrobbled-at',
      Date.parse('2026-12-22T20:04:15Z'),
    );
  });

  it('stays where it is when the device plays nothing of the playlist', async () => {
    const { player, tracks } = await setup();
    player._useOutput(target);
    vi.spyOn(player.output, 'state').mockResolvedValue({
      targetId: target.id,
      transport: 'stopped',
    });
    vi.spyOn(player.output, 'log').mockResolvedValue([]);
    expect(await player._catchUp(player.output)).toBe(false);
    expect(player.track).toBe(tracks[0]);
  });
});

describe('lit-player when paused', () => {
  const art = (player: any) =>
    player.shadowRoot.querySelector('album-art') as HTMLElement;
  const loaded = (result: string) => {
    const { player, output } = playing();
    Object.assign(output, {
      load: async () => result,
      position: () => 0,
      detach: () => {},
    });
    const track = {
      id: 't',
      title: 'Song',
      duration: 20_000,
      album: { name: 'Album', artist: { name: 'Artist' } },
    } as any;
    Object.assign(player, { _navigateToCurrentAlbum: () => {} });
    document.body.append(player);
    return { player, track };
  };

  it('marks the art of a track that is ready, until it plays', async () => {
    const { player, track } = loaded('ready');
    await player._play(0, track, { paused: true });
    await player.updateComplete;
    expect(track.isPaused).toBe(true);
    expect(art(player).classList).toContain('paused');
    player._onplay();
    await player.updateComplete;
    expect(art(player).classList).not.toContain('paused');
    player.remove();
  });

  it('marks a pause, but not the end of a track', async () => {
    const { player, track } = loaded('playing');
    await player._play(0, track);
    player._onplay();
    player._onpause(true);
    await player.updateComplete;
    expect(art(player).classList).not.toContain('paused');
    player._onpause();
    await player.updateComplete;
    expect(art(player).classList).toContain('paused');
    player.remove();
  });
});
