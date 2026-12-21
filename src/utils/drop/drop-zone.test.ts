// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const played = vi.hoisted(() => vi.fn());
vi.mock('./drop', () => ({ playDrop: played }));
vi.mock('./take-drop', async importOriginal => ({
  ...(await importOriginal<typeof import('./take-drop')>()),
  takeDrop: async () => ({ files: [], folders: [] }),
}));

const { DropZone } = await import('./drop-zone');

/** A drag event, with files or with text. */
const drag = (type: string, types = ['Files'], relatedTarget = null) => {
  const event = new Event(type, { cancelable: true, bubbles: true });
  Object.assign(event, {
    dataTransfer: { types, dropEffect: 'none' },
    relatedTarget,
  });
  return event as DragEvent;
};

const setup = (mayDrop = true) => {
  const host = { addController: vi.fn(), requestUpdate: vi.fn() };
  const zone = new DropZone(host as any, () => mayDrop);
  zone.hostConnected();
  return { host, zone };
};

let connected: InstanceType<typeof DropZone> | undefined;
afterEach(() => {
  connected?.hostDisconnected();
  connected = undefined;
  played.mockClear();
  document.body.innerHTML = '';
});

describe('DropZone', () => {
  it('shows the overlay for files dragged over the window, and takes them', () => {
    const { zone, host } = setup();
    connected = zone;
    const over = drag('dragover');
    window.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(true);
    expect(zone.dragging).toBe(true);
    expect(host.requestUpdate).toHaveBeenCalled();
  });

  it('leaves a drag of text or links alone', () => {
    const { zone } = setup();
    connected = zone;
    const over = drag('dragover', ['text/plain']);
    window.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(false);
    expect(zone.dragging).toBe(false);
  });

  // the check for an open modal dialog needs :modal, which happy-dom lacks
  it('takes no drop while the app says no', () => {
    const { zone } = setup(false);
    connected = zone;
    window.dispatchEvent(drag('dragover'));
    expect(zone.dragging).toBe(false);
  });

  it('hides the overlay once the drag leaves the window', async () => {
    vi.useFakeTimers();
    try {
      const { zone } = setup();
      connected = zone;
      window.dispatchEvent(drag('dragover'));
      window.dispatchEvent(drag('dragleave', ['Files'], document.body as any));
      vi.advanceTimersByTime(200);
      expect(zone.dragging).toBe(true);
      window.dispatchEvent(drag('dragleave'));
      vi.advanceTimersByTime(200);
      expect(zone.dragging).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('plays what is dropped', async () => {
    const { zone } = setup();
    connected = zone;
    window.dispatchEvent(drag('dragover'));
    const drop = drag('drop');
    window.dispatchEvent(drop);
    expect(drop.defaultPrevented).toBe(true);
    expect(zone.dragging).toBe(false);
    await vi.waitFor(() => expect(played).toHaveBeenCalledOnce());
  });

  it('stops listening once its host is gone', () => {
    const { zone } = setup();
    zone.hostDisconnected();
    window.dispatchEvent(drag('dragover'));
    expect(zone.dragging).toBe(false);
  });
});
