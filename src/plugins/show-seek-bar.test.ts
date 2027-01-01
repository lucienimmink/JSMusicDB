// @vitest-environment happy-dom
import { Window as PageWindow } from 'happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playerService } from '../services/player-service';
import { showSeekBar } from './show-seek-bar';

vi.mock('../services/player-service', () => {
  const events = new EventTarget();
  return {
    playerService: {
      active: true,
      currentTrack: undefined,
      setPosition: vi.fn(),
      on: (type: string, draw: () => void, options: { signal: AbortSignal }) =>
        events.addEventListener(type, draw, options),
      send: (type: string) => events.dispatchEvent(new Event(type)),
    },
  };
});
const player = playerService as unknown as {
  active: boolean;
  currentTrack: unknown;
  setPosition: ReturnType<typeof vi.fn>;
  send(type: string): void;
};

let shown: AbortController;
let parent: HTMLElement;

const play = (position: number, type = 'track-update') => {
  player.currentTrack = {
    id: 'a',
    duration: 200_000,
    position,
    isPlaying: true,
    buffered: { start: 0, end: 150_000 },
  };
  player.send(type);
};
const find = (selector: string) =>
  parent.firstElementChild!.shadowRoot!.querySelector<HTMLElement>(selector);
const at = (selector: string) =>
  find(selector)?.style.getPropertyValue('--progress-perc');

beforeEach(() => {
  shown = new AbortController();
  player.active = true;
  const view = new PageWindow() as unknown as Window;
  parent = view.document.createElement('div');
  play(50_000);
  showSeekBar(parent, shown.signal);
});
afterEach(() => shown.abort());

describe('showSeekBar', () => {
  it('shows where the music is and what has loaded', () => {
    expect(at('.progress-bar:not(.progress-buffered-bar)')).toBe('25%');
    expect(at('.progress-buffered-bar')).toBe('75%');
    play(100_000);
    expect(at('.progress-bar:not(.progress-buffered-bar)')).toBe('50%');
  });

  it('keeps its styles in another document', () => {
    expect(find('style')!.textContent).toContain('.progress-bar');
    document.body.append(parent);
    expect(find('style')!.textContent).toContain('.progress-bar');
  });

  it('seeks', () => {
    const input = find('input') as HTMLInputElement;
    input.value = '120';
    input.dispatchEvent(
      new (
        parent.ownerDocument.defaultView as unknown as typeof globalThis
      ).Event('change'),
    );
    expect(player.setPosition).toHaveBeenCalledWith(120);
  });

  it('is empty while nothing plays', () => {
    player.active = false;
    player.send('active-change');
    expect(find('.progress')).toBeNull();
  });

  it('goes away with its signal', () => {
    shown.abort();
    expect(parent.children).toHaveLength(0);
  });
});
