interface AnimationDefinition {
  keyframes: Keyframe[];
  duration: number;
  easing?: string;
}

const slideIn = (from: string): Keyframe[] => [
  { transform: `translateY(${from})`, opacity: 0 },
  { transform: 'translateY(0)', opacity: 1 },
];

const animations = {
  slideInUp: { keyframes: slideIn('30px'), duration: 200 },
  slideInDown: { keyframes: slideIn('-30px'), duration: 200 },
  fadeIn: { keyframes: [{ opacity: 0 }, { opacity: 1 }], duration: 1000 },
  fadeOut: {
    keyframes: [{ opacity: 1 }, { opacity: 0 }],
    duration: 1000,
    easing: 'ease-out',
  },
} satisfies Record<string, AnimationDefinition>;

export type AnimationName = keyof typeof animations;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export const playAnimation = async (
  target: Element | Iterable<Element> | null | undefined,
  name: AnimationName,
) => {
  const {
    keyframes,
    duration,
    easing = 'ease',
  }: AnimationDefinition = animations[name];
  const elements = target instanceof Element ? [target] : [...(target ?? [])];
  await Promise.all(
    elements.map(element =>
      element
        .animate(keyframes, {
          duration: reducedMotion.matches ? 1 : duration,
          easing,
        })
        .finished.catch(() => undefined),
    ),
  );
};
