// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { describe, expect, it, vi } from 'vitest';
import type { FollowService } from '../../services/follow-service';
import { TypedEventTarget } from '../../services/typed-event-target';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  createStore: () => ({}),
}));
vi.mock('../musicdb', () => ({ default: Promise.resolve({ albums: {} }) }));

const { followContext } = await import('../../services/contexts');
await import('./album-details');
type AlbumDetails = import('./album-details').AlbumDetails;

class FakeFollow extends TypedEventTarget<{
  'followed-change': unknown;
  'playing-change': unknown;
}> {
  followed: { name: string } | undefined;
  canAppend = false;
  update() {
    this.canAppend = true;
    this.emit('playing-change', {});
  }
  set(name?: string) {
    this.followed = name ? { name } : undefined;
    this.emit('followed-change', {});
  }
}

describe('<album-details>', () => {
  it('shows that Queue cannot be used, and why, while a device that is too old is followed', async () => {
    const root = document.createElement('div');
    const follow = new FakeFollow();
    new ContextProvider(root, {
      context: followContext,
      initialValue: follow as unknown as FollowService,
    });
    document.body.append(root);
    const details = document.createElement('album-details') as AlbumDetails;
    root.append(details);
    await details.updateComplete;
    const queue = details.shadowRoot!.querySelector(
      '[data-testid="queue-album"]',
    )!;
    expect(queue.hasAttribute('aria-disabled')).toBe(false);

    follow.set('Desktop');
    await details.updateComplete;
    expect(queue.getAttribute('aria-disabled')).toBe('true');
    expect(queue.getAttribute('title')).toContain('update');

    // it was updated meanwhile
    follow.update();
    await details.updateComplete;
    expect(queue.hasAttribute('aria-disabled')).toBe(false);

    follow.set();
    await details.updateComplete;
    expect(queue.hasAttribute('aria-disabled')).toBe(false);
    expect(queue.hasAttribute('title')).toBe(false);
  });
});
