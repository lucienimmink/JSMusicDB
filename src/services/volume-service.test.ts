import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaybackTarget } from '../api/node-mp3stream/playback';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
}));
vi.mock('../utils/node-mp3stream', () => ({
  getServer: async () => 'https://music.example',
}));
const api = vi.hoisted(() => ({
  setPlaybackVolume: vi.fn<(...args: unknown[]) => Promise<void>>(
    async () => {},
  ),
  getPlaybackState: vi.fn<(...args: unknown[]) => Promise<{ volume: number }>>(
    async () => ({
      volume: 0.3,
    }),
  ),
}));
vi.mock('../api/node-mp3stream/playback', () => api);

const { targetsService } = await import('./targets-service');
const { VolumeService } = await import('./volume-service');

const device = (id: string, volume = true): PlaybackTarget => ({
  id,
  type: 'cast',
  name: id,
  available: true,
  capabilities: {
    play: true,
    pause: true,
    stop: true,
    seek: true,
    volume,
    mute: volume,
  },
});
const settle = () => vi.advanceTimersByTimeAsync(0);

let service: InstanceType<typeof VolumeService>;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  for (const target of [device('tv'), device('fixed', false)])
    targetsService.handle({ type: 'target-added', target });
  service = new VolumeService();
  service.follow();
});
afterEach(async () => {
  await targetsService.select(undefined);
  vi.useRealTimers();
});

describe('the volume on this device', () => {
  it('is full until it is set, within its limits, and mutes', async () => {
    expect(service.state).toEqual({
      available: true,
      canMute: true,
      level: 1,
      muted: false,
    });
    expect(service.gain).toBe(1);
    await service.setLevel(0.5);
    expect(service.gain).toBe(0.125);
    await service.setMuted(true);
    expect(service.gain).toBe(0);
    expect(service.state.level).toBe(0.5);
    await service.setLevel(7);
    expect(service.state.level).toBe(1);
    await expect(service.setLevel(NaN)).rejects.toThrow();
    expect(api.setPlaybackVolume).not.toHaveBeenCalled();
  });

  it('is full again when its plugin stops, but not when that is updated', async () => {
    await service.setLevel(0.2);
    service.release();
    await service.setLevel(0.3);
    await vi.advanceTimersByTimeAsync(2000);
    expect(service.state.level).toBe(0.3);
    service.release();
    await vi.advanceTimersByTimeAsync(2000);
    expect(service.gain).toBe(1);
  });
});

describe('the volume on another device', () => {
  it('is what the device says, and leaves that of this one', async () => {
    await service.setLevel(0.6);
    await targetsService.select('tv');
    expect(service.state.level).toBeUndefined();
    await settle();
    expect(service.state.level).toBe(0.3);
    targetsService.handle({
      type: 'volume',
      targetId: 'tv',
      data: { volume: 0.4, muted: true },
    });
    expect(service.state).toMatchObject({ level: 0.4, muted: true });
    targetsService.handle({
      type: 'volume',
      targetId: 'fixed',
      data: { volume: 0.9 },
    });
    expect(service.state.level).toBe(0.4);
    await targetsService.select(undefined);
    expect(service.state).toMatchObject({ level: 0.6, muted: false });
  });

  it('gets the last of a drag, one at a time, without jumping back', async () => {
    await targetsService.select('tv');
    await settle();
    const steps = [0.5, 0.6, 0.7].map(level => service.setLevel(level));
    targetsService.handle({
      type: 'volume',
      targetId: 'tv',
      data: { volume: 0.3 },
    });
    expect(service.state.level).toBe(0.7);
    await Promise.all(steps);
    expect(api.setPlaybackVolume.mock.calls).toEqual([
      ['https://music.example', 'tv', { volume: 0.7 }],
    ]);
    // what the device made of it
    api.getPlaybackState.mockResolvedValueOnce({ volume: 0.65 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(service.state.level).toBe(0.65);
    expect(service.gain).toBe(1);
  });

  it('tells when the device does not take it, and reads it again', async () => {
    await targetsService.select('tv');
    await settle();
    api.setPlaybackVolume.mockRejectedValueOnce(new Error('No'));
    await expect(service.setLevel(0.9)).rejects.toThrow('No');
    await vi.advanceTimersByTimeAsync(1000);
    expect(service.state.level).toBe(0.3);
    await service.setLevel(0.8);
    expect(api.setPlaybackVolume).toHaveBeenCalledTimes(2);
  });

  it('is not available where the device keeps it to itself', async () => {
    await targetsService.select('fixed');
    await settle();
    expect(service.state).toMatchObject({ available: false, canMute: false });
    await expect(service.setLevel(0.5)).rejects.toThrow();
    await expect(service.setMuted(true)).rejects.toThrow();
    expect(api.getPlaybackState).not.toHaveBeenCalled();
  });
});
