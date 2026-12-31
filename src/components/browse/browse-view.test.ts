// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { nothing } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  createStore: () => ({}),
}));

// A stand-in for lit-virtualizer that renders every item, since happy-dom has
// no layout for the real one to measure.
vi.mock('@lit-labs/virtualizer', async () => {
  const { render, html } = await import('lit');
  /* As lit-virtualizer: it takes new items only once its layout has
     loaded, after its own update, knows no row before that, and says when
     it has laid out rows (rangeChanged). */
  class FakeVirtualizer extends HTMLElement {
    private _items: unknown[] = [];
    private _renderItem: (item: unknown, index: number) => unknown = () => null;
    revealed: number[] = [];
    set items(items: unknown[]) {
      setTimeout(() => {
        this._items = items;
        this._render();
        this.dispatchEvent(new Event('rangeChanged'));
      });
    }
    get updateComplete() {
      return Promise.resolve(true);
    }
    set renderItem(renderItem: (item: unknown, index: number) => unknown) {
      this._renderItem = renderItem;
      this._render();
    }
    element(index: number) {
      return this._items[index] === undefined
        ? undefined
        : { scrollIntoView: () => void this.revealed.push(index) };
    }
    private _render() {
      render(
        html`${this._items.map((item, i) => this._renderItem(item, i))}`,
        this,
      );
    }
  }
  if (!customElements.get('lit-virtualizer')) {
    customElements.define('lit-virtualizer', FakeVirtualizer);
  }
  return {};
});
vi.mock('../album-art/album-art', () => ({}));

const makeArtist = (name: string) => {
  const sortName = name.toUpperCase();
  return {
    name,
    albumArtist: '',
    sortName,
    escapedName: encodeURIComponent(sortName),
  };
};
const abba = makeArtist('ABBA');
const various = makeArtist('Various Artists');

const makeAlbum = (
  name: string,
  artist: object,
  year: number,
  tracks: [title: string, artist: string][],
): any => {
  const album: any = {
    name,
    sortName: name.toUpperCase(),
    escapedName: encodeURIComponent(name.toUpperCase()),
    year,
    mbid: '',
    discs: { 'disc-1': [] },
    duration: tracks.length * 60000,
    artist,
    url: () => `/letter/X/artist/X/album/${name}`,
  };
  album.tracks = tracks.map(([title, credit], index) => ({
    id: `${name}-${index}`,
    title,
    credit,
    disc: 1,
    number: index + 1,
    duration: 60000,
    album,
    artist,
  }));
  return album;
};
const arrival = makeAlbum('Arrival', abba, 1976, [
  ['When I Kissed the Teacher', 'ABBA'],
  ['Dancing Queen', 'ABBA'],
]);
const voulezVous = makeAlbum('Voulez-Vous', abba, 1979, [
  ['As Good as New', 'ABBA'],
]);
const hits = makeAlbum('Hits', various, 1990, [
  ['Africa', 'Toto'],
  ['Gimme! Gimme! Gimme!', 'ABBA'],
]);
vi.mock('../musicdb', () => ({
  default: Promise.resolve({
    albums: { a: voulezVous, b: hits, c: arrival },
    tracks: Object.fromEntries(
      [arrival, voulezVous, hits]
        .flatMap(album => album.tracks)
        .map((track: any) => [track.id, track]),
    ),
  }),
}));

const current = vi.hoisted(() => ({
  playlist: {
    name: 'Something else',
    type: 'random',
    tracks: [{ id: 'x', title: 'Old track', credit: 'Someone' }],
  } as any,
}));
const playAlbum = vi.hoisted(() => vi.fn(async () => {}));
const queueAlbum = vi.hoisted(() => vi.fn(async () => 'Added'));
vi.mock('../../utils/player', async importOriginal => ({
  ...(await importOriginal<typeof import('../../utils/player')>()),
  playAlbum,
  queueAlbum,
  getCurrentPlaylist: async () => current.playlist,
  setCurrentPlaylist: async () => {},
}));

const { stubNavigation } = await import('../../test/fake-navigation');
const { navigationContext, playerContext, pluginContext } =
  await import('../../services/contexts');
const { NavigationService } = await import('../../services/navigation-service');
const { PlayerService } = await import('../../services/player-service');
await import('./browse-view');
type BrowseView = import('./browse-view').BrowseView;

class TestRoot extends HTMLElement {}
customElements.define('browse-view-test-root', TestRoot);

let navigation: InstanceType<typeof NavigationService>;
let player: InstanceType<typeof PlayerService>;
let fake: ReturnType<typeof stubNavigation>;

