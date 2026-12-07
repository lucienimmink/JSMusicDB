export type SlideDirection = 'up' | 'down';

// No slide on the first render (key 0), only after a track change.
export const slideInClass = (key: number, direction: SlideDirection) =>
  key ? `slide-in-${direction}` : '';

// Two identical animations, alternated per key, so CSS restarts the fade.
export const fadeInClass = (key: number) =>
  key ? `fade-in-${key % 2 ? 'a' : 'b'}` : '';
