// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PluginService } from '../../services/plugin-service';
import { pluginWindow, usePluginIn } from '../../utils/plugin-window';
import { showApp } from '../../utils/show-app';
import './plugin-menu';
import type { PluginMenu } from './plugin-menu';

vi.mock('../../plugins/host.js', () => ({ toPluginTrack: vi.fn() }));

const from = (id: string, item: object) => ({
  entry: { plugin: { manifest: { id } }, base: 'https://x.test/' },
  item,
});
const overlay = (id: string, onTop = false) =>
  from(id, { key: `${id}/${id}`, title: id, onTop, render: vi.fn() });
const action = (id: string, run = vi.fn()) =>
  from(id, { title: id, action: { run } });

vi.mock('../../utils/show-app', () => ({ showApp: vi.fn() }));

let menu: PluginMenu;
const show = async (
  overlays: object[],
  actions: object[],
  onOverlay?: (key: string | undefined) => void,
) => {
  menu = document.createElement('plugin-menu');
  Object.assign(menu, {
    owner: 'mini',
    onOverlay,
    plugins: {
      nowPlayingOverlays: () => overlays,
      nowPlayingActions: () => actions,
    } as unknown as PluginService,
  });
  document.body.append(menu);
  await menu.updateComplete;
};
const button = () =>
  menu.shadowRoot!.querySelector<HTMLButtonElement>('.menu-button');
const items = () => [
  ...menu.shadowRoot!.querySelectorAll<HTMLButtonElement>('[role^=menuitem]'),
];

beforeEach(() => {
  HTMLElement.prototype.showPopover ??= () => {};
});
afterEach(() => {
  menu.remove();
  usePluginIn('sleep', window);
});

describe('<plugin-menu>', () => {
  it('is empty without plugins, and leaves out those of its owner', async () => {
    await show([], [action('mini')]);
    expect(button()).toBeNull();
  });

  it('is a button for one thing, that shows and hides an overlay', async () => {
    const chosen = vi.fn();
    await show([overlay('lyrics')], [], chosen);
    expect(button()!.title).toBe('lyrics');
    button()!.click();
    await menu.updateComplete;
    expect(chosen).toHaveBeenLastCalledWith('lyrics/lyrics');
    expect(
      button()!.ariaPressed ?? button()!.getAttribute('aria-pressed'),
    ).toBe('true');
    button()!.click();
    expect(chosen).toHaveBeenLastCalledWith(undefined);
  });

  it('is a menu for more, without large overlays that have no place', async () => {
    await show(
      [overlay('lyrics'), overlay('volume', true)],
      [action('sleep'), action('mini')],
    );
    expect(button()!.title).toBe('More');
    expect(items().map(item => item.textContent!.trim())).toEqual([
      'volume',
      'sleep',
    ]);
  });

  it('runs an action, whose plugin then belongs to its window', async () => {
    const run = vi.fn();
    await show([], [action('sleep', run)]);
    const view = { closed: false } as Window;
    vi.spyOn(menu, 'ownerDocument', 'get').mockReturnValue({
      defaultView: view,
    } as Document);
    button()!.click();
    await vi.waitFor(() => expect(run).toHaveBeenCalled());
    expect(pluginWindow('sleep')).toBe(view);
    (view as { closed: boolean }).closed = true;
    expect(pluginWindow('sleep')).toBe(window);
  });

  it('leads to the app from another window, without a button for it', async () => {
    await show([], []);
    expect(items()).toHaveLength(0);
    vi.spyOn(menu, 'ownerDocument', 'get').mockReturnValue({} as Document);
    menu.requestUpdate();
    await menu.updateComplete;
    expect(button()).toBeNull();
    expect(items()[0].textContent!.trim()).toBe('Open JSMusicDB');
    items()[0].click();
    expect(showApp).toHaveBeenCalled();
  });

  it("opens in place of the browser's menu, but not with Shift", async () => {
    await show([], [action('sleep')]);
    const event = (shiftKey: boolean) =>
      new MouseEvent('contextmenu', { cancelable: true, shiftKey });
    const plain = event(false);
    menu.open(plain);
    expect(plain.defaultPrevented).toBe(true);
    const shifted = event(true);
    menu.open(shifted);
    expect(shifted.defaultPrevented).toBe(false);
  });
});
