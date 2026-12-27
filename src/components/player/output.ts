import type { Track } from '../musicdb';

/** How many tracks another device gets to play after this one on its own. */
export const NEXT_COUNT = 3;

/**
 * What an output tells the player. Times are in seconds, from the start of
 * the track (not of its file, for a track of a cue sheet).
 */
export interface OutputEvents {
  /** The track that was loaded, or followed at once, has started to play. */
  started(position: number): void;
  playing(): void;
  /** It paused; `ended` when that is the end of the track. */
  paused(ended: boolean): void;
  /** Where it is; `duration` is its file's, in seconds, when known. */
  time(position: number, duration: number): void;
  /** The track ended; `atSegmentEnd` for the end of a cue sheet's track. */
  ended(atSegmentEnd: boolean): void;
  /** What has loaded, in ms of the file. */
  buffered(start: number, end: number): void;
  /** A new track starts to load. */
  loadStart(): void;
  seeked(position: number): void;
  failed(error: unknown): void;
  /** A track that was to follow at once could not: it loads as usual. */
  reload(track: Track): void;
}

/**
 * How loading went: it plays, or is ready for Play; it waits for the user
 * to allow a dropped file's folder; a later load took its place; or it
 * failed, which `failed` told.
 */
export type LoadResult =
  'playing' | 'ready' | 'waiting' | 'superseded' | 'failed';

/** How the next track followed: on in the same file, or from where it loaded. */
export type Advance = 'continued' | 'switched';

/**
 * Where the player plays a track: this device, or (later) a device on the
 * network. The player keeps the playlist, shuffle and which track is next;
 * the output plays what it is given.
 */
export interface PlayerOutput {
  /** Whether it is paused, or has nothing to play. */
  readonly paused: boolean;
  /** Plays `track` from `position`; `paused` readies it for Play. */
  load(
    track: Track,
    position: number,
    options: { paused: boolean },
  ): Promise<LoadResult>;
  /** Plays on after a pause. */
  resume(): void;
  pause(): void;
  /** Stops, and forgets the track that was to follow. */
  stop(): void;
  /** There is no track to play: what loads for one stops. */
  cancel(): void;
  /** The track that comes next, to follow without a pause. */
  preload(track: Track): void;
  /**
   * Plays the next track at once if it can; undefined when it must load
   * as usual. `gain` is its ReplayGain, in dB.
   */
  advance(
    track: Track,
    options: { atSegmentEnd: boolean; gain: number },
  ): Advance | undefined;
  /** Where it is in the track; undefined before it has a track. */
  position(): number | undefined;
  /** Where it is in the track; undefined before its audio is there. */
  currentTime(): number | undefined;
  /** The gain, in dB. */
  setGain(db: number): void;
  /** The player leaves the page: what runs for it stops. */
  detach(): void;
}
