// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { ReceiverError } from '../../services/receiver-service';
import { RemoteOutput } from './remote-output';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  createStore: () => ({}),
}));
vi.mock('../album-art/album-art', () => ({}));
const announced = vi.hoisted(() => vi.fn());
vi.mock('../../utils/lastfm', async importOriginal => ({
  ...(await importOriginal<typeof import('../../utils/lastfm')>()),
  announceNowPlaying: announced,
  getTrackInfo: async () => undefined,
  getLastFMUserName: async () => undefined,
}));
const saved = vi.hoisted(() => vi.fn());
vi.mock('../../utils/player', async importOriginal => {
  const original = await importOriginal<typeof import('../../utils/player')>();
  return {
    ...original,
    setCurrentPlaylist: async (playlist: { type: string }) => {
      if (playlist.type !== 'remote') saved(playlist);
    },
    getCurrentPlaylist: async () => undefined,
  };
});
const tracks = vi.hoisted(
  () =>
    new Map(
      ['t1', 't2'].map(id => [
        id,
        {
          id,
          title: id,
          duration: 200_000,
          position: 0,
          buffered: {},
          source: { url: `/${id}.flac` },
          album: { name: 'Album' },
        },
      ]),
    ),
);
vi.mock('../musicdb', () => ({ default: Promise.resolve({}) }));
vi.mock('../musicdb/track-ids', () => ({
  findTrackById: async (_mdb: unknown, id: string) => tracks.get(id),
  findTracksByIds: async (_mdb: unknown, ids: string[]) =>
    ids.map(id => tracks.get(id)).filter(Boolean),
}));
vi.stubGlobal('MediaMetadata', class {});
Object.defineProperty(navigator, 'mediaSession', {
  configurable: true,
  value: { setPositionState: () => {}, setActionHandler: () => {} },
});

await import('./player');

/** A player on a fake output, that a fake receiver controls. */
const controlled = () => {
  const player = document.createElement('lit-player') as any;
  const output = {
    paused: false,
    load: vi.fn(async () => 'playing'),
    position: vi.fn(() => 12.5),
    pause: vi.fn(),
    resume: vi.fn(),
    stop: vi.fn(),
    cancel: vi.fn(),
    preload: vi.fn(),
    currentTime: () => 12.5,
  };
  const receiver = { changed: vi.fn(), takeOver: vi.fn() };
  Object.defineProperty(player, 'output', { value: output, writable: true });
  Object.defineProperty(player, 'receiver', { value: { value: receiver } });
  Object.defineProperty(player, 'targets', { value: { value: undefined } });
  player.controlledBy = 'Android phone';
  return { player, output, receiver };
};

/** Loads t1, with t2 after it, as another device asks. */
const load = async (player: any, options = {}) => {
  const loading = player._loadFromRemote({
    trackId: 't1',
    positionMs: 5000,
    autoplay: true,
    next: ['t2'],
    ...options,
  });
  await vi.waitFor(() => expect(player.track?.id).toBe('t1'));
  return loading;
};

