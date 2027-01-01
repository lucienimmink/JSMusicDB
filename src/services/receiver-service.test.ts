// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { PlaybackCommand } from '../api/node-mp3stream/playback';
import type { NowPlayingSource } from './now-playing-publisher';
import {
  defaultDeviceName,
  deviceKind,
  listedDeviceName,
} from '../utils/device';
import { setSetting } from '../utils/settings';
import { ReceiverError } from './receiver-error';
import {
  ReceiverService,
  type FollowedController,
  type ReceiverApi,
  type ReceiverController,
  type ReceiverOptions,
} from './receiver-service';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  createStore: () => ({}),
}));

const setup = (options: Partial<ReceiverOptions> = {}) => {
  const api = {
    register: vi.fn(async () => {}),
    unregister: vi.fn(async () => {}),
    report: vi.fn(async () => {}),
    publishNowPlaying: vi.fn<ReceiverApi['publishNowPlaying']>(async () => {}),
  };
  let now = 0;
  const service = new ReceiverService({
    api,
    server: async () => 'https://music.example',
    isApp: () => true,
    clientId: async () => 'k1F3s9aQ',
    playHere: async () => true,
    deviceName: async () => 'Desktop',
    now: () => now,
    ...options,
  });
  const state = { transport: 'playing' as const, trackId: 't1', positionMs: 0 };
  /** What plays here of its own; undefined for nothing. */
  const own: { playing?: NowPlayingSource } = {};
  const followed = {
    play: vi.fn(async () => {}),
    pause: vi.fn(async () => {}),
    next: vi.fn(async () => {}),
    previous: vi.fn(async () => {}),
    seek: vi.fn(async () => {}),
    shuffle: vi.fn(),
    jump: vi.fn(async () => {}),
    start: vi.fn(async () => {}),
    append: vi.fn(async () => {}),
    nowPlaying: () => own.playing,
  } satisfies FollowedController;
  const controller: ReceiverController = {
    followed,
    load: vi.fn(async () => {}),
    upcoming: vi.fn(),
    play: vi.fn(async () => {}),
    pause: vi.fn(async () => {}),
    stop: vi.fn(async () => {}),
    seek: vi.fn(async () => {}),
    state: vi.fn(() => ({ ...state })),
    takeOver: vi.fn(),
  };
  service.attachController(controller, new AbortController().signal);
  return {
    service,
    api,
    controller,
    followed,
    own,
    state,
    tick: (ms: number) => (now += ms),
  };
};

