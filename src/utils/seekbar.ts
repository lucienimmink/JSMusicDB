import { formatClock } from './time';

/** Pointer position on a seekbar as a fraction of its width, 0 to 1. */
export const seekFraction = (e: MouseEvent | Touch, bar: HTMLElement) => {
  const { left, width } = bar.getBoundingClientRect();
  return width ? Math.min(Math.max((e.clientX - left) / width, 0), 1) : 0;
};

/**
 * Feeds the pointer position to the seekbar's CSS (styles/seekbar.ts); the
 * hover marker, tooltip and their visibility are styled there.
 */
export const setSeekHover = (e: PointerEvent, duration: number) => {
  const bar = e.currentTarget as HTMLElement;
  const perc = seekFraction(e, bar);
  bar.style.setProperty('--hover-x', `${perc * 100}%`);
  bar.dataset.hoverTime = formatClock(duration * perc, duration);
};
