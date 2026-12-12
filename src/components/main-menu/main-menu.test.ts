// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it } from 'vitest';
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

  it('holds the app-wide items and opens them', async () => {
    const { menu, navigation } = await mount();
    const items = [
      ...menu.shadowRoot!.querySelectorAll<HTMLElement>('[role=menuitem]'),
    ];
    expect(items.map(item => item.textContent?.trim())).toEqual([
      'Preferences',
      'About JSMusicDB',
    ]);

    const paths: string[] = [];
    navigation.on('navigate', ({ path }) => paths.push(path));
    items[1].click();
    expect(paths).toEqual(['/settings/about']);
  });

  it('marks the button and Preferences while an update is waiting', async () => {
    const { menu, updates } = await mount();
    const button = () => menu.shadowRoot!.querySelector('.menu-button')!;
    expect(button().getAttribute('aria-label')).toBe('Main menu');
    expect(menu.shadowRoot!.querySelector('.update-badge')).toBeNull();

    updates.setAvailable(() => {});
    await menu.updateComplete;
    expect(button().getAttribute('aria-label')).toBe(
      'Main menu (update available)',
    );
    expect(button().querySelector('.update-badge')).not.toBeNull();
    expect(
      menu.shadowRoot!.querySelector('[role=menuitem] .update-badge'),
    ).not.toBeNull();

    updates.setAvailable(undefined);
    await menu.updateComplete;
    expect(menu.shadowRoot!.querySelector('.update-badge')).toBeNull();
  });
});
