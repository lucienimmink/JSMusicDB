// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { Track } from '../musicdb';
import { LocalOutput, type LocalOutputHost } from './local-output';

/** Two audio elements, and an output that plays `a` from the first. */
const setup = () => {
  const root = document.createElement('div');
  root.innerHTML = '<audio data-deck="0"></audio><audio data-deck="1"></audio>';
  document.body.append(root);
  const [first, second] = [...root.querySelectorAll('audio')];
  for (const audio of [first, second]) {
    audio.play = vi.fn(async () => {});
    audio.pause = vi.fn();
    audio.load = vi.fn();
  }
  const host = {
    element: (deck: number) =>
      root.querySelector<HTMLAudioElement>(`audio[data-deck="${deck}"]`),
    renewAudio: async () => {},
    sourceChanged: vi.fn(),
    localUrl: vi.fn(),
    gain: async () => 0,
    started: vi.fn(),
    playing: vi.fn(),
    paused: vi.fn(),
    time: vi.fn(),
    ended: vi.fn(),
    buffered: vi.fn(),
    loadStart: vi.fn(),
    seeked: vi.fn(),
    failed: vi.fn(),
    reload: vi.fn(),
  } satisfies LocalOutputHost;
  const output = new LocalOutput(host, track => track.id);
  const tracks = ['a', 'b', 'c'].map(
    id =>
      ({
        id,
        duration: 200_000,
        source: { url: `/${id}.flac` },
      }) as unknown as Track,
  );
  // as if it loaded and plays `a`
  Object.assign(output, { track: tracks[0] });
  first.src = '/stream/a';
  return { output, host, first, second, tracks };
};

/** An element's own event, as the view hands it to the output. */
const fire = (output: LocalOutput, audio: HTMLAudioElement, type: string) => {
  const handler = output.events[type as keyof LocalOutput['events']];
  const event = new Event(type);
  Object.defineProperty(event, 'target', { value: audio });
  handler(event);
};

describe('LocalOutput without a pause between tracks', () => {
  it('plays the next track from the element that loaded it', async () => {
    const { output, host, first, second, tracks } = setup();
    second.src = '/stream/b';
    (output as any).switchTo(second, tracks[1], 0);
    expect(output.element).toBe(second);
    expect(second.play).toHaveBeenCalled();
    expect(first.pause).toHaveBeenCalled();
    expect(first.getAttribute('src')).toBeNull();
    await vi.waitFor(() => expect(host.started).toHaveBeenCalledWith(0));
    expect(second.getAttribute('src')).toBe('/stream/b');
  });

  it('heeds the events of the element that plays only', () => {
    const { output, host, first, second } = setup();
    fire(output, second, 'ended');
    expect(host.ended).not.toHaveBeenCalled();
    fire(output, first, 'ended');
    expect(host.ended).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('asks for the track to load as usual when the loaded element cannot play', async () => {
    const { output, host, second, tracks } = setup();
    second.play = vi.fn(async () => {
      throw new Error('NotAllowedError');
    });
    (output as any).switchTo(second, tracks[1], 0);
    await vi.waitFor(() =>
      expect(host.reload).toHaveBeenCalledExactlyOnceWith(tracks[1]),
    );
  });

  it('does not follow at once when nothing loaded for the track', () => {
    const { output, tracks } = setup();
    expect(
      output.advance(tracks[1], { atSegmentEnd: false, gain: 0 }),
    ).toBeUndefined();
  });
});

/** What an audio element has loaded, in seconds. */
const loads = (audio: HTMLAudioElement, ...parts: [number, number][]) =>
  Object.defineProperty(audio, 'buffered', {
    configurable: true,
    value: {
      length: parts.length,
      start: (part: number) => parts[part][0],
      end: (part: number) => parts[part][1],
    },
  });

describe('LocalOutput and what has loaded', () => {
  it('tells it of a track that loaded before its turn, once it plays', () => {
    const { output, host, second, tracks } = setup();
    second.src = '/stream/b';
    loads(second, [0, 200]);
    fire(output, second, 'progress');
    expect(host.buffered).not.toHaveBeenCalled();
    (output as any).switchTo(second, tracks[1], 0);
    fire(output, second, 'timeupdate');
    fire(output, second, 'timeupdate');
    expect(host.buffered).toHaveBeenCalledExactlyOnceWith(0, 200_000);
  });

  it('tells of the part where it plays, not the last one', () => {
    const { output, host, first } = setup();
    loads(first, [0, 40], [120, 150]);
    first.currentTime = 10;
    fire(output, first, 'progress');
    expect(host.buffered).toHaveBeenLastCalledWith(0, 40_000);
    first.currentTime = 130;
    fire(output, first, 'timeupdate');
    expect(host.buffered).toHaveBeenLastCalledWith(120_000, 150_000);
  });

  it('counts from the start of a cue sheet track', () => {
    const { output, host, first } = setup();
    Object.assign(output, {
      track: {
        id: 'a#2',
        duration: 300_000,
        segment: { start: 300, end: 600 },
      },
    });
    loads(first, [0, 450]);
    first.currentTime = 330;
    fire(output, first, 'timeupdate');
    expect(host.buffered).toHaveBeenCalledExactlyOnceWith(0, 150_000);
  });
});

describe('LocalOutput times', () => {
  it('counts from the start of a cue sheet track, in its file', () => {
    const { output, host, first } = setup();
    Object.assign(output, {
      track: {
        id: 'a#2',
        duration: 300_000,
        segment: { start: 300, end: 600 },
      },
    });
    first.currentTime = 330;
    fire(output, first, 'timeupdate');
    expect(host.time).toHaveBeenCalledWith(30, first.duration);
  });

  it('ends a cue sheet track at its end, inside its file', () => {
    const { output, host, first } = setup();
    Object.assign(output, {
      track: { id: 'a#1', duration: 300_000, segment: { start: 0, end: 300 } },
    });
    first.currentTime = 300.2;
    fire(output, first, 'timeupdate');
    expect(host.ended).toHaveBeenCalledExactlyOnceWith(true);
    expect(host.time).not.toHaveBeenCalled();
  });

  it('is where the audio is now, once it has its audio', () => {
    const { output, first } = setup();
    first.removeAttribute('src');
    expect(output.currentTime()).toBeUndefined();
    first.src = 'https://music.example/a.flac';
    first.currentTime = 3.6;
    expect(output.currentTime()).toBe(3.6);
    Object.assign(output, {
      track: { id: 'a', duration: 8000, segment: { start: 2, end: 10 } },
    });
    expect(output.currentTime()).toBeCloseTo(1.6);
  });

  it('tells of a seek, where to', () => {
    const { output, host, first } = setup();
    first.currentTime = 90;
    fire(output, first, 'seeked');
    expect(host.seeked).toHaveBeenCalledExactlyOnceWith(90);
  });
});
