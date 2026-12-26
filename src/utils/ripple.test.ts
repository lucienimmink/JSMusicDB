// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startRipples } from './ripple';

describe('ripples', () => {
  let stop: AbortController;
  let button: HTMLButtonElement;
  const animate = vi.fn();
  const press = () =>
    button.firstChild!.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        composed: true,
        button: 0,
        clientX: 10,
        clientY: 5,
      }),
    );
  beforeEach(() => {
    stop = new AbortController();
    startRipples(stop.signal);
    button = document.createElement('button');
    button.append(document.createElement('span'));
    button.animate = animate;
    document.body.append(button);
  });
  afterEach(() => {
    stop.abort();
    animate.mockClear();
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('style');
  });

  it('are only there for a skin that has them', () => {
    press();
    expect(animate).not.toHaveBeenCalled();
    document.documentElement.style.setProperty('--ripple', '1');
    press();
    expect(animate).toHaveBeenCalledOnce();
    expect(animate.mock.calls[0][0][0].backgroundPosition).toBe('10px 5px');
  });

  it('are not there on a button that does nothing', () => {
    document.documentElement.style.setProperty('--ripple', '1');
    button.disabled = true;
    press();
    expect(animate).not.toHaveBeenCalled();
  });
});
