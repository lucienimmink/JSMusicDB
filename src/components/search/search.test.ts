// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigationContext } from '../../services/contexts';
import { NavigationService } from '../../services/navigation-service';
import { stubNavigation } from '../../test/fake-navigation';
import './search';
import type { SearchNav } from './search';

const found = vi.hoisted(() => ({
  artists: [] as unknown[],
  albums: [] as unknown[],
  tracks: [] as unknown[],
}));
vi.mock('../musicdb', () => ({
  default: Promise.resolve({
    searchArtist: () => found.artists,
    searchAlbum: () => found.albums,
    searchTrack: () => found.tracks,
  }),
}));

class TestRoot extends HTMLElement {}
customElements.define('search-test-root', TestRoot);

const artist = {
  name: 'Ayreon',
  escapedName: 'AYREON',
  letter: { escapedLetter: 'A' },
  albums: [{}],
};
const album = {
  name: 'The Source',
  escapedName: 'THE SOURCE',
  year: 2017,
  artist,
};
const track = (id: string) => ({
  id,
  title: `Track ${id}`,
  credit: 'Ayreon',
  duration: 1000,
  album,
});

let navigation: NavigationService;

const mount = async () => {
  const root = new TestRoot();
  stubNavigation();
  navigation = new NavigationService(() => document.documentElement);
  new ContextProvider(root, {
    context: navigationContext,
    initialValue: navigation,
  });
  document.body.append(root);
  const page = document.createElement('search-nav') as SearchNav;
  page.query = 'source';
  root.append(page);
  await vi.waitFor(() =>
    expect(
      page.shadowRoot!.querySelector('section, .status-page'),
    ).not.toBeNull(),
  );
  return page.shadowRoot!;
};
const headings = (root: ShadowRoot) =>
  [...root.querySelectorAll('.header')].map(heading =>
    heading.textContent!.replace(/\s+/g, ' ').trim(),
  );

describe('<search-nav>', () => {
  beforeEach(() => {
    found.artists = [];
    found.albums = [];
    found.tracks = [];
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('shows what it found in a card per kind, and no empty ones', async () => {
    found.artists = [artist];
    found.tracks = [track('1'), track('2')];
    const root = await mount();
    expect(headings(root)).toEqual(['Artists (1)', 'Tracks (2)']);
    expect(root.querySelectorAll('.track-list')).toHaveLength(2);
    expect(root.querySelector('app-link')!.textContent).toContain('1 album');
  });

  it('shows the first hundred, and says how many there are', async () => {
    found.tracks = Array.from({ length: 120 }, (_, id) => track(`${id}`));
    const root = await mount();
    expect(headings(root)).toEqual(['Tracks (100 of 120)']);
    expect(root.querySelectorAll('track-in-list')).toHaveLength(100);
    expect(found.tracks).toHaveLength(120);
  });

  it('says so when it found nothing', async () => {
    const root = await mount();
    expect(root.querySelector('.status-title')!.textContent).toBe(
      'No results found',
    );
    expect(headings(root)).toEqual([]);
  });

  it('opens the album of a track, at that track', async () => {
    found.tracks = [track('1')];
    const root = await mount();
    const navigate = vi
      .spyOn(navigation, 'navigate')
      .mockReturnValue(undefined as never);
    root.querySelector<HTMLElement>('track-in-list')!.click();
    expect(navigate).toHaveBeenCalledWith(
      '/letter/A/artist/AYREON/album/THE SOURCE?id=1',
    );
  });

  it('puts the focus on the first track when there is nothing else', async () => {
    found.tracks = [track('1')];
    const root = await mount();
    navigation.focusSearchResults();
    await vi.waitFor(() =>
      expect(
        root
          .querySelector('track-in-list')!
          .shadowRoot!.activeElement?.classList.contains('activate'),
      ).toBe(true),
    );
  });
});
