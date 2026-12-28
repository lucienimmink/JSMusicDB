// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
}));
vi.mock('../components/musicdb', () => ({ default: Promise.resolve({}) }));
vi.mock('../utils/node-mp3stream', () => ({
  getServer: async () => undefined,
}));

const { FollowService } = await import('./follow-service');
const { TargetsService } = await import('./targets-service');

const desktop = {
  id: 'jsmusicdb:d1',
  type: 'jsmusicdb' as const,
  name: 'Desktop',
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
const playing = {
  transport: 'playing' as const,
  trackId: 't1',
  positionMs: 10_000,
  durationMs: 60_000,
  revision: 'r1',
  index: 0,
};

const setup = () => {
  let now = 0;
  const targets = new TargetsService();
  targets.handle({ type: 'target-added', target: desktop });
  const says = (data: object) =>
    targets.handle({
      type: 'now-playing',
      targetId: desktop.id,
      data: data as never,
    });
  const read = vi.fn(async (): Promise<any> => ({
    ...targets.targets[0]?.nowPlaying,
    queue: { name: 'Souvenirs', trackIds: ['t1', 't2'] },
  }));
  const send = vi.fn(async () => {});
  const service = new FollowService({
    targets,
    server: async () => 'https://music.example',
    read,
    send,
    names: async id => ({ title: `Title of ${id}`, artist: 'The Gathering' }),
    now: () => now,
  });
  const ended = vi.fn();
  service.on('ended', ended);
  return {
    targets,
    service,
    says,
    read,
    send,
    ended,
    pass: (ms: number) => (now += ms),
  };
};
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('FollowService', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('offers the devices that play something, by name and track', async () => {
    const { service, says, targets } = setup();
    expect(service.playing).toEqual([]);
    says(playing);
    await settle();
    expect(service.playing).toMatchObject([
      {
        target: { name: 'Desktop' },
        title: 'Title of t1',
        artist: 'The Gathering',
      },
    ]);
    says({ transport: 'paused', title: 'Dropped', artist: 'Someone' });
    expect(service.playing[0].title).toBe('Dropped');
    // its music is this device's
    await targets.select(desktop.id);
    expect(service.playing).toEqual([]);
    await targets.select(undefined);
    says({ transport: 'idle' });
    expect(service.playing).toEqual([]);
  });

  it('offers one that is paused, until it is put away or plays again', () => {
    const { service, says } = setup();
    const paused = { ...playing, transport: 'paused' as const };
    says(paused);
    expect(service.offer?.target.name).toBe('Desktop');
    service.dismiss(desktop.id);
    says({ ...paused, trackId: 't2' });
    expect(service.offer).toBeUndefined();
    says(playing);
    expect(service.offer).toBeDefined();
    // put away while it played: a pause doesn't bring it back
    service.dismiss(desktop.id);
    says(paused);
    says(playing);
    expect(service.offer).toBeUndefined();
  });

  it('offers one that plays before one that is paused', () => {
    const { service, says, targets } = setup();
    says({ ...playing, transport: 'paused' });
    targets.handle({
      type: 'target-added',
      target: {
        ...desktop,
        id: 'jsmusicdb:kitchen',
        name: 'Kitchen',
        nowPlaying: playing,
      },
    });
    expect(service.offer?.target.name).toBe('Kitchen');
  });

  it('offers one that plays, not one that is put away', () => {
    const { service, says } = setup();
    says(playing);
    expect(service.offer?.target.name).toBe('Desktop');
    service.dismiss(desktop.id);
    says({ ...playing, trackId: 't2' });
    expect(service.offer).toBeUndefined();
    // still in Play on
    expect(service.playing).toHaveLength(1);
    // it stopped: what it plays next is offered again
    says({ transport: 'idle' });
    says(playing);
    expect(service.offer).toBeDefined();
  });

  it('still knows what a device plays after its registration is updated', () => {
    const { service, says, targets } = setup();
    says(playing);
    targets.handle({
      type: 'target-updated',
      target: { ...desktop, name: 'Study' },
    });
    expect(service.playing[0].target.name).toBe('Study');
  });

  it('follows one, and moves its position on by itself', async () => {
    const { service, says, pass } = setup();
    says(playing);
    service.follow(desktop.id);
    await settle();
    expect(service.followed?.name).toBe('Desktop');
    pass(5000);
    expect(service.positionMs).toBe(15_000);
    pass(500_000);
    expect(service.positionMs).toBe(60_000);
    says({ ...playing, transport: 'paused', positionMs: 20_000 });
    pass(5000);
    expect(service.positionMs).toBe(20_000);
  });

  it('reads the queue only when it is another one', async () => {
    const { service, says, read } = setup();
    says(playing);
    service.follow(desktop.id);
    await settle();
    expect(service.queue?.trackIds).toEqual(['t1', 't2']);
    says({ ...playing, trackId: 't2', index: 1 });
    await settle();
    expect(read).toHaveBeenCalledTimes(1);
    says({ ...playing, revision: 'r2' });
    await settle();
    expect(read).toHaveBeenCalledTimes(2);
    expect(service.queue?.revision).toBe('r2');
  });

  it('presses the buttons there, and nowhere once it stopped', async () => {
    const { service, says, send } = setup();
    says(playing);
    service.follow(desktop.id);
    await service.send({ type: 'next' });
    expect(send).toHaveBeenCalledWith('https://music.example', desktop.id, {
      type: 'next',
    });
    service.stop();
    await service.send({ type: 'next' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('stops when the device plays nothing any more, not between two playlists', async () => {
    const { service, says, ended } = setup();
    says(playing);
    service.follow(desktop.id);
    says({ transport: 'idle' });
    await vi.advanceTimersByTimeAsync(2000);
    says(playing);
    await vi.advanceTimersByTimeAsync(5000);
    expect(service.followed).toBeDefined();
    says({ transport: 'idle' });
    await vi.advanceTimersByTimeAsync(3000);
    expect(service.followed).toBeUndefined();
    expect(ended.mock.calls[0][0]).toEqual({ name: 'Desktop' });
  });

  it('waits a while for a device that went away', async () => {
    const { service, says, targets, ended } = setup();
    says(playing);
    service.follow(desktop.id);
    targets.handle({ type: 'target-removed', targetId: desktop.id });
    await vi.advanceTimersByTimeAsync(10_000);
    targets.handle({ type: 'target-added', target: desktop });
    says(playing);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(service.followed).toBeDefined();
    targets.handle({ type: 'target-removed', targetId: desktop.id });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(service.followed).toBeUndefined();
    expect(ended).toHaveBeenCalledTimes(1);
  });
});
