// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { isFling, SwipeRecognizer, type SwipeOptions } from './swipe';

let nextPointer = 1;

const pointer = (
  type: string,
  x: number,
  y: number,
  t: number,
  init: PointerEventInit = {},
) => {
  const event = new PointerEvent(type, {
    bubbles: true,
    composed: true,
    isPrimary: true,
    pointerType: 'touch',
    clientX: x,
    clientY: y,
    ...init,
  });
  Object.defineProperty(event, 'timeStamp', { value: t });
  return event;
};

const listen = (target: EventTarget, recognizer: SwipeRecognizer) => {
  for (const type of SwipeRecognizer.events) {
    target.addEventListener(type, recognizer);
  }
};

/** Drags a pointer from `from` through `path` points, 16ms apart. */
const drag = (
  target: Element,
  from: [number, number],
  path: [number, number][],
  init: PointerEventInit = {},
) => {
  const pointerId = nextPointer++;
  let t = 0;
  target.dispatchEvent(
    pointer('pointerdown', ...from, t, { pointerId, ...init }),
  );
  for (const [x, y] of path) {
    t += 16;
    target.dispatchEvent(
      pointer('pointermove', x, y, t, { pointerId, ...init }),
    );
  }
  const [x, y] = path.at(-1) ?? from;
  target.dispatchEvent(pointer('pointerup', x, y, t, { pointerId, ...init }));
};

const recognizer = (options: Partial<SwipeOptions> = {}) => {
  const spies = {
    accept: vi.fn(options.accept ?? (() => true)),
    move: vi.fn(),
    end: vi.fn(),
    cancel: vi.fn(),
  };
  return { spies, recognizer: new SwipeRecognizer(spies) };
};

const element = () => {
  const el = document.createElement('div');
  el.setPointerCapture = () => {};
  el.hasPointerCapture = () => false;
  document.body.append(el);
  return el;
};

describe('SwipeRecognizer', () => {
  it('locks the axis after the slop and reports the gesture', () => {
    const el = element();
    const { spies, recognizer: r } = recognizer();
    listen(el, r);

    drag(
      el,
      [0, 0],
      [
        [4, 1],
        [30, 5],
        [80, 8],
      ],
    );

    expect(spies.accept).toHaveBeenCalledOnce();
    expect(spies.accept.mock.calls[0][0]).toMatchObject({ axis: 'x', dx: 30 });
    expect(spies.move).toHaveBeenLastCalledWith({ axis: 'x', dx: 80, dy: 8 });
    const end = spies.end.mock.calls[0][0];
    expect(end).toMatchObject({ axis: 'x', dx: 80, dy: 8 });
    expect(end.vx).toBeGreaterThan(0);
  });

  it('treats a small movement as a tap', () => {
    const el = element();
    const { spies, recognizer: r } = recognizer();
    listen(el, r);

    drag(el, [0, 0], [[5, 5]]);

    expect(spies.accept).not.toHaveBeenCalled();
    expect(spies.end).not.toHaveBeenCalled();
  });

  it('stays quiet when the gesture is declined', () => {
    const el = element();
    const { spies, recognizer: r } = recognizer({
      accept: ({ axis }) => axis === 'y',
    });
    listen(el, r);

    drag(el, [0, 0], [[50, 0]]);

    expect(spies.move).not.toHaveBeenCalled();
    expect(spies.end).not.toHaveBeenCalled();
  });

  it('lets the innermost recognizer that accepts claim the pointer', () => {
    const outer = element();
    const inner = document.createElement('div');
    inner.setPointerCapture = () => {};
    inner.hasPointerCapture = () => false;
    outer.append(inner);
    const innerY = recognizer({ accept: ({ axis }) => axis === 'y' });
    const outerAny = recognizer();
    listen(inner, innerY.recognizer);
    listen(outer, outerAny.recognizer);

    drag(inner, [0, 0], [[0, 60]]);
    expect(innerY.spies.end).toHaveBeenCalledOnce();
    expect(outerAny.spies.end).not.toHaveBeenCalled();

    // sideways: the inner one declines, so the outer one gets it
    drag(inner, [0, 0], [[60, 0]]);
    expect(innerY.spies.end).toHaveBeenCalledOnce();
    expect(outerAny.spies.end).toHaveBeenCalledOnce();
  });

  it('ignores mouse pointers and range inputs', () => {
    const el = element();
    const range = document.createElement('input');
    range.type = 'range';
    el.append(range);
    const { spies, recognizer: r } = recognizer();
    listen(el, r);

    drag(el, [0, 0], [[60, 0]], { pointerType: 'mouse' });
    drag(range, [0, 0], [[60, 0]]);

    expect(spies.accept).not.toHaveBeenCalled();
  });

  it('cancels when the browser takes the gesture over', () => {
    const el = element();
    const { spies, recognizer: r } = recognizer();
    listen(el, r);

    const pointerId = nextPointer++;
    el.dispatchEvent(pointer('pointerdown', 0, 0, 0, { pointerId }));
    el.dispatchEvent(pointer('pointermove', 40, 0, 16, { pointerId }));
    el.dispatchEvent(pointer('pointercancel', 40, 0, 32, { pointerId }));

    expect(spies.cancel).toHaveBeenCalledOnce();
    expect(spies.end).not.toHaveBeenCalled();
  });
});

describe('isFling', () => {
  const end = { axis: 'x' as const, dx: 0, dy: 0, vx: 0, vy: 0 };

  it('counts a long or a fast swipe', () => {
    expect(isFling({ ...end, dx: 50 }, 'x')).toBe(true);
    expect(isFling({ ...end, dx: 15, vx: -0.5 }, 'x')).toBe(true);
    expect(isFling({ ...end, dx: 15, vx: 0.1 }, 'x')).toBe(false);
    expect(isFling({ ...end, dx: 80 }, 'y')).toBe(false);
  });
});
