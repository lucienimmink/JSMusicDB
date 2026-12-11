// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { describe, expect, it, vi } from 'vitest';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  createStore: () => ({}),
}));

const { playerContext } = await import('../../services/contexts');
const { PlayerService } = await import('../../services/player-service');
await import('./album-art-overlay');
type AlbumArtOverlay = import('./album-art-overlay').AlbumArtOverlay;

class TestRoot extends HTMLElement {}
customElements.define('album-art-overlay-test-root', TestRoot);

const mount = async () => {
  const root = new TestRoot();
  const player = new PlayerService();
  new ContextProvider(root, { context: playerContext, initialValue: player });
  document.body.append(root);
  const overlay = document.createElement(
    'album-art-overlay',
  ) as AlbumArtOverlay;
  overlay.album = 'Disintegration';
  root.append(overlay);
  // what is playing, as the overlay shows it once it is open
  Object.assign(overlay, {
    showNowPlaying: true,
    track: { title: 'Pictures of You', duration: 207000, position: 61000 },
  });
  await overlay.updateComplete;
  return { root, overlay, player };
};

describe('<album-art-overlay>', () => {
  it('labels the dialog with the album', async () => {
    const { root, overlay } = await mount();
    const dialog = overlay.shadowRoot!.querySelector('dialog')!;
    expect(dialog.getAttribute('aria-label')).toBe(
      'Album art of Disintegration',
    );
    root.remove();
  });

  it('has a seek bar that works as a keyboard slider', async () => {
    const { root, overlay, player } = await mount();
    const seek = vi.spyOn(player, 'setPosition');
    const slider = overlay.shadowRoot!.querySelector('[role=slider]')!;

    expect(slider.getAttribute('tabindex')).toBe('0');
    expect(slider.getAttribute('aria-valuemax')).toBe('207');
    expect(slider.getAttribute('aria-valuenow')).toBe('61');
    expect(slider.getAttribute('aria-valuetext')).toMatch(/ of /);

    const press = (key: string) =>
      slider.dispatchEvent(
        new KeyboardEvent('keydown', { key, cancelable: true }),
      );
    press('ArrowRight');
    press('ArrowLeft');
    press('PageUp');
    press('Home');
    press('End');
    press('a');
    expect(seek.mock.calls.map(([seconds]) => seconds)).toEqual([
      66, 56, 91, 0, 206,
    ]);
    root.remove();
  });
});
