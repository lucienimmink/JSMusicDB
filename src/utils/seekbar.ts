import { formatClock } from './time';

export const seekFraction = (e: MouseEvent | Touch, bar: HTMLElement) => {
  const { left, width } = bar.getBoundingClientRect();
  return width ? Math.min(Math.max((e.clientX - left) / width, 0), 1) : 0;
};

export const setSeekHover = (e: PointerEvent, duration: number) => {
  const bar = e.currentTarget as HTMLElement;
  const perc = seekFraction(e, bar);
  bar.style.setProperty('--hover-x', `${perc * 100}%`);
  bar.dataset.hoverTime = formatClock(duration * perc, duration);
};