const mount = async (
  artist = '',
  album = '',
  playing = true,
  {
    linked = false,
    track,
    plugins,
  }: { linked?: boolean; track?: any; plugins?: any } = {},
) => {
  const root = new TestRoot();
  fake = stubNavigation();
  navigation = new NavigationService(() => document.documentElement);
  new ContextProvider(root, {
    context: navigationContext,
    initialValue: navigation,
  });
  player = new PlayerService();
  if (playing) player.startCurrentPlaylist();
  if (track) player.publishTrackChange({ track });
  new ContextProvider(root, { context: playerContext, initialValue: player });
  if (plugins) {
    new ContextProvider(root, {
      context: pluginContext,
      initialValue: plugins,
    });
  }
  document.body.append(root);
  const view = document.createElement('browse-view') as BrowseView;
  view.artist = artist;
  view.album = album;
  view.linked = linked;
  root.attachShadow({ mode: 'open' }).append(view);
  await vi.waitFor(() =>
    expect(
      view.shadowRoot!.querySelector('#artists [role=option]'),
    ).toBeTruthy(),
  );
  await view.updateComplete;
  return view;
};

const options = (view: BrowseView, column: string) => [
  ...view.shadowRoot!.querySelectorAll<HTMLElement>(`#${column} [role=option]`),
];
const texts = (view: BrowseView, column: string) =>
  options(view, column).map(option =>
    option.textContent!.replace(/\s+/g, ' ').trim(),
  );

