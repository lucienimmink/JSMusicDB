// @vitest-environment happy-dom
import { Window as PageWindow } from 'happy-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PluginService } from '../services/plugin-service';
import { showOverlay } from './show-overlay';

vi.mock('../services/telemetry', () => ({ telemetry: { plugin: vi.fn() } }));

const KEY = 'lyrics/lyrics';
type Render = (container: HTMLElement, signal: AbortSignal) => void;

let items: { item: { key: string; render: Render } }[];
let events: EventTarget;
let parent: HTMLElement;
let shown: AbortController;
let signals: AbortSignal[];

const draw: Render = (container, signal) => {
  signals.push(signal);
  container.textContent = 'La la la';
};
const show = () =>
  showOverlay(
    {
      nowPlayingOverlays: () => items,
      on: (type: string, listener: () => void, options: object) =>
        events.addEventListener(type, listener, options),
    } as unknown as PluginService,
    KEY,
    parent,
    shown.signal,
  );
const panel = () =>
  parent.firstElementChild?.shadowRoot?.querySelector('.plugin-overlay');

beforeEach(() => {
  items = [{ item: { key: KEY, render: draw } }];
  events = new EventTarget();
  signals = [];
  shown = new AbortController();
  parent = (new PageWindow() as unknown as Window).document.createElement(
    'div',
  );
});

describe('showOverlay', () => {
  it("draws another plugin's overlay, until the signal aborts", () => {
    show();
    expect(panel()!.textContent).toBe('La la la');
    expect(panel()!.ownerDocument).toBe(parent.ownerDocument);
    shown.abort();
    expect(signals[0].aborted).toBe(true);
    expect(parent.children).toHaveLength(0);
  });

  it('comes and goes with its plugin, and is left alone by others', () => {
    show();
    events.dispatchEvent(new Event('change'));
    expect(signals).toHaveLength(1);
    items = [];
    events.dispatchEvent(new Event('change'));
    expect(signals[0].aborted).toBe(true);
    expect(panel()).toBeUndefined();
    items = [{ item: { key: KEY, render: draw } }];
    events.dispatchEvent(new Event('change'));
    expect(panel()!.textContent).toBe('La la la');
  });

  it('says so when it fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    items[0].item.render = () => {
      throw new Error('broken');
    };
    show();
    await vi.waitFor(() =>
      expect(panel()!.textContent).toBe('This could not be shown.'),
    );
  });
});
