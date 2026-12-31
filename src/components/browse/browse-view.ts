import '@lit-labs/virtualizer';
import type { LitVirtualizer } from '@lit-labs/virtualizer';
import { Task } from '@lit/task';
import {
  LitElement,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult,
} from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { styleMap } from 'lit/directives/style-map.js';
import browse from '../../styles/browse';
import buttons from '../../styles/buttons';
import forms from '../../styles/forms';
import frostedGlass from '../../styles/frosted-glass';
import smallMuted from '../../styles/small-muted';
import undershoot from '../../styles/undershoot';
import { libraryContext, navigationContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { albumArtistName } from '../../utils/album-info';
import {
  browseUrl,
  buildBrowseIndex,
  type BrowseArtist,
} from '../../utils/browse-index';
import { pinAccentArt } from '../../utils/colour';
import { onActivateKey } from '../../utils/keys';
import {
  ListboxKeys,
  firstOption,
  type ListboxModel,
} from '../../utils/listbox';
import { playAlbum } from '../../utils/player';
import { getSettingByName } from '../../utils/settings';
import { matchesFilter } from '../../utils/text-filter';
import { VirtualizerReveal } from '../../utils/virtual-scroll';
import musicdb from '../musicdb';
import type { Album, Track } from '../musicdb';
import '../album-art/album-art';
import type { AlbumArt } from '../album-art/album-art';
import '../album/album-art-overlay';
import type { AlbumArtOverlay } from '../album/album-art-overlay';
import '../app-link/app-link';
import { searchIcon } from '../icons/search';
import '../jump-list/jump-list';
import { isByPointer } from '../main-menu/context-menu';
import type { JumpEvent, JumpList } from '../jump-list/jump-list';
import '../plugins/plugin-page-actions';
import '../track/track';
import './browse-menu';
import type { BrowseMenu } from './browse-menu';
import './browse-playlist';
import type { BrowsePlaylist, PlayingAlbumEvent } from './browse-playlist';
import {
  FILTER_COLUMNS,
  albumFacts,
  albumYear,
  isDisc,
  isLetter,
  nextColumn,
  previousColumn,
  withDiscs,
  withLetters,
  type ArtistItem,
  type Column,
  type FilterColumn,
  type TrackItem,
} from './browse-model';
import { FollowTrack, PlayingPlace } from './follow-track';
import { PaneSplit } from './pane-split';
import {
  PendingFocus,
  type AwaitedSelection,
  type Selection,
} from './pending-focus';
import { albumSubject, artistSubject } from './plugin-subjects';

/**
 * The column browser: artists, their albums and the album's tracks side by
 * side, with the current playlist below. The selection lives in the URL
 * (`/browse/:artist/:album`), so the back button and links work. The
 * artists and albums columns each have a filter above their list.
 *
 * What the columns show is worked out in browse-model; following the playing
 * track, the divider and the focus that waits for the router each have their
 * own controller. This element keeps them in step, and handles the keyboard.
 */
@customElement('browse-view')
export class BrowseView extends LitElement {
  /** The selected artist's key, from the route. */
  @property()
  artist = '';
  /** The selected album's `escapedName`, from the route. */
  @property()
  album = '';
  /** A link to the selected artist or album opened the page: that stays
   * selected, whatever plays. */
  @property({ type: Boolean })
  linked = false;
  /** The keyboard position in each column, as an item index. */
  @state()
  private active: Record<Column, number> = {
    artists: -1,
    albums: -1,
    tracks: -1,
  };
  /** What the artists and albums are filtered on, as typed. */
  @state()
  private filter: Record<FilterColumn, string> = { artists: '', albums: '' };
  @query('#artists')
  private artistList?: LitVirtualizer;
  @query('jump-list')
  private jumplist?: JumpList;
  @query('.columns')
  private columns?: HTMLElement;
  @query('browse-menu')
  private menu?: BrowseMenu;
  @query('browse-playlist')
  private playlist?: BrowsePlaylist;

  static styles = [
    buttons,
    forms,
    smallMuted,
    frostedGlass,
    undershoot,
    browse,
  ];

  private readonly keys = new ListboxKeys();
  private readonly artistReveal = new VirtualizerReveal();
  private readonly pendingFocus = new PendingFocus(this);
  private readonly split = new PaneSplit(this, () => this.columns);
  private readonly place = new PlayingPlace();
  protected readonly follow = new FollowTrack(this, {
    selection: () => this.selection,
    mayGo: (target, opening) => this._mayGo(target, opening),
    select: ({ artist, album }) => this._go(browseUrl(artist, album), true),
    reveal: (trackId, behavior) => this._revealTrack(trackId, behavior),
  });
  /** Reveal the selection once the library has loaded. */
  private revealSelection = true;

  private readonly index = new Task(this, {
    task: async () => {
      const mdb = await musicdb;
      const artists = buildBrowseIndex(Object.values(mdb.albums));
      return {
        artists,
        byKey: new Map(artists.map(artist => [artist.key, artist])),
      };
    },
    args: () => [],
  });
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.index.run(), { signal });
    },
  );
  private readonly navigation = new ServiceConsumer(this, navigationContext);

  get selection(): Selection {
    return { artist: this.artist, album: this.album };
  }
  get selectedArtist(): BrowseArtist | undefined {
    return this.index.value?.byKey.get(this.artist);
  }
  get selectedAlbum(): Album | undefined {
    return this.selectedArtist?.albums.find(
      ({ escapedName }) => escapedName === this.album,
    );
  }

  // What the columns show ---------------------------------------------------

  /** The artists that match the filter, with their letters. */
  private artistItems: ArtistItem[] = [];
  private letters: string[] = [];
  /** The selected artist's albums that match the filter. */
  private albums: Album[] = [];
  private trackItems: TrackItem[] = [];
  /** What artistItems was made from, so it is only made again on a change. */
  private artistsFrom?: { artists: BrowseArtist[]; filter: string };

  protected willUpdate(changed: PropertyValues<this>) {
    const artistChanged = changed.has('artist');
    // another artist has other albums: their filter starts afresh
    if (artistChanged && changed.get('artist') !== undefined) {
      this.filter = { ...this.filter, albums: '' };
    }
    if (artistChanged || changed.has('album')) {
      this.place.selectionChanged();
      this._clearHidingFilters();
    }
    this._filterArtists();
    this.albums = (this.selectedArtist?.albums ?? []).filter(album =>
      matchesFilter(album.name, this.filter.albums),
    );
    // compute once per selection: sorting is not free on big albums
    this.trackItems = withDiscs(this.selectedAlbum);
    if (artistChanged || changed.has('album') || this._changedFilter(changed)) {
      this._syncActive();
    }
  }

  /** The filters before this update, if it changed them. */
  private _changedFilter(changed: PropertyValues<this>) {
    return (changed as Map<PropertyKey, unknown>).get('filter') as
      Record<FilterColumn, string> | undefined;
  }

  /**
   * A new selection made elsewhere, by a link, Back or the playing track,
   * shows: a filter that would hide it is cleared. Typing a filter that
   * hides the current selection leaves both alone.
   */
  private _clearHidingFilters() {
    const artist = this.selectedArtist;
    const album = this.selectedAlbum;
    const { artists, albums } = this.filter;
    const hidesArtist = !!artist && !matchesFilter(artist.name, artists);
    const hidesAlbum = !!album && !matchesFilter(album.name, albums);
    if (!hidesArtist && !hidesAlbum) return;
    this.filter = {
      artists: hidesArtist ? '' : artists,
      albums: hidesAlbum ? '' : albums,
    };
  }

  private _filterArtists() {
    const artists = this.index.value?.artists ?? [];
    const filter = this.filter.artists;
    const from = this.artistsFrom;
    if (from?.artists === artists && from.filter === filter) return;
    this.artistsFrom = { artists, filter };
    const shown = artists.filter(({ name }) => matchesFilter(name, filter));
    this.artistItems = withLetters(shown);
    this.letters = [...new Set(shown.map(({ letter }) => letter))];
  }

  /** Puts the keyboard position on the selected artist and album. */
  private _syncActive() {
    this.active = {
      artists: this.artistItems.findIndex(
        item => !isLetter(item) && item.key === this.artist,
      ),
      albums: this.albums.findIndex(
        ({ escapedName }) => escapedName === this.album,
      ),
      tracks: -1,
    };
  }

  // Lifecycle ----------------------------------------------------------------

  disconnectedCallback() {
    super.disconnectedCallback();
    // leaving the browser gives the accent back to the playing track
    pinAccentArt(null);
  }

  protected updated(changed: PropertyValues<this>) {
    if (changed.has('album') || changed.has('artist')) void this._pinAccent();
    if (!this.index.value) return;
    const selectionChanged = (part: keyof Selection) => changed.has(part);
    const focus = this.pendingFocus.take(this.selection, selectionChanged);
    if (focus) this._focusList(focus);
    this.follow.revealPending(selectionChanged);
    this._revealAfterClearedFilter(changed);
    if (!this.revealSelection) return;
    this.revealSelection = false;
    this._syncActive();
    for (const column of ['artists', 'albums'] as const) {
      if (this.active[column] >= 0) {
        this._reveal(column, this.active[column], 'center');
      }
    }
  }

  // Accent colour ------------------------------------------------------------

  /** The selected album's art, once it has loaded. */
  private get _selectedArt(): string | null {
    const art = this.renderRoot.querySelector<AlbumArt>(
      '#albums [aria-selected="true"] album-art',
    );
    if (!art || art.isDefault || !art.art || art.art.startsWith('data:')) {
      return null;
    }
    return art.art;
  }

  /** The selected album sets the accent colour while nothing plays. */
  private async _pinAccent() {
    if (!this.selectedAlbum) {
      pinAccentArt(null);
      return;
    }
    const art = this._selectedArt;
    // its art may still be loading: its art event pins it then
    if (!art || !(await getSettingByName('dynamicTheme'))) return;
    pinAccentArt(art);
  }

  // Selecting ----------------------------------------------------------------

  private _go(path: string, replace: boolean) {
    this.navigation.value?.navigate(path, { replace });
  }

  /**
   * Whether the page may select the album that plays now. Not while someone
   * looks for something: they went to another artist or album, or a link did,
   * or they are typing in a filter.
   */
  private _mayGo(target: Selection, opening: boolean) {
    if (opening && this.linked) {
      this.place.stayAway(target);
      return false;
    }
    const isHome = this.place.leadsTo(target, this.selection);
    return isHome && !this._isFiltering;
  }

  /** The focus is in a filter with text in it. */
  private get _isFiltering() {
    const { activeElement } = this.renderRoot as ShadowRoot;
    return FILTER_COLUMNS.some(
      column =>
        !!this.filter[column] && activeElement === this._filterInput(column),
    );
  }

  /**
   * While an album plays, the browser selects it: when the page opens and
   * whenever the playing album changes, unless someone is browsing.
   */
  private _selectPlayingAlbum({ album, opening }: PlayingAlbumEvent) {
    const artist = album.artist?.escapedName;
    if (!artist) return;
    const target = { artist, album: album.escapedName };
    if (!this._mayGo(target, opening)) return;
    if (artist === this.artist && album.escapedName === this.album) return;
    this._go(browseUrl(artist, album.escapedName), true);
  }

  private async _playTrack(track: Track) {
    const album = this.selectedAlbum;
    if (!album) return;
    await playAlbum(album, track);
    await this.playlist?.refresh();
  }

  /**
   * Selects or plays the item. Selecting an artist adds a history entry, so
   * Back steps through them; selecting an album replaces it, so Back goes to
   * the last artist. Returns the selection the router will change, if any:
   * the next column shows once it has.
   */
  private _activate(
    column: Column,
    index: number,
  ): AwaitedSelection | undefined {
    this.active = { ...this.active, [column]: index };
    switch (column) {
      case 'artists': {
        const item = this.artistItems[index];
        if (!item || isLetter(item) || item.key === this.artist) return;
        this._go(browseUrl(item.key), false);
        return { property: 'artist', value: item.key };
      }
      case 'albums': {
        const album = this.albums[index];
        if (!album || album.escapedName === this.album) return;
        this._go(browseUrl(this.artist, album.escapedName), true);
        return { property: 'album', value: album.escapedName };
      }
      case 'tracks': {
        const item = this.trackItems[index];
        if (item && !isDisc(item)) void this._playTrack(item);
        return undefined;
      }
    }
  }

  /**
   * The menu of the artist or album under the pointer, or with the Menu key
   * that of the keyboard position.
   */
  private _contextMenu(column: FilterColumn, e: MouseEvent) {
    const row = isByPointer(e)
      ? (e.target as HTMLElement).closest<HTMLElement>('[role=option]')
      : this.renderRoot.querySelector<HTMLElement>(
          `#${column}-${this.active[column]}`,
        );
    if (!row) return;
    const index = Number(row.id.slice(column.length + 1));
    if (column === 'albums') {
      const album = this.albums[index];
      if (album) this.menu?.open(e, row, { album });
      return;
    }
    const artist = this.artistItems[index];
    if (artist && !isLetter(artist)) this.menu?.open(e, row, { artist });
  }

  // Keyboard -----------------------------------------------------------------

  private _model(column: Column): ListboxModel {
    switch (column) {
      case 'artists': {
        const items = this.artistItems;
        return {
          length: items.length,
          isOption: i => !isLetter(items[i]),
          labelAt: i => {
            const item = items[i];
            return isLetter(item) ? '' : item.name;
          },
        };
      }
      case 'albums': {
        const albums = this.albums;
        return {
          length: albums.length,
          isOption: () => true,
          labelAt: i => albums[i].name,
        };
      }
      case 'tracks': {
        const items = this.trackItems;
        return {
          length: items.length,
          isOption: i => !isDisc(items[i]),
          labelAt: i => {
            const item = items[i];
            return isDisc(item) ? '' : item.title;
          },
        };
      }
    }
  }

  private _onKeydown(column: Column, event: KeyboardEvent) {
    this.pendingFocus.cancel();
    const model = this._model(column);
    // up from the first row goes to the column's filter
    if (
      column !== 'tracks' &&
      event.key === 'ArrowUp' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      this.active[column] <= firstOption(model)
    ) {
      event.preventDefault();
      this._filterInput(column)?.focus();
      return;
    }
    const action = this.keys.action(event, model, this.active[column]);
    if (!action) return;
    event.preventDefault();
    const next = nextColumn(column);
    switch (action.type) {
      case 'move':
        this.active = { ...this.active, [column]: action.index };
        this._reveal(column, action.index);
        break;
      case 'activate': {
        const waitFor = this._activate(column, action.index);
        if (next) this.pendingFocus.request(next, waitFor);
        break;
      }
      case 'next': {
        if (!next) break;
        const waitFor =
          this.active[column] >= 0
            ? this._activate(column, this.active[column])
            : undefined;
        this.pendingFocus.request(next, waitFor);
        break;
      }
      case 'previous': {
        const previous = previousColumn(column);
        if (previous) this.pendingFocus.request(previous);
        break;
      }
    }
  }

  // Filtering ----------------------------------------------------------------

  private _filterInput(column: FilterColumn) {
    return this.renderRoot.querySelector<HTMLInputElement>(`#${column}-filter`);
  }

  private _setFilter(column: FilterColumn, value: string) {
    this.pendingFocus.cancel();
    this.filter = { ...this.filter, [column]: value };
  }

  /**
   * In a filter: Down goes to the list, Enter chooses the first match and
   * goes on to the next column, Escape clears the filter, or when it is
   * empty goes back to the list.
   */
  private _filterKeydown(column: FilterColumn, event: KeyboardEvent) {
    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const first = firstOption(this._model(column));
        if (this.filter[column] && first >= 0) {
          this.active = { ...this.active, [column]: first };
        }
        this.pendingFocus.request(column);
        break;
      }
      case 'Enter': {
        event.preventDefault();
        const first = firstOption(this._model(column));
        if (first < 0) break;
        const waitFor = this._activate(column, first);
        this.pendingFocus.request(nextColumn(column)!, waitFor);
        break;
      }
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        if (this.filter[column]) this._setFilter(column, '');
        else this.pendingFocus.request(column);
        break;
    }
  }

  // Focus and scrolling ------------------------------------------------------

  private _list(column: Column) {
    return this.renderRoot.querySelector<HTMLElement>(`#${column}`);
  }

  /** Focuses a column's list, on its keyboard position or its first row. */
  private _focusList(column: Column) {
    if (this.active[column] < 0) {
      const first = firstOption(this._model(column));
      if (first >= 0) this.active = { ...this.active, [column]: first };
    }
    this._list(column)?.focus();
    if (this.active[column] >= 0) this._reveal(column, this.active[column]);
  }

  private _reveal(
    column: Column,
    index: number,
    block: ScrollLogicalPosition = 'nearest',
    behavior: ScrollBehavior = 'auto',
  ) {
    if (column === 'artists') {
      void this.artistReveal.reveal(this.artistList, index, {
        block,
        behavior,
      });
      return;
    }
    this.renderRoot
      .querySelector(`#${column}-${index}`)
      ?.scrollIntoView({ block, behavior });
  }

  /**
   * Shows the playing track, and the artist and album it is on, in the
   * middle of their columns, so what comes next shows below them.
   */
  private _revealTrack(trackId: string, behavior: ScrollBehavior) {
    const track = this.trackItems.findIndex(
      item => !isDisc(item) && item.id === trackId,
    );
    const shown: [Column, number][] = [
      ['artists', this.active.artists],
      ['albums', this.active.albums],
      ['tracks', track],
    ];
    for (const [column, index] of shown) {
      if (index >= 0) this._reveal(column, index, 'center', behavior);
    }
  }

  /**
   * Emptying a filter brings back the whole list, scrolled wherever it
   * was: the selection shows again, in the middle of its column.
   */
  private _revealAfterClearedFilter(changed: PropertyValues<this>) {
    const before = this._changedFilter(changed);
    if (!before) return;
    for (const column of FILTER_COLUMNS) {
      const index = this.active[column];
      if (before[column] && !this.filter[column] && index >= 0) {
        this._reveal(column, index, 'center');
      }
    }
  }

  private _jumpTo({ label: letter }: JumpEvent) {
    const index = this.artistItems.findIndex(
      item => isLetter(item) && item.header === letter,
    );
    if (index < 0) return;
    this._reveal('artists', index, 'start');
    this.active = { ...this.active, artists: index + 1 };
    this._list('artists')?.focus();
  }

  // The album art overlay ----------------------------------------------------

  /**
   * The album art in the tracks header opens it large, with what is playing
   * below it if Preferences say so: the overlay reads that setting itself.
   */
  private _openOverlay() {
    this._zoomFrom('header');
    this.renderRoot
      .querySelector<AlbumArtOverlay>('#column-tracks album-art-overlay')
      ?.open();
  }
  private _overlayKey = onActivateKey(() => this._openOverlay());

  /**
   * The art that grows into the album art overlay needs the album-art view
   * transition name, and only one art on the page may have it: the
   * playlist's, or the tracks header's while that is the one opened. Neither
   * for art opened from a menu. Set
   * straight on the DOM, so it is in place before the overlay's transition
   * starts, without waiting for a render.
   */
  private _zoomFrom = (source: 'header' | 'playlist' | 'none') => {
    this.playlist?.setAttribute(
      'exportparts',
      source === 'playlist' ? 'album-art' : '',
    );
    const art = this.renderRoot.querySelector('.header-art');
    if (source === 'header') art?.setAttribute('part', 'album-art');
    else art?.removeAttribute('part');
  };
  /** Any press in the playlist hands the name back to its art first. */
  private _playlistPress = {
    handleEvent: () => this._zoomFrom('playlist'),
    capture: true,
  };

  // Rendering ----------------------------------------------------------------

  private _renderColumn(
    column: Column,
    header: TemplateResult,
    body: unknown,
    headerClass = '',
  ) {
    return html`<section
      class="column undershoot"
      id="column-${column}"
      aria-labelledby="${column}-title"
    >
      <div class="column-header frosted-glass ${headerClass}">${header}</div>
      ${body}
    </section>`;
  }

  private _renderFilter(column: FilterColumn, label: string, disabled = false) {
    return html`<div class="filter">
      ${searchIcon}
      <input
        type="search"
        id="${column}-filter"
        placeholder="${label}…"
        aria-label=${label}
        aria-controls=${column}
        autocomplete="off"
        enterkeyhint="go"
        ?disabled=${disabled}
        .value=${live(this.filter[column])}
        @input=${(e: InputEvent) =>
          this._setFilter(column, (e.target as HTMLInputElement).value)}
        @keydown=${(e: KeyboardEvent) => this._filterKeydown(column, e)}
      />
    </div>`;
  }

  /** The option a listbox has the keyboard position on, by its id. */
  private _activeDescendant(column: Column) {
    const index = this.active[column];
    return index >= 0 ? `${column}-${index}` : undefined;
  }

  /** An option's id, selection and whether it has the keyboard position. */
  private _optionAttributes(column: Column, index: number, selected: boolean) {
    return {
      id: `${column}-${index}`,
      selected: selected ? 'true' : 'false',
      active: this.active[column] === index,
    };
  }

  private _renderArtist(item: ArtistItem, index: number) {
    if (isLetter(item)) {
      return html`<div
        class="header letter ${index === 0 ? 'first' : ''}"
        role="presentation"
      >
        <button
          type="button"
          tabindex="-1"
          title="Jump to another letter"
          @click=${(event: Event) =>
            this.jumplist?.open(item.header, event.currentTarget as Element)}
        >
          ${item.header}
        </button>
        <span class="small muted">${item.count}</span>
      </div>`;
    }
    const { id, selected, active } = this._optionAttributes(
      'artists',
      index,
      item.key === this.artist,
    );
    return html`<div
      role="option"
      id=${id}
      aria-selected=${selected}
      ?data-active=${active}
      @click=${() => this._activate('artists', index)}
    >
      <span class="name">${item.name}</span>
      <span class="count small muted">${item.albums.length}</span>
    </div>`;
  }

  private _renderArtists() {
    const list =
      this.filter.artists && !this.artistItems.length
        ? html`<p class="empty">No artists match</p>`
        : html`<lit-virtualizer
            id="artists"
            scroller
            role="listbox"
            tabindex="0"
            aria-labelledby="artists-title"
            aria-activedescendant=${ifDefined(this._activeDescendant('artists'))}
            .items=${this.artistItems}
            .renderItem=${
              // a new function each render, so the rows show the keyboard
              // position and selection: the virtualizer only redraws for that
              (item: ArtistItem | undefined, index: number) =>
                // a filter made the list shorter: it first asks for rows that
                // are gone, and would stop drawing on an error
                item ? this._renderArtist(item, index) : nothing
            }
            @keydown=${(e: KeyboardEvent) => this._onKeydown('artists', e)}
            @contextmenu=${(e: MouseEvent) => this._contextMenu('artists', e)}
          ></lit-virtualizer>`;
    return this._renderColumn(
      'artists',
      html`<h2 id="artists-title">Artists</h2>
        ${this._renderFilter('artists', 'Filter artists')}`,
      html`${list}
        <jump-list
          label="Jump to letter"
          .labels=${this.letters}
          @jump=${this._jumpTo}
        ></jump-list>`,
    );
  }

  private _renderAlbum(album: Album, index: number) {
    const { id, selected, active } = this._optionAttributes(
      'albums',
      index,
      album.escapedName === this.album,
    );
    return html`<li
      role="option"
      id=${id}
      aria-selected=${selected}
      ?data-active=${active}
      @click=${() => this._activate('albums', index)}
    >
      <album-art
        artist=${this.selectedArtist?.name ?? ''}
        album=${album.name}
        mbid=${album.mbid}
        album-key=${album.key}
        dimension="40"
        static
      ></album-art>
      <span class="details">
        <span class="album-name">${album.name}</span>
        <span class="small muted">${albumYear(album) || nothing}</span>
      </span>
      <span class="count small muted">${album.tracks.length}</span>
    </li>`;
  }

  private _renderAlbumList(artist: BrowseArtist | undefined) {
    if (!artist) return html`<p class="empty">Choose an artist</p>`;
    if (this.filter.albums && !this.albums.length) {
      return html`<p class="empty">No albums match</p>`;
    }
    return html`<ul
      id="albums"
      role="listbox"
      tabindex="0"
      aria-labelledby="albums-title"
      aria-activedescendant=${ifDefined(this._activeDescendant('albums'))}
      @keydown=${(e: KeyboardEvent) => this._onKeydown('albums', e)}
      @contextmenu=${(e: MouseEvent) => this._contextMenu('albums', e)}
      @art=${() => void this._pinAccent()}
    >
      ${this.albums.map((album, index) => this._renderAlbum(album, index))}
    </ul>`;
  }

  private _renderAlbums() {
    const artist = this.selectedArtist;
    return this._renderColumn(
      'albums',
      html`<div class="title">
          <h2 id="albums-title">${artist?.name ?? 'Albums'}</h2>
          <plugin-page-actions
            point="artistActions"
            .subject=${artistSubject(artist)}
          ></plugin-page-actions>
        </div>
        ${this._renderFilter('albums', 'Filter albums', !artist)}`,
      this._renderAlbumList(artist),
    );
  }

  private _renderTrack(item: TrackItem, index: number) {
    if (isDisc(item)) {
      return html`<li class="header" role="presentation">
        Disc ${item.disc}
      </li>`;
    }
    const { id, active } = this._optionAttributes('tracks', index, false);
    return html`<li
      role="option"
      class="track-option"
      id=${id}
      aria-selected="false"
      ?data-active=${active}
      @click=${() => this._activate('tracks', index)}
    >
      <track-in-list
        .track=${item}
        type="album"
        context="album"
        in-listbox
        ?striped=${index % 2 === 1}
        class="${item.isPlaying || item.isPaused ? 'active' : ''}"
      ></track-in-list>
    </li>`;
  }

  /**
   * The album at a glance in the header: its art beside both rows, and in
   * the second row, where the other columns have their filter, its facts on
   * one line. A narrow column cuts the line off; its title has it all.
   */
  private _renderAlbumMeta(album: Album) {
    const facts = albumFacts(album).join(' • ');
    return html`<album-art
        class="header-art"
        artist=${albumArtistName(album)}
        album=${album.name}
        mbid=${album.mbid}
        album-key=${album.key}
        dimension="74"
        static
        role="button"
        tabindex="0"
        aria-label="Show the album art"
        @click=${this._openOverlay}
        @keydown=${this._overlayKey}
      ></album-art>
      <span class="facts small" title=${facts}>${facts}</span>`;
  }

  private _renderTrackList(album: Album | undefined) {
    if (!album) {
      return html`<p class="empty">
        ${this.selectedArtist ? 'Choose an album' : nothing}
      </p>`;
    }
    return html`<album-art-overlay
        exportparts="album-art"
        artist=${albumArtistName(album)}
        album=${album.name}
        mbid=${album.mbid}
        album-key=${album.key}
      ></album-art-overlay>
      <ul
        id="tracks"
        role="listbox"
        tabindex="0"
        aria-labelledby="tracks-title"
        aria-activedescendant=${ifDefined(this._activeDescendant('tracks'))}
        @keydown=${(e: KeyboardEvent) => this._onKeydown('tracks', e)}
      >
        ${this.trackItems.map((item, index) => this._renderTrack(item, index))}
      </ul>`;
  }

  private _renderTracks() {
    const album = this.selectedAlbum;
    return this._renderColumn(
      'tracks',
      html`<div class="title">
          <h2 id="tracks-title">${album?.name ?? 'Tracks'}</h2>
          <plugin-page-actions
            point="albumActions"
            .subject=${albumSubject(album)}
          ></plugin-page-actions>
        </div>
        ${album ? this._renderAlbumMeta(album) : nothing}`,
      this._renderTrackList(album),
      album ? 'with-album' : '',
    );
  }

  render() {
    return html`<div
        class="columns"
        style=${styleMap({ '--split': String(this.split.value) })}
        @pointerdown=${() => this.pendingFocus.cancel()}
      >
        ${this._renderArtists()} ${this._renderAlbums()} ${this._renderTracks()}
      </div>
      ${this.split.render()}
      <div class="playlist-pane">
        <browse-playlist
          exportparts="album-art"
          @pointerdown=${this._playlistPress}
          @keydown=${this._playlistPress}
          @playing-album=${this._selectPlayingAlbum}
        ></browse-playlist>
      </div>
      <browse-menu
        @playlist-change=${() => this.playlist?.refresh()}
        @show-art=${() => this._zoomFrom('none')}
      ></browse-menu>
      <p class="too-narrow">
        Browsing with columns needs a wider window.
        <app-link href="/artists">Go to Artists</app-link>
      </p>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'browse-view': BrowseView;
  }
}
