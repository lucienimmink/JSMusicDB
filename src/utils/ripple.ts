/** What gives way under the finger: what has a background while pressed. */
const PRESSED =
  'button, a[href], [role="tab"], [role="option"], [role="button"], summary';
const TIME = 450;

/**
 * Material's ripple, for a skin that has --ripple: 1. A circle grows from
 * where the pointer went down, in the colour of the text, and fades out. It
 * is a background of the element itself, so its own corners cut it off; CSS
 * alone does not know where the pointer is.
 */
const ripple = (event: PointerEvent) => {
  if (event.button !== 0) return;
  const root = getComputedStyle(document.documentElement);
  if (root.getPropertyValue('--ripple').trim() !== '1') return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const element = event
    .composedPath()
    .find(
      (target): target is HTMLElement =>
        target instanceof HTMLElement && target.matches(PRESSED),
    );
  if (!element || element.matches(':disabled, [aria-disabled="true"]')) return;
  const { left, top, width, height } = element.getBoundingClientRect();
  const x = event.clientX - left;
  const y = event.clientY - top;
  // to the corner that is the furthest away
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const color = 'color-mix(in srgb, currentColor 14%, transparent)';
  const circle = {
    backgroundImage:
      'radial-gradient(circle closest-side, var(--ripple-color) 98%, transparent)',
    backgroundRepeat: 'no-repeat',
    backgroundOrigin: 'border-box',
  };
  const full = {
    ...circle,
    backgroundSize: `${2 * radius}px ${2 * radius}px`,
    backgroundPosition: `${x - radius}px ${y - radius}px`,
  };
  element.animate(
    [
      {
        ...circle,
        backgroundSize: '0px 0px',
        backgroundPosition: `${x}px ${y}px`,
        '--ripple-color': color,
      },
      { ...full, '--ripple-color': color, offset: 0.55 },
      { ...full, '--ripple-color': 'transparent' },
    ],
    { duration: TIME, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
  );
};

export const startRipples = (signal: AbortSignal) =>
  document.addEventListener('pointerdown', ripple, { passive: true, signal });
