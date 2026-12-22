import { setCurrentTime } from '../../utils/player';

/** Seconds the position moves before it is stored again. */
const INTERVAL = 5;

/**
 * Keeps where the track is, so the playlist resumes there: every five
 * seconds of play, and at once on a jump, a new track or leaving the page.
 */
export class PositionStore {
  private last: number | undefined;
  /** Closed with its close button: nothing stores a position any more. */
  closed = false;
  /** Played from another device: the position of this one's own playlist stays. */
  held = false;

  save(position: number, force = false) {
    // closed: the stored position stays reset
    if (this.closed || this.held) return;
    if (
      !force &&
      this.last !== undefined &&
      Math.abs(position - this.last) < INTERVAL
    ) {
      return;
    }
    this.last = position;
    void setCurrentTime(position);
  }
}
