// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navigationContext, updateContext } from '../../services/contexts';
import { NavigationService } from '../../services/navigation-service';
import { UpdateService } from '../../services/update-service';
import './header';
import type { Header } from './header';

vi.mock('../musicdb', () => ({ default: Promise.resolve({}) }));
vi.mock('../../utils/node-mp3stream', () => ({
  getJwt: async () => undefined,
  getServer: async () => undefined,
  setupStream: () => undefined,
}));

class TestRoot extends HTMLElement {}
customElements.define('header-test-root', TestRoot);

const mount = async (route = '/') => {
  const root = new TestRoot();
  const navigation = new NavigationService(() => document.documentElement);
  new ContextProvider(root, {
    context: navigationContext,
    initialValue: navigation,
  });
  new ContextProvider(root, {
    context: updateContext,
    initialValue: new UpdateService(),
  });
  document.body.append(root);
  const header = document.createElement('main-header') as Header;
  header.route = route;
  root.attachShadow({ mode: 'open' }).append(header);
  await header.updateComplete;
  return { header, navigation };
};

describe('<main-header>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('has the sidebar button at the start and the main menu at the end', async () => {
    const { header, navigation } = await mount();
    const root = header.shadowRoot!;
    const toggle = root.querySelector<HTMLButtonElement>(
      '.start .sidebar-toggle',
    )!;
    expect(toggle.getAttribute('aria-label')).toBe('Show sidebar');
    expect(root.querySelector('.end main-menu')).not.toBeNull();

    const requests: string[] = [];
    navigation.on('menu-request', ({ action }) => requests.push(action));
    toggle.click();
    expect(requests).toEqual(['toggle']);
  });

  it('titles the page in the centre', async () => {
    const { header } = await mount('/albums');
    const title = () =>
      header.shadowRoot!.querySelector('.window-title .title')?.textContent;
    expect(title()).toBe('Albums');

    header.route = '/search/Ayreon';
    await header.updateComplete;
    expect(title()).toBe('Search');
    expect(
      header.shadowRoot!.querySelector('.window-title .subtitle')?.textContent,
    ).toContain('Ayreon');
  });
});
