// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  libraryContext,
  navigationContext,
  updateContext,
} from '../../services/contexts';
import { LibraryService } from '../../services/library-service';
import { getJwt } from '../../utils/node-mp3stream';
import { NavigationService } from '../../services/navigation-service';
import { UpdateService } from '../../services/update-service';
import './header';
import type { Header } from './header';
import type { ViewSwitcher } from '../view-switcher/view-switcher';

vi.mock('../musicdb', () => ({ default: Promise.resolve({}) }));
vi.mock('../../utils/node-mp3stream', () => ({
  getJwt: vi.fn(async () => undefined),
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
  const library = new LibraryService();
  new ContextProvider(root, { context: libraryContext, initialValue: library });
  document.body.append(root);
  const header = document.createElement('main-header') as Header;
  header.route = route;
  root.attachShadow({ mode: 'open' }).append(header);
  await header.updateComplete;
  return { header, navigation, library };
};

describe('<main-header>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('has the view switcher on a view and the main menu on every page', async () => {
    const { header } = await mount('/albums');
    const root = header.shadowRoot!;
    expect(root.querySelector('.centre view-switcher')).not.toBeNull();
    expect(root.querySelector('.start .back')).toBeNull();
    expect(root.querySelector('.end main-menu')).not.toBeNull();
    // the Albums view has its own menu
    expect(root.querySelector('.end albums-menu')).not.toBeNull();

    header.route = '/artists';
    await header.updateComplete;
    expect(root.querySelector('.end albums-menu')).toBeNull();
    expect(root.querySelector('.end main-menu')).not.toBeNull();
  });

  it('keeps the switcher and adds a back button on a pushed page', async () => {
    const { header, navigation } = await mount('/letter/C/artist/CURE');
    const root = header.shadowRoot!;
    const switcher = root.querySelector<ViewSwitcher>('.centre view-switcher')!;
    expect(switcher).not.toBeNull();
    expect(switcher.top).toBe(false);
    expect(root.querySelector('.end main-menu')).not.toBeNull();
    const back = root.querySelector<HTMLButtonElement>('.start .back')!;
    expect(back.getAttribute('aria-label')).toBe('Back');

    const goBack = vi.spyOn(navigation, 'goBack').mockImplementation(() => {});
    back.click();
    expect(goBack).toHaveBeenCalledWith('/letter/C/artist/CURE');
  });

  it('shows scan progress at the start, after the back button', async () => {
    const { header } = await mount('/letter/C/artist/CURE');
    const root = header.shadowRoot!;
    expect(root.querySelector('scan-progress')).toBeNull();

    header._updateProgress(42, 'scanning');
    await header.updateComplete;
    const start = root.querySelector('.start')!;
    expect([...start.children].map(child => child.localName)).toEqual([
      'button',
      'scan-progress',
    ]);
    expect(root.querySelector('.end scan-progress')).toBeNull();
    // defined once it is needed, with what was set before
    await vi.waitFor(() =>
      expect(customElements.get('scan-progress')).toBeDefined(),
    );
    const ring = root.querySelector('scan-progress') as HTMLElement & {
      progress?: number;
      updateComplete: Promise<boolean>;
    };
    await ring.updateComplete;
    expect(ring.progress).toBe(42);
    expect(ring.shadowRoot).not.toBeNull();
  });

  it('says when the scanner looks up MusicBrainz IDs', async () => {
    const { header } = await mount('/');
    const root = header.shadowRoot!;
    header._updateProgress(100, 'scanning');
    header._updateProgress(40, 'looking-up');
    await header.updateComplete;
    const ring = root.querySelector('scan-progress') as HTMLElement & {
      heading: string;
      detail?: string;
      progress?: number;
      updateComplete: Promise<boolean>;
    };
    await vi.waitFor(() =>
      expect(customElements.get('scan-progress')).toBeDefined(),
    );
    await ring.updateComplete;
    expect(ring.heading).toBe('Looking up MusicBrainz IDs…');
    expect(ring.progress).toBe(40);
    expect(ring.detail).toContain('can be used meanwhile');
    expect(
      ring
        .shadowRoot!.querySelector('.menu-button')!
        .getAttribute('aria-label'),
    ).toBe('Looking up MusicBrainz IDs… 40%');
    header._updateProgress(undefined, 'ready');
    await header.updateComplete;
    expect(root.querySelector('scan-progress')).toBeNull();
  });

  it('tells what the lookup does', async () => {
    const { header } = await mount('/');
    const root = header.shadowRoot!;
    const ring = async () => {
      await header.updateComplete;
      await vi.waitFor(() =>
        expect(customElements.get('scan-progress')).toBeDefined(),
      );
      const element = root.querySelector('scan-progress') as HTMLElement & {
        heading: string;
        detail?: string;
        updateComplete: Promise<boolean>;
      };
      await element.updateComplete;
      return element;
    };
    header._updateProgress(37, 'looking-up', {
      step: 'indexing',
      done: 0,
      total: 3260,
      found: 0,
      source: 'canonical data',
    });
    let shown = await ring();
    expect(shown.heading).toBe('Indexing the MusicBrainz data…');
    expect(shown.detail).not.toContain('37%');
    expect(shown.detail).toContain('once for each new dump');

    header._updateProgress(24.91, 'looking-up', {
      step: 'searching',
      done: 812,
      total: 3260,
      found: 640,
      source: 'ListenBrainz',
      current: 'Opeth – Damnation',
      unavailable: ['MusicBrainz'],
    });
    shown = await ring();
    expect(shown.heading).toBe('Looking up MusicBrainz IDs…');
    expect(shown.detail).toBe(
      '812 of 3,260 artists and albums done, 640 found. ' +
        'MusicBrainz is skipped until the next lookup. ' +
        'Your collection can be used meanwhile.',
    );
    // on a line of its own, which is cut off when too long
    const current = () => shown.shadowRoot!.querySelector('.current');
    expect(current()!.textContent!.trim()).toBe(
      'Now: Opeth – Damnation · ListenBrainz',
    );

    // between two names the line keeps its room
    header._updateProgress(25, 'looking-up', {
      step: 'searching',
      done: 813,
      total: 3260,
      found: 640,
    });
    shown = await ring();
    expect(current()!.textContent!.trim()).toBe('');

    // a server without the details: as before
    header._updateProgress(40, 'looking-up');
    shown = await ring();
    expect(shown.heading).toBe('Looking up MusicBrainz IDs…');
    expect(shown.detail).toBe('Your collection can be used meanwhile.');
    expect(current()).toBeNull();
  });

  it('connects again when asked while the connection is gone', async () => {
    const { library } = await mount('/');
    const connects = vi.mocked(getJwt);
    await vi.waitFor(() => expect(connects).toHaveBeenCalled());
    const before = connects.mock.calls.length;
    library.setSseConnected(false);
    library.retryConnection();
    await vi.waitFor(() => expect(connects.mock.calls.length).toBe(before + 1));
    // connected: nothing to do
    library.setSseConnected(true);
    library.retryConnection();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(connects.mock.calls.length).toBe(before + 1);
  });

  it('has a search button that toggles the search bar and shows its state', async () => {
    const { header, navigation } = await mount();
    const button = header.shadowRoot!.querySelector<HTMLButtonElement>(
      '.end .search-toggle',
    )!;
    expect(button.getAttribute('aria-pressed')).toBe('false');

    const requests: string[] = [];
    navigation.on('search-request', ({ action }) => requests.push(action));
    button.click();
    expect(requests).toEqual(['toggle']);

    navigation.setSearchOpen(true);
    await header.updateComplete;
    expect(button.getAttribute('aria-pressed')).toBe('true');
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
