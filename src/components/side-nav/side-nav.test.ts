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

describe('side-nav update indicator', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('marks the settings icon while an update is waiting', async () => {
    const { nav, updates } = await mount();
    const badge = () => nav.shadowRoot!.querySelector('.update-badge');
    expect(badge()).toBeNull();

    updates.setAvailable(() => {});
    await nav.updateComplete;
    expect(badge()).not.toBeNull();

    updates.setAvailable(undefined);
    await nav.updateComplete;
    expect(badge()).toBeNull();
  });
});