const command = (data: Partial<PlaybackCommand>): PlaybackCommand => ({
  requestId: 'r1',
  type: 'play',
  ...data,
});

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe('ReceiverService', () => {
  it('registers when its stream opens, in the installed app only', async () => {
    const app = setup();
    app.service.streamOpened();
    await flush();
    expect(app.api.register).toHaveBeenCalledWith(
      'https://music.example',
      'k1F3s9aQ',
      expect.objectContaining({ name: 'Desktop', kind: 'computer' }),
    );

    const tab = setup({ isApp: () => false });
    tab.service.streamOpened();
    await flush();
    expect(tab.api.register).not.toHaveBeenCalled();
    expect(await tab.service.streamClientId()).toBeUndefined();
    expect(await app.service.streamClientId()).toBe('k1F3s9aQ');
  });

  it('unregisters once it may not be played on any more', async () => {
    let playHere = true;
    const { service, api } = setup({ playHere: async () => playHere });
    service.streamOpened();
    await flush();
    playHere = false;
    await service.register();
    expect(api.unregister).toHaveBeenCalledWith(
      'https://music.example',
      'k1F3s9aQ',
    );
    // without a stream, nothing to tell the server
    service.streamClosed();
    playHere = true;
    await service.register();
    expect(api.register).toHaveBeenCalledOnce();
  });

  it('carries out a load and answers with its requestId and state', async () => {
    const { service, api, controller } = setup();
    const changes = vi.fn();
    service.on('controlled-change', changes);
    await service.handle(
      command({
        type: 'load',
        trackId: 't1',
        next: ['t2'],
        positionMs: 5000,
        autoplay: true,
        from: 'Android phone',
      }),
    );
    expect(controller.load).toHaveBeenCalledWith({
      trackId: 't1',
      positionMs: 5000,
      autoplay: true,
      next: ['t2'],
    });
    expect(service.controlledBy).toBe('Android phone');
    expect(changes.mock.calls[0]?.[0]).toEqual({
      controlledBy: 'Android phone',
    });
    expect(api.report).toHaveBeenCalledWith(
      'https://music.example',
      'k1F3s9aQ',
      {
        requestId: 'r1',
        state: { transport: 'playing', trackId: 't1', positionMs: 0 },
      },
    );
  });

  it('answers with the error of a command it could not carry out', async () => {
    const { service, api, controller } = setup();
    await service.handle(command({ type: 'load', trackId: 't1' }));
    vi.mocked(controller.play).mockRejectedValueOnce(
      new ReceiverError('AUTOPLAY_BLOCKED', 'Click once'),
    );
    await service.handle(command({ type: 'play' }));
    expect(api.report).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        requestId: 'r1',
        error: { code: 'AUTOPLAY_BLOCKED', message: 'Click once' },
      }),
    );
    vi.mocked(controller.pause).mockRejectedValueOnce(new Error('Oops'));
    await service.handle(command({ requestId: 'r2', type: 'pause' }));
    expect(api.report).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        error: { code: 'INTERNAL_ERROR', message: 'Oops' },
      }),
    );
  });

  it('a device without a name controls it as another device', async () => {
    const { service } = setup();
    await service.handle(command({ type: 'load', trackId: 't1' }));
    expect(service.controlledBy).toBe('');
  });

  it('is no longer controlled once stopped', async () => {
    const { service, controller } = setup();
    await service.handle(
      command({ type: 'load', trackId: 't1', from: 'Phone' }),
    );
    await service.handle(command({ requestId: 'r2', type: 'stop' }));
    expect(controller.stop).toHaveBeenCalled();
    expect(service.controlledBy).toBeUndefined();
  });

  it('runs commands in the order they came', async () => {
    const { service, controller } = setup();
    const order: string[] = [];
    vi.mocked(controller.load).mockImplementation(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
      order.push('load');
    });
    vi.mocked(controller.seek).mockImplementation(async () => {
      order.push('seek');
    });
    void service.handle(command({ type: 'load', trackId: 't1' }));
    await service.handle(command({ requestId: 'r2', type: 'seek' }));
    expect(order).toEqual(['load', 'seek']);
  });

  it('reports a change of state at once, and where it is every 5 seconds', async () => {
    const { service, api, state, tick } = setup();
    // not controlled: nothing to report
    service.changed();
    expect(api.report).not.toHaveBeenCalled();
    await service.handle(command({ type: 'load', trackId: 't1' }));
    api.report.mockClear();
    tick(1000);
    service.changed();
    await flush();
    expect(api.report).not.toHaveBeenCalled();
    tick(4000);
    service.changed();
    await flush();
    expect(api.report).toHaveBeenCalledOnce();
    state.transport = 'paused' as never;
    service.changed();
    await flush();
    expect(api.report).toHaveBeenCalledTimes(2);
    expect(api.report).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      { state: expect.objectContaining({ transport: 'paused' }) },
    );
  });

  it('takes the music over: the other device lets go', async () => {
    const { service, api, controller } = setup();
    await service.handle(
      command({ type: 'load', trackId: 't1', from: 'Phone' }),
    );
    service.takeOver();
    await flush();
    expect(controller.takeOver).toHaveBeenCalledWith(true);
    expect(service.controlledBy).toBeUndefined();
    expect(api.report).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        error: expect.objectContaining({ code: 'TAKEN_OVER' }),
      }),
    );
    // not controlled: nothing to take over
    api.report.mockClear();
    service.takeOver(false);
    expect(api.report).not.toHaveBeenCalled();
  });

  it('is played on again only by a track, not by a late command', async () => {
    const { service, api, controller } = setup();
    await service.handle(
      command({ type: 'load', trackId: 't1', from: 'Phone' }),
    );
    service.takeOver();
    await flush();
    await service.handle(
      command({ requestId: 'r2', type: 'next', from: 'Phone', next: ['t2'] }),
    );
    expect(controller.upcoming).not.toHaveBeenCalled();
    await service.handle(
      command({ requestId: 'r3', type: 'play', from: 'Phone' }),
    );
    expect(controller.play).not.toHaveBeenCalled();
    expect(api.report).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        requestId: 'r3',
        error: expect.objectContaining({ code: 'TAKEN_OVER' }),
      }),
    );
    expect(service.controlledBy).toBeUndefined();
    await service.handle(
      command({ requestId: 'r4', type: 'load', trackId: 't2', from: 'Phone' }),
    );
    expect(service.controlledBy).toBe('Phone');
  });

  it('shows the player for a track when nothing plays here, and waits for it', async () => {
    const api = {
      register: vi.fn(async () => {}),
      unregister: vi.fn(async () => {}),
      report: vi.fn(async () => {}),
      publishNowPlaying: vi.fn(async () => {}),
    };
    const service = new ReceiverService({
      api,
      server: async () => 'https://music.example',
      isApp: () => true,
      clientId: async () => 'k1F3s9aQ',
    });
    const load = vi.fn(async () => {});
    service.setShowPlayer(() =>
      setTimeout(() =>
        service.attachController(
          { load, state: () => ({ transport: 'playing' }) } as never,
          new AbortController().signal,
        ),
      ),
    );
    await service.handle(command({ type: 'load', trackId: 't1' }));
    expect(load).toHaveBeenCalled();
    expect(api.report).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.not.objectContaining({ error: expect.anything() }),
    );
  });

  it('names its calls to a device in the installed app only', async () => {
    const named = vi.fn();
    await setup({ setClientName: named }).service.updateName();
    expect(named).toHaveBeenLastCalledWith('Desktop', 'k1F3s9aQ');
    await setup({
      setClientName: named,
      isApp: () => false,
    }).service.updateName();
    expect(named).toHaveBeenLastCalledWith(undefined);
  });

  it('knows the device that controls it, and hears what plays after the track', async () => {
    const { service, controller } = setup();
    const changes = vi.fn();
    service.on('controlled-change', changes);
    const playlist = { name: 'Opeth', trackIds: ['a', 'b', 'c'], index: 1 };
    await service.handle(
      command({
        type: 'load',
        trackId: 'b',
        from: 'Phone',
        fromTargetId: 'jsmusicdb:p7',
        next: ['c'],
        playlist,
      }),
    );
    expect(service.fromTargetId).toBe('jsmusicdb:p7');
    expect(changes.mock.calls[0][0]).toEqual({
      controlledBy: 'Phone',
      fromTargetId: 'jsmusicdb:p7',
    });
    expect(controller.load).toHaveBeenCalledWith(
      expect.objectContaining({ trackId: 'b', next: ['c'], playlist }),
    );
    await service.handle(
      command({
        type: 'next',
        from: 'Phone',
        fromTargetId: 'jsmusicdb:p7',
        next: [],
      }),
    );
    expect(controller.upcoming).toHaveBeenCalledWith({ next: [] });
    await service.handle(command({ type: 'stop' }));
    expect(service.fromTargetId).toBeUndefined();
  });

  it('registers again every so often while its stream is open', async () => {
    vi.useFakeTimers();
    try {
      const { service, api } = setup({ heartbeatMs: 20_000 });
      service.streamOpened();
      await vi.advanceTimersByTimeAsync(0);
      expect(api.register).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(40_000);
      expect(api.register).toHaveBeenCalledTimes(3);
      service.streamClosed();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(api.register).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('answers that it is not ready without a player', async () => {
    const service = new ReceiverService({
      api: {
        register: vi.fn(),
        unregister: vi.fn(),
        report: vi.fn(async () => {}),
        publishNowPlaying: vi.fn(async () => {}),
      },
      server: async () => 'https://music.example',
      clientId: async () => 'k1F3s9aQ',
    });
    const report = vi.spyOn(
      (service as unknown as { options: { api: { report: () => void } } })
        .options.api,
      'report',
    );
    await service.handle(command({ type: 'play' }));
    expect(report).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        error: expect.objectContaining({ code: 'TARGET_UNAVAILABLE' }),
      }),
    );
  });
});

