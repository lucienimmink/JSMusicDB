import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../musicdb';
import { correction, DeviceClock, ShadowAudio } from './shadow-audio';

const { createMediaResource } = vi.hoisted(() => ({
  createMediaResource: vi.fn(async (_server: string, file: string) => ({
    url: `/${file}`,
  })),
}));
vi.mock('../../utils/node-mp3stream', () => ({
  getServer: async () => 'http://server.test',
  createMediaResource,
  resolveMediaResourceUrl: (url: string, server: string) => server + url,
}));

describe('the clock of a device', () => {
  it('trusts the report that was the least late', () => {
    const clock = new DeviceClock();
    // on its way for 80, 20 and 150 ms
    expect(clock.at(10 - 0.08, 100)).toBeCloseTo(9.92);
    expect(clock.at(11 - 0.02, 101)).toBeCloseTo(10.98);
    expect(clock.at(12 - 0.15, 102)).toBeCloseTo(11.98);
  });

  it('starts again after a seek, either way', () => {
    const clock = new DeviceClock();
    clock.at(10, 100);
    expect(clock.at(60, 101)).toBeCloseTo(60);
    expect(clock.at(5, 102)).toBeCloseTo(5);
  });
});

describe('bringing the audio to where the device is', () => {
  it('leaves it alone when it is near enough', () => {
    expect(correction(0.005)).toEqual({ jump: false, rate: 1 });
  });
  it('plays a little faster or slower, never by much', () => {
    expect(correction(0.02).rate).toBeCloseTo(1.02);
    expect(correction(-0.02).rate).toBeCloseTo(0.98);
    expect(correction(0.2).rate).toBeCloseTo(1.04);
  });
  it('jumps when it is far off', () => {
    expect(correction(3)).toEqual({ jump: true, rate: 1 });
    expect(correction(-3).jump).toBe(true);
  });
});

describe('going on to the next track', () => {
  const track = (url: string) =>
    ({ source: { url }, duration: 100_000 }) as unknown as Track;
  const first = track('first.flac');
  const second = track('second.flac');
  let elements: FakeAudio[];
  let shadow: ShadowAudio;
  let followed: {
    track: Track;
    position: number;
    paused: boolean;
    next: () => Track | undefined;
  };

  class FakeAudio extends EventTarget {
    src = '';
    paused = true;
    currentTime = 0;
    playbackRate = 1;
    constructor() {
      super();
      elements.push(this);
    }
    hasAttribute() {
      return !!this.src;
    }
    removeAttribute() {
      this.src = '';
    }
    load() {}
    pause() {
      this.paused = true;
    }
    async play() {
      this.paused = false;
      this.dispatchEvent(new Event('playing'));
    }
  }
  const node = () => ({
    gain: { value: 1 },
    connect: (to: unknown) => to,
  });
  const loaded = () => elements.map(({ src }) => src.split('/').pop());

  beforeEach(() => {
    vi.useFakeTimers();
    createMediaResource.mockClear();
    elements = [];
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal(
      'AudioContext',
      class {
        destination = node();
        createGain = node;
        createMediaElementSource = node;
        resume = async () => {};
        close = async () => {};
      },
    );
    followed = {
      track: first,
      position: 50,
      paused: false,
      next: () => second,
    };
    shadow = new ShadowAudio(() => followed);
  });
  afterEach(() => {
    shadow.dispose();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('loads it only when this one is almost over, and once', async () => {
    await vi.advanceTimersByTimeAsync(1000);
    expect(loaded()).toEqual(['first.flac', '']);
    followed.position = 85;
    await vi.advanceTimersByTimeAsync(1000);
    expect(loaded()).toEqual(['first.flac', 'second.flac']);
    expect(createMediaResource).toHaveBeenCalledTimes(2);
    expect(elements.map(({ paused }) => paused)).toEqual([false, true]);
  });

  it('plays what is loaded when the device moves on', async () => {
    followed.position = 85;
    await vi.advanceTimersByTimeAsync(1000);
    followed.track = second;
    followed.position = 0;
    await vi.advanceTimersByTimeAsync(250);
    expect(loaded()).toEqual(['', 'second.flac']);
    expect(elements.map(({ paused }) => paused)).toEqual([true, false]);
    expect(createMediaResource).toHaveBeenCalledTimes(2);
  });

  it('loads another track when that is chosen instead', async () => {
    followed.position = 85;
    await vi.advanceTimersByTimeAsync(1000);
    followed.track = track('other.flac');
    followed.position = 0;
    await vi.advanceTimersByTimeAsync(500);
    expect(loaded()).toEqual(['other.flac', 'second.flac']);
    expect(elements[0].paused).toBe(false);
  });
});
