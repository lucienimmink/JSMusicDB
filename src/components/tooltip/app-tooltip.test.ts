// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOOLTIP_DELAY, type AppTooltip } from './app-tooltip';
import './app-tooltip';

let tooltip: AppTooltip;
let popover: { show: ReturnType<typeof vi.fn>; open: boolean };

const button = (title: string) => {
  const element = document.createElement('button');
  element.title = title;
  document.body.append(element);
  return element;
};
const move = (target: Element, pointerType = 'mouse') =>
  target.dispatchEvent(
    new PointerEvent('pointermove', {
      pointerType,
      bubbles: true,
      composed: true,
    }),
  );
const text = () =>
  tooltip.shadowRoot!.querySelector('.tooltip')!.textContent!.trim();

describe('<app-tooltip>', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    tooltip = document.createElement('app-tooltip') as AppTooltip;
    document.body.append(tooltip);
    await tooltip.updateComplete;
    const element = tooltip.shadowRoot!.querySelector('.tooltip')!;
    popover = { show: vi.fn(() => (popover.open = true)), open: false };
    const matches = element.matches.bind(element);
    Object.assign(element, {
      showPopover: popover.show,
      hidePopover: () => (popover.open = false),
      matches: (selector: string) =>
        selector === ':popover-open' ? popover.open : matches(selector),
    });
  });
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  it('shows the title after a while, in place of the browser', async () => {
    const play = button('Play');
    move(play);
    // empty: the browser shows none of its own
    expect(play.getAttribute('title')).toBe('');
    expect(popover.open).toBe(false);
    await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY);
    expect(popover.open).toBe(true);
    expect(popover.show).toHaveBeenCalledWith({ source: play });
    expect(text()).toBe('Play');

    move(document.body);
    expect(popover.open).toBe(false);
    expect(play.title).toBe('Play');
  });

  it('finds what is inside a shadow root', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const inner = button('Inside');
    host.attachShadow({ mode: 'open' }).append(inner);
    move(inner);
    await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY);
    expect(text()).toBe('Inside');
  });

  it('follows a title that changes, and gives back the new one', async () => {
    const play = button('Play');
    move(play);
    await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY);
    play.title = 'Pause';
    await vi.advanceTimersByTimeAsync(0);
    await tooltip.updateComplete;
    expect(text()).toBe('Pause');
    expect(play.getAttribute('title')).toBe('');
    move(document.body);
    expect(play.title).toBe('Pause');
  });

  it('does not bring back a title that was taken away', async () => {
    const play = button('Wait');
    move(play);
    await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY);
    play.removeAttribute('title');
    await vi.advanceTimersByTimeAsync(0);
    expect(popover.open).toBe(false);
    move(document.body);
    expect(play.hasAttribute('title')).toBe(false);
  });

  it('goes with a click, until the pointer comes back', async () => {
    const play = button('Play');
    move(play);
    await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY);
    play.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(popover.open).toBe(false);
    move(play);
    await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY);
    expect(popover.open).toBe(false);
  });

  it('leaves touch alone', async () => {
    const play = button('Play');
    move(play, 'touch');
    await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY);
    expect(play.title).toBe('Play');
    expect(popover.open).toBe(false);
  });
});