/** Track `id` of a queue of a, a dropped file, b and c. */
const plays = (id: string, more: Partial<NowPlayingSource> = {}) => {
  const trackIds = ['a', undefined, 'b', 'c'];
  return {
    transport: 'playing' as const,
    key: id,
    track: { trackId: id },
    positionMs: 0,
    durationMs: 60_000,
    shuffled: false,
    queue: () => ({ name: 'Mix', trackIds, index: trackIds.indexOf(id) }),
    ...more,
  };
};

describe('ReceiverService, for the devices that follow this one', () => {
  const open = async (app: ReturnType<typeof setup>) => {
    app.service.streamOpened();
    await flush();
  };
  const sent = (app: ReturnType<typeof setup>) =>
    app.api.publishNowPlaying.mock.calls.map(call => call[2]);

  it('tells what plays once registered, with its queue the first time', async () => {
    const app = setup();
    app.own.playing = plays('a');
    app.service.changed();
    await flush();
    expect(sent(app)).toEqual([]);
    await open(app);
    const [first] = sent(app);
    expect(first).toEqual({
      transport: 'playing',
      trackId: 'a',
      positionMs: 0,
      durationMs: 60_000,
      shuffled: false,
      revision: expect.any(String),
      index: 0,
      queue: { name: 'Mix', trackIds: ['a', 'b', 'c'] },
    });
    app.own.playing = plays('b');
    app.service.changed();
    await flush();
    // the dropped file isn't in it for others
    expect(sent(app)[1]).toEqual({
      transport: 'playing',
      trackId: 'b',
      positionMs: 0,
      durationMs: 60_000,
      shuffled: false,
      revision: first.revision,
      index: 1,
    });
  });

  it('leaves out what others can tell themselves, and tells a seek', async () => {
    const app = setup();
    app.own.playing = plays('a');
    await open(app);
    app.tick(10_000);
    app.own.playing = plays('a', { positionMs: 10_200 });
    app.service.changed();
    await flush();
    expect(sent(app)).toHaveLength(1);
    app.own.playing = plays('a', { positionMs: 40_000 });
    app.service.changed();
    await flush();
    expect(sent(app)[1]).toMatchObject({ positionMs: 40_000 });
    app.own.playing = plays('a', { positionMs: 40_000, transport: 'paused' });
    app.service.changed();
    await flush();
    app.tick(60_000);
    app.service.changed();
    await flush();
    expect(sent(app)).toHaveLength(3);
  });

  it('says once that nothing plays any more', async () => {
    const app = setup();
    await open(app);
    app.service.changed();
    await flush();
    expect(sent(app)).toEqual([]);
    app.own.playing = plays('a');
    app.service.changed();
    await flush();
    app.own.playing = undefined;
    app.service.changed();
    app.service.changed();
    await flush();
    expect(sent(app).slice(1)).toEqual([{ transport: 'idle' }]);
  });

  it('a new queue has a new revision', async () => {
    const app = setup();
    app.own.playing = plays('a');
    await open(app);
    app.own.playing = plays('c', {
      queue: () => ({ trackIds: ['c'], index: 0 }),
    });
    app.service.changed();
    await flush();
    const [first, second] = sent(app);
    expect(second.queue).toEqual({ trackIds: ['c'] });
    expect(second.revision).not.toBe(first.revision);
  });

  it('sends the queue again when the server forgot it, or restarted', async () => {
    const app = setup();
    app.own.playing = plays('a', { transport: 'paused' });
    await open(app);
    app.api.publishNowPlaying.mockRejectedValueOnce({
      status: 409,
      code: 'QUEUE_CHANGED',
    });
    await app.service.register();
    await flush();
    expect(sent(app).map(state => !!state.queue)).toEqual([true, false, true]);
    app.service.streamClosed();
    await open(app);
    expect(sent(app)[3].queue).toBeDefined();
  });

  it('leaves an older server alone until it connects again', async () => {
    const app = setup();
    app.own.playing = plays('a');
    app.api.publishNowPlaying.mockRejectedValue({ status: 404 });
    await open(app);
    app.own.playing = plays('b');
    app.service.changed();
    await app.service.register();
    await flush();
    expect(sent(app)).toHaveLength(1);
    app.api.publishNowPlaying.mockResolvedValue(undefined);
    await open(app);
    expect(sent(app)).toHaveLength(2);
  });

  it('sends what changed while it was sending, once', async () => {
    const app = setup();
    await open(app);
    let done = () => {};
    app.api.publishNowPlaying.mockImplementationOnce(
      () => new Promise<void>(resolve => (done = resolve)),
    );
    for (const id of ['a', 'b', 'c']) {
      app.own.playing = plays(id);
      app.service.changed();
      await flush();
    }
    expect(sent(app)).toHaveLength(1);
    done();
    await flush();
    expect(sent(app).map(state => state.trackId)).toEqual(['a', 'c']);
  });

  it('tells nothing when it may not be played on, nor in a tab', async () => {
    for (const options of [
      { playHere: async () => false },
      { isApp: () => false },
    ]) {
      const app = setup(options);
      app.own.playing = plays('a');
      await open(app);
      app.service.changed();
      await flush();
      expect(sent(app)).toEqual([]);
    }
  });

  it('has nothing of its own while another device plays here', async () => {
    const app = setup();
    app.own.playing = plays('a');
    await open(app);
    await app.service.handle(command({ type: 'load', trackId: 't1' }));
    await flush();
    expect(sent(app).at(-1)).toEqual({ transport: 'idle' });
    app.service.takeOver();
    await flush();
    expect(sent(app).at(-1)).toMatchObject({ trackId: 'a' });
  });

  it('presses its buttons, and answers, without being controlled', async () => {
    const app = setup();
    const { service, followed, api } = app;
    app.own.playing = plays('a');
    await service.handleRemote({
      requestId: 'f1',
      from: 'Phone',
      command: { type: 'next' },
    });
    expect(followed.next).toHaveBeenCalled();
    expect(service.controlledBy).toBeUndefined();
    expect(api.report).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      { requestId: 'f1', state: expect.anything() },
    );
    await service.handleRemote({
      requestId: 'f2',
      command: { type: 'seek', positionMs: 5000 },
    });
    expect(followed.seek).toHaveBeenCalledWith(5000);
    followed.play.mockRejectedValueOnce(
      new ReceiverError('AUTOPLAY_BLOCKED', 'Click once'),
    );
    await service.handleRemote({ requestId: 'f3', command: { type: 'play' } });
    expect(api.report).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        requestId: 'f3',
        error: { code: 'AUTOPLAY_BLOCKED', message: 'Click once' },
      }),
    );
  });

  it('adds tracks to what plays', async () => {
    const { service, followed, own } = setup();
    own.playing = plays('a');
    await service.handleRemote({
      requestId: 'f1',
      command: { type: 'append', trackIds: ['x', 'y'] },
    });
    expect(followed.append).toHaveBeenCalledWith(['x', 'y']);
  });

  it('tells of a longer queue while the track is the same', async () => {
    const { service, api, own } = setup();
    own.playing = plays('a');
    service.streamOpened();
    await vi.waitFor(() => expect(api.publishNowPlaying).toHaveBeenCalled());
    await flush();
    const first = api.publishNowPlaying.mock.lastCall![2];
    api.publishNowPlaying.mockClear();
    const { queue } = own.playing;
    own.playing = {
      ...own.playing,
      queue: () => ({ ...queue(), trackIds: [...queue().trackIds, 'new'] }),
    };
    service.queueChanged();
    await vi.waitFor(() => expect(api.publishNowPlaying).toHaveBeenCalled());
    const next = api.publishNowPlaying.mock.lastCall![2];
    expect(next.revision).not.toBe(first.revision);
    expect(next.queue?.trackIds.at(-1)).toBe('new');
    service.streamClosed();
  });

  it('says that it takes tracks to add, but not to an older server', async () => {
    const { service, api } = setup();
    const register = api.register as unknown as ReturnType<typeof vi.fn>;
    register.mockImplementation(async (_server, _id, { append }) => {
      if (append) throw Object.assign(new Error('Bad'), { status: 400 });
    });
    service.streamOpened();
    await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(2));
    expect(register.mock.calls.map(([, , sent]) => sent.append)).toEqual([
      true,
      undefined,
    ]);
    await flush();
    await service.register();
    expect(register).toHaveBeenCalledTimes(3);
    // updated and restarted: asked again
    register.mockImplementation(async () => {});
    service.streamClosed();
    service.streamOpened();
    await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(4));
    expect(register.mock.lastCall![2].append).toBe(true);
    service.streamClosed();
  });

  it('jumps in the queue others see, and refuses one of an older queue', async () => {
    const app = setup();
    app.own.playing = plays('a');
    await open(app);
    const { revision } = sent(app)[0] as { revision: string };
    const jump = (index: number) =>
      app.service.handleRemote({
        requestId: 'f1',
        command: { type: 'jump', revision, index },
      });
    await jump(1);
    // the dropped file before it counts here
    expect(app.followed.jump).toHaveBeenCalledWith(2);
    // changed, but not told yet: the track that plays is the same
    app.own.playing = plays('a', {
      queue: () => ({ trackIds: ['a', 'x', 'y'], index: 0 }),
    });
    await jump(1);
    await flush();
    expect(app.followed.jump).toHaveBeenCalledOnce();
    expect(app.api.report).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        error: expect.objectContaining({ code: 'QUEUE_CHANGED' }),
      }),
    );
    expect(sent(app).at(-1)?.queue?.trackIds).toEqual(['a', 'x', 'y']);
  });

  it('answers when the music takes long to start, and goes on with the next', async () => {
    const { service, followed, api } = setup({ remoteWaitMs: 5 });
    followed.next.mockReturnValueOnce(new Promise(() => {}));
    await service.handleRemote({ requestId: 'f1', command: { type: 'next' } });
    await service.handleRemote({ requestId: 'f2', command: { type: 'pause' } });
    expect(api.report).toHaveBeenCalledTimes(2);
    expect(followed.pause).toHaveBeenCalled();
  });

  it('cuts a queue past the limit around the track', async () => {
    const app = setup();
    const trackIds = Array.from({ length: 25_000 }, (_, at) => `t${at}`);
    for (const index of [0, 12_345, 24_999]) {
      app.own.playing = plays(`t${index}`, {
        queue: () => ({ trackIds, index }),
      });
      await open(app);
      const state = sent(app).at(-1)!;
      expect(state.queue?.trackIds).toHaveLength(10_000);
      expect(state.queue?.trackIds[state.index!]).toBe(`t${index}`);
    }
  });
});

