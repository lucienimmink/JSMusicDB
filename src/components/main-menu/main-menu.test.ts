// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  libraryContext,
  navigationContext,
  settingsContext,
  updateContext,
} from '../../services/contexts';
import { LibraryService } from '../../services/library-service';
import { NavigationService } from '../../services/navigation-service';
import { SettingsService } from '../../services/settings-service';
import { UpdateService } from '../../services/update-service';
import { ToastEvent } from '../toast/toast-event';
import './main-menu';

vi.mock('../../utils/settings', () => ({
  getSettingByName: async () => 'system',
}));
// Rescan only asks the server to scan
const rescan = vi.fn(async (server: string, jwt: string) => {
  void server;
  void jwt;
});
vi.mock('../../utils/node-mp3stream', () => ({
  getJwt: async () => 'jwt',
  getServer: async () => 'https://music.example',
  getRescan: (server: string, jwt: string) => rescan(server, jwt),
}));
import type { MainMenu } from './main-menu';

class TestRoot extends HTMLElement {}
customElements.define('main-menu-test-root', TestRoot);

const mount = async () => {
  const root = new TestRoot();
  const navigation = new NavigationService(() => document.documentElement);
  new ContextProvider(root, {
    context: navigationContext,
    initialValue: navigation,
  });
  const updates = new UpdateService();
  new ContextProvider(root, { context: updateContext, initialValue: updates });
  const settings = new SettingsService();
  new ContextProvider(root, {
    context: settingsContext,
    initialValue: settings,
  });
  const library = new LibraryService();
  new ContextProvider(root, { context: libraryContext, initialValue: library });
  document.body.append(root);
  const menu = document.createElement('main-menu') as MainMenu;
  root.attachShadow({ mode: 'open' }).append(menu);
  await menu.updateComplete;
  return { menu, navigation, updates, settings, library };
};

