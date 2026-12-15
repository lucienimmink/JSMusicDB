// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../musicdb';
import { DropAlbums } from '../../utils/drop/build';
import { dropped } from '../../utils/drop/test-helpers';
import {
  continuesInto,
  pastEnd,
  SegmentClock,
  trackLength,
  trackTime,
} from './segment';

const albums = new DropAlbums();
const part = (path: string, start: number, end?: number) => {
  const track = dropped(path, { duration: 600 }, albums);
  track.segment = { start, end };
  return track;
};
const one = part('A/album.flac', 0, 300);
const two = part('A/album.flac', 300);

const media = (currentTime: number, paused = false, playbackRate = 1) =>
  ({ currentTime, paused, playbackRate }) as HTMLMediaElement;

describe('positions in a segment', () => {
  it('are relative to where the track starts in its file', () => {
    expect(trackTime(two, 330)).toBe(30);
    expect(trackLength(one, 600)).toBe(300);
    expect(trackLength(two, 600)).toBe(300);
    expect(pastEnd(one, 299.9)).toBe(false);
    expect(pastEnd(one, 300)).toBe(true);
    expect(pastEnd(two, 900)).toBe(false);
  });

  it('are the same for a cue sheet track of the collection', () => {
    const inCollection = (start: number, end?: number) =>
      ({
        id: `c${start}`,
        source: { url: 'Opeth/Blackwater Park.flac' },
        segment: { start, end },
      }) as unknown as Track;
    const first = inCollection(0, 300);
    const second = inCollection(300);
    expect(trackTime(second, 330)).toBe(30);
    expect(trackLength(first, 600)).toBe(300);
    expect(continuesInto(first, second)).toBe(true);
    expect(continuesInto(first, one)).toBe(false);
  });

  it('go on gaplessly into the next track of the same file', () => {
    expect(continuesInto(one, two)).toBe(true);
    expect(continuesInto(two, one)).toBe(false);
    expect(continuesInto(one, part('B/album.flac', 300))).toBe(false);
  });
});

describe('the segment clock', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('ends the segment at its end, at the playback rate', () => {
    const onEnd = vi.fn();
    const clock = new SegmentClock(onEnd);
    clock.schedule(media(290, false, 2), one);
    vi.advanceTimersByTime(4_900);
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('sets the time again after a seek, and stops on pause', () => {
    const onEnd = vi.fn();
    const clock = new SegmentClock(onEnd);
    clock.schedule(media(200), one);
    clock.schedule(media(299), one);
    vi.advanceTimersByTime(1_000);
    expect(onEnd).toHaveBeenCalledOnce();
    clock.schedule(media(200), one);
    clock.schedule(media(200, true), one);
    vi.advanceTimersByTime(200_000);
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('ends at once when past the end, and never for a track that plays to the end of its file', () => {
    const onEnd = vi.fn();
    const clock = new SegmentClock(onEnd);
    clock.schedule(media(301), one);
    expect(onEnd).toHaveBeenCalledOnce();
    clock.schedule(media(0), two);
    vi.advanceTimersByTime(1_000_000);
    expect(onEnd).toHaveBeenCalledOnce();
  });
});
