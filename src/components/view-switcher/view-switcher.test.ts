// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './view-switcher';
import type { ViewSwitcher } from './view-switcher';

const mount = async () => {
  const switcher = document.createElement('view-switcher') as ViewSwitcher;
  document.body.append(switcher);
  await switcher.updateComplete;
  return { switcher };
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

  it('shows Plugins only while a plugin has a page', async () => {
    const { switcher } = await mount();
    switcher.plugins = true;
    await switcher.updateComplete;
    const plugins = tabs(switcher).at(-1)!;
    expect(plugins.textContent?.trim()).toBe('Plugins');
    expect(plugins.getAttribute('href')).toBe('/plugins');

    switcher.plugins = false;
    await switcher.updateComplete;
    expect(tabs(switcher)).toHaveLength(5);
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

  it('links back to where each view was left', async () => {
    const { switcher } = await mount();
    switcher.routes = { albums: '/albums/by-year' };
    await switcher.updateComplete;

    const [home, , , albums] = tabs(switcher);
    // plain links: the app shell intercepts their navigation
    expect(albums.getAttribute('href')).toBe('/albums/by-year');
    expect(home.getAttribute('href')).toBe('/');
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