describe('<browse-view>', () => {
  beforeEach(() => playAlbum.mockClear());
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('starts with every album artist, and empty album and track columns', async () => {
    const view = await mount();
    expect(texts(view, 'artists')).toEqual(['ABBA 2', 'Various Artists 1']);
    expect(view.shadowRoot!.querySelector('#albums')).toBeNull();
    expect(view.shadowRoot!.querySelector('#tracks')).toBeNull();
    expect(view.shadowRoot!.textContent).toContain('Choose an artist');
  });

  it('shows the albums of the selected album artist with their year and number of tracks', async () => {
    const view = await mount('ABBA');
    expect(texts(view, 'albums')).toEqual([
      'Arrival 1976 2',
      'Voulez-Vous 1979 1',
    ]);
    expect(view.shadowRoot!.querySelector('#tracks')).toBeNull();
    expect(view.shadowRoot!.textContent).toContain('Choose an album');
  });

  it('shows the tracks of the selected album', async () => {
    const view = await mount('ABBA', 'ARRIVAL');
    expect(options(view, 'tracks')).toHaveLength(2);
    const selected = options(view, 'albums').find(
      option => option.getAttribute('aria-selected') === 'true',
    );
    expect(selected?.textContent).toContain('Arrival');
  });

  it('shows the album at a glance in the tracks header', async () => {
    const view = await mount('ABBA', 'ARRIVAL');
    const meta = view.shadowRoot!.querySelector(
      '#column-tracks .column-header',
    );
    expect(meta?.querySelector('album-art')?.getAttribute('album')).toBe(
      'Arrival',
    );
    expect(meta?.querySelector('h2')?.textContent).toBe('Arrival');
    expect(meta?.querySelector('app-link')).toBeNull();
    expect(meta?.querySelector('.facts')?.textContent?.trim()).toMatch(
      /^1976 • 2 tracks • 2 min/,
    );
  });

  it("has plugins' artist and album buttons beside the names, for the same subject across renders", async () => {
    const view = await mount('ABBA', 'ARRIVAL');
    const actions = () =>
      Object.fromEntries(
        [
          ...view.shadowRoot!.querySelectorAll<any>(
            '.column-header .title plugin-page-actions',
          ),
        ].map(element => [element.point, element.subject]),
      );
    const { artistActions, albumActions } = actions();
    expect(artistActions).toMatchObject({ name: 'ABBA' });
    expect(albumActions).toMatchObject({
      name: 'Arrival',
      artist: 'ABBA',
      year: 1976,
      tracks: 2,
    });
    view.requestUpdate();
    await view.updateComplete;
    expect(actions().artistActions).toBe(artistActions);
    expect(actions().albumActions).toBe(albumActions);
  });

  it('opens the album art overlay from the tracks header, with the keyboard too', async () => {
    const view = await mount('ABBA', 'ARRIVAL');
    const root = view.shadowRoot!;
    const overlay = root.querySelector('#column-tracks album-art-overlay')!;
    expect(overlay.getAttribute('album')).toBe('Arrival');
    const open = vi.spyOn(overlay as any, 'open').mockImplementation(() => {});
    const art = root.querySelector<HTMLElement>('.header-art')!;
    art.click();
    art.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('gives the zoom to the art that opens the overlay', async () => {
    const view = await mount('ABBA', 'ARRIVAL');
    const root = view.shadowRoot!;
    const playlist = root.querySelector('browse-playlist')!;
    const art = root.querySelector<HTMLElement>('.header-art')!;
    const overlay = root.querySelector('#column-tracks album-art-overlay')!;
    vi.spyOn(overlay as any, 'open').mockImplementation(() => {});
    expect(art.hasAttribute('part')).toBe(false);
    expect(playlist.getAttribute('exportparts')).toBe('album-art');
    art.click();
    expect(art.getAttribute('part')).toBe('album-art');
    expect(playlist.getAttribute('exportparts')).toBe('');
    playlist.dispatchEvent(new PointerEvent('pointerdown'));
    expect(art.hasAttribute('part')).toBe(false);
    expect(playlist.getAttribute('exportparts')).toBe('album-art');
  });

  it('lists compilations under their album artist only', async () => {
    const view = await mount('VARIOUS%20ARTISTS', 'HITS');
    expect(texts(view, 'albums')).toEqual(['Hits 1990 2']);
    expect(options(view, 'tracks')).toHaveLength(2);
  });

  it('selects an artist with a new history entry, and an album in place', async () => {
    const view = await mount();

    options(view, 'artists')[1].click();
    expect(fake.urls).toEqual(['/browse/VARIOUS%20ARTISTS']);
    expect(fake.entries[0].type).toBe('push');

    view.artist = 'VARIOUS%20ARTISTS';
    await view.updateComplete;
    options(view, 'albums')[0].click();
    expect(fake.urls).toEqual([
      '/browse/VARIOUS%20ARTISTS',
      '/browse/VARIOUS%20ARTISTS/HITS',
    ]);
    expect(fake.entries[1].type).toBe('replace');
  });

  it('plays the whole album, starting at the chosen track', async () => {
    const view = await mount('ABBA', 'ARRIVAL');
    options(view, 'tracks')[1].click();
    expect(playAlbum).toHaveBeenCalledWith(arrival, arrival.tracks[1]);
  });

  it('leaves the playlist alone when you select another artist or album', async () => {
    const view = await mount('ABBA', 'ARRIVAL');
    const playlist = view.shadowRoot!.querySelector('browse-playlist')!;
    await vi.waitFor(() => expect(playlist.playlist).toBe(current.playlist));

    view.artist = 'VARIOUS%20ARTISTS';
    view.album = 'HITS';
    await view.updateComplete;

    expect(playlist.playlist).toBe(current.playlist);
    expect(playAlbum).not.toHaveBeenCalled();
  });

  it('moves with the arrow keys and opens the next column with Enter', async () => {
    const view = await mount();
    const artists = view.shadowRoot!.querySelector<HTMLElement>('#artists')!;
    const press = (key: string) =>
      artists.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );

    press('ArrowDown');
    await view.updateComplete;
    expect(artists.getAttribute('aria-activedescendant')).toBe('artists-1');

    press('ArrowDown');
    await view.updateComplete;
    // skips the letter heading for V
    expect(artists.getAttribute('aria-activedescendant')).toBe('artists-3');

    press('Enter');
    expect(fake.urls).toEqual(['/browse/VARIOUS%20ARTISTS']);
  });

  it('marks the keyboard position in the artist list', async () => {
    const view = await mount();
    const artists = view.shadowRoot!.querySelector<HTMLElement>('#artists')!;
    artists.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }),
    );
    await view.updateComplete;
    expect(artists.querySelector('[data-active]')?.id).toBe('artists-1');
  });

  it('focuses the albums of the new artist once the route has selected it', async () => {
    const view = await mount('ABBA');
    const artists = view.shadowRoot!.querySelector<HTMLElement>('#artists')!;
    artists.focus();
    // from ABBA down to Various Artists, then on to its albums
    for (const key of ['ArrowDown', 'ArrowRight']) {
      artists.dispatchEvent(
        new KeyboardEvent('keydown', { key, cancelable: true }),
      );
      await view.updateComplete;
    }
    expect(fake.urls).toEqual(['/browse/VARIOUS%20ARTISTS']);
    // still the old albums: the focus waits for the route
    expect(view.shadowRoot!.activeElement).toBe(artists);
    view.artist = 'VARIOUS%20ARTISTS';
    await view.updateComplete;
    await view.updateComplete;
    const albums = view.shadowRoot!.querySelector<HTMLElement>('#albums')!;
    expect(view.shadowRoot!.activeElement).toBe(albums);
    expect(albums.querySelector('[data-active]')?.textContent).toContain(
      'Hits',
    );
  });

  describe('filters', () => {
    const filter = (view: BrowseView, column: 'artists' | 'albums') =>
      view.shadowRoot!.querySelector<HTMLInputElement>(`#${column}-filter`)!;
    const type = async (
      view: BrowseView,
      column: 'artists' | 'albums',
      text: string,
    ) => {
      const input = filter(view, column);
      input.value = text;
      input.dispatchEvent(new InputEvent('input'));
      await view.updateComplete;
      // the virtualizer takes the new rows a moment later
      await new Promise(resolve => setTimeout(resolve));
    };
    const key = async (view: BrowseView, target: HTMLElement, key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      target.dispatchEvent(event);
      await view.updateComplete;
      await new Promise(resolve => setTimeout(resolve));
      return event;
    };

    it('draws nothing for a row that the filter took away', async () => {
      const view = await mount();
      const list = view.shadowRoot!.querySelector<any>('#artists')!;
      expect(list._renderItem(undefined, 3)).toBe(nothing);
    });

    it('filters the artists on any part of the name, ignoring case and accents', async () => {
      const view = await mount();
      await type(view, 'artists', 'ÁRTIST');
      expect(texts(view, 'artists')).toEqual(['Various Artists 1']);
      expect(
        view.shadowRoot!.querySelector('#artists .letter')?.textContent,
      ).toContain('V');

      await type(view, 'artists', 'nobody');
      expect(view.shadowRoot!.querySelector('#artists')).toBeNull();
      expect(view.shadowRoot!.textContent).toContain('No artists match');

      await type(view, 'artists', '');
      expect(texts(view, 'artists')).toHaveLength(2);
    });

    it('filters the albums of the selected artist, afresh for another artist', async () => {
      const view = await mount('ABBA');
      await type(view, 'albums', 'vous');
      expect(texts(view, 'albums')).toEqual(['Voulez-Vous 1979 1']);
      await type(view, 'albums', 'nothing');
      expect(view.shadowRoot!.textContent).toContain('No albums match');

      view.artist = 'VARIOUS%20ARTISTS';
      await view.updateComplete;
      expect(filter(view, 'albums').value).toBe('');
      expect(texts(view, 'albums')).toEqual(['Hits 1990 2']);
    });

    it('has no album filter to type in before an artist is chosen', async () => {
      const view = await mount();
      expect(filter(view, 'albums').disabled).toBe(true);
    });

    it('chooses the first match on Enter and goes on to its albums', async () => {
      const view = await mount();
      await type(view, 'artists', 'various');
      await key(view, filter(view, 'artists'), 'Enter');
      expect(fake.urls).toEqual(['/browse/VARIOUS%20ARTISTS']);
      view.artist = 'VARIOUS%20ARTISTS';
      await view.updateComplete;
      await view.updateComplete;
      expect(view.shadowRoot!.activeElement?.id).toBe('albums');
    });

    it('moves between the filter and its list with the arrow keys', async () => {
      const view = await mount();
      await type(view, 'artists', 'a');
      await key(view, filter(view, 'artists'), 'ArrowDown');
      await view.updateComplete;
      const artists = view.shadowRoot!.querySelector<HTMLElement>('#artists')!;
      expect(view.shadowRoot!.activeElement).toBe(artists);
      expect(artists.querySelector('[data-active]')?.textContent).toContain(
        'ABBA',
      );

      const up = await key(view, artists, 'ArrowUp');
      expect(up.defaultPrevented).toBe(true);
      expect(view.shadowRoot!.activeElement).toBe(filter(view, 'artists'));
    });

    it('clears on Escape, and goes back to the list when already empty', async () => {
      const view = await mount();
      await type(view, 'artists', 'various');
      const escape = await key(view, filter(view, 'artists'), 'Escape');
      expect(escape.defaultPrevented).toBe(true);
      expect(filter(view, 'artists').value).toBe('');
      expect(texts(view, 'artists')).toHaveLength(2);

      await key(view, filter(view, 'artists'), 'Escape');
      await view.updateComplete;
      expect(view.shadowRoot!.activeElement?.id).toBe('artists');
    });

    it('keeps a filter typed while the selected artist does not match it', async () => {
      const view = await mount('ABBA', 'ARRIVAL');
      await type(view, 'artists', 'various');
      expect(filter(view, 'artists').value).toBe('various');
      expect(texts(view, 'artists')).toEqual(['Various Artists 1']);
      // the albums column still shows the selected artist
      expect(texts(view, 'albums')).toHaveLength(2);
      await type(view, 'albums', 'voulez');
      expect(filter(view, 'albums').value).toBe('voulez');
    });

    it('shows the selected artist again once its filter is emptied', async () => {
      const view = await mount('VARIOUS%20ARTISTS');
      await type(view, 'artists', 'various');
      const artists = view.shadowRoot!.querySelector<any>('#artists')!;
      artists.revealed = [];
      await type(view, 'artists', '');
      // A, ABBA, V, Various Artists: not row 1 of the filtered list
      await vi.waitFor(() => expect(artists.revealed).toEqual([3]));
    });

    it('shows the selected artist again after no artist matched', async () => {
      const view = await mount('VARIOUS%20ARTISTS');
      await type(view, 'artists', 'nobody');
      await type(view, 'artists', '');
      const artists = view.shadowRoot!.querySelector<any>('#artists')!;
      await vi.waitFor(() => expect(artists.revealed).toContain(3));
    });

    it('shows the selected album again once its filter is emptied', async () => {
      const scrolled = vi
        .spyOn(HTMLElement.prototype, 'scrollIntoView')
        .mockImplementation(function (this: HTMLElement) {});
      try {
        const view = await mount('ABBA', 'VOULEZ-VOUS');
        await type(view, 'albums', 'vous');
        scrolled.mockClear();
        await type(view, 'albums', '');
        const ids = scrolled.mock.contexts.map(el => (el as HTMLElement).id);
        expect(ids).toEqual(['albums-1']);
      } finally {
        scrolled.mockRestore();
      }
    });

    it('does not take the focus to a column once the user went on to a filter', async () => {
      const view = await mount('ABBA');
      const albums = view.shadowRoot!.querySelector<HTMLElement>('#albums')!;
      albums.focus();
      await key(view, albums, 'ArrowDown');
      // Enter on Arrival: the tracks are to get the focus once it shows
      await key(view, albums, 'Enter');
      expect(fake.urls).toEqual(['/browse/ABBA/ARRIVAL']);
      // meanwhile the user types in the artists filter
      const input = filter(view, 'artists');
      input.focus();
      await type(view, 'artists', 'a');
      view.album = 'ARRIVAL';
      await view.updateComplete;
      expect(view.shadowRoot!.activeElement).toBe(input);
    });

    it('does not take the focus for a selection the router made elsewhere', async () => {
      const view = await mount('ABBA');
      const albums = view.shadowRoot!.querySelector<HTMLElement>('#albums')!;
      albums.focus();
      await key(view, albums, 'ArrowDown');
      await key(view, albums, 'Enter');
      expect(fake.urls).toEqual(['/browse/ABBA/ARRIVAL']);
      const input = filter(view, 'albums');
      input.focus();
      // the playing track's album comes first
      view.album = 'VOULEZ-VOUS';
      await view.updateComplete;
      expect(view.shadowRoot!.activeElement).toBe(input);
      view.album = 'ARRIVAL';
      await view.updateComplete;
      expect(view.shadowRoot!.activeElement).toBe(input);
    });

    it('clears a filter that would hide a selection made elsewhere', async () => {
      const view = await mount();
      await type(view, 'artists', 'various');
      // a link, Back or the playing track selects ABBA
      view.artist = 'ABBA';
      await view.updateComplete;
      await new Promise(resolve => setTimeout(resolve));
      expect(filter(view, 'artists').value).toBe('');
      expect(texts(view, 'artists')).toHaveLength(2);
    });
  });

  it('resizes the panes from the divider with the keyboard', async () => {
    const view = await mount();
    const divider = view.shadowRoot!.querySelector<HTMLElement>('.divider')!;
    const columns = view.shadowRoot!.querySelector<HTMLElement>('.columns')!;
    expect(divider.getAttribute('aria-valuenow')).toBe('33');

    divider.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }),
    );
    await view.updateComplete;
    expect(divider.getAttribute('aria-valuenow')).toBe('35');
    expect(columns.style.getPropertyValue('--split')).toBe('35');

    divider.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', cancelable: true }),
    );
    await view.updateComplete;
    expect(divider.getAttribute('aria-valuenow')).toBe('75');
  });

  it('drags the divider without rendering the page for every move', async () => {
    const view = await mount();
    const divider = view.shadowRoot!.querySelector<HTMLElement>('.divider')!;
    const columns = view.shadowRoot!.querySelector<HTMLElement>('.columns')!;
    divider.setPointerCapture = vi.fn();
    const pointer = (type: string, percent: number) =>
      divider.dispatchEvent(
        new PointerEvent(type, {
          button: 0,
          clientY: (percent / 100) * innerHeight,
          cancelable: true,
        }),
      );
    const split = () => Number(columns.style.getPropertyValue('--split'));
    const requestUpdate = vi.spyOn(view, 'requestUpdate');

    pointer('pointerdown', 33);
    pointer('pointermove', 40.25);
    expect(split()).toBeCloseTo(40.25);
    pointer('pointermove', 90);
    expect(split()).toBe(75);
    pointer('pointermove', 50.5);
    expect(requestUpdate).not.toHaveBeenCalled();

    pointer('pointerup', 50.5);
    await view.updateComplete;
    expect(split()).toBeCloseTo(50.5);
    expect(divider.getAttribute('aria-valuenow')).toBe('51');
    pointer('pointermove', 20);
    expect(split()).toBeCloseTo(50.5);
  });

  it('shows no playlist while nothing plays, even if one is saved', async () => {
    const view = await mount('', '', false);
    const playlist = view.shadowRoot!.querySelector('browse-playlist')!;
    await playlist.updateComplete;
    expect(playlist.playlist).toBeNull();
    expect(playlist.shadowRoot!.textContent).toContain(
      'Choose a track above to start playing.',
    );

    player.startCurrentPlaylist();
    await vi.waitFor(() => expect(playlist.playlist).toBe(current.playlist));

    player.stopped();
    await vi.waitFor(() => expect(playlist.playlist).toBeNull());
  });

  it('names the playlist above its tracks', async () => {
    const view = await mount();
    const playlist = view.shadowRoot!.querySelector('browse-playlist')!;
    await vi.waitFor(() =>
      expect(playlist.shadowRoot!.querySelector('h2')?.textContent).toContain(
        'Something else',
      ),
    );
    expect(playlist.shadowRoot!.textContent).not.toContain('Current playlist');
    expect(playlist.shadowRoot!.querySelector('album-art')).toBeNull();
  });

  it('shows the album above an album playlist', async () => {
    const before = current.playlist;
    current.playlist = {
      name: 'ABBA • Arrival',
      type: 'album',
      tracks: arrival.tracks.map((track: any) => ({ ...track })),
    };
    try {
      const view = await mount();
      const playlist = view.shadowRoot!.querySelector('browse-playlist')!;
      await vi.waitFor(() =>
        expect(playlist.shadowRoot!.querySelector('album-art')).toBeTruthy(),
      );
      const header = playlist.shadowRoot!.querySelector('header')!;
      const text = header.textContent!.replace(/\s+/g, ' ');
      expect(text).toContain('Arrival');
      expect(text).toContain('ABBA');
      expect(text).toContain('1976 • 2 tracks');
      // it is this view already
      expect(header.querySelector('app-link')).toBeNull();
    } finally {
      current.playlist = before;
    }
  });

  it('selects the playing album when the page opens', async () => {
    const before = current.playlist;
    current.playlist = {
      name: 'ABBA • Arrival',
      type: 'album',
      tracks: arrival.tracks.map((track: any) => ({ ...track })),
    };
    try {
      await mount();
      await vi.waitFor(() =>
        expect(fake.urls).toEqual(['/browse/ABBA/ARRIVAL']),
      );
      expect(fake.entries[0].type).toBe('replace');
    } finally {
      current.playlist = before;
    }
  });

  describe('opened by a link while another album plays', () => {
    const before = current.playlist;
    const track = { ...arrival.tracks[0] };
    beforeEach(() => {
      current.playlist = {
        name: 'ABBA • Arrival',
        type: 'album',
        tracks: arrival.tracks.map((track: any) => ({ ...track })),
      };
    });
    afterEach(() => {
      current.playlist = before;
    });
    const open = async (linked: boolean) => {
      const view = await mount('VARIOUS%20ARTISTS', 'HITS', true, {
        linked,
        track,
      });
      const playlist = view.shadowRoot!.querySelector('browse-playlist')!;
      await vi.waitFor(() => expect(playlist.playlist).toBe(current.playlist));
      // what follows the playing track reads a setting and the library first
      await new Promise(resolve => setTimeout(resolve));
      return view;
    };

    it('stays at the album of the link', async () => {
      await open(true);
      expect(fake.urls).toEqual([]);
      // the same track again, as after a pause, changes nothing
      player.publishTrackChange({ track });
      await new Promise(resolve => setTimeout(resolve));
      expect(fake.urls).toEqual([]);
    });

    it('stays there when another album plays', async () => {
      await open(true);
      player.publishTrackChange({ track: { ...voulezVous.tracks[0] } });
      await new Promise(resolve => setTimeout(resolve));
      expect(fake.urls).toEqual([]);
    });

    it('goes to the playing album when its tab opened it', async () => {
      await open(false);
      expect(fake.urls).toContain('/browse/ABBA/ARRIVAL');
    });
  });

  it('leaves the selection alone for a playlist that is not an album', async () => {
    const view = await mount();
    const playlist = view.shadowRoot!.querySelector('browse-playlist')!;
    await vi.waitFor(() => expect(playlist.playlist).toBe(current.playlist));
    expect(fake.urls).toEqual([]);
  });

  it('follows the playing track to its album, and shows artist, album and track', async () => {
    const scrolled = vi
      .spyOn(HTMLElement.prototype, 'scrollIntoView')
      .mockImplementation(function (this: HTMLElement) {});
    try {
      const view = await mount('ABBA', 'VOULEZ-VOUS');
      const artists = view.shadowRoot!.querySelector<any>('#artists')!;
      const element = vi.spyOn(artists, 'element');
      scrolled.mockClear();
      player.publishTrackChange({ track: { ...hits.tracks[1] } });
      await vi.waitFor(() =>
        expect(fake.urls).toEqual(['/browse/VARIOUS%20ARTISTS/HITS']),
      );
      // the route sets the selection
      view.artist = 'VARIOUS%20ARTISTS';
      view.album = 'HITS';
      await view.updateComplete;
      const ids = scrolled.mock.contexts.map(el => (el as HTMLElement).id);
      expect(ids).toContain('albums-0');
      expect(ids).toContain('tracks-1');
      // A, ABBA, V, Various Artists
      await vi.waitFor(() => expect(element).toHaveBeenCalledWith(3));
    } finally {
      scrolled.mockRestore();
    }
  });

  describe('while someone browses', () => {
    const play = async (track: any) => {
      player.publishTrackChange({ track: { ...track } });
      await new Promise(resolve => setTimeout(resolve));
    };
    const select = async (view: any, artist: string, album: string) => {
      view.artist = artist;
      view.album = album;
      await view.updateComplete;
    };

    it('stays at the artist they went to, until they are back', async () => {
      const view = await mount('ABBA', 'ARRIVAL');
      await play(arrival.tracks[0]);
      await select(view, 'VARIOUS%20ARTISTS', '');
      await play(voulezVous.tracks[0]);
      expect(fake.urls).toEqual([]);

      // back at what plays: it follows again
      await select(view, 'ABBA', 'VOULEZ-VOUS');
      await play(hits.tracks[1]);
      expect(fake.urls).toEqual(['/browse/VARIOUS%20ARTISTS/HITS']);
    });

    it('leaves a filter alone that they are typing in', async () => {
      const view = await mount('ABBA', 'ARRIVAL');
      await play(arrival.tracks[0]);
      const input =
        view.shadowRoot!.querySelector<HTMLInputElement>('#artists-filter')!;
      input.focus();
      input.value = 'var';
      input.dispatchEvent(new Event('input'));
      await view.updateComplete;
      await play(voulezVous.tracks[0]);
      expect(fake.urls).toEqual([]);
      expect(input.value).toBe('var');

      // done typing, without going anywhere: the next one is followed
      input.blur();
      await play(hits.tracks[1]);
      expect(fake.urls).toEqual(['/browse/VARIOUS%20ARTISTS/HITS']);
    });
  });

  describe('the menu of an artist or album', () => {
    const plugins = (available?: () => unknown, run = vi.fn()) => ({
      on: () => {},
      pageActions: (point: string) =>
        available
          ? [
              {
                entry: {
                  base: 'https://x.example/',
                  plugin: { manifest: { id: 'p' } },
                },
                item: { id: 'a', title: point, action: { available, run } },
              },
            ]
          : [],
    });
    const press = async (
      view: BrowseView,
      column: string,
      init: MouseEventInit = {},
      target: Element = options(view, column)[0],
    ) => {
      const event = new MouseEvent('contextmenu', {
        bubbles: true,
        composed: true,
        cancelable: true,
        button: 2,
        ...init,
      });
      target.dispatchEvent(event);
      const menu = view.shadowRoot!.querySelector('browse-menu')!;
      await new Promise(resolve => setTimeout(resolve));
      await menu.updateComplete;
      return {
        own: event.defaultPrevented,
        items: () =>
          [
            ...menu.shadowRoot!.querySelectorAll<HTMLElement>(
              '[role=menuitem], .none',
            ),
          ].map(item => item.textContent!.trim()),
        menu,
      };
    };

    /** Various Artists has no photo. */
    const pressVarious = (view: BrowseView) =>
      press(view, 'artists', {}, options(view, 'artists')[1]);

    it('is the browser’s own for an artist without anything', async () => {
      const view = await mount('ABBA', 'ARRIVAL', true, { plugins: plugins() });
      expect((await pressVarious(view)).own).toBe(false);
      const no = await mount('ABBA', 'ARRIVAL', true, {
        plugins: plugins(() => false),
      });
      expect((await pressVarious(no)).own).toBe(false);
    });

    it('has what plugins offer, for the artist of the row', async () => {
      const run = vi.fn();
      const view = await mount('', '', true, {
        plugins: plugins(() => true, run),
      });
      const { own, items, menu } = await press(view, 'artists');
      expect(own).toBe(true);
      expect(items()).toEqual(['Show artist photo', 'artistActions']);
      menu
        .shadowRoot!.querySelectorAll<HTMLElement>('[role=menuitem]')[1]
        .click();
      expect(run).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'ABBA' }),
      );
      expect((await press(view, 'artists', { shiftKey: true })).own).toBe(
        false,
      );
    });

    it('leaves it to the browser once a plugin found nothing', async () => {
      const view = await mount('', '', true, {
        plugins: plugins(async () => false),
      });
      const first = await pressVarious(view);
      expect(first.own).toBe(true);
      expect(first.items()).toEqual(['Nothing for this artist']);
      expect((await pressVarious(view)).own).toBe(false);
    });

    it('shows the photo of an artist and the art of an album large', async () => {
      const view = await mount('ABBA', 'ARRIVAL', true, { plugins: plugins() });
      const open = vi
        .spyOn(
          customElements.get('album-art-overlay')!.prototype as any,
          'open',
        )
        .mockImplementation(() => {});
      const show = async (column: string, label: string) => {
        const { items, menu } = await press(view, column);
        const buttons =
          menu.shadowRoot!.querySelectorAll<HTMLElement>('[role=menuitem]');
        buttons[items().indexOf(label)].click();
        await new Promise(resolve => setTimeout(resolve));
        const overlay = menu.shadowRoot!.querySelector('album-art-overlay')!;
        return ['artist', 'album'].map(name => overlay.getAttribute(name));
      };
      expect(await show('artists', 'Show artist photo')).toEqual(['ABBA', '']);
      const [artist, album] = await show('albums', 'Show album art');
      expect(artist).toBe('ABBA');
      expect(album).toBeTruthy();
      expect(open).toHaveBeenCalledTimes(2);
      open.mockRestore();
    });

    it('plays and queues an album, also with the Menu key', async () => {
      const view = await mount('ABBA', 'VOULEZ-VOUS', true, {
        plugins: plugins(),
      });
      const { items, menu } = await press(
        view,
        'albums',
        { button: 0 },
        view.shadowRoot!.querySelector('#albums')!,
      );
      expect(items()).toEqual(['Play album', 'Queue album', 'Show album art']);
      const [play, queue] =
        menu.shadowRoot!.querySelectorAll<HTMLElement>('[role=menuitem]');
      play.click();
      expect(playAlbum).toHaveBeenCalledWith(voulezVous);
      queue.click();
      expect(queueAlbum).toHaveBeenCalledWith(voulezVous);
    });
  });

  it('shows the artist of the address it opens on', async () => {
    const view = await mount('ABBA', 'VOULEZ-VOUS');
    const artists = view.shadowRoot!.querySelector<any>('#artists')!;
    // A, ABBA, V, Various Artists
    await vi.waitFor(() => expect(artists.revealed).toEqual([1]));
  });

  it('opens the album art overlay from the playlist’s album art', async () => {
    const before = current.playlist;
    current.playlist = {
      name: 'ABBA • Arrival',
      type: 'album',
      tracks: arrival.tracks.map((track: any) => ({ ...track })),
    };
    try {
      const view = await mount('ABBA', 'ARRIVAL');
      const playlist = view.shadowRoot!.querySelector('browse-playlist')!;
      await vi.waitFor(() =>
        expect(
          playlist.shadowRoot!.querySelector('header album-art'),
        ).toBeTruthy(),
      );
      const overlay = playlist.shadowRoot!.querySelector('album-art-overlay')!;
      const open = vi.spyOn(overlay, 'open').mockImplementation(() => {});
      playlist
        .shadowRoot!.querySelector<HTMLElement>('header album-art')!
        .click();
      expect(open).toHaveBeenCalledOnce();
      expect(overlay.getAttribute('album')).toBe('Arrival');
    } finally {
      current.playlist = before;
    }
  });
});
