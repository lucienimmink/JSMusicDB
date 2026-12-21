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

/** A player that is playing a track on a fake audio element. */
const playing = () => {
  const player = document.createElement('lit-player') as any;
  const service = new PlayerService();
  // the player sends the same track object each time: note its position
  const positions: number[] = [];
  const updates = vi.fn(({ track }) => positions.push(track.position));
  service.on('track-update', updates);
  const audio = { currentTime: 0, duration: 300 };
  Object.defineProperty(player, 'playback', { value: { value: service } });
  Object.defineProperty(player, 'audioElement', { value: audio });
  player.track = { id: 't', duration: 20_000, position: 0, buffered: {} };
  const at = (seconds: number) => {
    audio.currentTime = seconds;
    player._ontimeupdate();
  };
  return { player, updates, positions, at };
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

  it('counts the position from the start of a cue sheet track, in its file', () => {
    const { player, positions, at } = playing();
    player.track = {
      id: 'local:a.flac#2',
      duration: 300_000,
      position: 0,
      buffered: {},
      local: { path: 'a.flac' },
      segment: { start: 300, end: 600 },
    };
    at(300);
    at(330);
    expect(positions).toEqual([0, 30_000]);
  });
});

describe('lit-player current time', () => {
  it('is where the audio is now, from the start of the track', () => {
    const { player, at } = playing();
    expect(player._currentTime()).toBeUndefined();
    player.audioElement.src = 'https://music.example/a.flac';
    at(3);
    player.audioElement.currentTime = 3.6;
    expect(player._currentTime()).toBe(3.6);
    player.track = { ...player.track, segment: { start: 2, end: 10 } };
    expect(player._currentTime()).toBeCloseTo(1.6);
  });

  it('tells of a seek, not of playing on', () => {
    const { player, at } = playing();
    const seeks: number[] = [];
    player.playback.value.on('seek', ({ position }: { position: number }) =>
      seeks.push(position),
    );
    Object.assign(player.audioElement, { src: 'a.flac', paused: true });
    at(1);
    at(2);
    expect(seeks).toEqual([]);
    player.audioElement.currentTime = 90;
    player._onseeked();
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
  /** A player in the page, with its two elements, playing `a` from one. */
  const decks = async () => {
    const player = document.createElement('lit-player') as any;
    document.body.append(player);
    await player.updateComplete;
    const service = new PlayerService();
    Object.defineProperty(player, 'playback', { value: { value: service } });
    const [first, second] = player.renderRoot.querySelectorAll('audio');
    for (const audio of [first, second]) {
      audio.play = vi.fn(async () => {});
      audio.pause = vi.fn();
      audio.load = vi.fn();
    }
    const tracks = ['a', 'b', 'c'].map(id => ({
      id,
      title: id,
      trackArtist: 'Artist',
      album: { name: 'Album', artist: { name: 'Artist' } },
      duration: 200_000,
      position: 0,
      buffered: {},
      source: { url: `/${id}.flac` },
    }));
    player.playlist = { type: 'album', index: 1, tracks };
    player.track = tracks[0];
    first.src = '/stream/a';
    return { player, first, second, tracks };
  };

  it('plays the next track from the element that loaded it', async () => {
    const { player, first, second, tracks } = await decks();
    second.src = '/stream/b';
    const start = vi
      .spyOn(player, '_handlePlaybackStart')
      .mockResolvedValue(undefined);
    player._switchTo(second, tracks[1]);
    expect(player.audioElement).toBe(second);
    expect(player.spareElement).toBe(first);
    expect(player.track).toBe(tracks[1]);
    expect(second.play).toHaveBeenCalled();
    expect(first.pause).toHaveBeenCalled();
    expect(first.getAttribute('src')).toBeNull();
    await vi.waitFor(() => expect(start).toHaveBeenCalledWith(second, 0));
    expect(second.getAttribute('src')).toBe('/stream/b');
  });

  it('heeds the events of the element that plays only', async () => {
    const { player, first, second } = await decks();
    const ended = vi.spyOn(player, '_onended').mockImplementation(() => {});
    second.dispatchEvent(new Event('ended'));
    expect(ended).not.toHaveBeenCalled();
    first.dispatchEvent(new Event('ended'));
    expect(ended).toHaveBeenCalledOnce();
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

  it('plays as usual when the loaded element cannot play', async () => {
    const { player, second, tracks } = await decks();
    second.play = vi.fn(async () => {
      throw new Error('NotAllowedError');
    });
    const play = vi.spyOn(player, '_play').mockResolvedValue(undefined);
    player._switchTo(second, tracks[1]);
    await vi.waitFor(() => expect(play).toHaveBeenCalledWith(0, tracks[1]));
  });
});
