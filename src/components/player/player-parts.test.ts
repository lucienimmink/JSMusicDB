// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => ({ times: [] as number[] }));
vi.mock('../../utils/player', () => ({
  setCurrentTime: async (time: number) => void stored.times.push(time),
}));
vi.mock('../../utils/node-mp3stream', () => ({
  getServer: async () => 'https://music.example',
}));

const { replayGain } = await import('./audio-graph');
const { shouldScrobble } = await import('./scrobbling');
const { PositionStore } = await import('./position-store');
const { StreamRecovery } = await import('./stream-recovery');

describe('replayGain', () => {
  const track = { trackGain: -4, album: { albumGain: -7 } } as any;

  it('takes the album gain for an album, and a dropped album', () => {
    expect(replayGain({ type: 'album' } as any, track)).toBe(-7);
    expect(replayGain({ type: 'dropped', album: {} } as any, track)).toBe(-7);
  });

  it('takes the track gain for any other playlist', () => {
    expect(replayGain({ type: 'random' } as any, track)).toBe(-4);
    expect(replayGain(undefined, track)).toBe(-4);
  });

  it('turns an untagged track down, and never up', () => {
    expect(replayGain(undefined, { trackGain: 0 } as any)).toBe(-11);
    expect(replayGain(undefined, {} as any)).toBe(-11);
    expect(replayGain(undefined, { trackGain: 3 } as any)).toBe(0);
  });
});

describe('shouldScrobble', () => {
  const at = (duration: number, position: number) =>
    shouldScrobble({ duration, position } as any);

  it('counts a play from half the track or four minutes', () => {
    expect(at(200_000, 99_000)).toBe(false);
    expect(at(200_000, 101_000)).toBe(true);
    expect(at(600_000, 241_000)).toBe(true);
  });

  it('never counts a track of 30 seconds or less', () => {
    expect(at(30_000, 29_000)).toBe(false);
  });
});

describe('PositionStore', () => {
  beforeEach(() => (stored.times = []));

  it('stores every five seconds, and at once when forced', () => {
    const position = new PositionStore();
    position.save(0);
    position.save(4);
    position.save(5);
    position.save(6, true);
    expect(stored.times).toEqual([0, 5, 6]);
  });

  it('stores nothing once closed', () => {
    const position = new PositionStore();
    position.closed = true;
    position.save(10, true);
    expect(stored.times).toEqual([]);
  });
});

describe('StreamRecovery', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    const audio = Object.assign(new EventTarget(), {
      paused: false,
      currentTime: 42,
      error: null,
      src: '',
      load: vi.fn(),
      play: vi.fn(async () => {}),
    });
    const fail = vi.fn();
    const host = {
      audio: () => audio as any,
      track: () => ({ id: 't' }) as any,
      generation: () => 1,
      shouldResume: () => true,
      hasError: () => false,
      lastPosition: () => 40,
      trackUrl: vi.fn(async () => 'https://music.example/t'),
      fail,
    };
    return { audio, host, fail, stream: new StreamRecovery(host) };
  };

  it('reloads a stalled stream and plays on from where it was', async () => {
    const { audio, stream } = setup();
    stream.watch();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(audio.src).toBe('https://music.example/t');
    audio.dispatchEvent(new Event('loadedmetadata'));
    await vi.advanceTimersByTimeAsync(0);
    expect(audio.currentTime).toBe(42);
    expect(audio.play).toHaveBeenCalled();
  });

  it('does not reload once the stream moves again', async () => {
    const { host, stream } = setup();
    stream.watch();
    stream.reset();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(host.trackUrl).not.toHaveBeenCalled();
  });

  it('gives up after two tries', async () => {
    const { audio, fail, stream } = setup();
    for (let i = 0; i < 2; i++) {
      const recovering = stream.recover(1, true);
      await vi.advanceTimersByTimeAsync(0);
      audio.dispatchEvent(new Event('loadedmetadata'));
      await recovering;
    }
    await stream.recover(1, true);
    expect(fail).toHaveBeenCalledWith(
      new Error('Audio stream remained stalled after recovery attempts'),
    );
  });

  it('leaves a recovery of an earlier track alone', async () => {
    const { host, stream } = setup();
    await stream.recover(0, true);
    expect(host.trackUrl).not.toHaveBeenCalled();
  });
});
