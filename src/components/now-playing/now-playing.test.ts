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
const { getSettingByName } = await import('../../utils/settings');

describe('now-playing while a device on the network plays', () => {
  it('shows no visualizer: no audio plays here', () => {
    const page = document.createElement('now-playing') as any;
    page.hasCanvas = true;
    expect(page.hasVisualizer).toBe(true);
    page.playingOn = 'Living room';
    expect(page.hasVisualizer).toBe(false);
  });

  it('shows one for a DAC player, which the app plays along with', () => {
    const page = document.createElement('now-playing') as any;
    Object.assign(page, {
      hasCanvas: true,
      playingOn: 'DAC',
      playsAlong: true,
    });
    expect(page.hasVisualizer).toBe(true);
    page.followingName = 'Laptop';
    expect(page.hasVisualizer).toBe(false);
  });

  it('keeps the art small when that is chosen', async () => {
    const page = document.createElement('now-playing') as any;
    page.track = {
      id: 't',
      title: 'Song',
      duration: 1000,
      album: { name: 'Album', artist: { name: 'Artist' } },
    };
    document.body.append(page);
    // the stored settings are read
    await new Promise(resolve => setTimeout(resolve));
    const small = async (state: object) => {
      Object.assign(page, state);
      await page.updateComplete;
      return page.shadowRoot
        .querySelector('.wrapper')
        .classList.contains('smallArt');
    };
    expect(await small({ hasCanvas: true, smallArt: true })).toBe(true);
    expect(await small({ playingOn: 'Living room' })).toBe(true);
    expect(await small({ smallArt: false })).toBe(false);
    // without a visualizer it makes room for nothing
    expect(await small({ smallArt: true, hasCanvas: false })).toBe(false);
    page.remove();
  });
});

describe('the playlist on now-playing', () => {
  const page = async (wide: boolean) => {
    const element = document.createElement('now-playing') as any;
    element.track = {
      id: 't',
      title: 'Song',
      duration: 1000,
      album: { name: 'Album', artist: { name: 'Artist' } },
    };
    document.body.append(element);
    // the stored settings are read
    await new Promise(resolve => setTimeout(resolve));
    element.wide = wide;
    await element.updateComplete;
    const find = (selector: string) =>
      element.shadowRoot.querySelector(selector) as HTMLElement;
    const toggle = async () => {
      find('.playlist-button').click();
      await element.updateComplete;
    };
    const shown = () => find('.wrapper').classList.contains('playlist-shown');
    return { element, find, toggle, shown };
  };

  it('is a panel over the page on wide windows, which is remembered', async () => {
    const { element, find, toggle, shown } = await page(true);
    expect(shown()).toBe(false);
    await toggle();
    expect(shown()).toBe(true);
    expect(find('.stage').inert).toBeFalsy();
    expect(find('.playlist-button').getAttribute('aria-pressed')).toBe('true');
    expect(await getSettingByName('playlistPane')).toBe(true);
    find('.pane-close').click();
    await element.updateComplete;
    expect(shown()).toBe(false);
    expect(await getSettingByName('playlistPane')).toBe(false);
    element.remove();
  });

  it('opens from its handle too, which only pointers use', async () => {
    const { element, find, shown } = await page(false);
    const handle = find('.playlist-handle');
    expect(handle.tabIndex).toBe(-1);
    expect(handle.getAttribute('aria-hidden')).toBe('true');
    handle.click();
    await element.updateComplete;
    expect(shown()).toBe(true);
    element.remove();
  });

  it('is pulled up by the handle alone where that shows', async () => {
    const { element, find, shown } = await page(false);
    const handle = find('.playlist-handle');
    const pull = async (from: HTMLElement) => {
      for (const [type, clientY] of [
        ['pointerdown', 500],
        ['pointermove', 300],
        ['pointerup', 100],
      ] as const)
        from.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: 'touch',
            isPrimary: true,
            clientY,
            bubbles: true,
            composed: true,
          }),
        );
      await element.updateComplete;
      const opened = shown();
      element.sheetOpen = false;
      await element.updateComplete;
      return opened;
    };
    const controls = find('.controls-wrapper');
    // no capture in the test's browser
    controls.setPointerCapture = () => {};
    handle.getClientRects = () => [] as unknown as DOMRectList;
    expect(await pull(controls)).toBe(true);
    handle.getClientRects = () => [{}] as unknown as DOMRectList;
    expect(await pull(controls)).toBe(false);
    expect(await pull(handle)).toBe(true);
    element.remove();
  });

  it('is a sheet over the page on others, which Escape closes', async () => {
    const { element, find, toggle, shown } = await page(false);
    await toggle();
    expect(shown()).toBe(true);
    expect(find('.stage').hasAttribute('inert')).toBe(true);
    expect(await getSettingByName('playlistPane')).toBe(false);
    find('.sheet-handle').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await element.updateComplete;
    expect(shown()).toBe(false);
    element.remove();
  });
});

describe('a click on the art on now-playing', () => {
  const press = async (isPaused: boolean, event: Event) => {
    const element = document.createElement('now-playing') as any;
    element.track = {
      id: 't',
      title: 'Song',
      duration: 1000,
      isPaused,
      isPlaying: !isPaused,
      album: { name: 'Album', artist: { name: 'Artist' } },
    };
    element._togglePlayPause = vi.fn();
    element._openModal = vi.fn();
    document.body.append(element);
    await new Promise(resolve => setTimeout(resolve));
    await element.updateComplete;
    const art = element.shadowRoot.querySelector(
      '.current-album-art > album-art',
    ) as HTMLElement;
    art.dispatchEvent(event);
    element.remove();
    return {
      label: art.getAttribute('aria-label'),
      plays: element._togglePlayPause.mock.calls.length,
      opens: element._openModal.mock.calls.length,
    };
  };

  it('plays on while paused, from the keyboard as well', async () => {
    const played = { label: 'Play', plays: 1, opens: 0 };
    expect(await press(true, new MouseEvent('click'))).toEqual(played);
    expect(
      await press(true, new KeyboardEvent('keydown', { key: 'Enter' })),
    ).toEqual(played);
  });

  it('opens the large art while playing', async () => {
    expect(await press(false, new MouseEvent('click'))).toEqual({
      label: 'Show large album art',
      plays: 0,
      opens: 1,
    });
  });
});
