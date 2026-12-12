// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navigationContext, updateContext } from '../../services/contexts';
import { NavigationService } from '../../services/navigation-service';
import { UpdateService } from '../../services/update-service';
import './side-nav';
import type { SideNav } from './side-nav';

vi.mock('../../utils/settings', () => ({
  getScrobbleCache: async () => [],
}));

class TestRoot extends HTMLElement {}
customElements.define('side-nav-test-root', TestRoot);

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
  const shadow = root.attachShadow({ mode: 'open' });
  const nav = document.createElement('side-nav') as SideNav;
  nav.full = true;
  shadow.append(nav);
  await nav.updateComplete;
  return { root, nav, navigation, updates };
};

describe('side-nav menu requests', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.className = '';
  });

  it('opens, closes and toggles through the provided navigation service', async () => {
    const { nav, navigation } = await mount();

    navigation.requestMenu('open');
    expect(nav.open).toBe(true);
    expect(document.documentElement.classList.contains('noscroll')).toBe(true);

    navigation.requestMenu('close');
    expect(nav.open).toBe(false);

    navigation.requestMenu();
    expect(nav.open).toBe(true);
  });

  it('stops listening once disconnected and resumes on reconnect', async () => {
    const { root, nav, navigation } = await mount();

    nav.remove();
    navigation.requestMenu('open');
    expect(nav.open).toBe(false);

    root.shadowRoot!.append(nav);
    navigation.requestMenu('open');
    expect(nav.open).toBe(true);
  });
});

describe('side-nav overlay', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.className = '';
  });

  it('is inert while closed and closes on Escape or a tap on the page', async () => {
    const { nav, navigation } = await mount();
    const panel = () => nav.shadowRoot!.querySelector('.sidebar')!;
    expect(panel().hasAttribute('inert')).toBe(true);

    navigation.requestMenu('open');
    await nav.updateComplete;
    expect(panel().hasAttribute('inert')).toBe(false);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(nav.open).toBe(false);

    navigation.requestMenu('open');
    await nav.updateComplete;
    nav.shadowRoot!.querySelector<HTMLElement>('.scrim')!.click();
    expect(nav.open).toBe(false);
  });

  it('holds the app name and the main menu, not settings', async () => {
    const { nav } = await mount();
    const root = nav.shadowRoot!;
    expect(root.querySelector('.sidebar-title')?.textContent).toBe('JSMusicDB');
    expect(root.querySelector('main-menu')).not.toBeNull();
    expect(root.querySelector('app-link[href="/settings"]')).toBeNull();
  });
});
