// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navigationContext } from '../../services/contexts';
import { NavigationService } from '../../services/navigation-service';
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
  document.body.append(root);
  // The menu lives in a shadow root, like it does inside <lit-musicdb>.
  const shadow = root.attachShadow({ mode: 'open' });
  const nav = document.createElement('side-nav') as SideNav;
  nav.full = true;
  shadow.append(nav);
  await nav.updateComplete;
  return { root, nav, navigation };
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
