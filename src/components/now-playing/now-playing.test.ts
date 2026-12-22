// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
}));
vi.mock('../album-art/album-art', () => ({}));
vi.mock('../drop/upload-action', () => ({}));

await import('./now-playing');

describe('now-playing while a device on the network plays', () => {
  it('shows the art in place of a visualizer: no audio plays here', () => {
    const page = document.createElement('now-playing') as any;
    page.hasCanvas = true;
    expect(page.hasVisualizer).toBe(true);
    page.playingOn = 'Living room';
    expect(page.hasVisualizer).toBe(false);
  });
});