describe('<main-menu>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  const items = (menu: MainMenu) => [
    ...menu.shadowRoot!.querySelectorAll<HTMLElement>('[role=menuitem]'),
  ];
  const labels = (menu: MainMenu) =>
    items(menu).map(item => item.querySelector('span')?.textContent?.trim());

  it('lists opening files, the preferences pages, the shortcuts and About', async () => {
    const { menu } = await mount();
    expect(labels(menu)).toEqual([
      'Open Files…',
      'Open Folder…',
      'Rescan Collection',
      'Accounts',
      'Playback',
      'Appearance',
      'Library',
      'Keyboard Shortcuts',
      'About JSMusicDB',
    ]);
    const group = menu.shadowRoot!.querySelector(
      '[role=group][aria-labelledby]',
    )!;
    expect(group.querySelectorAll('[role=menuitem]')).toHaveLength(4);
    expect(
      menu.shadowRoot!.getElementById(group.getAttribute('aria-labelledby')!)
        ?.textContent,
    ).toContain('Preferences');
  });

  it('opens each dialog, preferences at its page', async () => {
    const { menu, navigation } = await mount();
    const requests: unknown[] = [];
    navigation.on('dialog-request', request => requests.push(request));
    for (const item of items(menu).slice(3)) item.click();
    expect(requests).toEqual([
      { dialog: 'preferences', page: 'accounts' },
      { dialog: 'preferences', page: 'playback' },
      { dialog: 'preferences', page: 'appearance' },
      { dialog: 'preferences', page: 'library' },
      { dialog: 'shortcuts', page: undefined },
      { dialog: 'about', page: undefined },
    ]);
  });

  it('lets the server rescan, unless it scans already', async () => {
    const { menu, library } = await mount();
    const toasts: string[] = [];
    const onToast = (e: Event) => toasts.push((e as ToastEvent).title);
    window.addEventListener(ToastEvent.eventName, onToast);
    const item = () => items(menu)[2];

    item().click();
    await vi.waitFor(() =>
      expect(rescan).toHaveBeenCalledWith('https://music.example', 'jwt'),
    );
    expect(toasts).toEqual(['Starting rescan…']);

    rescan.mockClear();
    library.scanProgress('scanning');
    item().click();
    expect(rescan).not.toHaveBeenCalled();
    expect(toasts.at(-1)).toBe('The collection is being scanned');
    window.removeEventListener(ToastEvent.eventName, onToast);
  });

  it('switches the style, and follows it when it changes elsewhere', async () => {
    const { menu, settings } = await mount();
    const styles = () => [
      ...menu.shadowRoot!.querySelectorAll<HTMLElement>('[role=menuitemradio]'),
    ];
    expect(styles().map(style => style.getAttribute('aria-label'))).toEqual([
      'Follow system style',
      'Light style',
      'Dark style',
    ]);
    const set = vi.spyOn(settings, 'set').mockResolvedValue();
    styles()[2].click();
    await menu.updateComplete;
    expect(set).toHaveBeenCalledWith('theme', 'dark', menu);
    expect(styles()[2].getAttribute('aria-checked')).toBe('true');

    settings.notifyChange({ setting: 'theme', value: 'light' });
    await menu.updateComplete;
    expect(styles()[1].getAttribute('aria-checked')).toBe('true');
    expect(styles()[2].getAttribute('aria-checked')).toBe('false');
  });

  it('opens the file pickers, for files and for a folder', async () => {
    const { menu } = await mount();
    const files =
      menu.shadowRoot!.querySelector<HTMLInputElement>('#open-files')!;
    const folder =
      menu.shadowRoot!.querySelector<HTMLInputElement>('#open-folder')!;
    const picked = {
      files: vi.spyOn(files, 'click'),
      folder: vi.spyOn(folder, 'click'),
    };
    items(menu)[0].click();
    items(menu)[1].click();
    expect(picked.files).toHaveBeenCalledOnce();
    expect(picked.folder).toHaveBeenCalledOnce();
    expect(files.multiple).toBe(true);
    expect(folder.hasAttribute('webkitdirectory')).toBe(true);
  });

  it('opens files with Ctrl+O and a folder with Shift+Ctrl+O', async () => {
    const { menu } = await mount();
    const root = menu.shadowRoot!;
    const files = vi.spyOn(
      root.querySelector<HTMLInputElement>('#open-files')!,
      'click',
    );
    const folder = vi.spyOn(
      root.querySelector<HTMLInputElement>('#open-folder')!,
      'click',
    );
    const press = (init: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', {
        cancelable: true,
        ...init,
      });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press({ key: 'o', ctrlKey: true })).toBe(true);
    expect(files).toHaveBeenCalledOnce();
    expect(press({ key: 'O', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(folder).toHaveBeenCalledOnce();
    expect(press({ key: 'o' })).toBe(false);
    expect(press({ key: 'o', ctrlKey: true, altKey: true })).toBe(false);
    expect(files).toHaveBeenCalledOnce();
  });

  it('marks the button and offers a restart while an update waits', async () => {
    const { menu, updates } = await mount();
    const button = () => menu.shadowRoot!.querySelector('.menu-button')!;
    expect(button().getAttribute('aria-label')).toBe('Main menu');
    expect(menu.shadowRoot!.querySelector('.update-badge')).toBeNull();

    const apply = vi.fn();
    updates.setAvailable(apply);
    await menu.updateComplete;
    expect(button().getAttribute('aria-label')).toBe(
      'Main menu (update available)',
    );
    expect(button().querySelector('.update-badge')).not.toBeNull();
    expect(labels(menu)[0]).toBe('Restart to update');
    items(menu)[0].click();
    expect(apply).toHaveBeenCalledOnce();

    updates.setAvailable(undefined);
    await menu.updateComplete;
    expect(menu.shadowRoot!.querySelector('.update-badge')).toBeNull();
    expect(labels(menu)).not.toContain('Restart to update');
  });
});
