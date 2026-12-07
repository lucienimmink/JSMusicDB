import { fadeIn, fadeOut, type Options } from '@lit-labs/motion';

export type SlideDirection = 'up' | 'down';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const slideFrom = (offset: string): Keyframe[] => [
  { transform: `translateY(${offset})`, opacity: 0 },
];

const motion = (options: Options): Options =>
  reducedMotion.matches ? { properties: [] } : { properties: [], ...options };

export const slideIn = (direction: SlideDirection): Options =>
  motion({
    in: slideFrom(direction === 'up' ? '30px' : '-30px'),
    skipInitial: true,
    keyframeOptions: { duration: 200, easing: 'ease' },
  });

export const fadeOutOnRemove = (): Options =>
  motion({
    out: fadeOut,
    keyframeOptions: { duration: 1000, easing: 'ease-out' },
  });

export const fadeInArt = (element: Element | undefined) => {
  if (reducedMotion.matches) return;
  element?.animate(fadeIn, { duration: 1000, easing: 'ease' });
};