describe('lit-player, played from another device', () => {
  it('plays the track from its collection, once it plays', async () => {
    const { player, output, receiver } = controlled();
    const loading = load(player);
    await vi.waitFor(() => expect(output.load).toHaveBeenCalled());
    expect(output.load).toHaveBeenCalledWith(tracks.get('t1'), 5, {
      paused: false,
    });
    expect(player.playlist.type).toBe('remote');
    expect(player.playlist.name).toBe('Played from Android phone');
    expect(player.playlist.tracks.map((t: { id: string }) => t.id)).toEqual([
      't1',
      't2',
    ]);
    player._onplay();
    await loading;
    expect(receiver.changed).toHaveBeenCalled();
    // that device says what plays, and scrobbles it
    expect(announced).not.toHaveBeenCalled();
    player._scrobble();
    expect(player.hasScrobbled).toBe(false);
    expect(saved).not.toHaveBeenCalled();
    expect(player._receiverState()).toEqual({
      transport: 'playing',
      trackId: 't1',
      positionMs: 12_500,
      durationMs: 200_000,
    });
  });

  it('readies the track without playing it when asked', async () => {
    const { player, output } = controlled();
    await load(player, { autoplay: false });
    expect(output.load).toHaveBeenCalledWith(tracks.get('t1'), 5, {
      paused: true,
    });
  });

  it("refuses a track that isn't in its collection", async () => {
    const { player } = controlled();
    await expect(
      player._loadFromRemote({
        trackId: 'gone',
        positionMs: 0,
        autoplay: true,
        next: [],
      }),
    ).rejects.toMatchObject({ code: 'MEDIA_NOT_FOUND' });
  });

  it('says when the browser does not let it start sound', async () => {
    const { player } = controlled();
    const loading = load(player);
    await vi.waitFor(() => expect(player.remoteStart).toBeDefined());
    player._handlePlaybackError(
      new DOMException('No sound yet', 'NotAllowedError'),
    );
    await expect(loading).rejects.toBeInstanceOf(ReceiverError);
    await expect(loading).rejects.toMatchObject({ code: 'AUTOPLAY_BLOCKED' });
  });

  it('waits at the end of the track for the next one', async () => {
    const { player, output, receiver } = controlled();
    const loading = load(player);
    await vi.waitFor(() => expect(player.remoteStart).toBeDefined());
    player._onplay();
    await loading;
    const next = vi.spyOn(player, '_next');
    player._onended();
    expect(next).not.toHaveBeenCalled();
    expect(output.pause).toHaveBeenCalled();
    expect(player._receiverState().transport).toBe('stopped');
    expect(receiver.changed).toHaveBeenCalled();
  });

  it('plays on as its own once taken over', async () => {
    const { player } = controlled();
    const loading = load(player);
    await vi.waitFor(() => expect(player.remoteStart).toBeDefined());
    player._onplay();
    await loading;
    await player._takeOver(true);
    expect(player.playlist.type).toBe('playlist');
    expect(saved).toHaveBeenCalledWith(player.playlist);
    expect(player.position.held).toBe(false);
    // the other device scrobbles it, from the server's play log
    expect(player.hasScrobbled).toBe(true);
  });

  it('takes the music over when another track is chosen here', async () => {
    const { player, receiver } = controlled();
    const loading = load(player);
    await vi.waitFor(() => expect(player.remoteStart).toBeDefined());
    player._onplay();
    await loading;
    await player._next();
    expect(receiver.takeOver).toHaveBeenCalledWith();
  });

  it('lets go without keeping the music when something else plays here', async () => {
    const { player, receiver } = controlled();
    player._startCurrentPlaylist();
    expect(receiver.takeOver).toHaveBeenCalledWith(false);
  });
});

describe('lit-player, playing on another JSMusicDB app', () => {
  /** A player that plays on the app on Desktop. */
  const onDesktop = () => {
    const player = document.createElement('lit-player') as any;
    const remote = Object.create(RemoteOutput.prototype);
    Object.defineProperty(remote, 'target', {
      value: { id: 'jsmusicdb:k1', name: 'Desktop' },
    });
    const select = vi.fn(async () => {});
    Object.defineProperty(player, 'output', { value: remote, writable: true });
    Object.defineProperty(player, 'targets', {
      value: { value: { select } },
    });
    const toasts: string[] = [];
    player.addEventListener('show-toast', (event: { title: string }) =>
      toasts.push(event.title),
    );
    vi.spyOn(player, '_scrobblePlaysOn').mockResolvedValue(undefined);
    return { player, remote, select, toasts };
  };

  it('goes back to this device, paused, once that app takes the music over', async () => {
    const { player, remote, select, toasts } = onDesktop();
    player.isPlaying = true;
    await player._takenOver(remote);
    expect(player.isPlaying).toBe(false);
    expect(player._scrobblePlaysOn).toHaveBeenCalledWith(remote);
    expect(select).toHaveBeenCalledWith(undefined);
    expect(toasts).toEqual(['Desktop plays the music now']);
  });

  it('says to click in that app when it may not start sound yet', () => {
    const { player, toasts } = onDesktop();
    player._handlePlaybackError({ code: 'AUTOPLAY_BLOCKED' });
    expect(toasts).toEqual([
      'Click in JSMusicDB on Desktop once to allow sound there',
    ]);
    expect(player.hasErrorWhilePlaying).toBe(false);
  });
});
