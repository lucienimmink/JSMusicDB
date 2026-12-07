import { nothing } from 'lit';
import { Directive, directive, PartType } from 'lit/directive.js';
import type { ElementPart, PartInfo } from 'lit/directive.js';

export type SwipeAxis = 'x' | 'y';

export interface SwipeState {
  axis: SwipeAxis;
  dx: number;
  dy: number;
}

export interface SwipeEnd extends SwipeState {
  vx: number;
  vy: number;
}

export interface SwipeOptions {
  accept: (state: SwipeState, event: PointerEvent) => boolean;
  move?: (state: SwipeState) => void;
  end?: (state: SwipeEnd) => void;
  cancel?: () => void;
}

export const SWIPE_SLOP = 10;
const VELOCITY_WINDOW = 100;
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

export const swipe = directive(SwipeDirective);
