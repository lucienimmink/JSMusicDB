export type SlideDirection = 'up' | 'down';

// No animation on the first render (key 0), only after a track change.
export const slideInClass = (key: number, direction: SlideDirection) =>
  key ? `slide-in-${direction}` : '';

export const fadeInClass = (key: number) => (key ? 'fade-in' : '');
