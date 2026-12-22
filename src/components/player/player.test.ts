// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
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
  const output = { paused: false, preload: vi.fn() };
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
    expect(play).toHaveBeenCalledExactlyOnceWith(83.5);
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
