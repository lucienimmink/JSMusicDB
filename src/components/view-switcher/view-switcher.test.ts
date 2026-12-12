// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it } from 'vitest';
import { navigationContext } from '../../services/contexts';
import { NavigationService } from '../../services/navigation-service';
import './view-switcher';
import type { ViewSwitcher } from './view-switcher';

class TestRoot extends HTMLElement {}
customElements.define('view-switcher-test-root', TestRoot);

const mount = async () => {
  const root = new TestRoot();
  const navigation = new NavigationService(() => document.documentElement);
  new ContextProvider(root, {
    context: navigationContext,
    initialValue: navigation,
  });
  document.body.append(root);
  const switcher = document.createElement('view-switcher') as ViewSwitcher;
  root.attachShadow({ mode: 'open' }).append(switcher);
  await switcher.updateComplete;
  return { switcher, navigation };
};

const tabs = (switcher: ViewSwitcher) => [
  ...switcher.shadowRoot!.querySelectorAll<HTMLAnchorElement>('a'),
];

describe('<view-switcher>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('lists the views, with Browse for the column browser', async () => {
    const { switcher } = await mount();
    expect(tabs(switcher).map(tab => tab.textContent?.trim())).toEqual([
      'Home',
      'Browse',
      'Artists',
      'Albums',
      'Playlists',
    ]);
  });

  it('marks the current view as the page, or as its section on a pushed page', async () => {
    const { switcher } = await mount();
    switcher.view = 'albums';
    await switcher.updateComplete;
    const current = () =>
      tabs(switcher).map(tab => tab.getAttribute('aria-current'));
    expect(current()).toEqual([null, null, null, 'page', null]);

    switcher.top = false;
    await switcher.updateComplete;
    expect(current()).toEqual([null, null, null, 'true', null]);
  });

  it('goes back to where each view was left', async () => {
    const { switcher, navigation } = await mount();
    switcher.routes = { albums: '/albums/by-year' };
    await switcher.updateComplete;
    const paths: string[] = [];
    navigation.on('navigate', ({ path }) => paths.push(path));

    const [home, , , albums] = tabs(switcher);
    expect(albums.getAttribute('href')).toBe('/albums/by-year');
    albums.click();
    home.click();
    expect(paths).toEqual(['/albums/by-year', '/']);
  });

  it('marks Browse, and Artists and Albums, for the styles to choose from', async () => {
    const { switcher } = await mount();
    switcher.columns = true;
    await switcher.updateComplete;
    expect(switcher.hasAttribute('columns')).toBe(true);
    const kinds = [...switcher.shadowRoot!.querySelectorAll('li')].map(
      li => li.className,
    );
    expect(kinds).toEqual(['', 'browse', 'browsable', 'browsable', '']);
  });
});
