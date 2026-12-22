// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { PlaybackCommand } from '../api/node-mp3stream/playback';
import {
  defaultDeviceName,
  deviceKind,
  ReceiverError,
  ReceiverService,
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
  const controller: ReceiverController = {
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
