// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigationContext } from '../../services/contexts';
import { NavigationService } from '../../services/navigation-service';
import { stubNavigation } from '../../test/fake-navigation';
import { SEARCH_DELAY } from './search-bar';
import type { SearchBar } from './search-bar';

class TestRoot extends HTMLElement {}
customElements.define('search-bar-test-root', TestRoot);

let navigation: NavigationService;
let fake: ReturnType<typeof stubNavigation>;

const mount = async (route = '/artists') => {
  history.replaceState({}, '', route);
  const root = new TestRoot();
  fake = stubNavigation();
  navigation = new NavigationService(() => document.documentElement);
  new ContextProvider(root, {
    context: navigationContext,
    initialValue: navigation,
  });
  document.body.append(root);
  const bar = document.createElement('search-bar') as SearchBar;
  bar.route = route;
  root.append(bar);
  await bar.updateComplete;
  return bar;
};

const input = (bar: SearchBar) => bar.shadowRoot!.querySelector('input')!;
const press = (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...init,
  });
  document.body.dispatchEvent(event);
  return event;
};

describe('<search-bar>', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('opens on Ctrl+F and tells the header', async () => {
    const bar = await mount();
    const changes: boolean[] = [];
    navigation.on('search-change', ({ open }) => changes.push(open));

    expect(press('f', { ctrlKey: true }).defaultPrevented).toBe(true);
    await bar.updateComplete;
    expect(bar.open).toBe(true);
    expect(bar.hasAttribute('open')).toBe(true);
    expect(changes).toEqual([true]);
    expect(navigation.searchOpen).toBe(true);
  });

  it('opens with the key typed outside a field, and searches as you type', async () => {
    const bar = await mount();
    press('a');
    await bar.updateComplete;
    expect(bar.open).toBe(true);
    expect(input(bar).value).toBe('a');

    vi.advanceTimersByTime(SEARCH_DELAY);
    expect(fake.urls).toEqual(['/search/a']);
    expect(location.pathname).toBe('/search/a');
    const length = history.length;

    // a refined query replaces the history entry
    input(bar).value = 'ayreon';
    input(bar).dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(SEARCH_DELAY);
    expect(fake.urls.at(-1)).toBe('/search/ayreon');
    expect(fake.entries.at(-1)?.type).toBe('replace');
    expect(history.length).toBe(length);
  });

  it('leaves typing in a field or a list alone', async () => {
    const bar = await mount();
    const field = document.createElement('input');
    document.body.append(field);
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'a', bubbles: true, composed: true }),
    );
    const list = document.createElement('div');
    list.setAttribute('role', 'listbox');
    document.body.append(list);
    list.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'b', bubbles: true, composed: true }),
    );
    press('c', { altKey: true });
    await bar.updateComplete;
    expect(bar.open).toBe(false);
  });

  it('leaves typing alone in the column browser, but still opens on Ctrl+F', async () => {
    const wide = vi
      .spyOn(window, 'matchMedia')
      .mockReturnValue({ matches: true } as MediaQueryList);
    const bar = await mount('/browse/ABBA');
    press('a');
    await bar.updateComplete;
    expect(bar.open).toBe(false);

    press('f', { ctrlKey: true });
    await bar.updateComplete;
    expect(bar.open).toBe(true);
    wide.mockRestore();
  });

  it('searches as you type on /browse when the window is too narrow for the columns', async () => {
    const narrow = vi
      .spyOn(window, 'matchMedia')
      .mockReturnValue({ matches: false } as MediaQueryList);
    const bar = await mount('/browse');
    press('a');
    await bar.updateComplete;
    expect(bar.open).toBe(true);
    narrow.mockRestore();
  });

  it('closes on Escape and goes back over the search it added', async () => {
    const bar = await mount();
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    press('a');
    await bar.updateComplete;
    vi.advanceTimersByTime(SEARCH_DELAY);

    input(bar).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }),
    );
    await bar.updateComplete;
    expect(bar.open).toBe(false);
    expect(navigation.searchOpen).toBe(false);
    expect(back).toHaveBeenCalledOnce();
  });

  it('searches at once on Enter and asks the results for the focus', async () => {
    const bar = await mount();
    const focus: unknown[] = [];
    navigation.on('search-focus', () => focus.push(true));
    await bar.show('');
    input(bar).value = 'toto';
    input(bar).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }),
    );
    expect(fake.urls).toEqual(['/search/toto']);
    expect(focus).toHaveLength(1);
    expect(navigation.takeSearchFocus()).toBe(true);
  });

  it('hides when the focus leaves it, and keeps the results', async () => {
    const bar = await mount();
    press('c');
    await bar.updateComplete;
    input(bar).value = 'cure';
    input(bar).dispatchEvent(new Event('input'));
    const outside = document.createElement('button');
    document.body.append(outside);
    const back = vi.spyOn(history, 'back');

    outside.focus();
    input(bar).dispatchEvent(
      new FocusEvent('focusout', {
        bubbles: true,
        composed: true,
        relatedTarget: outside,
      }),
    );
    vi.advanceTimersByTime(0);
    await bar.updateComplete;

    expect(bar.open).toBe(false);
    expect(navigation.searchOpen).toBe(false);
    // what was typed is searched for at once, and the results stay
    expect(fake.urls).toEqual(['/search/cure']);
    expect(back).not.toHaveBeenCalled();
  });

  it('stays open while the focus moves to its close button', async () => {
    const bar = await mount();
    press('f', { ctrlKey: true });
    await bar.updateComplete;
    const close = bar.shadowRoot!.querySelector('button')!;
    input(bar).dispatchEvent(
      new FocusEvent('focusout', {
        bubbles: true,
        composed: true,
        relatedTarget: close,
      }),
    );
    vi.advanceTimersByTime(0);
    expect(bar.open).toBe(true);
  });

  it('shows the query of a search opened by its URL', async () => {
    const bar = await mount('/search/Ayreon');
    await bar.updateComplete;
    expect(bar.open).toBe(true);
    expect(input(bar).value).toBe('Ayreon');
  });

  it('follows the header’s search button', async () => {
    const bar = await mount();
    navigation.requestSearch();
    await bar.updateComplete;
    expect(bar.open).toBe(true);
    navigation.requestSearch();
    await bar.updateComplete;
    expect(bar.open).toBe(false);
  });
});