describe('the device', () => {
  it('is named from the browser and system', () => {
    expect(
      defaultDeviceName(
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36',
      ),
    ).toBe('Chrome on Linux');
    expect(
      defaultDeviceName(
        'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36',
      ),
    ).toBe('Chrome on Android');
    expect(
      defaultDeviceName(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('Safari on iPhone');
    expect(
      defaultDeviceName(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36 Edg/143.0',
      ),
    ).toBe('Edge on Windows');
  });

  it('is a phone or a computer', () => {
    expect(deviceKind('Mozilla/5.0 (Linux; Android 16) Mobile')).toBe('phone');
    expect(deviceKind('Mozilla/5.0 (X11; Linux x86_64)')).toBe('computer');
  });
});

describe('the name of this device', () => {
  it('tells a development version from a release', () => {
    const dev = '5.17.0-dev.c034b933.changed';
    expect(listedDeviceName(' Laptop ', '5.17.0')).toBe('Laptop');
    expect(listedDeviceName(' Laptop ', dev)).toBe('Laptop [dev]');
    expect(listedDeviceName('', dev)).toBe(`${defaultDeviceName()} [dev]`);
    // the server takes names of up to 100 characters
    expect(listedDeviceName('x'.repeat(100), dev)).toBe(
      `${'x'.repeat(94)} [dev]`,
    );
  });

  it.each([
    ['the one chosen', ' Laptop ', 'Laptop'],
    ['the default without one', '', defaultDeviceName()],
    [
      'the default for a stored value that is no name',
      false,
      defaultDeviceName(),
    ],
  ])('is %s', async (_, stored, name) => {
    await setSetting('deviceName', stored as string);
    const setClientName = vi.fn();
    const service = new ReceiverService({
      isApp: () => true,
      clientId: async () => 'k1F3s9aQ',
      setClientName,
    });
    await service.updateName();
    expect(setClientName).toHaveBeenCalledWith(name, 'k1F3s9aQ');
  });
});
