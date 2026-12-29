// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { libraryContext } from '../../services/contexts';
import { LibraryService } from '../../services/library-service';
import { JumpEvent } from '../jump-list/jump-list';

const scroll = vi.hoisted(() => vi.fn());
vi.mock('../../utils/virtual-scroll', async original => ({
  ...(await original<typeof import('../../utils/virtual-scroll')>()),
  VirtualizerReveal: class {
    reveal = scroll;
  },
}));
vi.mock('@lit-labs/virtualizer', () => ({}));

/** A small collection: two letters, three artists, their albums and years. */
const collection = vi.hoisted(() => {
  const album = (name: string, year: number) => ({ name, year });
  const artist = (name: string, letter: string, albums: object[]) => ({
    name,
    letter: { letter },
    albums,
  });
  const ayreon = artist('Ayreon', 'A', [album('The Source', 2017)]);
  const anathema = artist('Anathema', 'A', [
    album('Alternative 4', 1998),
    album('Judgement', 1999),
  ]);
  const opeth = artist('Opeth', 'O', [album('Blackwater Park', 2001)]);
  const letter = (name: string, artists: object[]) => ({
    letter: name,
    artists,
  });
  return {
    sortedLetters: [letter('A', [anathema, ayreon]), letter('O', [opeth])],
    years: {
      0: { year: 0, albums: [album('Unknown', 0)] },
      1998: { year: 1998, albums: anathema.albums.slice(0, 1) },
      2001: { year: 2001, albums: opeth.albums },
      2017: { year: 2017, albums: ayreon.albums },
    },
  };
});
vi.mock('../musicdb', () => ({ default: Promise.resolve(collection) }));
vi.mock('../artist/artist-in-list', () => ({}));
vi.mock('../album/album-in-list', () => ({}));
vi.mock('../app-link/app-link', () => ({}));

await import('../artists/artists');
await import('../albums/albums');
await import('../years/years');

class TestRoot extends HTMLElement {}
customElements.define('grouped-list-test-root', TestRoot);

/** A view, under a library that can say the collection was scanned again. */
const mount = async (tag: string) => {
  const root = new TestRoot();
  const library = new LibraryService();
  new ContextProvider(root, { context: libraryContext, initialValue: library });
  document.body.append(root);
  const view = document.createElement(tag) as any;
  root.attachShadow({ mode: 'open' }).append(view);
  await vi.waitFor(() => expect(view.items.length).toBeGreaterThan(0));
  await view.updateComplete;
  const jumpList = view.shadowRoot.querySelector('jump-list');
  return { view, library, jumpList };
};
/** The headings, as `heading (count) → jump label`. */
const headings = (view: any) =>
  view.items
    .filter((item: any) => 'jumpTo' in item)
    .map((item: any) => `${item.header} (${item.count}) → ${item.jumpTo}`);

afterEach(() => {
  document.body.innerHTML = '';
  scroll.mockClear();
});

describe('grouped lists', () => {
  it('lists the artists by letter, with a jump list of the letters', async () => {
    const { view, jumpList } = await mount('artists-nav');
    expect(headings(view)).toEqual(['A (2) → A', 'O (1) → O']);
    expect(view.items).toHaveLength(5);
    expect(jumpList.labels).toEqual(['A', 'O']);
    expect(jumpList.label).toBe('Jump to');
  });

  it('lists the albums by artist, and jumps by the letter of the artist', async () => {
    const { view, jumpList } = await mount('albums-nav');
    expect(headings(view)).toEqual([
      'Anathema (2) → A',
      'Ayreon (1) → A',
      'Opeth (1) → O',
    ]);
    jumpList.dispatchEvent(new JumpEvent('O'));
    // Opeth's heading: after Anathema, its 2 albums, Ayreon and its album
    expect(scroll).toHaveBeenCalledWith(expect.anything(), 5, {
      block: 'start',
    });
  });

  it('opens the jump list at the letter of the heading, not its name', async () => {
    const { view, jumpList } = await mount('albums-nav');
    const open = vi.spyOn(jumpList, 'open').mockResolvedValue(undefined);
    const heading = document.createElement('button');
    view._openJumpList(view.items[0], heading);
    expect(open).toHaveBeenCalledWith('A', heading);
  });

  it('lists the albums by year, the newest first, without the unknown year', async () => {
    const { view, jumpList } = await mount('years-nav');
    expect(headings(view)).toEqual([
      '2017 (1) → 2017',
      '2001 (1) → 2001',
      '1998 (1) → 1998',
    ]);
    expect(jumpList.labels).toEqual([2017, 2001, 1998]);
    expect(jumpList.label).toBe('Jump to year');
    expect(jumpList.getAttribute('style')).toBe('--jump-size: 5rem');
    // the jump list's label is text, the year a number
    jumpList.dispatchEvent(new JumpEvent('2001'));
    expect(scroll).toHaveBeenCalledWith(expect.anything(), 2, {
      block: 'start',
    });
  });

  it('reads the collection again after a scan', async () => {
    const { view, library } = await mount('artists-nav');
    collection.sortedLetters.pop();
    library.refreshed();
    await vi.waitFor(() => expect(headings(view)).toEqual(['A (2) → A']));
  });
});
