import { nothing } from 'lit';
import { Directive, directive, PartType } from 'lit/directive.js';
import type { ElementPart, PartInfo } from 'lit/directive.js';

/**
 * Swipe gestures on Pointer Events.
 *
 * A `SwipeRecognizer` is an `EventListenerObject`: add it for `pointerdown`,
 * `pointermove`, `pointerup` and `pointercancel` (the `swipe()` directive does
 * that for an element in a Lit template). Surfaces that should swipe need a
 * CSS `touch-action` that leaves the swiped axis to the page, e.g.
 * `pan-y pinch-zoom` for horizontal swipes: the browser keeps scrolling and
 * zooming natively and sends `pointercancel` when it takes a gesture over.
 *
 * Recognizers can be nested. The first one (innermost, since pointer events
 * bubble) that accepts a gesture claims the pointer, and every other
 * recognizer ignores it from then on.
 */

export type SwipeAxis = 'x' | 'y';

export interface SwipeState {
  axis: SwipeAxis;
  /** Distance moved since the pointer went down, in CSS pixels. */
  dx: number;
  dy: number;
}

export interface SwipeEnd extends SwipeState {
  /** Velocity at release, in CSS pixels per millisecond. */
  vx: number;
  vy: number;
}

export interface SwipeOptions {
  /**
   * Called once the gesture has a direction. Return true to claim it; the
   * recognizer then reports moves and the end of the gesture.
   */
  accept: (state: SwipeState, event: PointerEvent) => boolean;
  move?: (state: SwipeState) => void;
  end?: (state: SwipeEnd) => void;
  /** The gesture was taken over by the browser or another pointer. */
  cancel?: () => void;
}

/** Movement (px) before a gesture gets a direction; below it it's a tap. */
export const SWIPE_SLOP = 10;
/** Only the last part of the gesture counts towards its release velocity. */
const VELOCITY_WINDOW = 100;
/** Never swipe while dragging these, or inside an open dialog. */
const IGNORE = 'input[type="range"], [data-swipe-ignore], dialog[open]';

const claimed = new Map<number, SwipeRecognizer>();

interface Sample {
  t: number;
  x: number;
  y: number;
}

export class SwipeRecognizer implements EventListenerObject {
  private pointerId: number | undefined;
  private start: Sample | undefined;
  private samples: Sample[] = [];
  private axis: SwipeAxis | undefined;
  private active = false;

  constructor(private readonly options: SwipeOptions) {}

  handleEvent(event: Event) {
    if (!(event instanceof PointerEvent)) return;
    switch (event.type) {
      case 'pointerdown':
        return this.down(event);
      case 'pointermove':
        return this.moved(event);
      case 'pointerup':
        return this.up(event);
      case 'pointercancel':
        return this.cancelled(event);
    }
  }

  /** Every pointer event type the recognizer needs. */
  static readonly events = [
    'pointerdown',
    'pointermove',
    'pointerup',
    'pointercancel',
  ] as const;

  private down(event: PointerEvent) {
    if (!event.isPrimary || event.pointerType === 'mouse') return;
    if (this.pointerId !== undefined) this.reset();
    const ignored = event
      .composedPath()
      .some(target => target instanceof Element && target.matches(IGNORE));
    if (ignored) return;
    this.pointerId = event.pointerId;
    this.start = sample(event);
    this.samples = [this.start];
  }

  private moved(event: PointerEvent) {
    if (event.pointerId !== this.pointerId || !this.start) return;
    const owner = claimed.get(event.pointerId);
    if (owner && owner !== this) return this.reset();

    const now = sample(event);
    this.samples.push(now);
    while (
      this.samples.length > 2 &&
      now.t - this.samples[0].t > VELOCITY_WINDOW
    ) {
      this.samples.shift();
    }
    const dx = now.x - this.start.x;
    const dy = now.y - this.start.y;

    if (!this.axis) {
      if (Math.hypot(dx, dy) < SWIPE_SLOP) return;
      this.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (!this.options.accept({ axis: this.axis, dx, dy }, event)) {
        return this.reset();
      }
      this.active = true;
      claimed.set(event.pointerId, this);
      const target = event.currentTarget;
      if (
        target instanceof Element &&
        !target.hasPointerCapture(event.pointerId)
      ) {
        target.setPointerCapture(event.pointerId);
      }
    }
    if (this.active) this.options.move?.({ axis: this.axis, dx, dy });
  }

  private up(event: PointerEvent) {
    if (event.pointerId !== this.pointerId) return;
    if (this.active && this.start && this.axis) {
      const now = sample(event);
      const first = this.samples[0];
      const dt = Math.max(now.t - first.t, 1);
      this.options.end?.({
        axis: this.axis,
        dx: now.x - this.start.x,
        dy: now.y - this.start.y,
        vx: (now.x - first.x) / dt,
        vy: (now.y - first.y) / dt,
      });
    }
    this.reset();
  }

  private cancelled(event: PointerEvent) {
    if (event.pointerId !== this.pointerId) return;
    if (this.active) this.options.cancel?.();
    this.reset();
  }

  private reset() {
    if (this.pointerId !== undefined && claimed.get(this.pointerId) === this) {
      claimed.delete(this.pointerId);
    }
    this.pointerId = undefined;
    this.start = undefined;
    this.samples = [];
    this.axis = undefined;
    this.active = false;
  }
}

const sample = (event: PointerEvent): Sample => ({
  t: event.timeStamp,
  x: event.clientX,
  y: event.clientY,
});

/** True when a swipe went far or fast enough along `axis` to count. */
export const isFling = (
  { dx, dy, vx, vy }: SwipeEnd,
  axis: SwipeAxis,
  distance = 40,
  velocity = 0.3,
) => {
  const [d, v] = axis === 'x' ? [dx, vx] : [dy, vy];
  return Math.abs(d) >= distance || Math.abs(v) >= velocity;
};

class SwipeDirective extends Directive {
  private element: Element | undefined;
  private recognizer: SwipeRecognizer | undefined;

  constructor(part: PartInfo) {
    super(part);
    if (part.type !== PartType.ELEMENT) {
      throw new Error('swipe() can only be used on an element');
    }
  }

  // The argument only types the directive; update() does the work.
  render(recognizer: SwipeRecognizer) {
    void recognizer;
    return nothing;
  }

  update(part: ElementPart, [recognizer]: [SwipeRecognizer]) {
    if (part.element !== this.element || recognizer !== this.recognizer) {
      for (const type of SwipeRecognizer.events) {
        if (this.element && this.recognizer) {
          this.element.removeEventListener(type, this.recognizer);
        }
        part.element.addEventListener(type, recognizer);
      }
      this.element = part.element;
      this.recognizer = recognizer;
    }
    return nothing;
  }
}

/** Element directive: `<div ${swipe(recognizer)}>`. */
export const swipe = directive(SwipeDirective);
