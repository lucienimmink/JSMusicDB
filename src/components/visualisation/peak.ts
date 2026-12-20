/** How long a peak stays up, in ms, and how fast it then falls, per s². */
const HOLD_MS = 500;
const GRAVITY = 2;

/** The highest level of late, from 0 to 1. */
export interface Peak {
  level: number;
  /** When it got there, in ms. */
  since: number;
}

/** Where a peak is now: it rises with the level, hangs, and then falls. */
export const peakHeight = ({ level, since }: Peak, now: number) => {
  const falling = Math.max(now - since - HOLD_MS, 0) / 1000;
  return Math.max(level - (GRAVITY * falling ** 2) / 2, 0);
};
