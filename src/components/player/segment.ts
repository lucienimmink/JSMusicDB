import type { Track } from '../musicdb';
import { isLocalTrack } from '../musicdb/local';

/**
 * Tracks that play part of a file: the tracks of a cue sheet, dropped or
 * in the collection. Their positions are relative to the segment everywhere
 * the app shows or keeps one; the audio element works in the file's own
 * time.
 */

/** Where in its file a track starts, in seconds. */
export const segmentStart = (track: Track | null | undefined) =>
  track?.segment?.start ?? 0;

/** Where in its file a track ends, when it ends before the file does. */
export const segmentEnd = (track: Track | null | undefined) =>
  track?.segment?.end;

/** The position in the track, from the position in its file. */
export const trackTime = (track: Track | null | undefined, fileTime: number) =>
  Math.max(0, fileTime - segmentStart(track));

/** The track's length in seconds, from the file's when it plays to the end. */
export const trackLength = (
  track: Track | null | undefined,
  fileDuration: number,
) => {
  const end = segmentEnd(track) ?? fileDuration;
  return Math.max(0, end - segmentStart(track));
};

/** Whether the file has reached the end of the track. */
export const pastEnd = (track: Track | null | undefined, fileTime: number) => {
  const end = segmentEnd(track);
  return end !== undefined && fileTime >= end;
};

/** Whether two tracks play the same file. */
export const sameFile = (
  a: Track | null | undefined,
  b: Track | null | undefined,
) => {
  if (isLocalTrack(a) || isLocalTrack(b)) {
    return isLocalTrack(a) && isLocalTrack(b) && a.local.path === b.local.path;
  }
  const file = a?.source?.url;
  return !!file && file === b?.source?.url;
};

/**
 * Whether `next` goes on where `track` ends, in the same file: the player
 * keeps playing, without loading or seeking, so a cue sheet stays
 * gapless, as it is on the disc.
 */
export const continuesInto = (
  track: Track | null | undefined,
  next: Track | null | undefined,
) => {
  const end = segmentEnd(track);
  return (
    end !== undefined &&
    sameFile(track, next) &&
    Math.abs(segmentStart(next) - end) < 0.01
  );
};

/**
 * Ends a segment on time: `timeupdate` comes only about four times a
 * second, so a timer is set for the time left, and set again whenever
 * playing starts, seeks, changes rate or pauses. `timeupdate` is the
 * backup, when the timer is late.
 */
export class SegmentClock {
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly onEnd: () => void) {}

  schedule(player: HTMLMediaElement, track: Track | null | undefined) {
    this.clear();
    const end = segmentEnd(track);
    if (end === undefined || player.paused) return;
    const left = (end - player.currentTime) / (player.playbackRate || 1);
    if (left <= 0) {
      this.onEnd();
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.onEnd();
    }, left * 1000);
  }

  clear() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }
}
