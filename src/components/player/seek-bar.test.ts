// @vitest-environment happy-dom
import { render } from 'lit';
import { describe, expect, it } from 'vitest';
import { renderSeekBar } from './seek-bar';

const mount = () => {
  const root = document.createElement('div');
  const draw = (position: number, id = 't1') =>
    render(
      renderSeekBar({
        track: { id, duration: 300_000, position, isPlaying: true },
        onSeek: () => {},
      }),
      root,
    );
  const bar = () => root.querySelectorAll<HTMLElement>('.progress-bar')[1];
  return { draw, bar };
};

describe('renderSeekBar', () => {
  it('glides on while playing, and marks a jump back or ahead', () => {
    const { draw, bar } = mount();
    draw(10_000);
    expect(bar().hasAttribute('data-jump')).toBe(false);
    // playing on, a second at a time, a little late now and then
    draw(11_000);
    draw(12_250);
    expect(bar().hasAttribute('data-jump')).toBe(false);
    // a seek ahead
    draw(60_000);
    expect(bar().hasAttribute('data-jump')).toBe(true);
    draw(61_000);
    expect(bar().hasAttribute('data-jump')).toBe(false);
    // a seek back
    draw(5_000);
    expect(bar().hasAttribute('data-jump')).toBe(true);
  });

  it('starts a new track with new bars, without a jump', () => {
    const { draw, bar } = mount();
    draw(200_000);
    const first = bar();
    draw(0, 't2');
    expect(bar()).not.toBe(first);
    expect(bar().hasAttribute('data-jump')).toBe(false);
  });

  it('keeps what has loaded on the bar when the file has more', () => {
    const root = document.createElement('div');
    const track = {
      id: 't1',
      duration: 100_000,
      position: 0,
      isPlaying: true,
      buffered: { start: 0, end: 150_000 },
    };
    render(renderSeekBar({ track, onSeek: () => {} }), root);
    const bar = root.querySelector<HTMLElement>('.progress-buffered-bar');
    expect(bar?.style.getPropertyValue('--progress-perc')).toBe('100%');
  });

  it('names what moves to Now playing only where it is told its place', () => {
    const root = document.createElement('div');
    const parts = (place?: 'player' | 'np') => {
      render(renderSeekBar({ track: null, onSeek: () => {}, place }), root);
      return [...root.querySelectorAll('[part]')].map(e =>
        e.getAttribute('part'),
      );
    };
    expect(parts()).toEqual([]);
    expect(parts('player')).toEqual(['player-seek', 'player-seek-handle']);
    expect(parts('np')).toEqual(['np-seek', 'np-seek-handle']);
  });
});
