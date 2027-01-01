// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlePlaybackKeys } from './playback-keys';

const actions = {
  togglePlayPause: vi.fn(),
  stop: vi.fn(),
  previous: vi.fn(),
  next: vi.fn(),
  seek: vi.fn(),
};
const calls = () =>
  Object.entries(actions).flatMap(([name, action]) =>
    action.mock.calls.map(() => name),
  );

const press = (
  init: KeyboardEventInit,
  target: EventTarget = document.body,
) => {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('playback keys', () => {
  let listeners: AbortController;
  beforeEach(() => {
    vi.clearAllMocks();
    listeners = new AbortController();
    handlePlaybackKeys(actions, listeners.signal);
  });
  afterEach(() => {
    listeners.abort();
    document.body.innerHTML = '';
  });

  it.each([
    [{ key: ' ', ctrlKey: true }, 'togglePlayPause'],
    [{ key: 'ArrowLeft', ctrlKey: true }, 'previous'],
    [{ key: 'ArrowRight', metaKey: true }, 'next'],
    [{ key: '.', ctrlKey: true }, 'stop'],
  ])('%j does %s', (init, action) => {
    expect(press(init)).toBe(true);
    expect(calls()).toEqual([action]);
  });

  it.each([
    { key: ' ' },
    { key: ' ', metaKey: true },
    { key: 'ArrowRight' },
    { key: '.' },
    { key: 'ArrowLeft', altKey: true },
    { key: 'ArrowLeft', ctrlKey: true, shiftKey: true },
  ])('leaves %j alone', init => {
    expect(press(init)).toBe(false);
    expect(calls()).toEqual([]);
  });

  it('leaves Ctrl with an arrow to text fields, not to sliders', () => {
    const text = document.createElement('input');
    const slider = document.createElement('input');
    slider.type = 'range';
    document.body.append(text, slider);

    expect(press({ key: 'ArrowRight', ctrlKey: true }, text)).toBe(false);
    expect(calls()).toEqual([]);
    expect(press({ key: ' ', ctrlKey: true }, text)).toBe(true);
    expect(press({ key: 'ArrowRight', ctrlKey: true }, slider)).toBe(true);
    expect(calls()).toEqual(['togglePlayPause', 'next']);
  });

  it('comes before the focused list, and acts once while held down', () => {
    const list = document.createElement('ul');
    const listKeys = vi.fn();
    list.addEventListener('keydown', listKeys);
    document.body.append(list);

    press({ key: 'ArrowRight', ctrlKey: true }, list);
    press({ key: 'ArrowRight', ctrlKey: true, repeat: true }, list);

    expect(calls()).toEqual(['next']);
    expect(listKeys).not.toHaveBeenCalled();
  });

  it('stops listening with its signal', () => {
    listeners.abort();
    expect(press({ key: ' ', ctrlKey: true })).toBe(false);
    expect(calls()).toEqual([]);
  });
});
