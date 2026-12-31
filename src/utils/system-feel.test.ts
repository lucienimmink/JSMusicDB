// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ isApp: true, hasFocus: true }));
vi.mock('./device', () => ({ runsAsApp: () => state.isApp }));

const { followSystemFeel, INACTIVE } = await import('./system-feel');

const root = document.documentElement;
let stop: AbortController;
const start = () => {
  stop = new AbortController();
  followSystemFeel(stop.signal);
};
const focus = (hasFocus: boolean) => {
  state.hasFocus = hasFocus;
  window.dispatchEvent(new Event(hasFocus ? 'focus' : 'blur'));
};

beforeEach(() => {
  Object.assign(state, { isApp: true, hasFocus: true });
  vi.spyOn(document, 'hasFocus').mockImplementation(() => state.hasFocus);
});
afterEach(() => {
  stop.abort();
  vi.restoreAllMocks();
  document.body.replaceChildren();
  root.removeAttribute('style');
});

describe('followSystemFeel', () => {
  it('says when another window is in use, and when this one is again', () => {
    start();
    expect(root.hasAttribute(INACTIVE)).toBe(false);
    focus(false);
    expect(root.hasAttribute(INACTIVE)).toBe(true);
    focus(true);
    expect(root.hasAttribute(INACTIVE)).toBe(false);
  });

  it('leaves that to the browser in a tab', () => {
    state.isApp = false;
    start();
    focus(false);
    expect(root.hasAttribute(INACTIVE)).toBe(false);
  });

  it('lets a switch be felt on a touch screen, with a skin that has it', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: vibrate,
    });
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    document.body.append(input);
    start();
    const tap = (pointerType: string) =>
      input.dispatchEvent(
        new PointerEvent('click', {
          pointerType,
          bubbles: true,
          composed: true,
        }),
      );
    tap('touch');
    expect(vibrate).not.toHaveBeenCalled();
    root.style.setProperty('--haptics', '1');
    tap('mouse');
    expect(vibrate).not.toHaveBeenCalled();
    tap('touch');
    expect(vibrate).toHaveBeenCalledOnce();
  });
});
