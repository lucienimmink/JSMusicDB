// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navigationContext, updateContext } from '../../services/contexts';
import { NavigationService } from '../../services/navigation-service';
import { UpdateService } from '../../services/update-service';
import './main-menu';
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
  document.body.append(root);
  const menu = document.createElement('main-menu') as MainMenu;
  root.attachShadow({ mode: 'open' }).append(menu);
  await menu.updateComplete;
  return { menu, navigation, updates };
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
      'Accounts',
      'Playback',
      'Appearance',
      'Library',
      'Keyboard Shortcuts',
      'About JSMusicDB',
    ]);
    const group = menu.shadowRoot!.querySelector('[role=group]')!;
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
    for (const item of items(menu)) item.click();
    expect(requests).toEqual([
      { dialog: 'preferences', page: 'accounts' },
      { dialog: 'preferences', page: 'playback' },
      { dialog: 'preferences', page: 'appearance' },
      { dialog: 'preferences', page: 'library' },
      { dialog: 'shortcuts', page: undefined },
      { dialog: 'about', page: undefined },
    ]);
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
